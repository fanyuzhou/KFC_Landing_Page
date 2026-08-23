/**
 * KFC Fried Chicken Landing Page - Checkout JS Controller
 * Developer: Antigravity / Vibe Coding
 * Features: LocalStorage integration, Coupon Calculation, Dynamic QR Code Generation, Order API Call with Role Check
 */

// Đọc dữ liệu giỏ hàng từ LocalStorage
let cart = JSON.parse(localStorage.getItem('kfc_cart')) || [];
const user = JSON.parse(localStorage.getItem('kfc_user')) || null; // Thông tin đăng nhập

const shippingFee = 15000;
let discountAmount = 0;
let appliedCoupon = '';
let subtotal = 0;
let total = 0;

document.addEventListener('DOMContentLoaded', () => {
    // 1. Kiểm tra giỏ hàng rỗng
    checkEmptyCart();

    // 2. Render danh sách sản phẩm tóm tắt
    renderSummaryItems();

    // 3. Tính toán hóa đơn ban đầu
    calculateBill();

    // 4. Thiết lập các bộ lắng nghe sự kiện
    setupCheckoutEvents();

    // 5. Kiểm tra quyền áp dụng mã giảm giá (Chỉ tài khoản đăng nhập mới dùng được)
    checkCouponPermission();
});

/**
 * Kiểm tra xem giỏ hàng có trống không. Nếu trống, cảnh báo và chuyển về trang chủ
 */
function checkEmptyCart() {
    if (cart.length === 0) {
        alert('Giỏ hàng của bạn đang trống! Vui lòng chọn món ăn trước khi thanh toán.');
        window.location.href = 'index.html';
    }
}

/**
 * Kiểm tra phân quyền để áp dụng mã giảm giá (Khách vãng lai bị khóa ô coupon)
 */
function checkCouponPermission() {
    const couponInput = document.getElementById('coupon-code');
    const btnCoupon = document.getElementById('btn-apply-coupon');
    const loginNote = document.getElementById('coupon-login-note');
    
    if (!couponInput) return;
    
    if (user) {
        // Đã đăng nhập -> cho phép áp mã
        couponInput.disabled = false;
        if (btnCoupon) btnCoupon.disabled = false;
        if (loginNote) loginNote.style.display = 'none';
    } else {
        // Khách vãng lai -> khóa tính năng áp mã
        couponInput.disabled = true;
        if (btnCoupon) btnCoupon.disabled = true;
        if (loginNote) loginNote.style.display = 'block';
    }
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
 * Hiển thị danh sách sản phẩm trong giỏ hàng lên cột tóm tắt hóa đơn
 */
function renderSummaryItems() {
    const container = document.getElementById('summary-items-list');
    if (!container) return;

    container.innerHTML = '';
    
    cart.forEach(item => {
        const itemEl = document.createElement('div');
        itemEl.className = 'summary-item';
        
        const itemTotal = formatPrice(item.price * item.qty);

        itemEl.innerHTML = `
            <img src="${item.image}" alt="${item.name}" class="summary-item-img" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=80&h=80&q=80';">
            <div class="summary-item-info">
                <h4 class="summary-item-name">${item.name}</h4>
                <span class="summary-item-qty">Số lượng: ${item.qty}</span>
            </div>
            <span class="summary-item-total">${itemTotal}</span>
        `;
        container.appendChild(itemEl);
    });
}

let appliedCouponObj = null;

/**
 * Tính toán số tiền trong hóa đơn
 */
function calculateBill() {
    subtotal = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);

    // Tính toán số tiền giảm giá
    if (appliedCouponObj) {
        if (appliedCouponObj.type === 'percent') {
            discountAmount = Math.round((subtotal * appliedCouponObj.value) / 100);
        } else if (appliedCouponObj.type === 'fixed') {
            discountAmount = appliedCouponObj.value;
        } else {
            discountAmount = appliedCouponObj.value || 0;
        }
    } else if (appliedCoupon === 'GIAM10') {
        discountAmount = Math.round((subtotal * 10) / 100);
    } else if (appliedCoupon === 'FREESHIP' || appliedCoupon === 'KFCFREE') {
        discountAmount = Math.min(shippingFee, 25000);
    } else if (appliedCoupon === 'BANMOI') {
        discountAmount = Math.round((subtotal * 20) / 100);
    } else if (appliedCoupon === 'GIAM50') {
        discountAmount = 50000;
    } else if (appliedCoupon === 'VIBE100') {
        discountAmount = 100000;
    } else {
        discountAmount = 0;
    }

    // Đảm bảo số tiền giảm giá không lớn hơn tiền hàng tạm tính
    discountAmount = Math.min(discountAmount, subtotal);

    // Tính tổng cộng
    total = subtotal + shippingFee - discountAmount;

    // Cập nhật giao diện tính tiền
    const subtotalEl = document.getElementById('bill-subtotal');
    const discountEl = document.getElementById('bill-discount');
    const discountRow = document.getElementById('bill-discount-row');
    const totalEl = document.getElementById('bill-total');

    if (subtotalEl) subtotalEl.textContent = formatPrice(subtotal);
    
    if (discountEl && discountRow) {
        if (discountAmount > 0) {
            discountEl.textContent = `-${formatPrice(discountAmount)}`;
            discountRow.style.display = 'flex';
        } else {
            discountRow.style.display = 'none';
        }
    }

    if (totalEl) totalEl.textContent = formatPrice(total);

    // Cập nhật số tiền trong QR Code nếu đang hiển thị
    const qrAmountEl = document.getElementById('qr-total-amount');
    if (qrAmountEl) {
        qrAmountEl.textContent = formatPrice(total);
    }
}

/**
 * Thiết lập các sự kiện tương tác
 */
function setupCheckoutEvents() {
    const paymentOptions = document.querySelectorAll('.payment-method-option');
    const btnCoupon = document.getElementById('btn-apply-coupon');
    const btnSubmit = document.getElementById('btn-submit-checkout');

    // 1. Lắng nghe thay đổi Phương thức thanh toán
    paymentOptions.forEach(option => {
        option.addEventListener('click', () => {
            paymentOptions.forEach(opt => opt.classList.remove('active'));
            option.classList.add('active');

            const radio = option.querySelector('input[type="radio"]');
            if (radio) {
                radio.checked = true;
                handlePaymentMethodChange(radio.value);
            }
        });
    });

    // 2. Lắng nghe sự kiện áp dụng mã coupon (Chỉ cho phép nếu đã đăng nhập)
    if (btnCoupon) {
        btnCoupon.addEventListener('click', () => {
            if (user) {
                handleApplyCoupon();
            } else {
                alert('Vui lòng đăng nhập tài khoản của bạn để áp dụng mã giảm giá!');
            }
        });
    }

    // 3. Lắng nghe sự kiện click Đặt hàng
    if (btnSubmit) {
        btnSubmit.addEventListener('click', handleSubmitCheckout);
    }
}

/**
 * Xử lý khi người dùng chọn phương thức thanh toán khác nhau để hiện mã QR
 */
function handlePaymentMethodChange(method) {
    const qrContainer = document.getElementById('qr-container');
    const qrTitle = document.getElementById('qr-title-text');
    const qrImage = document.getElementById('qr-code-img');
    const qrMemo = document.getElementById('qr-memo-text');
    const qrAmount = document.getElementById('qr-total-amount');

    if (!qrContainer) return;

    if (method === 'COD') {
        qrContainer.style.display = 'none';
    } else {
        qrContainer.style.display = 'block';
        qrAmount.textContent = formatPrice(total);
        
        const randomMemo = `VIBEKFC${Math.floor(100000 + Math.random() * 900000)}`;
        qrMemo.textContent = randomMemo;

        let qrData = '';
        if (method === 'Momo') {
            qrTitle.textContent = 'Thanh toán qua Ví MoMo';
            qrData = `2hand-phone:0987654321?amount=${total}&note=${randomMemo}`;
        } else {
            qrTitle.textContent = 'Chuyển khoản Ngân hàng';
            qrData = `https://img.vietqr.io/image/MB-123456789999-compact.png?amount=${total}&addInfo=${randomMemo}&accountName=NGUYEN%20VAN%20A`;
        }

        if (method === 'Chuyển khoản Ngân hàng') {
            qrImage.src = qrData;
        } else {
            const encodedData = encodeURIComponent(qrData);
            qrImage.src = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodedData}`;
        }
    }
}

/**
 * Xử lý áp dụng mã coupon giảm giá
 */
async function handleApplyCoupon() {
    const couponInput = document.getElementById('coupon-code');
    const msgEl = document.getElementById('coupon-message');
    
    if (!couponInput || !msgEl) return;

    const code = couponInput.value.trim().toUpperCase();
    msgEl.className = 'coupon-msg'; // Reset class
    msgEl.textContent = '';

    if (code === '') {
        msgEl.classList.add('error');
        msgEl.textContent = 'Vui lòng nhập mã giảm giá.';
        return;
    }

    try {
        let coupon = null;

        // 1. Thử kiểm tra coupon từ Supabase Database
        if (window.SupabaseService && window.SupabaseService.isConfigured()) {
            try {
                coupon = await window.SupabaseService.getCouponByCode(code);
                if (coupon) {
                    console.log('🏷️ Đã tìm thấy coupon từ Supabase:', coupon);
                }
            } catch (supaErr) {
                console.warn('Lỗi kết nối coupon Supabase:', supaErr);
            }
        }

        // 2. Fallback qua API /api/coupons
        if (!coupon) {
            try {
                const response = await fetch('/api/coupons');
                if (response.ok) {
                    const dbCoupons = await response.json();
                    coupon = dbCoupons.find(c => c.code === code);
                }
            } catch (apiErr) {
                console.warn('API /api/coupons không khả dụng.');
            }
        }
        
        if (coupon && coupon.active) {
            appliedCoupon = code;
            appliedCouponObj = coupon;
            msgEl.classList.add('success');
            msgEl.textContent = `Áp dụng mã ${code} thành công! ${coupon.description || ''}`;
        } else if (coupon && !coupon.active) {
            appliedCoupon = '';
            appliedCouponObj = null;
            msgEl.classList.add('error');
            msgEl.textContent = `Mã giảm giá ${code} hiện đang bị tạm khóa.`;
        } else {
            // Fallback các mã mẫu offline
            if (code === 'GIAM10') {
                appliedCoupon = code;
                appliedCouponObj = { code: 'GIAM10', type: 'percent', value: 10, description: 'Giảm 10%' };
                msgEl.classList.add('success');
                msgEl.textContent = `Áp dụng mã ${code} thành công (Giảm 10%)!`;
            } else if (code === 'FREESHIP' || code === 'KFCFREE') {
                appliedCoupon = code;
                appliedCouponObj = { code: code, type: 'fixed', value: 25000, description: 'Miễn phí ship' };
                msgEl.classList.add('success');
                msgEl.textContent = `Áp dụng mã ${code} thành công (FreeShip)!`;
            } else if (code === 'BANMOI') {
                appliedCoupon = code;
                appliedCouponObj = { code: 'BANMOI', type: 'percent', value: 20, description: 'Giảm 20%' };
                msgEl.classList.add('success');
                msgEl.textContent = `Áp dụng mã ${code} thành công (Giảm 20%)!`;
            } else if (code === 'GIAM50' || code === 'VIBE100') {
                appliedCoupon = code;
                appliedCouponObj = null;
                msgEl.classList.add('success');
                msgEl.textContent = `Áp dụng mã ${code} thành công!`;
            } else {
                appliedCoupon = '';
                appliedCouponObj = null;
                msgEl.classList.add('error');
                msgEl.textContent = 'Mã giảm giá không hợp lệ.';
            }
        }
    } catch (e) {
        console.error("Lỗi kiểm tra coupon:", e);
        appliedCoupon = '';
        appliedCouponObj = null;
        msgEl.classList.add('error');
        msgEl.textContent = 'Lỗi xác thực mã giảm giá.';
    }

    calculateBill();

    // Cập nhật lại QR Code nếu đang hiển thị
    const activeMethodOption = document.querySelector('.payment-method-option.active input[type="radio"]');
    if (activeMethodOption) {
        handlePaymentMethodChange(activeMethodOption.value);
    }
}

/**
 * Xử lý gửi đơn đặt hàng và gọi REST API backend / Supabase
 */
async function handleSubmitCheckout() {
    const form = document.getElementById('checkout-form-main');
    const btnSubmit = document.getElementById('btn-submit-checkout');

    if (!form || !btnSubmit) return;

    if (!form.checkValidity()) {
        form.reportValidity();
        return;
    }

    const fullname = document.getElementById('fullname').value.trim();
    const phone = document.getElementById('phone').value.trim();
    const address = document.getElementById('address').value.trim();
    const paymentMethod = document.querySelector('input[name="payment-method"]:checked').value;

    const originalBtnText = btnSubmit.textContent;

    try {
        btnSubmit.disabled = true;
        btnSubmit.textContent = 'Đang xử lý thanh toán...';

        let orderId = null;

        // 1. Thử gửi đơn hàng trực tiếp lên Supabase Database
        if (window.SupabaseService && window.SupabaseService.isConfigured()) {
            try {
                const newOrder = await window.SupabaseService.createOrder({
                    fullname: fullname,
                    phone: phone,
                    address: address,
                    payment_method: paymentMethod,
                    total_price: total,
                    shipping_fee: shippingFee,
                    discount: discountAmount,
                    status: 'Chưa gửi',
                    user_email: user ? user.email : null
                }, cart);

                if (newOrder && newOrder.id) {
                    orderId = newOrder.id;
                    console.log('✅ Đã lưu đơn hàng lên Supabase:', newOrder);
                }
            } catch (supaErr) {
                console.warn('Lưu đơn lên Supabase thất bại, thử qua API nội bộ:', supaErr);
            }
        }

        // 2. Fallback nếu Supabase chưa có
        // 2. Fallback nếu Supabase chưa có
        if (!orderId) {
            try {
                const response = await fetch('/api/checkout', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        customer: {
                            fullname,
                            phone,
                            address,
                            paymentMethod
                        },
                        items: cart.map(item => ({
                            id: item.id,
                            name: item.name,
                            price: item.price,
                            qty: item.qty
                        })),
                        totalPrice: total,
                        shippingFee: shippingFee,
                        discount: discountAmount,
                        userEmail: user ? user.email : null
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

        if (orderId) {
            showSuccessModal(orderId, fullname, phone, total, paymentMethod);
            localStorage.removeItem('kfc_cart');
        }

    } catch (error) {
        console.error('Lỗi khi đặt hàng:', error);
        alert(`❌ Đã xảy ra lỗi khi đặt hàng: ${error.message || 'Không thể kết nối đến máy chủ CSDL.'}`);
    } finally {
        btnSubmit.disabled = false;
        btnSubmit.textContent = originalBtnText;
    }
}

/**
 * Hiển thị Popup Đặt hàng thành công kèm hóa đơn chi tiết
 */
function showSuccessModal(orderId, fullname, phone, finalTotal, method) {
    const overlay = document.getElementById('success-overlay');
    
    if (overlay) {
        document.getElementById('success-order-id').textContent = `#${orderId}`;
        document.getElementById('success-fullname').textContent = fullname;
        document.getElementById('success-phone').textContent = phone;
        document.getElementById('success-total').textContent = formatPrice(finalTotal);
        document.getElementById('success-method').textContent = method;

        overlay.classList.add('active');
        document.body.style.overflow = 'hidden';
    }
}
