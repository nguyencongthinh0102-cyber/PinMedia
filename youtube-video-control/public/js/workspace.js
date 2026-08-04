// Import Firebase SDK v10 từ CDN
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
  getFirestore, collection, doc, getDocs, setDoc, deleteDoc 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// ==========================================================================
// 🔴 THAY THẾ THÔNG TIN CỦA BẠN VÀO ĐÂY
// ==========================================================================
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// Khởi tạo Firebase & Firestore
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

document.addEventListener('DOMContentLoaded', function () {
  const API_KEY_DEFAULT = 'AIzaSyBQoKxk_IzQMHQKpV-KNhV7K4pd2S4o6jI';
  const STORAGE_KEY = 'pin_media_local_channels_v10';
  const AUTH_KEY = 'pin_media_auth_user_v1';
  const THEME_KEY = 'pin_media_theme_mode';

  let channelsData = {};
  let currentPage = 1;
  const PAGE_SIZE = 15;
  let isInitialLoad = true;

  // ==========================================================================
  // FLOATING TOOLTIP CẢNH BÁO
  // ==========================================================================
  let globalTooltipEl = document.getElementById('globalAuditTooltip');
  if (!globalTooltipEl) {
    globalTooltipEl = document.createElement('div');
    globalTooltipEl.id = 'globalAuditTooltip';
    globalTooltipEl.className = 'fixed hidden z-[9999999] pointer-events-none transition-opacity duration-150 ease-out';
    document.body.appendChild(globalTooltipEl);
  }

  window.showAuditTooltip = function (event, key) {
    const channel = channelsData[key];
    if (!channel) return;

    const { todayTarget, activePhasePrivateDaily, activePhaseDeleteDaily, rawPub } = calculateChannelTargets(channel);
    const todayIso = formatIsoDate(new Date());
    const todayCheckState = (channel.dailyChecklist && channel.dailyChecklist[todayIso]) || {};

    let errorDetails = [];
    let diffBadge = "";

    if (rawPub !== todayTarget) {
      if (rawPub > todayTarget) {
        diffBadge = `<span class="bg-amber-500/20 text-amber-300 font-black px-2 py-0.5 rounded-full text-[10px] border border-amber-500/40">+${rawPub - todayTarget} Video (Dư)</span>`;
        errorDetails.push(`Public trên YouTube (${rawPub}) cao hơn Target (${todayTarget})`);
      } else {
        diffBadge = `<span class="bg-rose-500/20 text-rose-300 font-black px-2 py-0.5 rounded-full text-[10px] border border-rose-500/40">-${todayTarget - rawPub} Video (Thiếu)</span>`;
        errorDetails.push(`Public trên YouTube (${rawPub}) thấp hơn Target (${todayTarget})`);
      }
    }

    if (activePhasePrivateDaily > 0 && !todayCheckState.private) {
      errorDetails.push(`Chưa bấm xác nhận "Đã riêng tư (${activePhasePrivateDaily})"`);
    }
    if (activePhaseDeleteDaily > 0 && !todayCheckState.delete) {
      errorDetails.push(`Chưa bấm xác nhận "Đã xóa (${activePhaseDeleteDaily})"`);
    }

    globalTooltipEl.innerHTML = `
      <div class="w-80 p-4 bg-slate-900/95 text-white rounded-2xl shadow-2xl border border-slate-700/90 backdrop-blur-md text-left">
        <div class="flex items-center justify-between border-b border-slate-800 pb-2 mb-2.5">
          <span class="text-[10px] font-black tracking-wider text-amber-400 uppercase flex items-center gap-1">⚠️ SAI LỆCH SỐ LIỆU</span>
          ${diffBadge}
        </div>
        <div class="space-y-1.5 text-[11px] mb-3">
          <div class="flex justify-between text-slate-300">
            <span>Public thực tế YouTube:</span>
            <strong class="text-emerald-400 font-bold">${rawPub} Video</strong>
          </div>
          <div class="flex justify-between text-slate-300">
            <span>Target cuối ngày:</span>
            <strong class="text-indigo-400 font-bold">${todayTarget} Video</strong>
          </div>
        </div>
        <div class="pt-2.5 border-t border-slate-800/80">
          <span class="block text-[10px] text-slate-400 font-bold mb-1 uppercase tracking-wider">Chi tiết nguyên nhân:</span>
          <ul class="list-disc list-inside text-[11px] text-rose-300 space-y-1 font-medium">
            ${errorDetails.map(r => `<li>${r}</li>`).join('')}
          </ul>
        </div>
      </div>
    `;

    globalTooltipEl.classList.remove('hidden');

    const rect = event.currentTarget.getBoundingClientRect();
    const tooltipWidth = 330;
    const tooltipHeight = globalTooltipEl.offsetHeight || 180;

    let left = rect.right + 12;
    if (left + tooltipWidth > window.innerWidth - 20) left = rect.left - tooltipWidth - 12;
    if (left < 10) left = 10;

    let top = rect.top;
    if (top + tooltipHeight > window.innerHeight - 20) top = window.innerHeight - tooltipHeight - 20;
    if (top < 10) top = 10;

    globalTooltipEl.style.left = `${left}px`;
    globalTooltipEl.style.top = `${top}px`;
  };

  window.hideAuditTooltip = function () {
    if (globalTooltipEl) globalTooltipEl.classList.add('hidden');
  };

  // ==========================================================================
  // XỬ LÝ DATE & FORMAT
  // ==========================================================================
  function parseVnDate(str) {
    if (!str) return new Date();
    const parts = str.trim().split('/');
    if (parts.length === 3) return new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
    return new Date(str);
  }

  function formatIsoDate(d) {
    const date = new Date(d);
    if (isNaN(date.getTime())) return '';
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function formatVnDisplayDate(str) {
    if (!str) return '--/--/----';
    const d = new Date(str);
    if (isNaN(d.getTime())) return str;
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  function initDatePickers() {
    if (typeof flatpickr !== 'undefined') {
      const config = {
        dateFormat: "d/m/Y",
        defaultDate: "today",
        allowInput: true,
        disableMobile: true,
        static: false,
        locale: (flatpickr.l10ns && flatpickr.l10ns.vn) ? flatpickr.l10ns.vn : "vn"
      };

      flatpickr("#phaseStart", config);
      flatpickr("#phaseEnd", config);
      flatpickr("#rangeStartDate", config);
      flatpickr("#rangeEndDate", config);
    }
  }

  initDatePickers();

  // ==========================================================================
  // QUẢN LÝ THEME
  // ==========================================================================
  function initTheme() {
    const savedTheme = localStorage.getItem(THEME_KEY) || 'light';
    const isDark = savedTheme === 'dark';
    
    document.documentElement.classList.toggle('dark', isDark);
    document.body.classList.toggle('dark', isDark);
    document.body.classList.toggle('dark-mode', isDark);

    updateThemeUI(isDark);
  }

  window.toggleTheme = function () {
    const isDark = !document.body.classList.contains('dark');
    
    document.documentElement.classList.toggle('dark', isDark);
    document.body.classList.toggle('dark', isDark);
    document.body.classList.toggle('dark-mode', isDark);

    localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    updateThemeUI(isDark);
  };

  function updateThemeUI(isDark) {
    const icon = document.getElementById('themeIcon');
    const text = document.getElementById('themeText');
    if (icon) icon.innerText = isDark ? '☀️' : '🌙';
    if (text) text.innerText = isDark ? 'Chế độ sáng' : 'Chế độ tối';
  }

  initTheme();

  function getAuthUser() {
    const saved = localStorage.getItem(AUTH_KEY);
    if (saved) {
      try {
        const u = JSON.parse(saved);
        if (u && typeof u === 'object') return u;
      } catch (e) { }
    }
    return null;
  }

  function applyUIPermissions() {
    let user = getAuthUser();
    if (!user) {
      user = { name: "Thịnh", roleType: "staff", avatar: "https://flowbite.s3.amazonaws.com/blocks/marketing-ui/avatars/bonnie-green.png" };
      localStorage.setItem(AUTH_KEY, JSON.stringify(user));
    }

    const isAdmin = user.roleType === 'admin';
    const avatarEl = document.getElementById('userAvatarHeader');
    const nameEl = document.getElementById('userNameHeader');
    const roleEl = document.getElementById('userRoleTag');

    if (avatarEl) avatarEl.src = user.avatar || 'https://flowbite.s3.amazonaws.com/blocks/marketing-ui/avatars/bonnie-green.png';
    if (nameEl) nameEl.innerText = user.name || 'Staff';
    if (roleEl) {
      roleEl.innerText = isAdmin ? 'ADMIN' : 'STAFF';
      roleEl.className = isAdmin 
        ? 'text-[10px] text-purple-600 dark:text-purple-400 font-extrabold uppercase block' 
        : 'text-[10px] text-blue-600 dark:text-blue-400 font-extrabold uppercase block';
    }

    const openBtn = document.getElementById('openCreate');
    const emptyCreateBtn = document.getElementById('emptyCreateBtn');
    
    if (openBtn) openBtn.style.display = isAdmin ? 'inline-flex' : 'none';
    if (emptyCreateBtn) emptyCreateBtn.style.display = isAdmin ? 'inline-flex' : 'none';

    populateFilterDropdowns();
  }

  function populateFilterDropdowns() {
    const staffFilter = document.getElementById('staffFilter');
    const netFilter = document.getElementById('networkFilter');

    if (!channelsData || Object.keys(channelsData).length === 0) return;

    const staffSet = new Set();
    const netSet = new Set();

    Object.values(channelsData).forEach(c => {
      if (c.staff && c.staff.trim()) staffSet.add(c.staff.trim());
      if (c.network && c.network.trim()) netSet.add(c.network.trim());
    });

    if (staffFilter) {
      const currentVal = staffFilter.value;
      staffFilter.innerHTML = '<option value="">Staff: Tất cả</option>';
      Array.from(staffSet).sort().forEach(name => {
        staffFilter.innerHTML += `<option value="${name}" ${name === currentVal ? 'selected' : ''}>${name}</option>`;
      });
    }

    if (netFilter) {
      const currentVal = netFilter.value;
      netFilter.innerHTML = '<option value="">Net: Tất cả</option>';
      Array.from(netSet).sort().forEach(name => {
        netFilter.innerHTML += `<option value="${name}" ${name === currentVal ? 'selected' : ''}>${name}</option>`;
      });
    }
  }

  // ==========================================================================
  // LẤY DỮ LIỆU TỪ FIREBASE CLOUD FIRESTORE
  // ==========================================================================
  async function fetchServerChannels() {
    try {
      showToast("Đang đồng bộ dữ liệu từ Cloud...", "info");
      const querySnapshot = await getDocs(collection(db, "channels"));
      channelsData = {};

      querySnapshot.forEach((docSnap) => {
        const item = docSnap.data();
        if (item.id) {
          const fetchedRaw = Number(item.apiPublicCount ?? item.totalVideos ?? 175);
          channelsData[item.id] = { 
            ...item,
            rawPublicCount: fetchedRaw,
            apiPublicCount: fetchedRaw,
            totalVideos: fetchedRaw
          };
        }
      });

      localStorage.setItem(STORAGE_KEY, JSON.stringify(channelsData));
    } catch (e) {
      console.warn("Dùng dữ liệu local fallback do lỗi:", e);
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) channelsData = JSON.parse(saved);
      } catch (err) { channelsData = {}; }
    }

    applyUIPermissions();
    renderTable();
    renderDailyProgress();
    isInitialLoad = false;
  }

  // ==========================================================================
  // LƯU CƠ SỞ DỮ LIỆU LÊN FIREBASE FIRESTORE VĨNH VIỄN
  // ==========================================================================
  async function saveChannelToFirestore(channelObj) {
    if (!channelObj || !channelObj.id) return;
    try {
      await setDoc(doc(db, "channels", channelObj.id), channelObj, { merge: true });
    } catch (e) {
      console.error("Lỗi khi lưu lên Firebase Firestore:", e);
    }
  }

  function saveLocal(renderAll = true) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(channelsData));
    populateFilterDropdowns();
    if (renderAll) {
      renderTable();
      renderDailyProgress();
    }
  }

  function showToast(msg, type = 'info') {
    let toast = document.getElementById('toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'toast';
      document.body.appendChild(toast);
    }
    
    toast.className = `toast-show ${type === 'error' ? 'toast-error' : type === 'success' ? 'toast-success' : 'toast-info'}`;
    toast.innerHTML = type === 'error' ? `<span>⚠️ ${msg}</span>` : type === 'success' ? `<span>✅ ${msg}</span>` : `<span>ℹ️ ${msg}</span>`;

    setTimeout(() => {
      toast.className = '';
    }, 3500);
  }

  // ==========================================================================
  // THÊM / SỬA KÊNH & API YOUTUBE LOOKUP
  // ==========================================================================
  window.openCreateChannelModal = function () {
    document.getElementById('recordId').value = '';
    document.getElementById('dialogTitle').innerText = 'Thêm kênh mới';
    document.getElementById('channelForm').reset();
    
    const preview = document.getElementById('metadataPreview');
    if (preview) preview.classList.add('hidden');

    const modal = document.getElementById('channelModal');
    if (modal) modal.classList.remove('hidden');
  };

  window.closeChannelModal = function () {
    const modal = document.getElementById('channelModal');
    if (modal) modal.classList.add('hidden');
  };

  const lookupBtn = document.getElementById('lookupButton');
  if (lookupBtn) {
    lookupBtn.addEventListener('click', async function () {
      const urlInput = document.getElementById('url')?.value.trim();
      if (!urlInput) {
        showToast("Vui lòng nhập Link YouTube, Channel ID hoặc Handle!", "error");
        return;
      }

      try {
        lookupBtn.disabled = true;
        lookupBtn.innerText = "⏳ Đang tải...";
        showToast("Đang kết nối API YouTube...", "info");

        const res = await fetch(`/api/youtube/resolve?url=${encodeURIComponent(urlInput)}`);
        let ytData = null;
        if (res.ok) {
          ytData = await res.json();
        }

        if (!ytData || !ytData.title) {
          let queryParam = '';
          if (urlInput.includes('/channel/')) {
            const m = urlInput.match(/\/channel\/(UC[a-zA-Z0-9_-]{22})/);
            if (m) queryParam = `id=${m[1]}`;
          } else if (urlInput.includes('@')) {
            const m = urlInput.match(/@([a-zA-Z0-9_.-]+)/);
            if (m) queryParam = `forHandle=${m[1]}`;
          } else if (urlInput.startsWith('UC')) {
            queryParam = `id=${urlInput}`;
          } else {
            queryParam = `forHandle=${urlInput.replace('@', '')}`;
          }

          if (queryParam) {
            const directRes = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&${queryParam}&key=${API_KEY_DEFAULT}`);
            if (directRes.ok) {
              const directData = await directRes.json();
              if (directData.items && directData.items.length > 0) {
                const item = directData.items[0];
                ytData = {
                  channelId: item.id,
                  title: item.snippet?.title || '',
                  handle: item.snippet?.customUrl || '',
                  avatarUrl: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || '',
                  videoCount: Number(item.statistics?.videoCount || 0)
                };
              }
            }
          }
        }

        if (ytData) {
          const pubCount = Number(ytData.videoCount ?? ytData.apiPublicCount ?? ytData.totalVideos ?? 0);
          const privCount = Number(document.getElementById('basePrivate')?.value || 0);

          if (ytData.title && document.getElementById('title')) document.getElementById('title').value = ytData.title;
          if (ytData.handle && document.getElementById('handle')) document.getElementById('handle').value = ytData.handle;
          if (ytData.channelId && document.getElementById('channelId')) document.getElementById('channelId').value = ytData.channelId;
          if (ytData.avatarUrl && document.getElementById('avatarUrl')) document.getElementById('avatarUrl').value = ytData.avatarUrl;
          if (document.getElementById('totalVideos')) document.getElementById('totalVideos').value = pubCount;

          const preview = document.getElementById('metadataPreview');
          const prevAvatar = document.getElementById('prevAvatar');
          const prevTitle = document.getElementById('prevTitle');
          const prevStats = document.getElementById('prevStats');

          if (preview && prevAvatar && prevTitle && prevStats) {
            prevAvatar.src = ytData.avatarUrl || 'https://via.placeholder.com/48';
            prevTitle.innerText = ytData.title || 'Kênh YouTube';
            prevStats.innerText = `${pubCount} Video công khai | ${privCount} Video riêng tư`;
            preview.classList.remove('hidden');
            preview.classList.add('flex');
          }

          showToast("Đã tải thành công dữ liệu kênh!", "success");
        } else {
          showToast("Không tìm thấy thông tin kênh từ YouTube!", "error");
        }
      } catch (err) {
        showToast("Lỗi tải dữ liệu kênh. Vui lòng điền thủ công!", "error");
      } finally {
        lookupBtn.disabled = false;
        lookupBtn.innerText = "Tải dữ liệu API";
      }
    });
  }

  window.editChannel = function (key) {
    const channel = channelsData[key];
    if (!channel) return;

    document.getElementById('recordId').value = key;
    document.getElementById('dialogTitle').innerText = 'Chỉnh sửa thông tin kênh';
    document.getElementById('url').value = channel.url || '';
    document.getElementById('title').value = channel.title || channel.name || '';
    document.getElementById('handle').value = channel.handle || '';
    document.getElementById('channelId').value = channel.channelId || key;
    document.getElementById('network').value = channel.network || '';
    document.getElementById('team').value = channel.team || 'SOL';
    document.getElementById('staff').value = channel.staff || '';
    document.getElementById('status').value = channel.status || 'running';
    document.getElementById('dailyUpload').value = channel.dailyUpload !== undefined ? channel.dailyUpload : 1;
    document.getElementById('uploadHour').value = channel.uploadHour || 18;
    document.getElementById('totalVideos').value = channel.rawPublicCount ?? channel.apiPublicCount ?? channel.totalVideos ?? 0;
    document.getElementById('basePrivate').value = channel.basePrivate || 0;
    if (document.getElementById('avatarUrl')) document.getElementById('avatarUrl').value = channel.avatarUrl || '';

    const preview = document.getElementById('metadataPreview');
    const prevAvatar = document.getElementById('prevAvatar');
    const prevTitle = document.getElementById('prevTitle');
    const prevStats = document.getElementById('prevStats');

    if (channel.avatarUrl && preview) {
      prevAvatar.src = channel.avatarUrl;
      prevTitle.innerText = channel.title || channel.name;
      prevStats.innerText = `${channel.rawPublicCount || channel.apiPublicCount || 0} Video công khai | ${channel.basePrivate || 0} Video riêng tư`;
      preview.classList.remove('hidden');
      preview.classList.add('flex');
    }

    const modal = document.getElementById('channelModal');
    if (modal) modal.classList.remove('hidden');
  };

  window.deleteChannel = async function (key) {
    if (confirm("Bạn có chắc chắn muốn xóa kênh này khỏi hệ thống?")) {
      delete channelsData[key];
      try {
        await deleteDoc(doc(db, "channels", key));
      } catch (e) { }
      saveLocal();
      showToast("Đã xóa kênh thành công!", "success");
    }
  };

  document.getElementById('channelForm')?.addEventListener('submit', async function (e) {
    e.preventDefault();

    const recordId = document.getElementById('recordId').value.trim();
    const channelId = document.getElementById('channelId').value.trim() || 'UC_' + Date.now();
    const key = recordId || channelId;
    const fetchedTotal = Number(document.getElementById('totalVideos').value || 0);

    const channelObj = {
      id: key,
      url: document.getElementById('url').value.trim(),
      title: document.getElementById('title').value.trim(),
      name: document.getElementById('title').value.trim(),
      handle: document.getElementById('handle').value.trim(),
      channelId: channelId,
      network: document.getElementById('network').value.trim(),
      team: document.getElementById('team').value,
      staff: document.getElementById('staff').value.trim(),
      status: document.getElementById('status').value,
      dailyUpload: Number(document.getElementById('dailyUpload').value || 1),
      uploadHour: Number(document.getElementById('uploadHour').value || 18),
      totalVideos: fetchedTotal,
      rawPublicCount: fetchedTotal,
      apiPublicCount: fetchedTotal,
      basePrivate: Number(document.getElementById('basePrivate').value || 0),
      avatarUrl: document.getElementById('avatarUrl')?.value || channelsData[key]?.avatarUrl || '',
      phases: channelsData[key]?.phases || {}
    };

    channelsData[key] = channelObj;

    // Lưu vào Firebase Firestore
    await saveChannelToFirestore(channelObj);

    saveLocal();
    window.closeChannelModal();
    showToast(recordId ? "Cập nhật kênh thành công!" : "Thêm kênh mới thành công!", "success");
  });

  // ==========================================================================
  // XỬ LÝ QUẢN LÝ ĐỢT
  // ==========================================================================
  window.openHistoryModal = function (channelKey) {
    const channel = channelsData[channelKey];
    if (!channel) return;

    document.getElementById('histChannelTitle').innerText = `Kênh: ${channel.title || channel.name}`;
    document.getElementById('histChannelStaff').innerText = `Staff phụ trách: ${channel.staff || '-'}`;
    document.getElementById('histChannelKey').value = channelKey;

    const { todayTarget, endPhaseTarget } = calculateChannelTargets(channel);
    document.getElementById('targetTodayDisplay').innerText = `${todayTarget} Video`;
    document.getElementById('targetEndPhaseDisplay').innerText = `${endPhaseTarget} Video`;

    renderPhaseHistoryTable(channelKey);

    const modal = document.getElementById('historyDialog');
    if (modal) modal.classList.remove('hidden');
  };

  window.closeHistoryModal = function () {
    const modal = document.getElementById('historyDialog');
    if (modal) modal.classList.add('hidden');
  };

  function renderPhaseHistoryTable(channelKey) {
    const tbody = document.getElementById('histPhasesTbody');
    if (!tbody) return;

    const channel = channelsData[channelKey];
    if (!channel || !channel.phases || Object.keys(channel.phases).length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-slate-500 dark:text-slate-400 font-medium text-xs">Chưa có đợt xử lý nào được tạo cho kênh này.</td></tr>`;
      return;
    }

    let html = '';
    Object.keys(channel.phases).forEach(pKey => {
      const p = channel.phases[pKey];
      const startD = parseVnDate(p.startDate);
      const endD = parseVnDate(p.endDate);
      const days = Math.max(1, Math.ceil((endD - startD) / (1000 * 60 * 60 * 24)) + 1);
      const totalReq = (Number(p.privateDaily || 0) + Number(p.deleteDaily || 0)) * days;

      html += `
        <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
          <td class="py-3.5 px-3.5 font-bold text-slate-800 dark:text-white">${formatVnDisplayDate(p.startDate)}</td>
          <td class="py-3.5 px-3.5 font-bold text-slate-800 dark:text-white">${formatVnDisplayDate(p.endDate)}</td>
          <td class="py-3.5 px-2 text-center"><span class="px-2.5 py-1 bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 rounded-lg font-black text-[11px]">${days} ngày</span></td>
          <td class="py-3.5 px-2 text-center text-purple-700 dark:text-purple-300 font-black">${p.privateDaily || 0}/ngày</td>
          <td class="py-3.5 px-2 text-center text-rose-700 dark:text-rose-400 font-black">${p.deleteDaily || 0}/ngày</td>
          <td class="py-3.5 px-2 text-center text-indigo-700 dark:text-indigo-300 font-black">${totalReq} Video</td>
          <td class="py-3.5 px-3.5 text-right">
            <button type="button" onclick="window.deletePhase('${channelKey}', '${pKey}')" class="px-2.5 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors">Xóa</button>
          </td>
        </tr>
      `;
    });

    tbody.innerHTML = html;
  }

  window.deletePhase = async function (channelKey, phaseKey) {
    if (channelsData[channelKey] && channelsData[channelKey].phases) {
      delete channelsData[channelKey].phases[phaseKey];
      await saveChannelToFirestore(channelsData[channelKey]);
      saveLocal();
      renderPhaseHistoryTable(channelKey);
      showToast("Đã xóa đợt xử lý thành công!", "success");
    }
  };

  document.getElementById('phaseForm')?.addEventListener('submit', async function (e) {
    e.preventDefault();

    const channelKey = document.getElementById('histChannelKey').value;
    const rawStart = document.getElementById('phaseStart').value.trim();
    const rawEnd = document.getElementById('phaseEnd').value.trim();
    const privDaily = Number(document.getElementById('phasePrivate').value || 0);
    const delDaily = Number(document.getElementById('phaseDelete').value || 0);

    const channel = channelsData[channelKey];
    if (!channel) return;

    if (privDaily < 0 || delDaily < 0) {
      showToast("Chỉ tiêu Private/Ngày và Xóa/Ngày không được là số âm!", "error");
      return;
    }

    if (privDaily === 0 && delDaily === 0) {
      showToast("Vui lòng nhập chỉ tiêu Private/Ngày hoặc Xóa/Ngày lớn hơn 0!", "error");
      return;
    }

    const startObj = parseVnDate(rawStart);
    const endObj = parseVnDate(rawEnd);
    const startDate = formatIsoDate(startObj);
    const endDate = formatIsoDate(endObj);

    if (!startDate || !endDate) {
      showToast("Định dạng ngày không hợp lệ! Vui lòng chọn chuẩn dd/mm/yyyy.", "error");
      return;
    }

    if (startObj > endObj) {
      showToast("Lỗi thời gian: 'Từ ngày' không được diễn ra sau 'Đến ngày'!", "error");
      return;
    }

    if (!channel.phases) channel.phases = {};

    const phaseId = 'phase_' + Date.now();
    channel.phases[phaseId] = {
      startDate,
      endDate,
      privateDaily: privDaily,
      deleteDaily: delDaily
    };

    await saveChannelToFirestore(channel);
    saveLocal();
    window.openHistoryModal(channelKey);

    document.getElementById('phasePrivate').value = '0';
    document.getElementById('phaseDelete').value = '0';
    initDatePickers();

    showToast("Tạo đợt xử lý mới thành công!", "success");
  });

  // ==========================================================================
  // LÀM MỚI DỮ LIỆU TỪ YOUTUBE VÀ ĐỐI SOÁT
  // ==========================================================================
  window.auditAndRefreshData = async function () {
    const refreshBtn = document.getElementById('refreshList');
    try {
      if (refreshBtn) {
        refreshBtn.disabled = true;
        refreshBtn.innerText = "⏳ Đang tải...";
      }
      showToast("Đang đồng bộ số liệu YouTube thực tế...", "info");

      const currentKeys = Object.keys(channelsData);
      for (const key of currentKeys) {
        const c = channelsData[key];
        const reference = c.url || c.channelId || c.handle || '';
        if (reference) {
          try {
            let resolveUrl = reference;
            if (!resolveUrl.startsWith('http') && !resolveUrl.startsWith('UC') && !resolveUrl.startsWith('@')) {
              resolveUrl = `https://www.youtube.com/channel/${resolveUrl}`;
            }
            const res = await fetch(`/api/youtube/resolve?url=${encodeURIComponent(resolveUrl)}`);
            if (res.ok) {
              const fresh = await res.json();
              if (fresh && fresh.videoCount !== undefined) {
                c.rawPublicCount = Number(fresh.videoCount);
                c.apiPublicCount = Number(fresh.videoCount);
                if (fresh.avatarUrl) c.avatarUrl = fresh.avatarUrl;
                if (fresh.title) c.title = fresh.title;
                await saveChannelToFirestore(c);
              }
            }
          } catch (e) { }
        }
      }

      saveLocal();

      const todayIso = formatIsoDate(new Date());
      let errorCount = 0;

      Object.keys(channelsData).forEach(key => {
        const c = channelsData[key];
        const { todayTarget, activePhasePrivateDaily, activePhaseDeleteDaily, rawPub } = calculateChannelTargets(c);
        const todayCheckState = (c.dailyChecklist && c.dailyChecklist[todayIso]) || {};

        let hasError = false;
        if (rawPub !== todayTarget) hasError = true;
        if (activePhasePrivateDaily > 0 && !todayCheckState.private) hasError = true;
        if (activePhaseDeleteDaily > 0 && !todayCheckState.delete) hasError = true;

        if (hasError) errorCount++;
      });

      if (errorCount > 0) {
        showToast(`Cập nhật xong! Có ${errorCount} kênh chưa khớp Target. Di chuột vào ⚠️ STT để xem chi tiết.`, "error");
      } else {
        showToast("Đã làm mới! Số liệu YouTube thực tế trùng khớp 100% với Target.", "success");
      }

    } catch (err) {
      console.error("Lỗi khi làm mới dữ liệu:", err);
      showToast("Không thể kết nối máy chủ để cập nhật số liệu!", "error");
    } finally {
      if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.innerText = "Làm mới dữ liệu";
      }
    }
  };

  const refreshBtn = document.getElementById('refreshList');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', window.auditAndRefreshData);
  }

  // ==========================================================================
  // XỬ LÝ CHECKLIST DẠNG NÚT BẤM (BUTTON TOGGLE)
  // ==========================================================================
  window.toggleChecklistProgress = async function (e, channelKey, type) {
    e.stopPropagation();
    const todayIso = formatIsoDate(new Date());
    const channel = channelsData[channelKey];

    if (!channel) return;
    if (!channel.dailyChecklist) channel.dailyChecklist = {};
    if (!channel.dailyChecklist[todayIso]) channel.dailyChecklist[todayIso] = {};

    const currentState = !!channel.dailyChecklist[todayIso][type];
    const newState = !currentState;
    channel.dailyChecklist[todayIso][type] = newState;

    await saveChannelToFirestore(channel);
    saveLocal(false);

    const btnEl = e.currentTarget;
    const { activePhasePrivateDaily, activePhaseDeleteDaily, displayPublic } = calculateChannelTargets(channel);

    if (type === 'private') {
      if (newState) {
        btnEl.className = 'px-3 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black shadow-md transition-all active:scale-95 cursor-pointer';
        btnEl.innerHTML = `✓ Đã riêng tư (${activePhasePrivateDaily})`;
      } else {
        btnEl.className = 'px-3 py-1 bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-400 border border-purple-500/30 rounded-xl text-xs font-black transition-all active:scale-95 cursor-pointer';
        btnEl.innerHTML = `Riêng tư (${activePhasePrivateDaily})`;
      }
    } else if (type === 'delete') {
      if (newState) {
        btnEl.className = 'px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black shadow-md transition-all active:scale-95 cursor-pointer';
        btnEl.innerHTML = `✓ Đã xóa (${activePhaseDeleteDaily})`;
      } else {
        btnEl.className = 'px-3 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 rounded-xl text-xs font-black transition-all active:scale-95 cursor-pointer';
        btnEl.innerHTML = `Xóa (${activePhaseDeleteDaily})`;
      }
    }

    const targetCell = document.querySelector(`tr[data-channel-key="${channelKey}"] .display-public-val`);
    if (targetCell) {
      targetCell.innerText = `${displayPublic} Video`;
    }

    showToast(newState ? `Đã xác nhận ${type === 'private' ? 'Đã riêng tư' : 'Đã xóa'} hôm nay!` : `Đã hủy xác nhận!`, newState ? 'success' : 'info');
  };

  function calculateChannelTargets(item) {
    const dailyUpload = item.status === 'stop' ? 0 : Number(item.dailyUpload !== undefined ? item.dailyUpload : 1);
    const targetHour = Number(item.uploadHour || 18);

    const now = new Date();
    const todayIso = formatIsoDate(now);
    const effectiveUploadToday = (item.status === 'stop' || now.getHours() < targetHour) ? 0 : dailyUpload;

    const rawPub = Number(item.rawPublicCount ?? item.apiPublicCount ?? item.totalVideos ?? 175);
    const todayCheckState = (item.dailyChecklist && item.dailyChecklist[todayIso]) || {};

    let reqPrivateToday = 0;
    let reqDeleteToday = 0;
    let maxPhaseEndDate = null;
    let maxPhaseDays = 0;

    if (item.phases && Object.keys(item.phases).length > 0) {
      Object.values(item.phases).forEach(phase => {
        if (todayIso >= phase.startDate && todayIso <= phase.endDate) {
          reqPrivateToday += Number(phase.privateDaily || 0);
          reqDeleteToday += Number(phase.deleteDaily || 0);

          if (!maxPhaseEndDate || phase.endDate > maxPhaseEndDate) {
            maxPhaseEndDate = phase.endDate;
            const startD = parseVnDate(phase.startDate);
            const endD = parseVnDate(phase.endDate);
            maxPhaseDays = Math.max(1, Math.ceil((endD - startD) / (1000 * 60 * 60 * 24)) + 1);
          }
        }
      });
    }

    const todayTarget = Math.max(0, rawPub + effectiveUploadToday - reqPrivateToday);

    let endPhaseTarget = todayTarget;
    if (maxPhaseEndDate && maxPhaseDays > 0) {
      endPhaseTarget = Math.max(0, rawPub + (maxPhaseDays * dailyUpload) - (maxPhaseDays * reqPrivateToday));
    }

    let displayPublic = rawPub;
    if (todayCheckState.private && reqPrivateToday > 0) {
      displayPublic = Math.max(0, rawPub - reqPrivateToday);
    }

    return { 
      todayTarget, 
      endPhaseTarget, 
      dailyUpload, 
      realPrivate: Number(item.basePrivate || 0), 
      rawPub,
      displayPublic,
      activePhaseEndDate: maxPhaseEndDate,
      activePhasePrivateDaily: reqPrivateToday,
      activePhaseDeleteDaily: reqDeleteToday,
      effectiveUploadToday
    };
  }

  function renderDailyProgress() {
    const tbody = document.getElementById('dailyProgressRows');
    if (!tbody) return;

    const user = getAuthUser() || {};
    const staffF = user.roleType === 'admin' ? (document.getElementById('staffFilter')?.value || '') : (user.name || '');
    const todayIso = formatIsoDate(new Date());

    const keys = Object.keys(channelsData);
    
    const activeKeys = keys.filter(key => {
      const c = channelsData[key];
      if (!c) return false;

      const matchStaff = !staffF || (c.staff || '').trim().toLowerCase() === staffF.trim().toLowerCase();
      if (!matchStaff) return false;

      const hasActivePhaseToday = c.phases && Object.values(c.phases).some(phase => {
        return phase.startDate && phase.endDate && todayIso >= phase.startDate && todayIso <= phase.endDate;
      });

      return hasActivePhaseToday;
    });

    if (activeKeys.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400 font-semibold text-xs bg-slate-50/30 dark:bg-slate-900/30">Hiện tại chưa có kênh nào đang chạy đợt xử lý!</td></tr>`;
      return;
    }

    let html = '';

    activeKeys.forEach((key, index) => {
      const c = channelsData[key];
      const { todayTarget, endPhaseTarget, activePhaseEndDate, activePhasePrivateDaily, activePhaseDeleteDaily, rawPub } = calculateChannelTargets(c);
      const todayCheckState = (c.dailyChecklist && c.dailyChecklist[todayIso]) || {};

      let errorDetails = [];

      if (rawPub !== todayTarget) {
        if (rawPub > todayTarget) {
          errorDetails.push(`Public trên YouTube (${rawPub}) cao hơn Target (${todayTarget})`);
        } else {
          errorDetails.push(`Public trên YouTube (${rawPub}) thấp hơn Target (${todayTarget})`);
        }
      }

      if (activePhasePrivateDaily > 0 && !todayCheckState.private) {
        errorDetails.push(`Chưa bấm xác nhận "Đã riêng tư (${activePhasePrivateDaily})"`);
      }
      if (activePhaseDeleteDaily > 0 && !todayCheckState.delete) {
        errorDetails.push(`Chưa bấm xác nhận "Đã xóa (${activePhaseDeleteDaily})"`);
      }

      let sttHtml = `<span style="font-weight:800; color:#94a3b8;">${index + 1}</span>`;
      if (errorDetails.length > 0) {
        sttHtml = `
          <div class="warning-stt-badge"
               onmouseenter="window.showAuditTooltip(event, '${key}')"
               onmouseleave="window.hideAuditTooltip()"
               style="display:inline-flex; align-items:center; gap:4px; background:rgba(245,158,11,0.18); color:#d97706; padding:2px 8px; border-radius:99px; border:1px solid rgba(245,158,11,0.4); cursor:pointer;">
            <span style="font-weight:800; font-size:12px;">${index + 1}</span>
            <span style="font-size:12px;">⚠️</span>
          </div>
        `;
      }

      let hideDailyBadges = [];
      if (activePhasePrivateDaily > 0) {
        hideDailyBadges.push(`<span class="badge-hide-daily" style="background:#f3e8ff; color:#7c3aed; border:1px solid #d8b4fe; padding:2px 8px; border-radius:6px; font-weight:700; font-size:11px;">Riêng tư ${activePhasePrivateDaily}/ngày</span>`);
      }
      if (activePhaseDeleteDaily > 0) {
        hideDailyBadges.push(`<span class="badge-hide-daily" style="background:#fef2f2; color:#dc2626; border:1px solid #fca5a5; padding:2px 8px; border-radius:6px; font-weight:700; font-size:11px;">Xóa ${activePhaseDeleteDaily}/ngày</span>`);
      }
      
      const badgeContainerHtml = hideDailyBadges.length > 0 
        ? `<div style="display:flex; justify-content:center; gap:6px; flex-wrap:wrap;">${hideDailyBadges.join('')}</div>`
        : `<span class="badge-hide-daily" style="background:#f1f5f9; color:#64748b; border:1px solid #cbd5e1; padding:2px 8px; border-radius:6px; font-weight:700; font-size:11px;">Mặc định</span>`;

      const targetEndDisplay = activePhaseEndDate 
        ? `<b>${endPhaseTarget} Video</b> <span style="font-size: 10px; color: #94a3b8; font-weight: 600; display: block;">(${formatVnDisplayDate(activePhaseEndDate)})</span>`
        : `<b>${endPhaseTarget} Video</b>`;

      let checklistHtml = '';
      if (activePhasePrivateDaily === 0 && activePhaseDeleteDaily === 0) {
        checklistHtml = `<span class="px-3 py-1 bg-slate-800 text-slate-300 rounded-lg text-[10px] font-extrabold shadow-sm">Sẵn sàng</span>`;
      } else {
        let items = [];
        if (activePhasePrivateDaily > 0) {
          const checked = !!todayCheckState.private;
          const btnClass = checked 
            ? 'px-3 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black shadow-md transition-all active:scale-95 cursor-pointer'
            : 'px-3 py-1 bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-400 border border-purple-500/30 rounded-xl text-xs font-black transition-all active:scale-95 cursor-pointer';
          
          const labelText = checked ? `✓ Đã riêng tư (${activePhasePrivateDaily})` : `Riêng tư (${activePhasePrivateDaily})`;
          
          items.push(`
            <button type="button" class="${btnClass}" onclick="window.toggleChecklistProgress(event, '${key}', 'private')">
              ${labelText}
            </button>
          `);
        }
        if (activePhaseDeleteDaily > 0) {
          const checked = !!todayCheckState.delete;
          const btnClass = checked 
            ? 'px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black shadow-md transition-all active:scale-95 cursor-pointer'
            : 'px-3 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 rounded-xl text-xs font-black transition-all active:scale-95 cursor-pointer';
          
          const labelText = checked ? `✓ Đã xóa (${activePhaseDeleteDaily})` : `Xóa (${activePhaseDeleteDaily})`;

          items.push(`
            <button type="button" class="${btnClass}" onclick="window.toggleChecklistProgress(event, '${key}', 'delete')">
              ${labelText}
            </button>
          `);
        }
        checklistHtml = `<div style="display:flex; justify-content:center; align-items:center; gap:8px;">${items.join('')}</div>`;
      }

      const rowAnimClass = isInitialLoad ? 'animated-row' : '';
      const animationDelay = isInitialLoad ? (index * 0.05).toFixed(2) : 0;

      html += `
        <tr class="clickable-row ${rowAnimClass}" style="animation-delay: ${animationDelay}s;" onclick="window.openHistoryModal('${key}')">
          <td class="text-center py-3.5">${sttHtml}</td>
          
          <td class="py-3.5">
            <strong class="text-xs text-slate-800 dark:text-white block font-black hover:text-indigo-600 transition-colors">${c.title || c.name}</strong>
            <small class="text-[11px] text-slate-400 font-medium block mt-0.5">Staff: <b class="text-blue-600">${c.staff || '-'}</b> | Đăng video lúc ${c.uploadHour || 18}:00</small>
          </td>

          <td class="text-center py-3.5">${badgeContainerHtml}</td>

          <td class="text-center py-3.5">
            <b class="text-blue-600 text-xs font-black">${todayTarget} Video</b>
            <span style="font-size: 10px; color: #94a3b8; font-weight: 600; display: block;">(${formatVnDisplayDate(todayIso)})</span>
          </td>

          <td class="text-center py-3.5 text-purple-700 dark:text-purple-400 font-extrabold">${targetEndDisplay}</td>

          <td class="text-center py-3.5">${checklistHtml}</td>
        </tr>
      `;
    });

    tbody.innerHTML = html;
  }

  function renderTable() {
    const rowsTbody = document.getElementById('rows');
    const resultCountEl = document.getElementById('resultCount');
    const paginationInfoEl = document.getElementById('paginationInfo');
    const emptyStateEl = document.getElementById('emptyState');

    if (!rowsTbody) return;

    const user = getAuthUser() || {};
    const isAdmin = user.roleType === 'admin';

    const q = (document.getElementById('query')?.value || '').toLowerCase().trim();
    const netF = document.getElementById('networkFilter')?.value || '';
    const teamF = document.getElementById('teamFilter')?.value || '';
    const staffF = !isAdmin ? (user.name || '') : (document.getElementById('staffFilter')?.value || '');
    const statusF = document.getElementById('statusFilter')?.value || '';

    const keys = Object.keys(channelsData);
    const filteredKeys = keys.filter(key => {
      const c = channelsData[key];
      if (!c) return false;
      const matchQ = (c.title || c.name || '').toLowerCase().includes(q) || (c.handle || '').toLowerCase().includes(q) || (c.staff || '').toLowerCase().includes(q);
      const matchNet = !netF || c.network === netF;
      const matchTeam = !teamF || c.team === teamF;
      const matchStaff = !staffF || (c.staff || '').trim().toLowerCase() === staffF.trim().toLowerCase();
      const matchStatus = !statusF || c.status === statusF;
      return matchQ && matchNet && matchTeam && matchStaff && matchStatus;
    });

    const totalCount = filteredKeys.length;
    const totalPages = Math.ceil(totalCount / PAGE_SIZE) || 1;
    if (currentPage > totalPages) currentPage = totalPages;

    if (resultCountEl) resultCountEl.innerText = `${totalCount} kênh`;
    if (paginationInfoEl) paginationInfoEl.innerText = `${totalCount} kênh — Trang ${currentPage}/${totalPages}`;

    if (totalCount === 0) {
      rowsTbody.innerHTML = '';
      if (emptyStateEl) emptyStateEl.hidden = false;
      return;
    } else {
      if (emptyStateEl) emptyStateEl.hidden = true;
    }

    const startIndex = (currentPage - 1) * PAGE_SIZE;
    const pageKeys = filteredKeys.slice(startIndex, startIndex + PAGE_SIZE);
    const todayIso = formatIsoDate(new Date());

    let html = '';
    pageKeys.forEach((key, index) => {
      const stt = startIndex + index + 1;
      const c = channelsData[key];
      const privCount = Number(c.basePrivate || 0);

      const { todayTarget, endPhaseTarget, dailyUpload, activePhasePrivateDaily, activePhaseDeleteDaily, rawPub, displayPublic } = calculateChannelTargets(c);
      const todayCheckState = (c.dailyChecklist && c.dailyChecklist[todayIso]) || {};

      let errorDetails = [];

      if (rawPub !== todayTarget) {
        if (rawPub > todayTarget) {
          errorDetails.push(`Public trên YouTube (${rawPub}) cao hơn Target (${todayTarget})`);
        } else {
          errorDetails.push(`Public trên YouTube (${rawPub}) thấp hơn Target (${todayTarget})`);
        }
      }

      if (activePhasePrivateDaily > 0 && !todayCheckState.private) {
        errorDetails.push(`Chưa bấm xác nhận "Đã riêng tư (${activePhasePrivateDaily})"`);
      }
      if (activePhaseDeleteDaily > 0 && !todayCheckState.delete) {
        errorDetails.push(`Chưa bấm xác nhận "Đã xóa (${activePhaseDeleteDaily})"`);
      }

      let sttHtml = `${stt}`;
      if (errorDetails.length > 0) {
        sttHtml = `
          <div class="warning-stt-badge"
               onmouseenter="window.showAuditTooltip(event, '${key}')"
               onmouseleave="window.hideAuditTooltip()"
               style="display:inline-flex; align-items:center; gap:4px; background:rgba(245,158,11,0.15); color:#d97706; padding:2px 8px; border-radius:99px; border:1px solid rgba(245,158,11,0.3); cursor:pointer;">
            <span style="font-weight:800; font-size:12px;">${stt}</span>
            <span style="font-size:12px;">⚠️</span>
          </div>
        `;
      }

      const avatarHtml = c.avatarUrl 
        ? `<img class="channel-avatar-image" src="${c.avatarUrl}" alt="Avatar">`
        : `<div class="channel-avatar-placeholder">YT</div>`;

      let actionButtons = '';
      if (isAdmin) {
        actionButtons = `
          <button type="button" onclick="event.stopPropagation(); window.editChannel('${key}')" class="action-btn-edit">Sửa</button>
          <button type="button" onclick="event.stopPropagation(); window.deleteChannel('${key}')" class="action-btn-delete">Xóa</button>
        `;
      } else {
        actionButtons = `<span class="text-[11px] text-slate-400 font-semibold">Chỉ xem</span>`;
      }

      const rowAnimClass = isInitialLoad ? 'animated-row' : '';
      const animationDelay = isInitialLoad ? (index * 0.04).toFixed(2) : 0;

      html += `
        <tr class="clickable-row ${rowAnimClass}" data-channel-key="${key}" style="animation-delay: ${animationDelay}s;">
          <td style="text-align:center; font-weight:800; color:#94a3b8;">${sttHtml}</td>
          <td>
            <div class="channel-identity">
              ${avatarHtml}
              <div>
                <a class="channel-title-link hover:text-indigo-600 transition-colors" href="${c.url || '#'}" target="_blank" onclick="event.stopPropagation()">${c.title || c.name}</a>
                <small style="display:block; font-size:11px; margin-top:2px;">Staff: <b style="color:#2563eb;">${c.staff || '-'}</b> | Team: <b style="color:#10b981;">${c.team || 'SOL'}</b> | Đăng: <b>${c.uploadHour || 18}:00</b></small>
              </div>
            </div>
          </td>
          <td style="text-align:center;"><span class="stat-badge badge-public">${(c.status || 'RUNNING').toUpperCase()} (+${dailyUpload}/ngày)</span></td>
          <td style="text-align:center;"><span class="stat-badge badge-public display-public-val">${displayPublic} Video</span></td>
          <td style="text-align:center;"><span class="stat-badge" style="background:rgba(245,158,11,0.15); color:#f59e0b;">${privCount} Private</span></td>
          <td style="text-align:center;"><span class="stat-badge badge-target">${todayTarget} Video</span></td>
          <td style="text-align:center;"><span class="stat-badge badge-end">${endPhaseTarget} Video</span></td>
          <td style="text-align:center;">
            <button type="button" onclick="event.stopPropagation(); window.openHistoryModal('${key}')" class="button secondary hover:scale-105 transition-transform" style="min-height:28px; padding:4px 10px; font-size:11px;">Xem / Tạo đợt</button>
          </td>
          <td style="text-align:center;">
            <button type="button" onclick="event.stopPropagation(); window.connectOAuthChannel('${key}')" class="button primary hover:scale-105 transition-transform" style="min-height:28px; padding:4px 10px; font-size:11px;">Verify OAuth</button>
          </td>
          <td style="text-align:right;">${actionButtons}</td>
        </tr>
      `;
    });

    rowsTbody.innerHTML = html;
  }

  fetchServerChannels();
});