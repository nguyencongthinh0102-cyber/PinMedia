// ==========================================================================
// MODULE QUẢN LÝ DROPDOWN PROFILE CARD
// ==========================================================================
window.toggleUserProfileCard = function(e) {
  if (e) e.stopPropagation();
  
  const popover = document.getElementById('profileCardPopover');
  if (!popover) return;

  const isHidden = popover.classList.contains('hidden');

  if (isHidden) {
    // 1. Đọc dữ liệu User từ LocalStorage để đưa lên Card
    const AUTH_KEY = 'pin_media_auth_user_v1';
    let savedUser = null;
    try {
      savedUser = JSON.parse(localStorage.getItem(AUTH_KEY));
    } catch (err) {}

    const targetName = savedUser ? savedUser.name : 'Staff';
    
    const nameEl = document.getElementById('cardUserName');
    const avatarEl = document.getElementById('cardUserAvatar');
    const roleEl = document.getElementById('cardUserRoleTitle');
    
    if (nameEl) nameEl.innerText = targetName;
    if (roleEl) roleEl.innerText = savedUser ? (savedUser.roleType === 'admin' ? 'CEO & Admin' : 'CTO & Content Staff') : 'Content Staff';

    if (avatarEl && savedUser && savedUser.avatar) {
      avatarEl.src = savedUser.avatar;
    }

    // 2. Đếm số lượng kênh
    let channelCount = 0;
    try {
      const channelsData = JSON.parse(localStorage.getItem('pin_media_local_channels_v10')) || {};
      Object.values(channelsData).forEach(c => {
        if (c && c.staff && c.staff.toLowerCase() === targetName.toLowerCase()) channelCount++;
      });
    } catch (err) {}

    const channelsEl = document.getElementById('cardUserChannels');
    if (channelsEl) channelsEl.innerText = channelCount;

    // 3. Hiện Card Popover
    popover.classList.remove('hidden');
  } else {
    // 4. Ẩn Card Popover
    popover.classList.add('hidden');
  }
};

// Đóng Card khi click bất kỳ đâu ra ngoài
document.addEventListener('click', function (e) {
  const popover = document.getElementById('profileCardPopover');
  const badgeBtn = document.getElementById('userProfileBadgeBtn');
  
  if (popover && !popover.classList.contains('hidden')) {
    if (!popover.contains(e.target) && (!badgeBtn || !badgeBtn.contains(e.target))) {
      popover.classList.add('hidden');
    }
  }
});

window.logoutUser = function() {
  const AUTH_KEY = 'pin_media_auth_user_v1';
  localStorage.removeItem(AUTH_KEY);
  window.location.href = '/login.html';
};