/**
 * KFC Fried Chicken Landing Page - Frontend Payment Unit Tests Script
 * Developer: Antigravity / Vibe Coding
 * Features: Pure JavaScript assertion library and Test Cases for calculations & validation
 */

// ==========================================
// 1. CÁC HÀM LOGIC CẦN KIỂM THỬ (MOCK)
// ==========================================

/**
 * Hàm tính toán hóa đơn giống logic trong checkout.js
 */
function calculateBillTest(cart, couponCode, shippingFee = 15000) {
    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
    let discountAmount = 0;

    if (couponCode === 'KFCFREE') {
        discountAmount = 20000;
    } else if (couponCode === 'GIAM50') {
        discountAmount = 50000;
    }

    // Giới hạn giảm giá tối đa không vượt quá tiền hàng tạm tính
    discountAmount = Math.min(discountAmount, subtotal);

    const total = subtotal + shippingFee - discountAmount;

    return {
        subtotal,
        discountAmount,
        total
    };
}

/**
 * Hàm validate số điện thoại (9-11 ký tự số)
 */
function validatePhoneTest(phone) {
    const phoneRegex = /^[0-9]{9,11}$/;
    return phoneRegex.test(phone.trim());
}

// ==========================================
// 2. MINI ASSERTION LIBRARY & RUNNER
// ==========================================
let totalTests = 0;
let passTests = 0;
let failTests = 0;

function assert(condition, message) {
    if (!condition) {
        throw new Error(message || "Assertion failed");
    }
}

function assertEqual(actual, expected, message) {
    if (actual !== expected) {
        throw new Error(message || `Expected: ${expected}, but got: ${actual}`);
    }
}

function runTest(name, testFn) {
    totalTests++;
    const container = document.getElementById('test-list-container');
    if (!container) return;

    // Tạo HTML Item
    const testItem = document.createElement('div');
    testItem.className = 'test-item';
    
    try {
        testFn(); // Thực thi hàm test
        
        // Test Đạt (Pass)
        passTests++;
        testItem.classList.add('pass');
        testItem.innerHTML = `
            <div class="test-header">
                <span>Ca kiểm thử #${totalTests}: ${name}</span>
                <span class="test-status">ĐẠT</span>
            </div>
            <div class="test-message">Chạy thành công không có lỗi phát sinh.</div>
        `;
    } catch (error) {
        // Test Thất bại (Fail)
        failTests++;
        testItem.classList.add('fail');
        testItem.innerHTML = `
            <div class="test-header">
                <span>Ca kiểm thử #${totalTests}: ${name}</span>
                <span class="test-status">THẤT BẠI</span>
            </div>
            <div class="test-message">Lỗi kiểm thử:\n${error.message}</div>
        `;
    }
    
    container.appendChild(testItem);
    updateSummary();
}

function updateSummary() {
    const title = document.getElementById('test-summary-title');
    document.getElementById('total-count').textContent = totalTests;
    document.getElementById('pass-count').textContent = passTests;
    document.getElementById('fail-count').textContent = failTests;

    if (title) {
        if (failTests > 0) {
            title.textContent = `❌ Kiểm thử hoàn tất: Có ${failTests} ca thất bại.`;
            title.style.color = 'var(--danger-color)';
        } else {
            title.textContent = `✅ Kiểm thử hoàn tất: Tất cả ${passTests} ca đều Đạt!`;
            title.style.color = 'var(--success-color)';
        }
    }
}

// ==========================================
// 3. ĐĂNG KÝ CÁC TEST CASES ĐỂ CHẠY
// ==========================================
window.addEventListener('load', () => {
    
    // --- CA 1: Tính toán hóa đơn cơ bản ---
    runTest("Tính toán hóa đơn cơ bản (Không áp dụng coupon)", () => {
        const mockCart = [
            { id: "P001", name: "Combo A", price: 45000, qty: 2 },
            { id: "P002", name: "Món B", price: 30000, qty: 1 }
        ]; // Tạm tính = 45k*2 + 30k = 120.000đ
        
        const result = calculateBillTest(mockCart, '');
        assertEqual(result.subtotal, 120000, "Tiền tạm tính phải là 120.000đ");
        assertEqual(result.discountAmount, 0, "Tiền giảm giá phải là 0đ");
        assertEqual(result.total, 135000, "Tổng cộng phải là 135.000đ (bao gồm 15k ship)");
    });

    // --- CA 2: Áp dụng mã KFCFREE ---
    runTest("Áp dụng mã giảm giá KFCFREE (Giảm 20.000đ)", () => {
        const mockCart = [
            { id: "P001", name: "Combo A", price: 45000, qty: 2 },
            { id: "P002", name: "Món B", price: 30000, qty: 1 }
        ];
        
        const result = calculateBillTest(mockCart, 'KFCFREE');
        assertEqual(result.subtotal, 120000, "Tiền tạm tính phải là 120.000đ");
        assertEqual(result.discountAmount, 20000, "Tiền giảm giá phải là 20.000đ");
        assertEqual(result.total, 115000, "Tổng cộng sau giảm giá phải là 115.000đ");
    });

    // --- CA 3: Áp dụng mã GIAM50 ---
    runTest("Áp dụng mã giảm giá GIAM50 (Giảm 50.000đ)", () => {
        const mockCart = [
            { id: "P001", name: "Combo A", price: 45000, qty: 2 },
            { id: "P002", name: "Món B", price: 30000, qty: 1 }
        ];
        
        const result = calculateBillTest(mockCart, 'GIAM50');
        assertEqual(result.subtotal, 120000, "Tiền tạm tính phải là 120.000đ");
        assertEqual(result.discountAmount, 50000, "Tiền giảm giá phải là 50.000đ");
        assertEqual(result.total, 85000, "Tổng cộng sau giảm giá phải là 85.000đ");
    });

    // --- CA 4: Giảm giá tối đa không vượt quá tạm tính (Chống âm tiền hàng) ---
    runTest("Giảm giá tối đa không vượt quá tiền hàng tạm tính (Tránh lỗi âm tiền hàng)", () => {
        const mockCart = [
            { id: "P003", name: "Khoai tây chiên", price: 30000, qty: 1 }
        ]; // Tạm tính = 30.000đ
        
        const result = calculateBillTest(mockCart, 'GIAM50'); // Mã giảm 50.000đ
        assertEqual(result.subtotal, 30000, "Tiền tạm tính phải là 30.000đ");
        assertEqual(result.discountAmount, 30000, "Tiền giảm giá chỉ được phép tối đa bằng tiền hàng (30.000đ)");
        assertEqual(result.total, 15000, "Tổng tiền chỉ bằng tiền ship (15.000đ)");
    });

    // --- CA 5: Kiểm tra số điện thoại hợp lệ ---
    runTest("Validate Số điện thoại nhận hàng hợp lệ", () => {
        assert(validatePhoneTest("0987654321") === true, "0987654321 phải là hợp lệ");
        assert(validatePhoneTest("0355123456") === true, "0355123456 phải là hợp lệ");
        assert(validatePhoneTest("987654321") === true, "9 số (987654321) phải là hợp lệ");
        
        assert(validatePhoneTest("1234567") === false, "Ít hơn 9 số phải là không hợp lệ");
        assert(validatePhoneTest("0987654321098") === false, "Nhiều hơn 11 số phải là không hợp lệ");
        assert(validatePhoneTest("0987abc321") === false, "Chứa chữ phải là không hợp lệ");
        assert(validatePhoneTest("   ") === false, "Khoảng trắng phải là không hợp lệ");
    });
});
