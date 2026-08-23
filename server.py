import http.server
import socketserver
import json
import sqlite3
import os
import csv
from urllib.parse import urlparse, parse_qs

PORT = 8000
DB_FILE = "orders.db"
CSV_FILE = "data/products.csv"

# ==========================================
# CƠ SỞ DỮ LIỆU SQLITE (CHO ĐƠN HÀNG, USER, COUPON)
# ==========================================
def init_db():
    """Khởi tạo cơ sở dữ liệu SQLite, các bảng và dữ liệu mẫu nếu chưa tồn tại."""
    print("Dang khoi tao co so du lieu SQLite...")
    conn = sqlite3.connect(DB_FILE)
    cursor = conn.cursor()
    
    # 1. Tạo bảng users
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
    """)
    
    # 2. Tạo bảng coupons
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS coupons (
        code TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        value INTEGER NOT NULL,
        description TEXT,
        active INTEGER DEFAULT 1
    )
    """)

    # 3. Tạo bảng orders
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        fullname TEXT NOT NULL,
        phone TEXT NOT NULL,
        address TEXT NOT NULL,
        payment_method TEXT NOT NULL,
        total_price INTEGER NOT NULL,
        shipping_fee INTEGER DEFAULT 0,
        discount INTEGER DEFAULT 0,
        status TEXT DEFAULT 'Chưa gửi',
        user_email TEXT DEFAULT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
    """)
    
    # 4. Tạo bảng order_items
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        product_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        price INTEGER NOT NULL,
        quantity INTEGER NOT NULL,
        FOREIGN KEY (order_id) REFERENCES orders (id)
    )
    """)
    
    # Nâng cấp bảng orders trong trường hợp database cũ đã có
    try:
        cursor.execute("ALTER TABLE orders ADD COLUMN shipping_fee INTEGER DEFAULT 0")
    except sqlite3.OperationalError:
        pass
        
    try:
        cursor.execute("ALTER TABLE orders ADD COLUMN discount INTEGER DEFAULT 0")
    except sqlite3.OperationalError:
        pass
        
    try:
        cursor.execute("ALTER TABLE orders ADD COLUMN status TEXT DEFAULT 'Chưa gửi'")
    except sqlite3.OperationalError:
        pass
        
    try:
        cursor.execute("ALTER TABLE orders ADD COLUMN user_email TEXT DEFAULT NULL")
    except sqlite3.OperationalError:
        pass
    
    # 5. Chèn tài khoản mẫu mặc định nếu bảng users trống
    cursor.execute("SELECT COUNT(*) FROM users")
    if cursor.fetchone()[0] == 0:
        print("Banh users trong. Dang chen 11 tai khoan mau...")
        accounts = [
            # Admin (1)
            ("admin@demo.com", "admin123", "admin"),
            # Staff (5)
            ("staff1@demo.com", "staff123", "staff"),
            ("staff2@demo.com", "staff123", "staff"),
            ("staff3@demo.com", "staff123", "staff"),
            ("staff4@demo.com", "staff123", "staff"),
            ("staff5@demo.com", "staff123", "staff"),
            # User (5)
            ("user1@demo.com", "user123", "user"),
            ("user2@demo.com", "user123", "user"),
            ("user3@demo.com", "user123", "user"),
            ("user4@demo.com", "user123", "user"),
            ("user5@demo.com", "user123", "user")
        ]
        cursor.executemany("INSERT INTO users (email, password, role) VALUES (?, ?, ?)", accounts)

    # 6. Chèn mã giảm giá mẫu mặc định nếu bảng coupons trống
    cursor.execute("SELECT COUNT(*) FROM coupons")
    if cursor.fetchone()[0] == 0:
        print("Banh coupons trong. Dang chen 3 ma giam gia mau...")
        coupons = [
            ("KFCFREE", "fixed", 20000, "Giam 20k phi van chuyen", 1),
            ("GIAM50", "fixed", 50000, "Giam gia dac biet 50k", 1),
            ("VIBE100", "fixed", 100000, "Uu dai vibe coding cuc han", 1)
        ]
        cursor.executemany("INSERT INTO coupons (code, type, value, description, active) VALUES (?, ?, ?, ?, ?)", coupons)
        
    conn.commit()
    conn.close()
    print(f"Co so du lieu SQLite '{DB_FILE}' da san sang.")

# Helper check quyền
def get_user_role(email):
    """Lấy vai trò của người dùng dựa trên email từ SQLite database."""
    if not email:
        return None
    conn = sqlite3.connect(DB_FILE)
    cursor = conn.cursor()
    cursor.execute("SELECT role FROM users WHERE email = ?", (email,))
    row = cursor.fetchone()
    conn.close()
    return row[0] if row else None

# ==========================================
# ĐỌC/GHI FILE CSV SẢN PHẨM
# ==========================================
def read_products_from_csv():
    if not os.path.exists(CSV_FILE):
        return []
    products = []
    try:
        with open(CSV_FILE, mode='r', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            for row in reader:
                row['price'] = int(row.get('price', 0))
                row['featured'] = row.get('featured', 'false').lower() == 'true'
                products.append(row)
    except Exception as e:
        print(f"Loi khi doc file CSV: {e}")
    return products

def write_products_to_csv(products):
    fieldnames = ['id', 'name', 'category', 'description', 'price', 'image', 'badge', 'featured']
    os.makedirs(os.path.dirname(CSV_FILE), exist_ok=True)
    try:
        with open(CSV_FILE, mode='w', encoding='utf-8', newline='') as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            writer.writeheader()
            for prod in products:
                row = {
                    'id': prod.get('id'),
                    'name': prod.get('name'),
                    'category': prod.get('category'),
                    'description': prod.get('description'),
                    'price': str(prod.get('price', 0)),
                    'image': prod.get('image'),
                    'badge': prod.get('badge', ''),
                    'featured': str(prod.get('featured')).lower()
                }
                writer.writerow(row)
        return True
    except Exception as e:
        print(f"Loi khi ghi file CSV: {e}")
        return False

# ==========================================
# HTTP REQUEST HANDLER WITH AUTHENTICATION
# ==========================================
class MyHandler(http.server.SimpleHTTPRequestHandler):
    
    def do_OPTIONS(self):
        """Hỗ trợ CORS Preflight."""
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-User-Email')
        self.end_headers()

    def get_auth_role(self):
        """Đọc và xác minh vai trò của người dùng từ header X-User-Email."""
        email = self.headers.get('X-User-Email')
        return get_user_role(email)

    def do_GET(self):
        parsed_url = urlparse(self.path)
        
        # 1. API Lấy danh sách sản phẩm (Công khai)
        if parsed_url.path == '/api/products':
            products = read_products_from_csv()
            self.send_success_response(products)
            
        # 2. API Lấy danh sách mã giảm giá (Công khai để client nhập, admin quản lý)
        elif parsed_url.path == '/api/coupons':
            self.handle_get_coupons_api()
            
        # 3. API Đơn hàng (Cần quyền admin hoặc staff)
        elif parsed_url.path == '/api/orders':
            role = self.get_auth_role()
            if role in ['admin', 'staff']:
                self.handle_get_orders_api()
            else:
                self.send_error_response(403, "Khong co quyen xem danh sach don hang.")
                
        # 4. API Người dùng (Chỉ dành cho admin)
        elif parsed_url.path == '/api/users':
            role = self.get_auth_role()
            if role == 'admin':
                self.handle_get_users_api()
            else:
                self.send_error_response(403, "Khong co quyen xem danh sach thanh vien.")
                
        else:
            # Các file tĩnh (html, css, js, v.v.)
            super().do_GET()

    def drain_request_body(self):
        try:
            length = int(self.headers.get('Content-Length', 0))
            if length > 0:
                self.rfile.read(length)
        except Exception:
            pass

    def do_POST(self):
        parsed_url = urlparse(self.path)
        
        # 1. API Đăng nhập (Công khai)
        if parsed_url.path == '/api/login':
            self.handle_login_api()
            
        # 2. API Đặt hàng (Công khai, tự lưu email khách nếu đăng nhập)
        elif parsed_url.path == '/api/checkout':
            self.handle_checkout_api()
            
        # 3. API Thêm sản phẩm (Cần quyền admin hoặc staff)
        elif parsed_url.path == '/api/products':
            role = self.get_auth_role()
            if role in ['admin', 'staff']:
                self.handle_create_product_api()
            else:
                self.drain_request_body()
                self.send_error_response(403, "Khong co quyen them san pham.")
                
        # 4. API Thêm coupon mới (Chỉ dành cho admin)
        elif parsed_url.path == '/api/coupons':
            role = self.get_auth_role()
            if role == 'admin':
                self.handle_create_coupon_api()
            else:
                self.drain_request_body()
                self.send_error_response(403, "Khong co quyen quan ly ma giam gia.")
                
        else:
            self.drain_request_body()
            self.send_error_response(404, "Endpoint POST khong ton tai.")

    def do_PUT(self):
        parsed_url = urlparse(self.path)
        
        # 1. API Sửa sản phẩm (Cần quyền admin hoặc staff)
        if parsed_url.path == '/api/products':
            role = self.get_auth_role()
            if role in ['admin', 'staff']:
                self.handle_update_product_api()
            else:
                self.drain_request_body()
                self.send_error_response(403, "Khong co quyen chinh sua san pham.")
                
        # 2. API Cập nhật trạng thái đơn hàng (Cần quyền admin hoặc staff)
        elif parsed_url.path == '/api/orders/status':
            role = self.get_auth_role()
            if role in ['admin', 'staff']:
                self.handle_update_order_status_api()
            else:
                self.drain_request_body()
                self.send_error_response(403, "Khong co quyen thay doi trang thai don hang.")
                
        # 3. API Sửa mã giảm giá (Chỉ dành cho admin)
        elif parsed_url.path == '/api/coupons':
            role = self.get_auth_role()
            if role == 'admin':
                self.handle_update_coupon_api()
            else:
                self.drain_request_body()
                self.send_error_response(403, "Khong co quyen quan ly ma giam gia.")
                
        # 4. API Thay đổi vai trò người dùng (Chỉ dành cho admin)
        elif parsed_url.path == '/api/users/role':
            role = self.get_auth_role()
            if role == 'admin':
                self.handle_update_user_role_api()
            else:
                self.drain_request_body()
                self.send_error_response(403, "Khong co quyen phan quyen thanh vien.")
                
        else:
            self.drain_request_body()
            self.send_error_response(404, "Endpoint PUT khong ton tai.")

    def do_DELETE(self):
        parsed_url = urlparse(self.path)
        
        # 1. API Xóa sản phẩm (Cần quyền admin hoặc staff)
        if parsed_url.path == '/api/products':
            role = self.get_auth_role()
            if role in ['admin', 'staff']:
                self.handle_delete_product_api(parsed_url)
            else:
                self.send_error_response(403, "Khong co quyen xoa san pham.")
                
        # 2. API Xóa mã giảm giá (Chỉ dành cho admin)
        elif parsed_url.path == '/api/coupons':
            role = self.get_auth_role()
            if role == 'admin':
                self.handle_delete_coupon_api(parsed_url)
            else:
                self.send_error_response(403, "Khong co quyen xoa ma giam gia.")
                
        else:
            self.send_error_response(404, "Endpoint DELETE khong ton tai.")

    # ==========================================
    # CHI TIẾT CÁC HÀM XỬ LÝ API
    # ==========================================
    def handle_login_api(self):
        """Xử lý API Đăng nhập."""
        try:
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            data = json.loads(post_data.decode('utf-8'))
            
            email = data.get('email', '').strip()
            password = data.get('password', '').strip()
            
            if not email or not password:
                self.send_error_response(400, "Vui long nhap day du email va mat khau.")
                return
            
            conn = sqlite3.connect(DB_FILE)
            cursor = conn.cursor()
            cursor.execute("SELECT role FROM users WHERE email = ? AND password = ?", (email, password))
            row = cursor.fetchone()
            conn.close()
            
            if row:
                role = row[0]
                self.send_success_response({
                    "status": "success", 
                    "user": {
                        "email": email, 
                        "role": role
                    }
                })
            else:
                self.send_response(401)
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps({"status": "error", "message": "Sai email hoac mat khau dang nhap."}).encode('utf-8'))
                
        except Exception as e:
            self.send_error_response(500, f"Loi he thong dang nhap: {str(e)}")

    def handle_checkout_api(self):
        """Xử lý đặt hàng và lưu vào SQLite."""
        try:
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            data = json.loads(post_data.decode('utf-8'))
            
            customer = data.get('customer', {})
            items = data.get('items', [])
            total_price = data.get('totalPrice', 0)
            shipping_fee = data.get('shippingFee', 0)
            discount = data.get('discount', 0)
            user_email = data.get('userEmail') # Có thể null đối với khách vãng lai
            
            fullname = customer.get('fullname')
            phone = customer.get('phone')
            address = customer.get('address')
            payment_method = customer.get('paymentMethod')
            
            if not all([fullname, phone, address, payment_method]) or not items:
                self.send_error_response(400, "Thieu thong tin dat hang bat buoc hoac gio hang trong.")
                return
            
            conn = sqlite3.connect(DB_FILE)
            cursor = conn.cursor()
            
            try:
                # Chèn vào bảng orders
                cursor.execute("""
                INSERT INTO orders (fullname, phone, address, payment_method, total_price, shipping_fee, discount, status, user_email)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'Chưa gửi', ?)
                """, (fullname, phone, address, payment_method, total_price, shipping_fee, discount, user_email))
                
                order_id = cursor.lastrowid
                
                # Chèn vào bảng order_items
                for item in items:
                    cursor.execute("""
                    INSERT INTO order_items (order_id, product_id, product_name, price, quantity)
                    VALUES (?, ?, ?, ?, ?)
                    """, (order_id, item.get('id'), item.get('name'), item.get('price'), item.get('qty')))
                
                conn.commit()
                self.send_success_response({"status": "success", "order_id": order_id})
                print(f"Don hang #{order_id} da luu! (Tong: {total_price}, Khach: {fullname}, Email: {user_email})")
                
            except Exception as db_err:
                conn.rollback()
                print(f"Loi Database Transaction: {db_err}")
                self.send_error_response(500, f"Loi co so du lieu: {str(db_err)}")
            finally:
                conn.close()
                
        except Exception as err:
            self.send_error_response(500, f"Loi he thong server: {str(err)}")

    def handle_get_orders_api(self):
        """Lấy danh sách toàn bộ đơn hàng kèm các mặt hàng đặt."""
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        try:
            cursor.execute("""
            SELECT id, fullname, phone, address, payment_method, total_price, shipping_fee, discount, status, user_email, created_at
            FROM orders ORDER BY id DESC
            """)
            
            orders = []
            for row in cursor.fetchall():
                order_id = row[0]
                
                # Truy vấn order_items tương ứng
                cursor2 = conn.cursor()
                cursor2.execute("SELECT product_id, product_name, price, quantity FROM order_items WHERE order_id = ?", (order_id,))
                
                items = []
                for item_row in cursor2.fetchall():
                    items.append({
                        "id": item_row[0],
                        "name": item_row[1],
                        "price": item_row[2],
                        "qty": item_row[3]
                    })
                
                orders.append({
                    "id": row[0],
                    "fullname": row[1],
                    "phone": row[2],
                    "address": row[3],
                    "payment_method": row[4],
                    "total_price": row[5],
                    "shipping_fee": row[6],
                    "discount": row[7],
                    "status": row[8],
                    "user_email": row[9],
                    "created_at": row[10],
                    "items": items
                })
                
            self.send_success_response(orders)
            
        except Exception as e:
            self.send_error_response(500, f"Loi lay danh sach don hang: {str(e)}")
        finally:
            conn.close()

    def handle_update_order_status_api(self):
        """Cập nhật trạng thái đơn hàng (admin & staff)."""
        try:
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            data = json.loads(post_data.decode('utf-8'))
            
            order_id = data.get('order_id')
            status = data.get('status')
            
            if not order_id or not status:
                self.send_error_response(400, "Thieu order_id hoac status can cap nhat.")
                return
                
            conn = sqlite3.connect(DB_FILE)
            cursor = conn.cursor()
            
            cursor.execute("UPDATE orders SET status = ? WHERE id = ?", (status, order_id))
            conn.commit()
            
            if cursor.rowcount > 0:
                self.send_success_response({"status": "success", "message": f"Da cap nhat trang thai don hang #{order_id}."})
                print(f"Cap nhat trang thai don #{order_id} thanh {status}.")
            else:
                self.send_error_response(404, f"Khong tim thay don hang #{order_id}.")
                
            conn.close()
        except Exception as e:
            self.send_error_response(500, f"Loi cap nhat trang thai don hang: {str(e)}")

    def handle_get_coupons_api(self):
        """Lấy danh sách mã giảm giá."""
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        try:
            cursor.execute("SELECT code, type, value, description, active FROM coupons")
            coupons = []
            for row in cursor.fetchall():
                coupons.append({
                    "code": row[0],
                    "type": row[1],
                    "value": row[2],
                    "description": row[3],
                    "active": bool(row[4])
                })
            self.send_success_response(coupons)
        except Exception as e:
            self.send_error_response(500, f"Loi lay ma giam gia: {str(e)}")
        finally:
            conn.close()

    def handle_create_coupon_api(self):
        """Thêm mã giảm giá mới (chỉ admin)."""
        try:
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            data = json.loads(post_data.decode('utf-8'))
            
            code = data.get('code', '').strip().upper()
            type_val = data.get('type', 'fixed')
            value = int(data.get('value', 0))
            description = data.get('description', '')
            
            if not code or value <= 0:
                self.send_error_response(400, "Thieu ma code hoac gia tri giam khong hop le.")
                return
                
            conn = sqlite3.connect(DB_FILE)
            cursor = conn.cursor()
            
            try:
                cursor.execute("""
                INSERT INTO coupons (code, type, value, description, active)
                VALUES (?, ?, ?, ?, 1)
                """, (code, type_val, value, description))
                conn.commit()
                self.send_success_response({"status": "success", "message": f"Da them ma giam gia {code}."})
                print(f"Da them ma giam gia moi: {code}")
            except sqlite3.IntegrityError:
                self.send_error_response(400, f"Ma giam gia {code} da ton tai.")
            finally:
                conn.close()
        except Exception as e:
            self.send_error_response(500, f"Loi tao ma giam gia: {str(e)}")

    def handle_update_coupon_api(self):
        """Sửa mã giảm giá (chỉ admin)."""
        try:
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            data = json.loads(post_data.decode('utf-8'))
            
            code = data.get('code', '').strip().upper()
            value = int(data.get('value', 0))
            description = data.get('description', '')
            active = 1 if data.get('active', True) else 0
            
            if not code or value <= 0:
                self.send_error_response(400, "Thieu ma coupon hoac thong tin khong hop le.")
                return
                
            conn = sqlite3.connect(DB_FILE)
            cursor = conn.cursor()
            
            cursor.execute("""
            UPDATE coupons SET value = ?, description = ?, active = ? WHERE code = ?
            """, (value, description, active, code))
            conn.commit()
            
            if cursor.rowcount > 0:
                self.send_success_response({"status": "success", "message": f"Da cap nhat coupon {code}."})
                print(f"Da cap nhat coupon {code}.")
            else:
                self.send_error_response(404, f"Khong tim thay coupon {code} de sua.")
            
            conn.close()
        except Exception as e:
            self.send_error_response(500, f"Loi sua ma giam gia: {str(e)}")

    def handle_delete_coupon_api(self, parsed_url):
        """Xóa mã giảm giá (chỉ admin)."""
        try:
            query_params = parse_qs(parsed_url.query)
            code = query_params.get('code', [None])[0]
            
            if not code:
                self.send_error_response(400, "Thieu tham so 'code' de xoa.")
                return
                
            conn = sqlite3.connect(DB_FILE)
            cursor = conn.cursor()
            cursor.execute("DELETE FROM coupons WHERE code = ?", (code,))
            conn.commit()
            
            if cursor.rowcount > 0:
                self.send_success_response({"status": "success", "message": f"Da xoa coupon {code}."})
                print(f"Da xoa coupon {code}.")
            else:
                self.send_error_response(404, f"Khong tim thay coupon {code} de xoa.")
            
            conn.close()
        except Exception as e:
            self.send_error_response(500, f"Loi xoa coupon: {str(e)}")

    def handle_get_users_api(self):
        """Lấy danh sách người dùng (chỉ admin)."""
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        try:
            cursor.execute("SELECT id, email, role, created_at FROM users ORDER BY id ASC")
            users = []
            for row in cursor.fetchall():
                users.append({
                    "id": row[0],
                    "email": row[1],
                    "role": row[2],
                    "created_at": row[3]
                })
            self.send_success_response(users)
        except Exception as e:
            self.send_error_response(500, f"Loi lay danh sach thanh vien: {str(e)}")
        finally:
            conn.close()

    def handle_update_user_role_api(self):
        """Cập nhật quyền thành viên (chỉ admin)."""
        try:
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            data = json.loads(post_data.decode('utf-8'))
            
            target_email = data.get('target_email')
            new_role = data.get('new_role')
            
            if not target_email or not new_role:
                self.send_error_response(400, "Thieu thong tin phan quyen.")
                return
                
            conn = sqlite3.connect(DB_FILE)
            cursor = conn.cursor()
            
            # Khóa không cho đổi quyền của admin@demo.com để tránh mất admin
            if target_email == 'admin@demo.com':
                self.send_error_response(400, "Khong the thay doi quyen cua tai khoan admin mac dinh.")
                return
                
            cursor.execute("UPDATE users SET role = ? WHERE email = ?", (new_role, target_email))
            conn.commit()
            
            if cursor.rowcount > 0:
                self.send_success_response({"status": "success", "message": f"Da phan quyen {target_email} thanh {new_role}."})
                print(f"Phan quyen {target_email} -> {new_role}.")
            else:
                self.send_error_response(404, f"Khong tim thay nguoi dung: {target_email}.")
                
            conn.close()
        except Exception as e:
            self.send_error_response(500, f"Loi phan quyen nguoi dung: {str(e)}")

    def handle_create_product_api(self):
        """Thêm sản phẩm mới vào file CSV."""
        try:
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            data = json.loads(post_data.decode('utf-8'))
            
            name = data.get('name')
            category = data.get('category')
            description = data.get('description')
            price = data.get('price', 0)
            image = data.get('image')
            badge = data.get('badge', '')
            featured = data.get('featured', False)
            
            if not all([name, category, description, price, image]):
                self.send_error_response(400, "Thieu cac thong tin san pham bat buoc.")
                return
            
            products = read_products_from_csv()
            max_num = 0
            for prod in products:
                prod_id = prod.get('id', '')
                if prod_id.startswith('P') and prod_id[1:].isdigit():
                    num = int(prod_id[1:])
                    if num > max_num:
                        max_num = num
            
            new_id = f"P{max_num + 1:03d}"
            new_product = {
                'id': new_id,
                'name': name,
                'category': category,
                'description': description,
                'price': int(price),
                'image': image,
                'badge': badge,
                'featured': bool(featured)
            }
            products.append(new_product)
            
            if write_products_to_csv(products):
                self.send_success_response({"status": "success", "product": new_product})
                print(f"Da them san pham moi thanh cong! ID: {new_id}")
            else:
                self.send_error_response(500, "Khong the luu san pham vao file du lieu.")
        except Exception as e:
            self.send_error_response(500, f"Loi tao san pham: {str(e)}")

    def handle_update_product_api(self):
        """Cập nhật thông tin sản phẩm trong file CSV."""
        try:
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            data = json.loads(post_data.decode('utf-8'))
            
            prod_id = data.get('id')
            name = data.get('name')
            category = data.get('category')
            description = data.get('description')
            price = data.get('price')
            image = data.get('image')
            badge = data.get('badge', '')
            featured = data.get('featured', False)
            
            if not prod_id or not all([name, category, description, price, image]):
                self.send_error_response(400, "Thieu ID hoac thong tin cap nhat san pham.")
                return
            
            products = read_products_from_csv()
            found = False
            for prod in products:
                if prod['id'] == prod_id:
                    prod['name'] = name
                    prod['category'] = category
                    prod['description'] = description
                    prod['price'] = int(price)
                    prod['image'] = image
                    prod['badge'] = badge
                    prod['featured'] = bool(featured)
                    found = True
                    break
            
            if not found:
                self.send_error_response(404, f"Khong tim thay san pham co ID: {prod_id}")
                return
                
            if write_products_to_csv(products):
                self.send_success_response({"status": "success", "message": f"Da cap nhat san pham {prod_id}."})
                print(f"Cap nhat san pham thanh cong! ID: {prod_id}")
            else:
                self.send_error_response(500, "Khong the ghi du lieu cap nhat vao file.")
        except Exception as e:
            self.send_error_response(500, f"Loi cap nhat san pham: {str(e)}")

    def handle_delete_product_api(self, parsed_url):
        try:
            query_params = parse_qs(parsed_url.query)
            prod_id = query_params.get('id', [None])[0]
            if not prod_id:
                self.send_error_response(400, "Thieu id san pham can xoa.")
                return
            products = read_products_from_csv()
            initial_count = len(products)
            products = [prod for prod in products if prod['id'] != prod_id]
            
            if len(products) == initial_count:
                self.send_error_response(404, f"Khong tim thay san pham co ID: {prod_id}")
                return
            if write_products_to_csv(products):
                self.send_success_response({"status": "success", "message": f"Da xoa san pham {prod_id}."})
                print(f"Xoa san pham thanh cong! ID: {prod_id}")
            else:
                self.send_error_response(500, "Khong the ghi file cap nhat sau khi xoa.")
        except Exception as e:
            self.send_error_response(500, f"Loi xoa san pham: {str(e)}")

    # Utilities
    def send_success_response(self, response_data):
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        data = json.dumps(response_data).encode('utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Connection', 'close')
        self.end_headers()
        self.wfile.write(data)

    def send_error_response(self, status_code, message):
        self.send_response(status_code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        data = json.dumps({"status": "error", "message": message}).encode('utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Connection', 'close')
        self.end_headers()
        self.wfile.write(data)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate')
        super().end_headers()

if __name__ == "__main__":
    init_db()
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("", PORT), MyHandler) as httpd:
        print(f"=====================================================")
        print(f" KFC LANDING PAGE BACKEND SERVER DANG CHAY...")
        print(f" Giao dien Client: http://localhost:{PORT}")
        print(f" Giao dien Admin:  http://localhost:{PORT}/admin.html")
        print(f" Nhan Ctrl + C de dung Server.")
        print(f"=====================================================")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nDang tat Server...")
            httpd.shutdown()
            print("Server da dung.")
