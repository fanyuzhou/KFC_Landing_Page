import unittest
import urllib.request
import urllib.error
import json
import sqlite3
import os
import threading
import time
import socketserver
from server import MyHandler, init_db

TEST_PORT = 8001
TEST_DB = "orders_test.db"
TEST_URL = f"http://localhost:{TEST_PORT}"

class TestPaymentAndAuthAPI(unittest.TestCase):
    
    @classmethod
    def setUpClass(cls):
        """Khởi chạy HTTP Server trên cổng test và cấu hình DB test riêng biệt."""
        import server
        server.DB_FILE = TEST_DB
        
        # Dọn dẹp DB test cũ nếu còn sót lại từ lần chạy trước
        if os.path.exists(TEST_DB):
            try:
                os.remove(TEST_DB)
            except Exception:
                pass

        # Khởi tạo db test (tự sinh 11 tài khoản mẫu & 3 coupon)
        init_db()
        
        cls.server_ready = threading.Event()
        
        def run_server():
            socketserver.TCPServer.allow_reuse_address = True
            with socketserver.TCPServer(("", TEST_PORT), MyHandler) as httpd:
                cls.httpd = httpd
                cls.server_ready.set()
                httpd.serve_forever()

        cls.server_thread = threading.Thread(target=run_server, daemon=True)
        cls.server_thread.start()
        
        if not cls.server_ready.wait(timeout=5):
            raise RuntimeError("Khong the khoi dong Test HTTP Server o background.")
        time.sleep(0.5)

    @classmethod
    def tearDownClass(cls):
        """Dừng HTTP Server và dọn dẹp file database test."""
        if hasattr(cls, 'httpd'):
            cls.httpd.shutdown()
            cls.httpd.server_close()
        
        cls.server_thread.join(timeout=2)
        
        if os.path.exists(TEST_DB):
            try:
                os.remove(TEST_DB)
                print(f"\nDa don dep file test database '{TEST_DB}'.")
            except Exception as e:
                print(f"\nKhong the xoa file test database '{TEST_DB}': {e}")

    def test_01_checkout_success(self):
        """Kiểm thử đặt hàng thành công và ghi nhận chính xác dữ liệu SQLite (hỗ trợ user_email)."""
        payload = {
            "customer": {
                "fullname": "Khach Hang Test",
                "phone": "0912345678",
                "address": "456 Duong Chay Thu, Quan Test, TP. Code",
                "paymentMethod": "Vi MoMo (Demo)"
            },
            "items": [
                {"id": "P001", "name": "Combo Ga Gion", "price": 99000, "qty": 2},
                {"id": "P003", "name": "Mieng Ga Gion", "price": 45000, "qty": 1}
            ],
            "totalPrice": 238000,
            "shippingFee": 15000,
            "discount": 20000,
            "userEmail": "user1@demo.com" # Đã đăng nhập đặt mua
        }
        
        req = urllib.request.Request(
            f"{TEST_URL}/api/checkout", 
            data=json.dumps(payload).encode('utf-8'),
            headers={'Content-Type': 'application/json'}
        )
        
        response = urllib.request.urlopen(req)
        self.assertEqual(response.status, 200)
        
        result = json.loads(response.read().decode('utf-8'))
        self.assertEqual(result.get('status'), 'success')
        self.assertIn('order_id', result)
        
        order_id = result['order_id']
        
        # Kiểm tra database test
        conn = sqlite3.connect(TEST_DB)
        cursor = conn.cursor()
        cursor.execute("SELECT status, user_email FROM orders WHERE id = ?", (order_id,))
        row = cursor.fetchone()
        conn.close()
        
        self.assertIsNotNone(row)
        self.assertEqual(row[0], "Chưa gửi") # Mặc định Chưa gửi
        self.assertEqual(row[1], "user1@demo.com")

    def test_02_login_api(self):
        """Kiểm thử API đăng nhập /api/login."""
        # 1. Đăng nhập thành công Admin
        payload = {"email": "admin@demo.com", "password": "admin123"}
        req = urllib.request.Request(
            f"{TEST_URL}/api/login", 
            data=json.dumps(payload).encode('utf-8'),
            headers={'Content-Type': 'application/json'}
        )
        response = urllib.request.urlopen(req)
        self.assertEqual(response.status, 200)
        result = json.loads(response.read().decode('utf-8'))
        self.assertEqual(result['status'], 'success')
        self.assertEqual(result['user']['role'], 'admin')

        # 2. Đăng nhập thành công Staff
        payload = {"email": "staff1@demo.com", "password": "staff123"}
        req = urllib.request.Request(
            f"{TEST_URL}/api/login", 
            data=json.dumps(payload).encode('utf-8'),
            headers={'Content-Type': 'application/json'}
        )
        response = urllib.request.urlopen(req)
        self.assertEqual(response.status, 200)
        result = json.loads(response.read().decode('utf-8'))
        self.assertEqual(result['user']['role'], 'staff')

        # 3. Đăng nhập thất bại (Sai mật khẩu)
        payload = {"email": "admin@demo.com", "password": "wrong_password"}
        req = urllib.request.Request(
            f"{TEST_URL}/api/login", 
            data=json.dumps(payload).encode('utf-8'),
            headers={'Content-Type': 'application/json'}
        )
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            urllib.request.urlopen(req)
        self.assertEqual(ctx.exception.code, 401)

    def test_03_get_orders_permission(self):
        """Kiểm thử bảo mật API lấy danh sách đơn hàng /api/orders (Role-based)."""
        # 1. Admin được phép truy cập
        req_admin = urllib.request.Request(
            f"{TEST_URL}/api/orders",
            headers={'X-User-Email': 'admin@demo.com'}
        )
        response = urllib.request.urlopen(req_admin)
        self.assertEqual(response.status, 200)

        # 2. Staff được phép truy cập
        req_staff = urllib.request.Request(
            f"{TEST_URL}/api/orders",
            headers={'X-User-Email': 'staff2@demo.com'}
        )
        response = urllib.request.urlopen(req_staff)
        self.assertEqual(response.status, 200)

        # 3. User thường bị từ chối (403)
        req_user = urllib.request.Request(
            f"{TEST_URL}/api/orders",
            headers={'X-User-Email': 'user1@demo.com'}
        )
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            urllib.request.urlopen(req_user)
        self.assertEqual(ctx.exception.code, 403)

    def test_04_update_order_status_permission(self):
        """Kiểm thử thay đổi trạng thái đơn hàng (admin/staff)."""
        # Sửa bằng Staff -> Thành công
        payload = {"order_id": 1, "status": "Đang gửi"}
        req = urllib.request.Request(
            f"{TEST_URL}/api/orders/status",
            method='PUT',
            data=json.dumps(payload).encode('utf-8'),
            headers={'Content-Type': 'application/json', 'X-User-Email': 'staff1@demo.com'}
        )
        response = urllib.request.urlopen(req)
        self.assertEqual(response.status, 200)
        
        # Sửa bằng User -> Thất bại (403)
        payload = {"order_id": 1, "status": "Đã gửi thành công"}
        req = urllib.request.Request(
            f"{TEST_URL}/api/orders/status",
            method='PUT',
            data=json.dumps(payload).encode('utf-8'),
            headers={'Content-Type': 'application/json', 'X-User-Email': 'user1@demo.com'}
        )
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            urllib.request.urlopen(req)
        self.assertEqual(ctx.exception.code, 403)

    def test_05_coupons_admin_only(self):
        """Kiểm thử các API quản lý mã giảm giá (Chỉ Admin được gọi)."""
        # 1. Staff gửi POST tạo mã giảm giá -> Bị chặn 403
        payload = {"code": "TESTCOUP", "type": "fixed", "value": 30000, "description": "Loi"}
        req = urllib.request.Request(
            f"{TEST_URL}/api/coupons",
            method='POST',
            data=json.dumps(payload).encode('utf-8'),
            headers={'Content-Type': 'application/json', 'X-User-Email': 'staff1@demo.com'}
        )
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            urllib.request.urlopen(req)
        self.assertEqual(ctx.exception.code, 403)

        # 2. Admin gửi POST tạo mã giảm giá -> Thành công
        req = urllib.request.Request(
            f"{TEST_URL}/api/coupons",
            method='POST',
            data=json.dumps(payload).encode('utf-8'),
            headers={'Content-Type': 'application/json', 'X-User-Email': 'admin@demo.com'}
        )
        response = urllib.request.urlopen(req)
        self.assertEqual(response.status, 200)

if __name__ == "__main__":
    unittest.main()
