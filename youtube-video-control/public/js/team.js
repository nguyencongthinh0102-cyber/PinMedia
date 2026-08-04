let teamData = [];

// 1. TẢI DANH SÁCH TEAM TỪ API
async function loadTeam() {
  try {
    const res = await fetch('/api/team');
    if (res.ok) {
      teamData = await res.json();
      renderTeam(teamData);
    }
  } catch (err) {
    console.error('Lỗi khi tải danh sách nhân sự:', err);
  }
}

// 2. CHUYỂN SANG TRANG QUẢN LÝ VIDEO LỌC THEO TÊN NHÂN SỰ
window.filterChannelsByStaff = function (staffName) {
  if (!staffName) return;
  localStorage.setItem('pin_media_selected_staff_filter', staffName);
  window.location.href = '/index.html';
};

// 3. RENDER BÊN NGOÀI THEO PHONG CÁCH PROFILE CARD SANG TRỌNG (TÔNG INDIGO / VIOLET)
function renderTeam(teamList) {
  const container = document.getElementById('teamGrid');
  if (!container) return;

  const authUser = JSON.parse(localStorage.getItem('pin_media_auth_user_v1') || '{}');
  const isAdmin = authUser.roleType === 'admin';

  let html = '';
  teamList.forEach(m => {
    const progressPercent = m.progress || 85;

    html += `
      <div onclick="window.filterChannelsByStaff('${m.name}')" 
           class="team-card bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl hover:shadow-2xl hover:border-indigo-500/50 hover:-translate-y-2 transition-all duration-300 cursor-pointer flex flex-col items-center relative group">
        
        <!-- COVER BANNER MÀU GRADIENT INDIGO / PURPLE SANG TRỌNG -->
        <div class="w-full h-24 bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-800 relative">
          ${isAdmin ? `
            <button type="button" onclick="event.stopPropagation(); deleteMember('${m.id}')" 
                    class="absolute top-3 right-3 px-2.5 py-1 text-xs font-bold text-white bg-black/40 hover:bg-red-600 rounded-xl backdrop-blur-md transition-colors z-10" title="Xóa nhân sự">
              🗑️ Xóa
            </button>
          ` : ''}
        </div>

        <!-- AVATAR TRÒN CÓ VIỀN GLOW PHÁT SÁNG -->
        <div class="relative -mt-12 mb-3">
          <div class="w-24 h-24 rounded-full overflow-hidden border-4 border-slate-900 shadow-xl group-hover:scale-105 group-hover:border-indigo-500 transition-all duration-300">
            <img src="${m.avatar || 'https://flowbite.s3.amazonaws.com/blocks/marketing-ui/avatars/bonnie-green.png'}" 
                 class="w-full h-full object-cover" alt="${m.name}">
          </div>
        </div>

        <!-- TÊN & CHỨC VỤ -->
        <div class="text-center px-5 w-full">
          <h3 class="text-xl font-black text-white group-hover:text-indigo-400 transition-colors mb-0.5">${m.name}</h3>
          
          <!-- BADGE CHỨC VỤ -->
          <span class="inline-block px-3 py-1 bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 rounded-full text-[11px] font-black uppercase tracking-wider mb-3">
            ${m.role || 'Staff'}
          </span>

          <!-- MÔ TẢ CÔNG VIỆC -->
          <p class="text-xs text-slate-400 font-medium leading-relaxed mb-5 line-clamp-2 min-h-[36px]">
            ${m.desc || ''}
          </p>
        </div>

        <!-- THỐNG KÊ TIẾN ĐỘ THAY CHO SKILL -->
        <div class="w-full px-5 pb-6 border-t border-slate-800/80 pt-4 mt-auto">
          <div class="flex justify-between items-center text-xs font-bold text-slate-400 mb-2">
            <span class="text-indigo-400 flex items-center gap-1 font-black uppercase tracking-wider text-[10px]">
              📊 Tiến Độ Kênh
            </span>
            <span class="text-white">${progressPercent}%</span>
          </div>

          <!-- THANH TIẾN ĐỘ GRADIENT INDIGO / VIOLET -->
          <div class="w-full bg-slate-800 h-2 rounded-full overflow-hidden mb-4">
            <div class="bg-gradient-to-r from-indigo-500 to-purple-500 h-full rounded-full transition-all duration-500" style="width: ${progressPercent}%"></div>
          </div>

          <!-- NÚT XEM TIẾN ĐỘ KÊNH -->
          <div class="w-full py-2 bg-slate-800 group-hover:bg-indigo-600 text-white text-xs font-extrabold rounded-xl text-center transition-colors flex items-center justify-center gap-1.5 shadow-sm">
            <span>Xem danh sách kênh</span>
            <span class="group-hover:translate-x-1 transition-transform">&rarr;</span>
          </div>
        </div>

      </div>
    `;
  });

  container.innerHTML = html;
}

// 4. CLICK AVATAR TRÊN HEADER ĐỂ MỞ MODAL SỬA THÔNG TIN CÁ NHÂN
window.openMyProfileModal = function () {
  const authUser = JSON.parse(localStorage.getItem('pin_media_auth_user_v1') || '{}');
  
  // Tìm thông tin đầy đủ trong danh sách team
  const myData = teamData.find(m => m.id === authUser.id || (authUser.name && authUser.name.toLowerCase() === (m.name || '').toLowerCase())) || authUser;

  const dialog = document.getElementById('editTeamDialog');
  const titleEl = document.getElementById('modalTitle');
  const form = document.getElementById('teamForm');

  if (!dialog || !form) return;
  form.reset();

  if (titleEl) titleEl.textContent = `Chỉnh sửa tài khoản: ${myData.name || 'Cá nhân'}`;
  document.getElementById('staffId').value = myData.id || '';
  document.getElementById('staffName').value = myData.name || '';
  document.getElementById('staffRole').value = myData.role || 'Staff';
  document.getElementById('staffAvatar').value = myData.avatar || '';
  document.getElementById('avatarPreview').src = myData.avatar || 'https://flowbite.s3.amazonaws.com/blocks/marketing-ui/avatars/bonnie-green.png';
  document.getElementById('staffDesc').value = myData.desc || '';

  dialog.showModal();
};

// 5. MỞ MODAL THÊM MỚI (DÀNH CHO NÚT "+ THÊM")
window.openEditModal = function () {
  const dialog = document.getElementById('editTeamDialog');
  const titleEl = document.getElementById('modalTitle');
  const form = document.getElementById('teamForm');

  if (!dialog || !form) return;
  form.reset();

  if (titleEl) titleEl.textContent = 'Thêm Nhân sự mới';
  document.getElementById('staffId').value = '';
  document.getElementById('avatarPreview').src = 'https://flowbite.s3.amazonaws.com/blocks/marketing-ui/avatars/bonnie-green.png';

  dialog.showModal();
};

// 6. XỬ LÝ SỰ KIỆN KHỞI TẠO & LƯU FORM
document.addEventListener('DOMContentLoaded', () => {
  loadTeam();
  setupUserHeader();

  // Đổi avatar xem trước khi chọn ảnh
  document.getElementById('avatarFileInput')?.addEventListener('change', function (e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (event) {
      const base64 = event.target.result;
      document.getElementById('avatarPreview').src = base64;
      document.getElementById('staffAvatar').value = base64;
    };
    reader.readAsDataURL(file);
  });

  // SUBMIT FORM LƯU THÔNG TIN
  document.getElementById('teamForm')?.addEventListener('submit', async function (e) {
    e.preventDefault();

    const id = document.getElementById('staffId').value;
    const name = document.getElementById('staffName').value.trim();
    const role = document.getElementById('staffRole').value.trim();
    const avatar = document.getElementById('staffAvatar').value.trim() || 'https://flowbite.s3.amazonaws.com/blocks/marketing-ui/avatars/bonnie-green.png';
    const desc = document.getElementById('staffDesc').value.trim();

    const payload = {
      id: id || undefined,
      name,
      role,
      roleType: name === 'Phúc' ? 'admin' : 'staff',
      avatar,
      desc
    };

    try {
      const res = await fetch('/api/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        // Cập nhật localStorage nếu sửa thông tin tài khoản chính mình
        const authUser = JSON.parse(localStorage.getItem('pin_media_auth_user_v1') || '{}');
        if (!id || id === authUser.id || authUser.name === name) {
          authUser.name = name;
          authUser.avatar = avatar;
          localStorage.setItem('pin_media_auth_user_v1', JSON.stringify(authUser));
        }

        document.getElementById('editTeamDialog').close();
        loadTeam();
        setupUserHeader();
      }
    } catch (err) {
      console.error('Lỗi khi lưu thông tin:', err);
    }
  });
});

// 7. XÓA NHÂN SỰ
window.deleteMember = async function (staffId) {
  if (!confirm('Bạn có chắc chắn muốn xóa nhân sự này khỏi hệ thống?')) return;

  try {
    const res = await fetch(`/api/team/${staffId}`, { method: 'DELETE' });
    if (res.ok) loadTeam();
  } catch (err) {
    console.error('Lỗi khi xóa nhân sự:', err);
  }
};

// 8. CẤP NHẬT HEADER USER
function setupUserHeader() {
  const user = JSON.parse(localStorage.getItem('pin_media_auth_user_v1') || '{}');
  const nameEl = document.getElementById('userNameHeader');
  const roleEl = document.getElementById('userRoleTag');
  const avatarEl = document.getElementById('userAvatarHeader');
  const addBtn = document.getElementById('addTeamMemberBtn');

  if (nameEl) nameEl.textContent = user.name || 'Staff';
  if (roleEl) roleEl.textContent = (user.roleType || 'staff').toUpperCase();
  if (avatarEl && user.avatar) avatarEl.src = user.avatar;

  if (addBtn) {
    addBtn.style.display = user.roleType === 'admin' ? 'inline-flex' : 'none';
  }
}

// 9. ĐĂNG XUẤT
window.logoutUser = function () {
  localStorage.removeItem('pin_media_auth_user_v1');
  window.location.href = '/login.html';
};

// ==========================================
// BỘ ĐIỀU CHỈNH CHẾ ĐỘ SÁNG / TỐI TOÀN MÀN HÌNH
// ==========================================
window.toggleTheme = function () {
  const isDark = !document.documentElement.classList.contains('dark');
  
  if (isDark) {
    document.documentElement.classList.add('dark');
    document.body.classList.add('dark', 'dark-mode');
  } else {
    document.documentElement.classList.remove('dark');
    document.body.classList.remove('dark', 'dark-mode');
  }

  localStorage.setItem('pin_media_theme', isDark ? 'dark' : 'light');
  updateThemeUI(isDark);
};

function updateThemeUI(isDark) {
  const iconEl = document.querySelector('#themeToggleBtn .theme-icon');
  const textEl = document.querySelector('#themeToggleBtn .theme-text');

  if (iconEl) iconEl.textContent = isDark ? '☀️' : '🌙';
  if (textEl) textEl.textContent = isDark ? 'Chế độ sáng' : 'Chế độ tối';
}

// Khôi phục theme chuẩn khi tải trang
(function initTheme() {
  const savedTheme = localStorage.getItem('pin_media_theme');
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = savedTheme === 'dark' || (!savedTheme && prefersDark);

  if (isDark) {
    document.documentElement.classList.add('dark');
    document.body.classList.add('dark', 'dark-mode');
  } else {
    document.documentElement.classList.remove('dark');
    document.body.classList.remove('dark', 'dark-mode');
  }

  document.addEventListener('DOMContentLoaded', () => updateThemeUI(isDark));
})();