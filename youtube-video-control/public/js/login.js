const AUTH_KEY = 'pin_media_auth_user_v1';
let teamMembers = [];

// 1. CHUYỂN HƯỚNG TỰ ĐỘNG NẾU ĐÃ ĐĂNG NHẬP (SANG TRANG TEAM SOL)
(function checkAlreadyLoggedIn() {
    const saved = localStorage.getItem(AUTH_KEY);
    if (saved) {
        window.location.href = '/team.html';
    }
})();

// Fetch danh sách nhân sự từ API để fallback kiểm tra client
async function loadTeamForLogin() {
    try {
        const res = await fetch('/api/team');
        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data) && data.length > 0) {
                teamMembers = data;
            }
        }
    } catch (e) {
        console.error("API Connection Error:", e);
    }
}

// Bật/Tắt ẩn hiện mật khẩu
function initPasswordToggle() {
    const toggleBtn = document.getElementById('passwordToggle');
    const passwordInput = document.getElementById('loginPasscode');

    if (toggleBtn && passwordInput) {
        toggleBtn.addEventListener('click', () => {
            const isPassword = passwordInput.type === 'password';
            passwordInput.type = isPassword ? 'text' : 'password';
            toggleBtn.classList.toggle('toggle-active', isPassword);
        });
    }
}

// 2. XỬ LÝ SUBMIT FORM ĐĂNG NHẬP
document.addEventListener('DOMContentLoaded', () => {
    loadTeamForLogin();
    initPasswordToggle();

    const loginForm = document.getElementById('loginForm');
    const submitBtn = document.getElementById('submitBtn');
    const errorEl = document.getElementById('loginError');
    const successMsg = document.getElementById('successMessage');

    loginForm?.addEventListener('submit', async function (e) {
        e.preventDefault();

        const typedUsername = document.getElementById('loginUsername').value.trim();
        const passcode = document.getElementById('loginPasscode').value.trim();

        if (errorEl) errorEl.style.display = 'none';

        if (!typedUsername) {
            showError("Vui lòng nhập tên tài khoản Staff");
            return;
        }

        if (!passcode) {
            showError("Vui lòng nhập Passcode");
            return;
        }

        if (submitBtn) submitBtn.classList.add('loading');

        try {
            // Thử xác thực qua Backend API trước
            const res = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: typedUsername, password: passcode })
            });

            if (res.ok) {
                const data = await res.json();
                if (data.success && data.user) {
                    processSuccessfulLogin(data.user);
                    return;
                }
            }
        } catch (err) {
            console.warn("Server API Login không khả dụng, sử dụng xác thực Client Fallback...");
        }

        // XÁC THỰC CLIENT FALLBACK (Nếu không dùng API Backend)
        const targetUser = teamMembers.find(m => 
            (m.name && m.name.toLowerCase() === typedUsername.toLowerCase()) || 
            (m.id && m.id.toLowerCase() === typedUsername.toLowerCase())
        );

        if (!targetUser) {
            showError("Không tìm thấy tài khoản nhân sự này");
            if (submitBtn) submitBtn.classList.remove('loading');
            return;
        }

        if (targetUser.passcode && targetUser.passcode !== passcode) {
            showError("Mật khẩu / Passcode không chính xác");
            if (submitBtn) submitBtn.classList.remove('loading');
            return;
        }

        const sessionData = {
            id: targetUser.id,
            name: targetUser.name,
            roleType: targetUser.roleType || (targetUser.name === 'Phúc' ? 'admin' : 'staff'),
            avatar: targetUser.avatar
        };

        processSuccessfulLogin(sessionData);
    });

    // Hàm xử lưu Session và chuyển hướng thẳng sang /team.html
    function processSuccessfulLogin(userData) {
        localStorage.setItem(AUTH_KEY, JSON.stringify(userData));

        setTimeout(() => {
            if (loginForm) loginForm.style.display = 'none';
            const optionsEl = document.querySelector('.form-options');
            if (optionsEl) optionsEl.style.display = 'none';
            if (successMsg) successMsg.classList.add('show');

            setTimeout(() => {
                // CHUYỂN HƯỚNG TRỰC TIẾP VÀO TRANG TEAM SOL
                window.location.href = '/team.html';
            }, 1000);

        }, 600);
    }

    function showError(message) {
        if (errorEl) {
            errorEl.textContent = message;
            errorEl.style.display = 'block';
        }
    }
});