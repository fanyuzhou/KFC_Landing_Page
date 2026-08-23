/**
 * KFC Fried Chicken Landing Page - Admin Controller JS
 * Developer: Antigravity / Vibe Coding
 * Features: Auth Check, Tab navigation, RESTful APIs for Products, Orders, Coupons and Roles
 */

// 1. Kiểm tra quyền truy cập đầu tiên
const user = JSON.parse(localStorage.getItem('kfc_user')) || null;
if (!user || !(user.role === 'admin' || user.role === 'staff')) {
    alert('Cảnh báo bảo mật: Bạn không có quyền truy cập trang quản trị này!');
    window.location.href = 'index.html';
}

let allProducts = [];
let allOrders = [];
let allCoupons = [];
let allUsers = [];

document.addEventListener('DOMContentLoaded', () => {
    // 2. Cấu hình thông tin người dùng và phân quyền hiển thị
    setupAdminInfo();

    // 3. Khởi tạo điều hướng Tabs
    setupTabs();

    // 4. Mặc định tải danh sách sản phẩm ở Tab đầu tiên
    loadProducts();

    // 5. Cấu hình các bộ sự kiện CRUD cho Sản phẩm, Coupon và Đăng xuất
    setupAdminEvents();
});

/**
 * Hiển thị email người đăng nhập và bật/tắt các tab theo phân quyền
 */
function setupAdminInfo() {
    const emailDisplay = document.getElementById('admin-user-email');
    const tabCouponsBtn = document.getElementById('nav-tab-coupons');
    const tabUsersBtn = document.getElementById('nav-tab-users');
    const btnLogout = document.getElementById('btn-admin-logout');

    if (emailDisplay) {
        const roleLabel = user.role === 'admin' ? 'Quản trị viên' : 'Nhân viên';
        emailDisplay.textContent = `${user.email} (${roleLabel})`;
    }

    // Phân quyền hiển thị Tab: Chỉ Admin mới nhìn thấy Tab Coupon và Thành viên
    if (user.role === 'admin') {
        if (tabCouponsBtn) tabCouponsBtn.style.display = 'block';
        if (tabUsersBtn) tabUsersBtn.style.display = 'block';
    }

    if (btnLogout) {
        btnLogout.addEventListener('click', () => {
            localStorage.removeItem('kfc_user');
            window.location.href = 'index.html';
        });
    }
}

/**
 * Thiết lập điều hướng Tabbed Interface
 */
function setupTabs() {
    const tabButtons = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetTabId = btn.getAttribute('data-tab');

            // Xóa active cũ
            tabButtons.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));

            // Thêm active mới
            btn.classList.add('active');
            const targetContent = document.getElementById(targetTabId);
            if (targetContent) targetContent.classList.add('active');

            // Gọi hàm tải dữ liệu tương ứng với từng Tab
            if (targetTabId === 'tab-products') {
                loadProducts();
            } else if (targetTabId === 'tab-orders') {
                loadOrders();
            } else if (targetTabId === 'tab-coupons') {
                loadCoupons();
            } else if (targetTabId === 'tab-users') {
                loadUsers();
            }
        });
    });
}

/**
 * Định dạng tiền tệ VND (ví dụ: 99000 -> 99.000đ)
 */
function formatPrice(price) {
    return new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency: 'VND'
    }).format(price);
}

/**
 * Hiển thị Toast thông báo trạng thái
 */
function showToast(message, isError = false) {
    const existing = document.querySelector('.toast-container');
    if (existing) {
        existing.remove();
    }

    const toast = document.createElement('div');
    toast.className = 'toast-container';
    if (isError) {
        toast.classList.add('error');
    }
    
    const icon = isError ? '❌' : '🔔';

    toast.innerHTML = `
        <div class="toast-content">
            <span class="toast-icon">${icon}</span>
            <span class="toast-text">${message}</span>
        </div>
    `;

    document.body.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('show');
    }, 10);

    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 3000);
}

// ==========================================
// TAB 1: LOGIC SẢN PHẨM (CRUD SUPABASE & CSV)
// ==========================================
async function loadProducts() {
    const tableBody = document.getElementById('products-table-body');
    if (!tableBody) return;

    try {
        let products = null;

        // 1. Thử lấy từ Supabase Database
        if (window.SupabaseService && window.SupabaseService.isConfigured()) {
            try {
                const dbProducts = await window.SupabaseService.getProducts();
                if (dbProducts && dbProducts.length > 0) {
                    products = dbProducts;
                    console.log('✅ Admin: Đã tải thực đơn từ Supabase Database');
                }
            } catch (supaErr) {
                console.warn('Lỗi lấy thực đơn Supabase:', supaErr);
            }
        }

        // 2. Fallback qua API /api/products nếu cần
        if (!products) {
            const response = await fetch('/api/products');
            if (response.ok) {
                products = await response.json();
            }
        }

        if (products) {
            allProducts = products;
            renderProductsTable(allProducts);
        } else {
            tableBody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--danger-color); padding: 40px 0;">❌ Không thể kết nối cơ sở dữ liệu. Nhấn "⚡ Nạp dữ liệu Supabase" phía trên để khởi tạo.</td></tr>`;
        }
    } catch (error) {
        console.error('Không thể lấy danh sách sản phẩm:', error);
        tableBody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--danger-color); padding: 40px 0;">❌ Lỗi kết nối máy chủ API / Supabase.</td></tr>`;
    }
}

function renderProductsTable(products) {
    const tableBody = document.getElementById('products-table-body');
    if (!tableBody) return;

    if (products.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 40px 0;">Hiện chưa có sản phẩm nào. Hãy thêm món mới hoặc nhấn "⚡ Nạp dữ liệu Supabase".</td></tr>`;
        return;
    }

    tableBody.innerHTML = '';
    products.forEach(prod => {
        const tr = document.createElement('tr');
        
        const categoryMap = { 'combo': 'Combo', 'ga-ran': 'Gà Rán', 'burger': 'Burger', 'side': 'Món Phụ' };
        const categoryText = categoryMap[prod.category] || prod.category;

        const badgeHTML = prod.badge 
            ? `<span class="badge-tag badge-tag-custom">${prod.badge}</span>` 
            : '<span style="color: #dadce0;">-</span>';

        const featuredHTML = prod.featured 
            ? '<span class="badge-tag badge-tag-featured">⭐ Nổi bật</span>' 
            : '<span style="color: #dadce0;">Không</span>';

        tr.innerHTML = `
            <td><strong>${prod.id}</strong></td>
            <td>
                <img src="${prod.image}" alt="${prod.name}" class="cell-img" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=80&h=80&q=80';">
            </td>
            <td><strong>${prod.name}</strong><br><small style="color: var(--text-muted); display:block; max-width: 230px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${prod.description}">${prod.description}</small></td>
            <td><span class="badge-tag badge-tag-category">${categoryText}</span></td>
            <td><span class="cell-price">${formatPrice(prod.price)}</span></td>
            <td>${badgeHTML}</td>
            <td>${featuredHTML}</td>
            <td>
                <div class="action-buttons">
                    <button class="btn btn-secondary btn-sm btn-icon-only btn-edit" data-id="${prod.id}">✏️</button>
                    <button class="btn btn-secondary btn-sm btn-icon-only btn-delete" data-id="${prod.id}" data-name="${prod.name}">🗑️</button>
                </div>
            </td>
        `;
        tableBody.appendChild(tr);
    });
}

// ==========================================
// TAB 2: LOGIC ĐƠN HÀNG (SUPABASE & SQLITE VIEW & UPDATE STATUS)
// ==========================================
async function loadOrders() {
    const tableBody = document.getElementById('orders-table-body');
    if (!tableBody) return;

    try {
        let orders = null;

        // 1. Thử lấy đơn hàng từ Supabase Database
        if (window.SupabaseService && window.SupabaseService.isConfigured()) {
            try {
                const dbOrders = await window.SupabaseService.getOrders();
                if (dbOrders) {
                    orders = dbOrders;
                    console.log('✅ Admin: Đã tải', dbOrders.length, 'đơn hàng từ Supabase Database');
                }
            } catch (supaErr) {
                console.warn('Lỗi lấy đơn hàng Supabase:', supaErr);
            }
        }

        // 2. Fallback qua API /api/orders
        if (!orders) {
            const response = await fetch('/api/orders', {
                headers: { 'X-User-Email': user.email }
            });
            if (response.ok) {
                orders = await response.json();
            }
        }

        if (orders) {
            allOrders = orders;
            renderOrdersTable(allOrders);
        } else {
            tableBody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--danger-color); padding: 40px 0;">❌ Không có quyền xem đơn hàng hoặc lỗi kết nối.</td></tr>`;
        }
    } catch (error) {
        console.error('Không thể lấy danh sách đơn hàng:', error);
        tableBody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--danger-color); padding: 40px 0;">❌ Lỗi kết nối danh sách đơn hàng.</td></tr>`;
    }
}

function renderOrdersTable(orders) {
    const tableBody = document.getElementById('orders-table-body');
    if (!tableBody) return;

    if (orders.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 40px 0; color: var(--text-muted);">Hiện chưa có đơn hàng nào được đặt.</td></tr>`;
        return;
    }

    tableBody.innerHTML = '';
    orders.forEach(order => {
        const tr = document.createElement('tr');
        
        // Tạo danh sách món ăn đặt
        let itemsHTML = '<ul class="order-items-list">';
        order.items.forEach(item => {
            itemsHTML += `<li>${item.name} <strong>x${item.qty}</strong></li>`;
        });
        itemsHTML += '</ul>';

        // Phí vận chuyển và giảm giá
        const shipText = order.shipping_fee > 0 ? `+${formatPrice(order.shipping_fee)}` : 'Miễn phí';
        const discountText = order.discount > 0 ? `-${formatPrice(order.discount)}` : '0đ';

        // Xác định class màu sắc của select box theo trạng thái
        let statusClass = 'pending';
        if (order.status === 'Đang gửi') statusClass = 'shipping';
        else if (order.status === 'Đã gửi thành công') statusClass = 'delivered';
        else if (order.status === 'Đã bị hủy (tai nạn, hư hỏng)') statusClass = 'cancelled';

        // Render select box trạng thái đơn hàng
        const selectHTML = `
            <select class="status-select ${statusClass}" data-id="${order.id}">
                <option value="Chưa gửi" ${order.status === 'Chưa gửi' ? 'selected' : ''}>Chưa gửi</option>
                <option value="Đang gửi" ${order.status === 'Đang gửi' ? 'selected' : ''}>Đang gửi</option>
                <option value="Đã gửi thành công" ${order.status === 'Đã gửi thành công' ? 'selected' : ''}>Đã gửi thành công</option>
                <option value="Đã bị hủy (tai nạn, hư hỏng)" ${order.status === 'Đã bị hủy (tai nạn, hư hỏng)' ? 'selected' : ''}>Đã bị hủy (tai nạn, hư hỏng)</option>
            </select>
        `;

        // Định dạng thời gian đặt hàng
        const orderDate = new Date(order.created_at + 'Z').toLocaleString('vi-VN', {timeZone: 'Asia/Ho_Chi_Minh'});

        // Email khách hàng (nếu có đăng nhập)
        const emailHTML = order.user_email 
            ? `<br><small style="color:var(--info-color); font-weight:700;">Account: ${order.user_email}</small>` 
            : '<br><small style="color:var(--text-muted);">Khách vãng lai</small>';

        tr.innerHTML = `
            <td><strong>#${order.id}</strong></td>
            <td><strong>${order.fullname}</strong>${emailHTML}</td>
            <td>${order.phone}</td>
            <td><small style="display:block; max-width: 150px; overflow-wrap: break-word;">${order.address}</small></td>
            <td>${itemsHTML}</td>
            <td>
                <span class="cell-price">${formatPrice(order.total_price)}</span><br>
                <small style="font-size: 0.75rem; color: var(--text-muted);">Ship: ${shipText} | Giảm: ${discountText}</small>
            </td>
            <td><small>${orderDate}</small></td>
            <td style="text-align: center;">${selectHTML}</td>
        `;
        tableBody.appendChild(tr);
    });

    // Bắt sự kiện thay đổi trạng thái đơn hàng
    const statusSelects = tableBody.querySelectorAll('.status-select');
    statusSelects.forEach(select => {
        select.addEventListener('change', async () => {
            const orderId = select.getAttribute('data-id');
            const newStatus = select.value;
            await handleUpdateOrderStatus(orderId, newStatus, select);
        });
    });
}

async function handleUpdateOrderStatus(orderId, status, selectElement) {
    try {
        let updated = false;

        // 1. Thử cập nhật trạng thái trên Supabase Database
        if (window.SupabaseService && window.SupabaseService.isConfigured()) {
            try {
                await window.SupabaseService.updateOrderStatus(orderId, status);
                updated = true;
                console.log(`✅ Supabase: Đã cập nhật đơn hàng #${orderId} sang "${status}"`);
            } catch (supaErr) {
                console.warn('Lỗi cập nhật đơn trên Supabase:', supaErr);
            }
        }

        // 2. Đồng bộ qua API /api/orders/status nếu có
        try {
            const response = await fetch('/api/orders/status', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'X-User-Email': user.email
                },
                body: JSON.stringify({ order_id: parseInt(orderId, 10), status })
            });
            if (response.ok) updated = true;
        } catch (apiErr) {
            // bỏ qua lỗi nếu chạy static
        }

        if (updated) {
            showToast(`🎉 Cập nhật đơn hàng #${orderId} sang trạng thái "${status}" thành công!`);
            
            // Cập nhật lại màu sắc Class của select box tại chỗ
            selectElement.className = 'status-select'; // Reset
            let statusClass = 'pending';
            if (status === 'Đang gửi') statusClass = 'shipping';
            else if (status === 'Đã gửi thành công') statusClass = 'delivered';
            else if (status === 'Đã bị hủy (tai nạn, hư hỏng)') statusClass = 'cancelled';
            selectElement.classList.add(statusClass);
        } else {
            throw new Error('Không thể cập nhật trạng thái đơn hàng.');
        }
    } catch (e) {
        console.error(e);
        showToast(`❌ Lỗi: ${e.message || 'Không thể đổi trạng thái.'}`, true);
        loadOrders(); // Re-render để trả lại trạng thái cũ
    }
}

// ==========================================
// TAB 3: LOGIC MÃ GIẢM GIÁ (CHỈ ADMIN)
// ==========================================
async function loadCoupons() {
    if (user.role !== 'admin') return;
    const tableBody = document.getElementById('coupons-table-body');
    if (!tableBody) return;

    try {
        let coupons = null;

        // 1. Thử lấy từ Supabase
        if (window.SupabaseService && window.SupabaseService.isConfigured()) {
            try {
                coupons = await window.SupabaseService.getCoupons();
            } catch (supaErr) {
                console.warn('Lỗi lấy coupons Supabase:', supaErr);
            }
        }

        // 2. Fallback qua API /api/coupons
        if (!coupons) {
            const response = await fetch('/api/coupons', {
                headers: { 'X-User-Email': user.email }
            });
            if (response.ok) {
                coupons = await response.json();
            }
        }

        if (coupons) {
            allCoupons = coupons;
            renderCouponsTable(allCoupons);
        } else {
            tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--danger-color); padding: 40px 0;">❌ Không có quyền xem mã giảm giá hoặc lỗi CSDL.</td></tr>`;
        }
    } catch (error) {
        console.error('Không thể lấy danh sách coupons:', error);
        tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--danger-color); padding: 40px 0;">❌ Không có quyền xem mã giảm giá.</td></tr>`;
    }
}

function renderCouponsTable(coupons) {
    const tableBody = document.getElementById('coupons-table-body');
    if (!tableBody) return;

    if (coupons.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; padding: 40px 0; color: var(--text-muted);">Chưa có mã giảm giá nào.</td></tr>`;
        return;
    }

    tableBody.innerHTML = '';
    coupons.forEach(coup => {
        const tr = document.createElement('tr');
        
        const activeHTML = coup.active 
            ? '<span class="badge-tag badge-tag-category">Hoạt động</span>' 
            : '<span class="badge-tag badge-tag-custom">Tạm khóa</span>';

        const typeLabel = coup.type === 'percent' ? `Phần trăm (${coup.value}%)` : `Cố định (${formatPrice(coup.value)})`;

        tr.innerHTML = `
            <td><strong>${coup.code}</strong></td>
            <td>${typeLabel}</td>
            <td><span class="cell-price">${coup.type === 'percent' ? coup.value + '%' : formatPrice(coup.value)}</span></td>
            <td>${coup.description || '-'}</td>
            <td>${activeHTML}</td>
            <td>
                <div class="action-buttons">
                    <button class="btn btn-secondary btn-sm btn-icon-only btn-edit-coupon" data-code="${coup.code}">✏️</button>
                    <button class="btn btn-secondary btn-sm btn-icon-only btn-delete-coupon" data-code="${coup.code}">🗑️</button>
                </div>
            </td>
        `;
        tableBody.appendChild(tr);
    });
}

// ==========================================
// TAB 4: LOGIC THÀNH VIÊN & PHÂN QUYỀN (CHỈ ADMIN)
// ==========================================
async function loadUsers() {
    if (user.role !== 'admin') return;
    const tableBody = document.getElementById('users-table-body');
    if (!tableBody) return;

    try {
        let users = null;

        // 1. Thử lấy từ Supabase
        if (window.SupabaseService && window.SupabaseService.isConfigured()) {
            try {
                users = await window.SupabaseService.getUsers();
            } catch (supaErr) {
                console.warn('Lỗi lấy users Supabase:', supaErr);
            }
        }

        // 2. Fallback qua API /api/users
        if (!users) {
            const response = await fetch('/api/users', {
                headers: { 'X-User-Email': user.email }
            });
            if (response.ok) {
                users = await response.json();
            }
        }

        if (users) {
            allUsers = users;
            renderUsersTable(allUsers);
        } else {
            tableBody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--danger-color); padding: 40px 0;">❌ Không có quyền xem phân quyền hoặc lỗi CSDL.</td></tr>`;
        }
    } catch (error) {
        console.error('Lỗi lấy danh sách thành viên:', error);
        tableBody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--danger-color); padding: 40px 0;">❌ Không có quyền xem phân quyền.</td></tr>`;
    }
}

function renderUsersTable(users) {
    const tableBody = document.getElementById('users-table-body');
    if (!tableBody) return;

    tableBody.innerHTML = '';
    users.forEach(u => {
        const tr = document.createElement('tr');
        
        // Vô hiệu hóa phân quyền cho admin mặc định admin@demo.com
        const isDisabled = u.email === 'admin@demo.com' ? 'disabled' : '';

        const selectHTML = `
            <select class="status-select role-select" data-id="${u.id}" data-email="${u.email}" ${isDisabled} style="font-weight: 700;">
                <option value="customer" ${u.role === 'customer' || u.role === 'user' ? 'selected' : ''}>Customer (Khách hàng)</option>
                <option value="staff" ${u.role === 'staff' ? 'selected' : ''}>Staff (Nhân viên)</option>
                <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin (Quản trị)</option>
            </select>
        `;

        const userCreated = new Date(u.created_at + (u.created_at && !u.created_at.includes('Z') ? 'Z' : '')).toLocaleString('vi-VN', {timeZone: 'Asia/Ho_Chi_Minh'});

        tr.innerHTML = `
            <td>${u.id}</td>
            <td><strong>${u.email}</strong> ${u.email === 'admin@demo.com' ? '👑' : ''}</td>
            <td><small>${userCreated}</small></td>
            <td>${selectHTML}</td>
        `;
        tableBody.appendChild(tr);
    });

    // Đăng ký sự kiện thay đổi quyền
    const roleSelects = tableBody.querySelectorAll('.role-select');
    roleSelects.forEach(select => {
        select.addEventListener('change', async () => {
            const targetId = select.getAttribute('data-id');
            const targetEmail = select.getAttribute('data-email');
            const newRole = select.value;
            await handleUpdateUserRole(targetId, targetEmail, newRole);
        });
    });
}

async function handleUpdateUserRole(targetId, targetEmail, newRole) {
    try {
        let updated = false;

        // 1. Thử cập nhật trên Supabase
        if (window.SupabaseService && window.SupabaseService.isConfigured() && targetId) {
            try {
                await window.SupabaseService.updateUserRole(targetId, newRole);
                updated = true;
                console.log(`✅ Supabase: Đã cập nhật quyền user ${targetEmail} thành "${newRole}"`);
            } catch (supaErr) {
                console.warn('Lỗi đổi quyền trên Supabase:', supaErr);
            }
        }

        // 2. Đồng bộ qua API nội bộ nếu có
        try {
            const response = await fetch('/api/users/role', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'X-User-Email': user.email
                },
                body: JSON.stringify({ target_email: targetEmail, new_role: newRole })
            });
            if (response.ok) updated = true;
        } catch (apiErr) {
            // bỏ qua
        }

        if (updated) {
            showToast(`🎉 Đã phân quyền người dùng "${targetEmail}" thành vai trò "${newRole}" thành công!`);
        } else {
            throw new Error('Lỗi cập nhật quyền.');
        }
    } catch (e) {
        showToast(`❌ Lỗi phân quyền: ${e.message}`, true);
        loadUsers();
    }
}

// ==========================================
// CÁC SỰ KIỆN NÚT BẤM VÀ MODALS (CRUD)
// ==========================================
function setupAdminEvents() {
    const btnAddProd = document.getElementById('btn-add-product');
    const btnCloseProd = document.getElementById('btn-close-modal');
    const btnCancelProd = document.getElementById('btn-cancel-modal');
    const btnPreviewImg = document.getElementById('btn-preview-img');
    const productForm = document.getElementById('product-form');
    const inputImage = document.getElementById('prod-image');
    const btnSeedSupa = document.getElementById('btn-seed-supabase');

    // Nút nạp dữ liệu mẫu lên Supabase
    if (btnSeedSupa) {
        btnSeedSupa.addEventListener('click', async () => {
            if (!confirm('Bạn có muốn nạp dữ liệu mẫu (Thực đơn, Coupon, Users) lên Supabase không?')) return;
            btnSeedSupa.disabled = true;
            btnSeedSupa.textContent = '⏳ Đang nạp...';
            try {
                if (window.SupabaseService && window.SupabaseService.isConfigured()) {
                    const res = await window.SupabaseService.seedInitialData();
                    if (res.success) {
                        showToast(`🎉 ${res.message}`);
                        loadProducts();
                    } else {
                        showToast(`❌ ${res.message}`, true);
                    }
                } else {
                    showToast('❌ Supabase Client chưa sẵn sàng.', true);
                }
            } catch (err) {
                showToast(`❌ Lỗi: ${err.message}`, true);
            } finally {
                btnSeedSupa.disabled = false;
                btnSeedSupa.textContent = '⚡ Nạp dữ liệu Supabase';
            }
        });
    }

    // Sự kiện Sản phẩm Modals
    if (btnAddProd) btnAddProd.addEventListener('click', () => openProductModal('add'));
    if (btnCloseProd) btnCloseProd.addEventListener('click', closeProductModal);
    if (btnCancelProd) btnCancelProd.addEventListener('click', closeProductModal);
    
    if (btnPreviewImg && inputImage) {
        btnPreviewImg.addEventListener('click', () => updateImagePreview(inputImage.value));
    }
    if (inputImage) {
        inputImage.addEventListener('change', () => updateImagePreview(inputImage.value));
    }
    if (productForm) productForm.addEventListener('submit', handleProductFormSubmit);

    // Ủy quyền xóa/sửa Sản phẩm trong bảng
    const productsTable = document.getElementById('products-table-body');
    if (productsTable) {
        productsTable.addEventListener('click', (e) => {
            const btnEdit = e.target.closest('.btn-edit');
            if (btnEdit) {
                const id = btnEdit.getAttribute('data-id');
                const product = allProducts.find(p => p.id === id);
                if (product) openProductModal('edit', product);
            }

            const btnDelete = e.target.closest('.btn-delete');
            if (btnDelete) {
                const id = btnDelete.getAttribute('data-id');
                const name = btnDelete.getAttribute('data-name');
                handleDeleteProduct(id, name);
            }
        });
    }

    // Sự kiện Coupon Modals (Chỉ cho Admin)
    if (user.role === 'admin') {
        const btnAddCoup = document.getElementById('btn-add-coupon');
        const btnCloseCoup = document.getElementById('btn-close-coupon-modal');
        const btnCancelCoup = document.getElementById('btn-cancel-coupon-modal');
        const couponForm = document.getElementById('coupon-form');

        if (btnAddCoup) btnAddCoup.addEventListener('click', () => openCouponModal('add'));
        if (btnCloseCoup) btnCloseCoup.addEventListener('click', closeCouponModal);
        if (btnCancelCoup) btnCancelCoup.addEventListener('click', closeCouponModal);
        if (couponForm) couponForm.addEventListener('submit', handleCouponFormSubmit);

        // Ủy quyền xóa/sửa Coupon trong bảng
        const couponsTable = document.getElementById('coupons-table-body');
        if (couponsTable) {
            couponsTable.addEventListener('click', (e) => {
                const btnEditCoup = e.target.closest('.btn-edit-coupon');
                if (btnEditCoup) {
                    const code = btnEditCoup.getAttribute('data-code');
                    const coupon = allCoupons.find(c => c.code === code);
                    if (coupon) openCouponModal('edit', coupon);
                }

                const btnDeleteCoup = e.target.closest('.btn-delete-coupon');
                if (btnDeleteCoup) {
                    const code = btnDeleteCoup.getAttribute('data-code');
                    handleDeleteCoupon(code);
                }
            });
        }
    }
}

// --- LOGIC MODAL SẢN PHẨM ---
function openProductModal(mode, product = null) {
    const modal = document.getElementById('product-modal-overlay');
    const title = document.getElementById('modal-title');
    const form = document.getElementById('product-form');
    if (!modal || !form) return;

    form.reset();
    updateImagePreview('');

    if (mode === 'add') {
        title.textContent = 'Thêm sản phẩm mới';
        document.getElementById('prod-id').value = '';
    } else if (mode === 'edit' && product) {
        title.textContent = `Chỉnh sửa sản phẩm - ${product.id}`;
        document.getElementById('prod-id').value = product.id;
        document.getElementById('prod-name').value = product.name;
        document.getElementById('prod-category').value = product.category;
        document.getElementById('prod-price').value = product.price;
        document.getElementById('prod-image').value = product.image;
        document.getElementById('prod-badge').value = product.badge || '';
        document.getElementById('prod-featured').checked = product.featured;
        document.getElementById('prod-desc').value = product.description;
        updateImagePreview(product.image);
    }
    modal.classList.add('active');
}

function closeProductModal() {
    const modal = document.getElementById('product-modal-overlay');
    if (modal) modal.classList.remove('active');
}

function updateImagePreview(url) {
    const preview = document.getElementById('img-preview');
    if (!preview) return;
    preview.src = url.trim() !== '' ? url.trim() : 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=150&h=150&q=80';
}

async function handleProductFormSubmit(e) {
    e.preventDefault();
    const submitBtn = document.getElementById('btn-submit-form');
    const originalText = submitBtn.textContent;

    let id = document.getElementById('prod-id').value.trim();
    if (!id) {
        // Tự sinh ID sản phẩm nếu thêm mới (ví dụ P006, P007...)
        const maxNum = allProducts.reduce((max, p) => {
            const num = parseInt(p.id.replace(/\D/g, ''), 10);
            return !isNaN(num) && num > max ? num : max;
        }, 0);
        id = 'P' + String(maxNum + 1).padStart(3, '0');
    }

    const payload = {
        id: id,
        name: document.getElementById('prod-name').value.trim(),
        category: document.getElementById('prod-category').value,
        price: parseInt(document.getElementById('prod-price').value, 10) || 0,
        image: document.getElementById('prod-image').value.trim(),
        badge: document.getElementById('prod-badge').value.trim() || null,
        featured: document.getElementById('prod-featured').checked,
        description: document.getElementById('prod-desc').value.trim()
    };

    const isEdit = document.getElementById('prod-id').value.trim() !== '';

    try {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Đang lưu dữ liệu...';

        let saved = false;

        // 1. Lưu vào Supabase Database
        if (window.SupabaseService && window.SupabaseService.isConfigured()) {
            try {
                if (isEdit) {
                    await window.SupabaseService.updateProduct(id, payload);
                } else {
                    await window.SupabaseService.createProduct(payload);
                }
                saved = true;
                console.log('✅ Supabase: Đã lưu món ăn thành công');
            } catch (supaErr) {
                console.warn('Lỗi lưu món ăn lên Supabase:', supaErr);
            }
        }

        // 2. Đồng bộ file CSV qua API backend nếu server đang chạy
        try {
            const response = await fetch('/api/products', {
                method: isEdit ? 'PUT' : 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-User-Email': user.email
                },
                body: JSON.stringify(payload)
            });
            if (response.ok) saved = true;
        } catch (apiErr) {
            // bỏ qua nếu chạy static
        }

        if (saved) {
            showToast(isEdit ? `🎉 Đã sửa thành công: ${payload.name}` : `🎉 Đã thêm mới thành công: ${payload.name}`);
            closeProductModal();
            loadProducts();
        } else {
            throw new Error('Không thể lưu sản phẩm vào cơ sở dữ liệu.');
        }
    } catch (err) {
        showToast(`❌ Lỗi: ${err.message}`, true);
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
    }
}

// Xử lý Xóa sản phẩm
async function handleDeleteProduct(id, name) {
    const isConfirm = confirm(`⚠️ Bạn có chắc chắn muốn xóa món [${name}] (${id})?`);
    if (!isConfirm) return;

    try {
        let deleted = false;

        // 1. Xóa khỏi Supabase Database
        if (window.SupabaseService && window.SupabaseService.isConfigured()) {
            try {
                await window.SupabaseService.deleteProduct(id);
                deleted = true;
                console.log(`✅ Supabase: Đã xóa món ${id}`);
            } catch (supaErr) {
                console.warn('Lỗi xóa trên Supabase:', supaErr);
            }
        }

        // 2. Đồng bộ xóa CSV qua API nếu có
        try {
            const response = await fetch(`/api/products?id=${id}`, {
                method: 'DELETE',
                headers: { 'X-User-Email': user.email }
            });
            if (response.ok) deleted = true;
        } catch (apiErr) {
            // bỏ qua
        }

        if (deleted) {
            showToast(`🗑️ Đã xóa sản phẩm: ${name}`);
            loadProducts();
        } else {
            throw new Error('Không thể xóa sản phẩm.');
        }
    } catch (e) {
        showToast(`❌ Lỗi: ${e.message}`, true);
    }
}

// --- LOGIC MODAL MÃ GIẢM GIÁ (COUPON) ---
function openCouponModal(mode, coupon = null) {
    const modal = document.getElementById('coupon-modal-overlay');
    const title = document.getElementById('coupon-modal-title');
    const form = document.getElementById('coupon-form');
    const activeContainer = document.getElementById('coup-active-container');
    const inputCode = document.getElementById('coup-code');
    
    if (!modal || !form) return;

    form.reset();

    if (mode === 'add') {
        title.textContent = 'Thêm mã giảm giá mới';
        inputCode.disabled = false;
        if (activeContainer) activeContainer.style.display = 'none';
    } else if (mode === 'edit' && coupon) {
        title.textContent = `Chỉnh sửa mã giảm giá - ${coupon.code}`;
        inputCode.value = coupon.code;
        inputCode.disabled = true; // Không cho sửa Code vì là Primary Key
        
        document.getElementById('coup-value').value = coupon.value;
        document.getElementById('coup-desc').value = coupon.description || '';
        document.getElementById('coup-active').checked = coupon.active;
        if (activeContainer) activeContainer.style.display = 'block';
    }
    modal.classList.add('active');
}

function closeCouponModal() {
    const modal = document.getElementById('coupon-modal-overlay');
    if (modal) modal.classList.remove('active');
}

async function handleCouponFormSubmit(e) {
    e.preventDefault();
    const submitBtn = document.getElementById('btn-submit-coupon-form');
    const originalText = submitBtn.textContent;

    const inputCode = document.getElementById('coup-code');
    const code = inputCode.value.trim().toUpperCase();
    const value = parseInt(document.getElementById('coup-value').value, 10) || 0;
    const description = document.getElementById('coup-desc').value.trim();
    const active = document.getElementById('coup-active').checked;

    const payload = {
        code,
        type: value <= 100 ? 'percent' : 'fixed',
        value,
        description,
        active
    };

    const isEdit = inputCode.disabled;

    try {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Đang lưu...';

        let saved = false;

        // 1. Lưu lên Supabase Database
        if (window.SupabaseService && window.SupabaseService.isConfigured()) {
            try {
                await window.SupabaseService.createCoupon(payload);
                saved = true;
                console.log('✅ Supabase: Đã lưu coupon thành công');
            } catch (supaErr) {
                console.warn('Lỗi lưu coupon Supabase:', supaErr);
            }
        }

        // 2. Đồng bộ API nội bộ nếu có
        try {
            const response = await fetch('/api/coupons', {
                method: isEdit ? 'PUT' : 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-User-Email': user.email
                },
                body: JSON.stringify(payload)
            });
            if (response.ok) saved = true;
        } catch (apiErr) {
            // bỏ qua
        }

        if (saved) {
            showToast(`🎉 Đã lưu mã giảm giá "${code}" thành công!`);
            closeCouponModal();
            loadCoupons();
        } else {
            throw new Error('Lỗi lưu coupon.');
        }
    } catch (err) {
        showToast(`❌ Lỗi: ${err.message}`, true);
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
    }
}

// Xử lý Xóa coupon
async function handleDeleteCoupon(code) {
    const isConfirm = confirm(`⚠️ Bạn có chắc chắn muốn xóa mã giảm giá [${code}] không?`);
    if (!isConfirm) return;

    try {
        let deleted = false;

        // 1. Xóa trên Supabase
        if (window.SupabaseService && window.SupabaseService.isConfigured()) {
            try {
                await window.SupabaseService.deleteCoupon(code);
                deleted = true;
            } catch (supaErr) {
                console.warn('Lỗi xóa coupon trên Supabase:', supaErr);
            }
        }

        // 2. Đồng bộ xóa qua API
        try {
            const response = await fetch(`/api/coupons?code=${code}`, {
                method: 'DELETE',
                headers: { 'X-User-Email': user.email }
            });
            if (response.ok) deleted = true;
        } catch (apiErr) {
            // bỏ qua
        }

        if (deleted) {
            showToast(`🗑️ Đã xóa mã giảm giá: ${code}`);
            loadCoupons();
        } else {
            throw new Error('Không thể xóa coupon.');
        }
    } catch (e) {
        showToast(`❌ Lỗi: ${e.message}`, true);
    }
}
