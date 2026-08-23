-- ==========================================
-- SUPABASE DATABASE SCHEMA CHO VIBEKFC
-- Project: KFC Landing Page
-- ==========================================

-- 1. BẢNG SẢN PHẨM (PRODUCTS)
CREATE TABLE IF NOT EXISTS public.products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT,
    price INTEGER NOT NULL,
    image TEXT NOT NULL,
    badge TEXT,
    featured BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. BẢNG MÃ GIẢM GIÁ (COUPONS)
CREATE TABLE IF NOT EXISTS public.coupons (
    code TEXT PRIMARY KEY,
    type TEXT NOT NULL, -- 'percent' hoặc 'fixed'
    value INTEGER NOT NULL, -- phần trăm (ví dụ: 10) hoặc số tiền (ví dụ: 25000)
    description TEXT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. BẢNG ĐƠN HÀNG (ORDERS)
CREATE TABLE IF NOT EXISTS public.orders (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    fullname TEXT NOT NULL,
    phone TEXT NOT NULL,
    address TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    total_price INTEGER NOT NULL,
    shipping_fee INTEGER DEFAULT 0,
    discount INTEGER DEFAULT 0,
    status TEXT DEFAULT 'Chưa gửi',
    user_email TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. BẢNG CHI TIẾT ĐƠN HÀNG (ORDER_ITEMS)
CREATE TABLE IF NOT EXISTS public.order_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id BIGINT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL,
    product_name TEXT NOT NULL,
    price INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. BẢNG TÀI KHOẢN THÀNH VIÊN (APP_USERS)
-- Đổi tên thành app_users để tránh xung đột với bảng/view 'users' có sẵn của Supabase
CREATE TABLE IF NOT EXISTS public.app_users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer', -- 'admin', 'staff', 'customer'
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==========================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- Bật RLS và cấp quyền cho Client truy cập
-- ==========================================

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;

-- Xóa policies cũ nếu đã tồn tại trước đó để tránh trùng lặp
DROP POLICY IF EXISTS "Public access products" ON public.products;
DROP POLICY IF EXISTS "Public access coupons" ON public.coupons;
DROP POLICY IF EXISTS "Public access orders" ON public.orders;
DROP POLICY IF EXISTS "Public access order_items" ON public.order_items;
DROP POLICY IF EXISTS "Public access app_users" ON public.app_users;

-- Cho phép đọc / ghi đối với public anon key
CREATE POLICY "Public access products" ON public.products FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public access coupons" ON public.coupons FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public access orders" ON public.orders FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public access order_items" ON public.order_items FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public access app_users" ON public.app_users FOR ALL USING (true) WITH CHECK (true);

-- ==========================================
-- DỮ LIỆU KHỞI TẠO MẪU (SEED DATA)
-- ==========================================

-- Thêm thực đơn ban đầu
INSERT INTO public.products (id, name, category, description, price, image, badge, featured)
VALUES
    ('P001', 'Combo Gà Giòn Vui Vẻ', 'combo', '2 miếng gà giòn + 1 khoai tây chiên + 1 nước ngọt', 99000, 'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?auto=format&fit=crop&w=600&q=80', 'Best Seller', true),
    ('P002', 'Combo Burger Thần Tốc', 'combo', '1 Burger gà + 1 khoai tây chiên + 1 nước ngọt', 85000, 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80', 'Ưu Đãi', true),
    ('P003', 'Gà Rán Truyền Thống (1 Miếng)', 'ga-ran', 'Miếng gà giòn rụm với công thức 11 loại thảo mộc', 45000, 'https://images.unsplash.com/photo-1569058242253-92a9c755a0ec?auto=format&fit=crop&w=600&q=80', NULL, true),
    ('P004', 'Gà Giòn Cay (1 Miếng)', 'ga-ran', 'Gà rán giòn tan kết hợp vị ớt cay nồng đậm đà', 45000, 'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?auto=format&fit=crop&w=600&q=80', NULL, false),
    ('P005', 'Burger Gà Zinger', 'burger', 'Burger phi lê gà giòn kèm rau xà lách và sốt mayonnaise', 65000, 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80', NULL, true)
ON CONFLICT (id) DO NOTHING;

-- Thêm mã giảm giá mẫu
INSERT INTO public.coupons (code, type, value, description, active)
VALUES
    ('GIAM10', 'percent', 10, 'Giảm ngay 10% tổng đơn hàng', true),
    ('FREESHIP', 'fixed', 25000, 'Miễn phí giao hàng (Tối đa 25.000đ)', true),
    ('BANMOI', 'percent', 20, 'Ưu đãi bạn mới giảm 20%', true)
ON CONFLICT (code) DO NOTHING;

-- Thêm tài khoản mẫu (Admin, Staff, Customer) vào bảng app_users
INSERT INTO public.app_users (email, password, role)
VALUES
    ('admin@demo.com', '123456', 'admin'),
    ('staff1@demo.com', '123456', 'staff'),
    ('staff2@demo.com', '123456', 'staff'),
    ('user1@demo.com', '123456', 'customer'),
    ('user2@demo.com', '123456', 'customer')
ON CONFLICT (email) DO NOTHING;
