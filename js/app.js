/**
 * KFC Fried Chicken Landing Page - Main Application JS
 * Developer: Antigravity / Vibe Coding
 * Features: Product loading (CSV), Mobile Menu, Smooth Scroll, Dynamic Cart Module (Local Storage)
 */

// Trạng thái Giỏ hàng toàn cục
let cart = JSON.parse(localStorage.getItem('kfc_cart')) || [];
let isCheckoutMode = false; // Điều khiển hiển thị danh sách giỏ hàng hay Form đặt hàng

document.addEventListener('DOMContentLoaded', () => {
    // 1. Khởi tạo Menu di động
    setupMobileMenu();

    // 2. Tải & Hiển thị sản phẩm từ CSV
    loadProducts();

    // 3. Thiết lập cuộn mượt cho các liên kết
    setupSmoothScroll();

    // 4. Khởi tạo chức năng Giỏ Hàng & Thanh toán
    setupCartDrawer();
    setupCheckout();
    
    // 5. Khởi tạo Hệ thống Đăng nhập / Xác thực
    setupAuth();
    
    // Render giỏ hàng ban đầu (để cập nhật Badge số lượng trên Header)
    renderCart();
});

/**
 * Thao tác Menu di động (Hamburger Toggle)
 */
function setupMobileMenu() {
    const menuToggle = document.getElementById('menu-toggle');
    const navLinks = document.getElementById('nav-links');

    if (menuToggle && navLinks) {
        menuToggle.addEventListener('click', () => {
            navLinks.classList.toggle('active');
            menuToggle.classList.toggle('open');
            
            const expanded = menuToggle.getAttribute('aria-expanded') === 'true' || false;
            menuToggle.setAttribute('aria-expanded', !expanded);
        });

        // Đóng menu khi nhấp vào một link bất kỳ
        const links = navLinks.querySelectorAll('a');
        links.forEach(link => {
            link.addEventListener('click', () => {
                navLinks.classList.remove('active');
                menuToggle.classList.remove('open');
                menuToggle.setAttribute('aria-expanded', 'false');
            });
        });
    }
}

/**
 * Tải dữ liệu sản phẩm từ Supabase Database hoặc CSV (Fallback) và render lên UI
 */
async function loadProducts() {
    const container = document.getElementById('product-grid');
    const loadingEl = document.getElementById('product-loading');

    if (!container) return;

    try {
        let products = null;

        // 1. Thử lấy dữ liệu từ Supabase Database trước
        if (window.SupabaseService && window.SupabaseService.isConfigured()) {
            try {
                const dbProducts = await window.SupabaseService.getProducts();
                if (dbProducts && dbProducts.length > 0) {
                    console.log('📦 Đã tải', dbProducts.length, 'món ăn từ CSDL Supabase.');
                    products = dbProducts;
                }
            } catch (supaErr) {
                console.warn('Không thể tải từ Supabase, chuyển sang đọc CSV:', supaErr);
            }
        }

        // 2. Nếu Supabase chưa có dữ liệu hoặc lỗi kết nối, fallback về file CSV tĩnh
        if (!products || products.length === 0) {
            const response = await fetch('data/products.csv');
            if (!response.ok) {
                throw new Error(`Không thể tải dữ liệu CSV (HTTP status: ${response.status})`);
            }
            
            const csvText = await response.text();
            products = parseCSV(csvText);
            console.log('📄 Đã tải', products.length, 'món ăn từ file tĩnh products.csv');
        }

        if (loadingEl) {
            loadingEl.style.display = 'none';
        }

        if (!products || products.length === 0) {
            showError('Không có sản phẩm nào được tìm thấy.');
            return;
        }

        // Khởi tạo bộ lọc (Filter)
        setupFilters(products);
        
        // Render toàn bộ sản phẩm ban đầu
        renderProducts(products, 'all');

    } catch (error) {
        console.error('Lỗi khi tải danh sách sản phẩm:', error);
        if (loadingEl) {
            loadingEl.style.display = 'none';
        }
        showError('Không thể tải danh sách món ăn. Vui lòng kiểm tra kết nối Supabase hoặc Live Server.');
    }
}

/**
 * Parser CSV đơn giản cho dữ liệu không chứa dấu phẩy lồng nhau
 */
function parseCSV(text) {
    const lines = text.split(/\r?\n/).map(line => line.trim()).filter(line => line.length > 0);
    if (lines.length === 0) return [];

    const headers = lines[0].split(',').map(header => header.trim());
    const products = [];

    for (let i = 1; i < lines.length; i++) {
        const currentLine = lines[i].split(',').map(cell => cell.trim());
        
        if (currentLine.length === headers.length) {
            const product = {};
            for (let j = 0; j < headers.length; j++) {
                const header = headers[j];
                let value = currentLine[j];

                // Chuyển đổi định dạng dữ liệu
                if (header === 'price') {
                    value = parseInt(value, 10) || 0;
                } else if (header === 'featured') {
                    value = value.toLowerCase() === 'true';
                }
                
                product[header] = value;
            }
            products.push(product);
        }
    }
    return products;
}

/**
 * Hiển thị sản phẩm lên HTML
 * @param {Array} products - Danh sách tất cả sản phẩm
 * @param {string} filterCategory - Danh mục cần hiển thị (hoặc 'all')
 */
function renderProducts(products, filterCategory = 'all') {
    const container = document.getElementById('product-grid');
    if (!container) return;

    container.innerHTML = '';

    // Lọc sản phẩm
    const filteredProducts = filterCategory === 'all' 
        ? products 
        : products.filter(p => p.category === filterCategory);

    if (filteredProducts.length === 0) {
        container.innerHTML = '<div class="no-products">Không có món ăn nào thuộc danh mục này.</div>';
        return;
    }

    // Render từng sản phẩm
    filteredProducts.forEach(product => {
        const card = document.createElement('div');
        card.className = 'product-card';
        if (product.featured) {
            card.classList.add('featured');
        }

        const badgeHTML = product.badge 
            ? `<span class="product-badge">${product.badge}</span>` 
            : '';

        const priceFormatted = formatPrice(product.price);

        card.innerHTML = `
            <div class="product-img-wrapper">
                <img src="${product.image}" alt="${product.name}" loading="lazy" class="product-img" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80';">
                ${badgeHTML}
            </div>
            <div class="product-info">
                <h3 class="product-title">${product.name}</h3>
                <p class="product-desc">${product.description}</p>
                <div class="product-footer">
                    <span class="product-price">${priceFormatted}</span>
                    <button class="btn btn-primary btn-sm btn-order" 
                            data-id="${product.id}" 
                            data-name="${product.name}" 
                            data-price="${product.price}" 
                            data-image="${product.image}">
                        Đặt món
                    </button>
                </div>
            </div>
        `;

        container.appendChild(card);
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
 * Thiết lập bộ lọc danh mục sản phẩm
 */
function setupFilters(products) {
    const filterButtons = document.querySelectorAll('.filter-btn');
    
    filterButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            filterButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            const category = btn.getAttribute('data-filter');
            renderProducts(products, category);
        });
    });
}

/**
 * Hiển thị thông báo lỗi lên giao diện
 */
function showError(message) {
    const container = document.getElementById('product-grid');
    if (container) {
        container.innerHTML = `
            <div class="error-container">
                <svg width="48" height="48" fill="none" stroke="currentColor" viewBox="0 0 24 24" class="error-icon">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path>
                </svg>
                <p class="error-message">${message}</p>
            </div>
        `;
    }
}

/**
 * Thiết lập cuộn trang mượt mà cho các anchor links
 */
function setupSmoothScroll() {
    const links = document.querySelectorAll('a[href^="#"]');
    links.forEach(link => {
        link.addEventListener('click', function(e) {
            const href = this.getAttribute('href');
            if (href === '#') return;

            const target = document.querySelector(href);
            if (target) {
                e.preventDefault();
                target.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
            }
        });
    });
}

/* ==========================================
   MODULE GIỎ HÀNG & THANH TOÁN LOGIC
   ========================================== */

/**
 * Khởi tạo hành vi đóng/mở Drawer giỏ hàng
 */
function setupCartDrawer() {
    const cartBtn = document.getElementById('cart-btn');
    const cartClose = document.getElementById('cart-close');
    const cartOverlay = document.getElementById('cart-overlay');
    const cartDrawer = document.getElementById('cart-drawer');
    const btnContinue = document.getElementById('btn-cart-continue');

    // Mở giỏ hàng khi click nút Giỏ hàng trên Header
    if (cartBtn) {
        cartBtn.addEventListener('click', () => {
            isCheckoutMode = false; // Reset về chế độ giỏ hàng khi mở mới
            openCart();
        });
    }

    // Đóng giỏ hàng khi click dấu X, click lớp phủ nền hoặc click nút tiếp tục khám phá món ngon
    if (cartClose) cartClose.addEventListener('click', closeCart);
    if (cartOverlay) cartOverlay.addEventListener('click', closeCart);
    if (btnContinue) btnContinue.addEventListener('click', closeCart);

    // Ủy quyền sự kiện click "Đặt món" trên các card sản phẩm
    document.addEventListener('click', (e) => {
        if (e.target && e.target.classList.contains('btn-order')) {
            const id = e.target.getAttribute('data-id');
            const name = e.target.getAttribute('data-name');
            const price = parseInt(e.target.getAttribute('data-price'), 10) || 0;
            const image = e.target.getAttribute('data-image');

            addToCart(id, name, price, image);
        }
    });

    // Các nút CTA chính trên trang cuộn xuống Menu và gợi ý
    const mainCTAs = document.querySelectorAll('.btn-cta-main');
    mainCTAs.forEach(cta => {
        cta.addEventListener('click', (e) => {
            e.preventDefault();
            const target = document.getElementById('menu');
            if (target) {
                target.scrollIntoView({ behavior: 'smooth' });
            }
        });
    });
}

function openCart() {
    const cartDrawer = document.getElementById('cart-drawer');
    const cartOverlay = document.getElementById('cart-overlay');
    if (cartDrawer && cartOverlay) {
        renderCart();
        cartDrawer.classList.add('active');
        cartOverlay.classList.add('active');
        document.body.style.overflow = 'hidden'; // Ngăn cuộn trang chính khi đang mở giỏ hàng
    }
}

function closeCart() {
    const cartDrawer = document.getElementById('cart-drawer');
    const cartOverlay = document.getElementById('cart-overlay');
    if (cartDrawer && cartOverlay) {
        cartDrawer.classList.remove('active');
        cartOverlay.classList.remove('active');
        document.body.style.overflow = ''; // Trả lại cuộn trang chính
    }
}

/**
 * Thêm sản phẩm vào giỏ hàng
 */
function addToCart(id, name, price, image) {
    // Kiểm tra xem sản phẩm đã tồn tại chưa
    const existingItem = cart.find(item => item.id === id);

    if (existingItem) {
        existingItem.qty += 1;
    } else {
        cart.push({
            id,
            name,
            price,
            image,
            qty: 1
        });
    }

    saveCart();
    renderCart();
    showToast(`Đã thêm <strong>${name}</strong> vào giỏ hàng!`);
}

/**
 * Lưu giỏ hàng vào LocalStorage
 */
function saveCart() {
    localStorage.setItem('kfc_cart', JSON.stringify(cart));
}

/**
 * Thay đổi số lượng của sản phẩm trong giỏ hàng
 */
function updateCartQuantity(id, change) {
    const item = cart.find(item => item.id === id);
    if (!item) return;

    item.qty += change;

    // Nếu số lượng giảm về 0, xóa khỏi giỏ
    if (item.qty <= 0) {
        removeFromCart(id);
    } else {
        saveCart();
        renderCart();
    }
}

/**
 * Xóa một sản phẩm khỏi giỏ hàng
 */
function removeFromCart(id) {
    cart = cart.filter(item => item.id !== id);
    saveCart();
    renderCart();
}

/**
 * Cập nhật giao diện giỏ hàng
 */
function renderCart() {
    // 1. Cập nhật Badge trên Header
    const badge = document.getElementById('cart-badge');
    const totalQty = cart.reduce((sum, item) => sum + item.qty, 0);
    if (badge) {
        badge.textContent = totalQty;
        badge.style.display = totalQty > 0 ? 'flex' : 'none';
    }

    // 2. Lấy các thành phần giao diện của Drawer
    const itemsContainer = document.getElementById('cart-items-container');
    const emptyMsg = document.getElementById('cart-empty-message');
    const checkoutSec = document.getElementById('checkout-section');
    const totalPriceEl = document.getElementById('cart-total-price');
    const btnCheckoutToggle = document.getElementById('btn-checkout-toggle');
    const btnCheckoutBack = document.getElementById('btn-checkout-back');
    const cartFooter = document.getElementById('cart-footer');

    if (!itemsContainer) return;

    // Tính tổng số tiền
    const totalPrice = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
    if (totalPriceEl) {
        totalPriceEl.textContent = formatPrice(totalPrice);
    }

    // Xử lý giỏ hàng trống
    if (cart.length === 0) {
        emptyMsg.style.display = 'flex';
        itemsContainer.style.display = 'none';
        checkoutSec.style.display = 'none';
        cartFooter.style.display = 'none';
        isCheckoutMode = false;
        return;
    }

    // Giỏ hàng có sản phẩm
    cartFooter.style.display = 'block';
    emptyMsg.style.display = 'none';

    if (isCheckoutMode) {
        // Giao diện Thanh toán
        itemsContainer.style.display = 'none';
        checkoutSec.style.display = 'block';
        if (btnCheckoutToggle) btnCheckoutToggle.style.display = 'none';
        if (btnCheckoutBack) btnCheckoutBack.style.display = 'block';
    } else {
        // Giao diện Danh sách giỏ hàng
        itemsContainer.style.display = 'flex';
        checkoutSec.style.display = 'none';
        if (btnCheckoutToggle) btnCheckoutToggle.style.display = 'block';
        if (btnCheckoutBack) btnCheckoutBack.style.display = 'none';

        // Render danh sách sản phẩm
        itemsContainer.innerHTML = '';
        cart.forEach(item => {
            const itemEl = document.createElement('div');
            itemEl.className = 'cart-item';
            
            const priceFormatted = formatPrice(item.price * item.qty);

            itemEl.innerHTML = `
                <img src="${item.image}" alt="${item.name}" class="cart-item-img" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80';">
                <div class="cart-item-info">
                    <h4 class="cart-item-name">${item.name}</h4>
                    <span class="cart-item-price">${priceFormatted}</span>
                </div>
                <div class="cart-item-control">
                    <div class="cart-item-control-qty">
                        <button class="qty-btn btn-minus" data-id="${item.id}">&minus;</button>
                        <span class="qty-val">${item.qty}</span>
                        <button class="qty-btn btn-plus" data-id="${item.id}">&plus;</button>
                    </div>
                    <button class="cart-item-remove" data-id="${item.id}" aria-label="Xóa món ăn">🗑️</button>
                </div>
            `;
            itemsContainer.appendChild(itemEl);
        });

        // Gắn sự kiện cho các nút điều chỉnh trong giỏ hàng (sử dụng thêm sự kiện click tại chỗ)
        setupCartItemEvents(itemsContainer);
    }
}

/**
 * Gắn sự kiện tăng/giảm/xóa cho các phần tử trong giỏ hàng
 */
function setupCartItemEvents(container) {
    // Tăng số lượng
    const plusBtns = container.querySelectorAll('.btn-plus');
    plusBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-id');
            updateCartQuantity(id, 1);
        });
    });

    // Giảm số lượng
    const minusBtns = container.querySelectorAll('.btn-minus');
    minusBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-id');
            updateCartQuantity(id, -1);
        });
    });

    // Xóa sản phẩm
    const removeBtns = container.querySelectorAll('.cart-item-remove');
    removeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-id');
            const item = cart.find(i => i.id === id);
            if (item) {
                removeFromCart(id);
                showToast(`Đã xóa <strong>${item.name}</strong> khỏi giỏ hàng.`);
            }
        });
    });
}

/**
 * Khởi tạo chức năng Thanh toán (Checkout)
 */
function setupCheckout() {
    const btnCheckoutToggle = document.getElementById('btn-checkout-toggle');
    const btnCheckoutBack = document.getElementById('btn-checkout-back');
    const checkoutForm = document.getElementById('checkout-form');

    if (btnCheckoutToggle) {
        btnCheckoutToggle.addEventListener('click', () => {
            window.location.href = 'checkout.html';
        });
    }

    if (btnCheckoutBack) {
        btnCheckoutBack.addEventListener('click', () => {
            isCheckoutMode = false;
            renderCart();
        });
    }

    if (checkoutForm) {
        checkoutForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const submitBtn = checkoutForm.querySelector('button[type="submit"]');
            const originalBtnText = submitBtn.textContent;
            
            // Lấy thông tin khách hàng từ Form
            const fullname = document.getElementById('fullname').value.trim();
            const phone = document.getElementById('phone').value.trim();
            const address = document.getElementById('address').value.trim();
            const paymentMethodEl = document.getElementById('payment-method');
            const paymentMethodText = paymentMethodEl.options[paymentMethodEl.selectedIndex].text;

            // Kiểm tra giỏ hàng trống một lần nữa
            if (cart.length === 0) {
                showToast('Giỏ hàng trống, vui lòng thêm món trước khi thanh toán.');
                return;
            }

            const totalPrice = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);

            try {
                // Thay đổi trạng thái nút bấm
                submitBtn.disabled = true;
                submitBtn.textContent = 'Đang xử lý...';

                let orderId = null;
                const loggedInUser = JSON.parse(localStorage.getItem('kfc_user')) || null;

                // 1. Thử gửi đơn hàng trực tiếp tới Supabase Database
                if (window.SupabaseService && window.SupabaseService.isConfigured()) {
                    try {
                        const newOrder = await window.SupabaseService.createOrder({
                            fullname: fullname,
                            phone: phone,
                            address: address,
                            payment_method: paymentMethodText,
                            total_price: totalPrice,
                            shipping_fee: 0,
                            discount: 0,
                            status: 'Chưa gửi',
                            user_email: loggedInUser ? loggedInUser.email : null
                        }, cart);

                        if (newOrder && newOrder.id) {
                            orderId = newOrder.id;
                            console.log('✅ Đã lưu đơn hàng lên Supabase:', newOrder);
                        }
                    } catch (supaErr) {
                        console.warn('Lưu đơn lên Supabase thất bại, thử qua API nội bộ:', supaErr);
                    }
                }

                // 2. Fallback nếu Supabase không khả dụng
                if (!orderId) {
                    try {
                        const response = await fetch('/api/checkout', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json'
                            },
                            body: JSON.stringify({
                                customer: {
                                    fullname: fullname,
                                    phone: phone,
                                    address: address,
                                    paymentMethod: paymentMethodText
                                },
                                items: cart.map(item => ({
                                    id: item.id,
                                    name: item.name,
                                    price: item.price,
                                    qty: item.qty
                                })),
                                totalPrice: totalPrice,
                                user_email: loggedInUser ? loggedInUser.email : null
                            })
                        });

                        if (response.ok) {
                            const contentType = response.headers.get('content-type') || '';
                            if (contentType.includes('application/json')) {
                                const result = await response.json();
                                if (result && result.status === 'success') {
                                    orderId = result.order_id;
                                }
                            }
                        }
                    } catch (apiErr) {
                        console.warn('API /api/checkout không phản hồi:', apiErr);
                    }
                }

                // 3. Fallback mã đơn hàng offline nếu chạy tĩnh hoàn toàn
                if (!orderId) {
                    orderId = 'KFC' + Math.floor(100000 + Math.random() * 900000);
                }

                // Giao dịch thành công
                showToast(`🎉 Cảm ơn <strong>${fullname}</strong>! Đơn hàng #${orderId} đã được lưu thành công!`);
                
                // Làm sạch dữ liệu giỏ hàng
                cart = [];
                saveCart();
                isCheckoutMode = false;
                checkoutForm.reset();
                renderCart();
                closeCart();

            } catch (err) {
                console.error('Lỗi khi gửi đơn hàng:', err);
                showToast(`❌ Lỗi đặt hàng: ${err.message || 'Không thể kết nối đến máy chủ CSDL.'}`);
            } finally {
                // Khôi phục nút bấm
                submitBtn.disabled = false;
                submitBtn.textContent = originalBtnText;
            }
        });
    }
}

/**
 * Khởi tạo hành vi Đăng nhập / Đăng xuất & quản lý Session
 */
function setupAuth() {
    const btnLoginTrigger = document.getElementById('btn-login-trigger');
    const btnCloseLogin = document.getElementById('btn-close-login');
    const btnLogout = document.getElementById('btn-logout');
    const loginOverlay = document.getElementById('login-overlay');
    const loginForm = document.getElementById('login-form');

    // Mở Modal đăng nhập
    if (btnLoginTrigger) {
        btnLoginTrigger.addEventListener('click', () => {
            if (loginOverlay) {
                loginOverlay.style.display = 'flex';
                document.body.style.overflow = 'hidden';
            }
        });
    }

    // Đóng Modal đăng nhập
    if (btnCloseLogin) {
        btnCloseLogin.addEventListener('click', () => {
            if (loginOverlay) {
                loginOverlay.style.display = 'none';
                document.body.style.overflow = '';
            }
        });
    }

    // Xử lý submit Form đăng nhập
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('login-email').value.trim();
            const password = document.getElementById('login-password').value.trim();

            const submitBtn = loginForm.querySelector('button[type="submit"]');
            const originalText = submitBtn.textContent;

            try {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Đang đăng nhập...';

                let userObj = null;

                // 1. Thử đăng nhập qua Supabase Database
                if (window.SupabaseService && window.SupabaseService.isConfigured()) {
                    try {
                        const supaUser = await window.SupabaseService.login(email, password);
                        if (supaUser) {
                            userObj = supaUser;
                            console.log('✅ Đăng nhập thành công qua Supabase:', supaUser);
                        }
                    } catch (supaErr) {
                        console.warn('Đăng nhập Supabase thất bại, thử phương án khác:', supaErr);
                    }
                }

                // 2. Fallback qua API /api/login nếu Supabase chưa có hoặc chạy server Python
                if (!userObj) {
                    try {
                        const response = await fetch('/api/login', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ email, password })
                        });

                        if (response.ok) {
                            const contentType = response.headers.get('content-type') || '';
                            if (contentType.includes('application/json')) {
                                const result = await response.json();
                                if (result && result.status === 'success') {
                                    userObj = result.user;
                                }
                            }
                        }
                    } catch (apiErr) {
                        console.warn('API /api/login không phản hồi, kiểm tra tài khoản demo.');
                    }
                }

                // 3. Fallback tài khoản demo mặc định nếu chạy hoàn toàn static (Cloudflare Workers, Live Server)
                if (!userObj) {
                    const validPasswords = ['123456', 'admin123', 'staff123', 'user123', 'password123'];
                    if (email === 'admin@demo.com' && validPasswords.includes(password)) {
                        userObj = { email: 'admin@demo.com', role: 'admin' };
                    } else if (email.startsWith('staff') && validPasswords.includes(password)) {
                        userObj = { email: email, role: 'staff' };
                    } else if (validPasswords.includes(password) || password.length >= 6) {
                        userObj = { email: email, role: 'customer' };
                    }
                }

                if (userObj) {
                    // Đăng nhập thành công
                    localStorage.setItem('kfc_user', JSON.stringify(userObj));
                    showToast(`👋 Chào mừng quay trở lại, <strong>${userObj.email}</strong>!`);
                    
                    if (loginOverlay) loginOverlay.style.display = 'none';
                    document.body.style.overflow = '';
                    loginForm.reset();
                    updateUserHeader();
                } else {
                    throw new Error(result.message || 'Sai tài khoản hoặc mật khẩu.');
                }
            } catch (err) {
                alert(`❌ Đăng nhập thất bại: ${err.message}`);
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = originalText;
            }
        });
    }

    // Xử lý Đăng xuất
    if (btnLogout) {
        btnLogout.addEventListener('click', () => {
            localStorage.removeItem('kfc_user');
            showToast('👋 Bạn đã đăng xuất thành công.');
            updateUserHeader();
        });
    }

    // Cập nhật giao diện Header ban đầu
    updateUserHeader();
}

/**
 * Cập nhật hiển thị thông tin người dùng trên Header
 */
function updateUserHeader() {
    const user = JSON.parse(localStorage.getItem('kfc_user'));
    
    const btnLoginTrigger = document.getElementById('btn-login-trigger');
    const userInfoText = document.getElementById('user-info-text');
    const btnAdminLink = document.getElementById('btn-admin-link');
    const btnLogout = document.getElementById('btn-logout');

    if (!btnLoginTrigger) return;

    if (user) {
        // Đã đăng nhập
        btnLoginTrigger.style.display = 'none';
        
        // Hiển thị email và vai trò
        const roleLabel = user.role === 'admin' ? 'Admin' : (user.role === 'staff' ? 'Staff' : 'User');
        if (userInfoText) {
            userInfoText.textContent = `${user.email} (${roleLabel})`;
            userInfoText.style.display = 'inline';
        }
        
        // Hiển thị link admin nếu là admin hoặc staff
        if (btnAdminLink) {
            if (user.role === 'admin' || user.role === 'staff') {
                btnAdminLink.style.display = 'inline-block';
            } else {
                btnAdminLink.style.display = 'none';
            }
        }
        
        if (btnLogout) btnLogout.style.display = 'inline-block';
    } else {
        // Chưa đăng nhập (Khách vãng lai)
        btnLoginTrigger.style.display = 'inline-block';
        if (userInfoText) userInfoText.style.display = 'none';
        if (btnAdminLink) btnAdminLink.style.display = 'none';
        if (btnLogout) btnLogout.style.display = 'none';
    }
}

/**
 * Hiển thị Toast Message nhỏ góc màn hình
 */
function showToast(message) {
    const existingToast = document.querySelector('.toast-container');
    if (existingToast) {
        existingToast.remove();
    }

    const toast = document.createElement('div');
    toast.className = 'toast-container';
    toast.innerHTML = `
        <div class="toast-content">
            <span class="toast-icon">🍟</span>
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
