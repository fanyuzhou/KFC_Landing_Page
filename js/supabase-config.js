/**
 * KFC Landing Page - Supabase Database Client & Services
 * Cung cấp kết nối trực tiếp đến Supabase Database Cloud
 */

const SUPABASE_URL = 'https://emvdkwrgxvzvoqriqtis.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_ZA96n1hCTKorLijnYrkjjg_x57l3w62';

// Khởi tạo Supabase Client
let supabaseClient = null;
if (typeof window !== 'undefined' && window.supabase) {
    try {
        supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        console.log('✅ Đã khởi tạo Supabase Client thành công!');
    } catch (e) {
        console.error('❌ Lỗi khởi tạo Supabase Client:', e);
    }
}

/**
 * Service API bao bọc các thao tác CSDL với Supabase
 */
const SupabaseService = {
    client: supabaseClient,

    /**
     * Kiểm tra kết nối Supabase
     */
    isConfigured() {
        return !!(window.supabase && supabaseClient);
    },

    // ==========================================
    // 1. SẢN PHẨM / THỰC ĐƠN (PRODUCTS)
    // ==========================================
    async getProducts() {
        if (!this.isConfigured()) return null;
        try {
            const { data, error } = await supabaseClient
                .from('products')
                .select('*')
                .order('id', { ascending: true });

            if (error) throw error;
            return data;
        } catch (err) {
            console.warn('⚠️ Không thể lấy sản phẩm từ Supabase:', err.message);
            return null;
        }
    },

    async createProduct(product) {
        if (!this.isConfigured()) throw new Error('Supabase client chưa khởi tạo.');
        const { data, error } = await supabaseClient
            .from('products')
            .insert([product])
            .select();
        if (error) throw error;
        return data;
    },

    async updateProduct(id, product) {
        if (!this.isConfigured()) throw new Error('Supabase client chưa khởi tạo.');
        const { data, error } = await supabaseClient
            .from('products')
            .update(product)
            .eq('id', id)
            .select();
        if (error) throw error;
        return data;
    },

    async deleteProduct(id) {
        if (!this.isConfigured()) throw new Error('Supabase client chưa khởi tạo.');
        const { data, error } = await supabaseClient
            .from('products')
            .delete()
            .eq('id', id);
        if (error) throw error;
        return data;
    },

    // ==========================================
    // 2. MÃ GIẢM GIÁ (COUPONS)
    // ==========================================
    async getCoupons() {
        if (!this.isConfigured()) return null;
        try {
            const { data, error } = await supabaseClient
                .from('coupons')
                .select('*')
                .order('created_at', { ascending: false });
            if (error) throw error;
            return data;
        } catch (err) {
            console.warn('⚠️ Không thể lấy danh sách coupon từ Supabase:', err.message);
            return null;
        }
    },

    async getCouponByCode(code) {
        if (!this.isConfigured()) return null;
        try {
            const { data, error } = await supabaseClient
                .from('coupons')
                .select('*')
                .eq('code', code.toUpperCase().trim())
                .eq('active', true)
                .maybeSingle();

            if (error) throw error;
            return data;
        } catch (err) {
            console.warn('⚠️ Lỗi kiểm tra coupon Supabase:', err.message);
            return null;
        }
    },

    async createCoupon(coupon) {
        if (!this.isConfigured()) throw new Error('Supabase client chưa khởi tạo.');
        const { data, error } = await supabaseClient
            .from('coupons')
            .insert([coupon])
            .select();
        if (error) throw error;
        return data;
    },

    async deleteCoupon(code) {
        if (!this.isConfigured()) throw new Error('Supabase client chưa khởi tạo.');
        const { data, error } = await supabaseClient
            .from('coupons')
            .delete()
            .eq('code', code);
        if (error) throw error;
        return data;
    },

    // ==========================================
    // 3. ĐƠN HÀNG (ORDERS & ORDER_ITEMS)
    // ==========================================
    async getOrders() {
        if (!this.isConfigured()) return null;
        try {
            // Lấy danh sách orders kèm items
            const { data: orders, error: orderErr } = await supabaseClient
                .from('orders')
                .select('*')
                .order('created_at', { ascending: false });

            if (orderErr) throw orderErr;

            // Lấy items cho từng order
            const { data: items, error: itemErr } = await supabaseClient
                .from('order_items')
                .select('*');

            if (itemErr) throw itemErr;

            // Gộp items vào orders
            const ordersWithItems = orders.map(order => {
                return {
                    ...order,
                    items: (items || []).filter(item => item.order_id === order.id)
                };
            });

            return ordersWithItems;
        } catch (err) {
            console.warn('⚠️ Không thể lấy đơn hàng từ Supabase:', err.message);
            return null;
        }
    },

    async createOrder(orderData, items) {
        if (!this.isConfigured()) throw new Error('Supabase client chưa khởi tạo.');

        // 1. Chèn vào bảng orders
        const { data: insertedOrder, error: orderError } = await supabaseClient
            .from('orders')
            .insert([{
                fullname: orderData.fullname,
                phone: orderData.phone,
                address: orderData.address,
                payment_method: orderData.payment_method,
                total_price: orderData.total_price,
                shipping_fee: orderData.shipping_fee || 0,
                discount: orderData.discount || 0,
                status: orderData.status || 'Chưa gửi',
                user_email: orderData.user_email || null
            }])
            .select()
            .single();

        if (orderError) throw orderError;

        // 2. Chèn vào bảng order_items
        if (items && items.length > 0) {
            const formattedItems = items.map(item => ({
                order_id: insertedOrder.id,
                product_id: item.id || item.product_id,
                product_name: item.name || item.product_name,
                price: item.price,
                quantity: item.quantity
            }));

            const { error: itemsError } = await supabaseClient
                .from('order_items')
                .insert(formattedItems);

            if (itemsError) throw itemsError;
        }

        return insertedOrder;
    },

    async updateOrderStatus(orderId, status) {
        if (!this.isConfigured()) throw new Error('Supabase client chưa khởi tạo.');
        const { data, error } = await supabaseClient
            .from('orders')
            .update({ status: status })
            .eq('id', orderId)
            .select();
        if (error) throw error;
        return data;
    },

    // ==========================================
    // 4. NGƯỜI DÙNG & PHÂN QUYỀN (APP_USERS)
    // ==========================================
    async login(email, password) {
        if (!this.isConfigured()) return null;
        try {
            // Thử bảng app_users trước
            const { data, error } = await supabaseClient
                .from('app_users')
                .select('id, email, role')
                .eq('email', email.trim().toLowerCase())
                .eq('password', password)
                .maybeSingle();

            if (!error && data) return data;

            // Fallback thử bảng users nếu có
            const { data: legacyData } = await supabaseClient
                .from('users')
                .select('id, email, role')
                .eq('email', email.trim().toLowerCase())
                .eq('password', password)
                .maybeSingle();

            return legacyData || null;
        } catch (err) {
            console.warn('⚠️ Lỗi đăng nhập Supabase:', err.message);
            return null;
        }
    },

    async register(email, password, role = 'customer') {
        if (!this.isConfigured()) throw new Error('Supabase client chưa khởi tạo.');
        try {
            const { data, error } = await supabaseClient
                .from('app_users')
                .insert([{
                    email: email.trim().toLowerCase(),
                    password: password,
                    role: role
                }])
                .select('id, email, role')
                .single();

            if (error) throw error;
            return data;
        } catch (err) {
            const { data, error: legacyErr } = await supabaseClient
                .from('users')
                .insert([{
                    email: email.trim().toLowerCase(),
                    password: password,
                    role: role
                }])
                .select('id, email, role')
                .single();
            if (legacyErr) throw legacyErr;
            return data;
        }
    },

    async getUsers() {
        if (!this.isConfigured()) return null;
        try {
            const { data, error } = await supabaseClient
                .from('app_users')
                .select('id, email, role, created_at')
                .order('id', { ascending: true });

            if (!error && data && data.length > 0) return data;

            // Fallback thử users
            const { data: legacyUsers } = await supabaseClient
                .from('users')
                .select('id, email, role, created_at')
                .order('id', { ascending: true });

            return legacyUsers || data;
        } catch (err) {
            console.warn('⚠️ Không thể lấy danh sách users từ Supabase:', err.message);
            return null;
        }
    },

    async updateUserRole(userId, role) {
        if (!this.isConfigured()) throw new Error('Supabase client chưa khởi tạo.');
        try {
            const { data, error } = await supabaseClient
                .from('app_users')
                .update({ role: role })
                .eq('id', userId)
                .select();
            if (!error) return data;
            throw error;
        } catch (err) {
            const { data, error: legacyErr } = await supabaseClient
                .from('users')
                .update({ role: role })
                .eq('id', userId)
                .select();
            if (legacyErr) throw legacyErr;
            return data;
        }
    },

    // ==========================================
    // 5. SEED DỮ LIỆU BAN ĐẦU NẾU TRỐNG
    // ==========================================
    async seedInitialData() {
        if (!this.isConfigured()) return { success: false, message: 'Supabase client chưa khởi tạo.' };
        try {
            console.log('🌱 Đang kiểm tra và nạp dữ liệu mẫu lên Supabase...');

            // Seed Products
            const { data: existingProducts } = await supabaseClient.from('products').select('id');
            if (!existingProducts || existingProducts.length === 0) {
                await supabaseClient.from('products').upsert([
                    { id: 'P001', name: 'Combo Gà Giòn Vui Vẻ', category: 'combo', description: '2 miếng gà giòn + 1 khoai tây chiên + 1 nước ngọt', price: 99000, image: 'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?auto=format&fit=crop&w=600&q=80', badge: 'Best Seller', featured: true },
                    { id: 'P002', name: 'Combo Burger Thần Tốc', category: 'combo', description: '1 Burger gà + 1 khoai tây chiên + 1 nước ngọt', price: 85000, image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80', badge: 'Ưu Đãi', featured: true },
                    { id: 'P003', name: 'Gà Rán Truyền Thống (1 Miếng)', category: 'ga-ran', description: 'Miếng gà giòn rụm với công thức 11 loại thảo mộc', price: 45000, image: 'https://images.unsplash.com/photo-1569058242253-92a9c755a0ec?auto=format&fit=crop&w=600&q=80', badge: null, featured: true },
                    { id: 'P004', name: 'Gà Giòn Cay (1 Miếng)', category: 'ga-ran', description: 'Gà rán giòn tan kết hợp vị ớt cay nồng đậm đà', price: 45000, image: 'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?auto=format&fit=crop&w=600&q=80', badge: null, featured: false },
                    { id: 'P005', name: 'Burger Gà Zinger', category: 'burger', description: 'Burger phi lê gà giòn kèm rau xà lách và sốt mayonnaise', price: 65000, image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80', badge: null, featured: true }
                ]);
            }

            // Seed Coupons
            const { data: existingCoupons } = await supabaseClient.from('coupons').select('code');
            if (!existingCoupons || existingCoupons.length === 0) {
                await supabaseClient.from('coupons').upsert([
                    { code: 'GIAM10', type: 'percent', value: 10, description: 'Giảm ngay 10% tổng đơn hàng', active: true },
                    { code: 'FREESHIP', type: 'fixed', value: 25000, description: 'Miễn phí giao hàng (Tối đa 25.000đ)', active: true },
                    { code: 'BANMOI', type: 'percent', value: 20, description: 'Ưu đãi bạn mới giảm 20%', active: true }
                ]);
            }

            // Seed Users vào bảng app_users
            try {
                const { data: existingAppUsers } = await supabaseClient.from('app_users').select('id');
                if (!existingAppUsers || existingAppUsers.length === 0) {
                    await supabaseClient.from('app_users').upsert([
                        { email: 'admin@demo.com', password: 'password123', role: 'admin' },
                        { email: 'staff1@demo.com', password: 'password123', role: 'staff' },
                        { email: 'staff2@demo.com', password: 'password123', role: 'staff' },
                        { email: 'user1@demo.com', password: 'password123', role: 'customer' },
                        { email: 'user2@demo.com', password: 'password123', role: 'customer' }
                    ]);
                }
            } catch (userErr) {
                console.warn('Lỗi seed app_users, thử fallback bảng users:', userErr);
            }

            return { success: true, message: 'Đã nạp dữ liệu mẫu lên Supabase thành công!' };
        } catch (err) {
            console.error('❌ Lỗi khi nạp dữ liệu mẫu lên Supabase:', err);
            return { success: false, message: err.message };
        }
    }
};

// Đính kèm vào window
if (typeof window !== 'undefined') {
    window.SupabaseService = SupabaseService;
}
