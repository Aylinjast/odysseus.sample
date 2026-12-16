/* =========================================================================
   گام ۳: هسته مرکزی، مدیریت State، احراز هویت، داشبورد دوحالته و پروفایل (core.js)
   ========================================================================= */

const STORAGE_KEY = 'odysseus_unified_enterprise_v1';

const JALALI_MONTHS = [
  { name: 'فروردین', days: 31 },
  { name: 'اردیبهشت', days: 31 },
  { name: 'خرداد', days: 31 },
  { name: 'تیر', days: 31 },
  { name: 'مرداد', days: 31 },
  { name: 'شهریور', days: 31 },
  { name: 'مهر', days: 30 },
  { name: 'آبان', days: 30 },
  { name: 'آذر', days: 30 },
  { name: 'دی', days: 30 },
  { name: 'بهمن', days: 30 },
  { name: 'اسفند', days: 29 }
];

const ALL_PERMISSIONS = [
  { key: 'create_project', label: 'ایجاد و حذف پروژه' },
  { key: 'approve_task', label: 'تایید نهایی تسک‌ها (مدیر)' },
  { key: 'manage_roles', label: 'مدیریت نقش‌ها و دسترسی‌ها' },
  { key: 'manage_depts', label: 'مدیریت دپارتمان‌های سازمان' },
  { key: 'run_ai_agent', label: 'اجرای AI Agent و تخصیص هوشمند' },
  { key: 'export_data', label: 'گرفتن خروجی و پشتیبان داده' }
];

const defaultState = {
  isAuthenticated: false,
  currentScreen: 'auth', // 'auth' | 'dashboard' | 'workspace'
  theme: 'light',
  isPersonalWorkspace: false,
  aiFabPos: null,

  // ۱. اطلاعات کاربر و پروفایل مهارتی (User Management)
  user: {
    name: 'Aylin',
    email: 'aylin@odysseus.ir',
    role: 'مدیر پروژه',
    department: 'تیم فنی و مهندسی',
    knowledgeLevel: 'Senior / ارشد',
    availableHours: 7,
    skills: ['Python', 'FastAPI', 'SQLAlchemy', 'طراحی رابط کاربری', 'مدیریت پروژه'],
    goals: 'توسعه کامل پلتفرم SaaS اودیسئوس و هوشمندسازی تخصیص تسک‌ها با AI Agent'
  },

  // ۲. اطلاعات سازمان و دسته‌بندی‌های داده (Organization & Data Management)
  organization: {
    name: 'سازمان فناوری ادیسه (Odysseus)',
    goal: 'افزایش ۴۰ درصدی بهره‌وری تیم‌ها با مدیریت هوشمند تسک‌ها',
    categories: ['توسعه بک‌اند', 'فرانت‌اند و UI/UX', 'هوش مصنوعی', 'زیرساخت و دیتابیس']
  },

  // ۳. دپارتمان‌های سازمان (Department Management)
  departments: [
    { id: 'dept-1', name: 'تیم فنی و مهندسی', head: 'Aylin', membersCount: 6, progress: 78 },
    { id: 'dept-2', name: 'تیم طراحی محصول', head: 'نیکا رحیمی', membersCount: 4, progress: 85 },
    { id: 'dept-3', name: 'دپارتمان هوش مصنوعی', head: 'آرمان محمدی', membersCount: 3, progress: 64 }
  ],

  // ۴. پروژه‌های عمومی و شخصی
  activeProjectId: 'proj-1',
  projects: [
    {
      id: 'proj-1',
      title: 'پروژه Odysseus',
      org: 'سازمان فناوری ادیسه',
      department: 'تیم فنی و مهندسی',
      scope: 'public',
      goal: 'پیاده‌سازی کامل فرانت‌اند یکپارچه و اتصال به بک‌اند FastAPI'
    },
    {
      id: 'proj-2',
      title: 'طراحی سیستم دیزاین سبز و طلایی',
      org: 'سازمان فناوری ادیسه',
      department: 'تیم طراحی محصول',
      scope: 'public',
      goal: 'یکپارچه‌سازی رابط کاربری صفحات داشبورد و بورد کانبان'
    },
    {
      id: 'proj-3',
      title: 'برنامه‌ریزی شخصی و مطالعه آلمانی',
      org: 'شخصی',
      department: 'شخصی',
      scope: 'personal',
      goal: 'تمرین روزانه گرامر، واژگان و تسک‌های فردی'
    }
  ],

  // ۵. صفحات (Sheets) و بورد کانبان (در ابتدا خالی طبق خواسته شما)
  activeSheetId: 'sheet-1',
  sheets: [
    {
      id: 'sheet-1',
      title: 'صفحه پیشفرض',
      lists: []
    }
  ],

  // ۶. گفتگوها و زمان‌های کاری
  activeChatId: null,
  chatAutoCounter: 0,
  chats: [],
  workTimes: [],

  // ۷. نقش‌ها، تیم‌ها و مجوزهای دسترسی (Role & Permissions - RBAC)
  selectedTeamId: 'team-admin',
  teams: [
    {
      id: 'team-admin',
      title: 'مدیر پروژه (Manager)',
      goal: 'هدایت اسپرینت‌ها، تایید نهایی تسک‌ها و نظارت بر عملکرد تیم',
      permissions: ['create_project', 'approve_task', 'manage_roles', 'manage_depts', 'run_ai_agent', 'export_data'],
      members: ['Aylin', 'آرمان محمدی']
    },
    {
      id: 'team-sup',
      title: 'ناظر کیفی (Supervisor)',
      goal: 'بررسی کیفیت خروجی‌ها و نظارت بر زمان‌های کاری',
      permissions: ['approve_task', 'run_ai_agent', 'export_data'],
      members: ['نیکا رحیمی']
    },
    {
      id: 'team-dev',
      title: 'توسعه‌دهنده (Developer)',
      goal: 'اجرای تسک‌های فنی و ثبت گزارش کار روزانه',
      permissions: ['run_ai_agent'],
      members: ['کیان حسینی', 'تارا کریمی']
    }
  ],

  allMembers: ['Aylin', 'آرمان محمدی', 'نیکا رحیمی', 'کیان حسینی', 'تارا کریمی'],

  // ۸. پروفایل مهارتی اعضا برای استفاده توسط AI Agent و Analytics
  memberProfiles: [
    { name: 'Aylin', role: 'مدیر پروژه', dept: 'تیم فنی و مهندسی', skills: ['Python', 'FastAPI', 'مدیریت پروژه', 'UI/UX'], capacityHours: 7, efficiency: 96 },
    { name: 'آرمان محمدی', role: 'مهندس بک‌اند و AI', dept: 'دپارتمان هوش مصنوعی', skills: ['Python', 'FastAPI', 'SQLAlchemy', 'PostgreSQL', 'AI'], capacityHours: 8, efficiency: 92 },
    { name: 'نیکا رحیمی', role: 'طراح ارشد محصول', dept: 'تیم طراحی محصول', skills: ['UI/UX', 'CSS3', 'طراحی سیستم', 'فرانت‌اند'], capacityHours: 6, efficiency: 94 },
    { name: 'کیان حسینی', role: 'توسعه‌دهنده فرانت‌اند', dept: 'تیم فنی و مهندسی', skills: ['JavaScript', 'HTML5', 'CSS3', 'SPA'], capacityHours: 8, efficiency: 88 },
    { name: 'تارا کریمی', role: 'تحلیلگر سیستم و تست', dept: 'تیم فنی و مهندسی', skills: ['تست و بررسی', 'مستندسازی', 'SQLite', 'تحلیل داده'], capacityHours: 7, efficiency: 90 }
  ],

  // ۹. تاریخچه اجرای هسته هوش مصنوعی (AI_Agent_Run Logs)
  aiAgentRuns: [
    {
      id: 'run-101',
      prompt: 'پیاده‌سازی مدل‌های دیتابیس SQLAlchemy و مهاجرت به PostgreSQL',
      suggestedAssignee: 'آرمان محمدی',
      complexity: 'زیاد',
      estimatedTime: '05:30:00',
      confidence: 95,
      reasoning: 'تطابق مستقیم با مهارت‌های SQLAlchemy، PostgreSQL و Python در پروفایل آرمان محمدی و داشتن ۸ ساعت ظرفیت روزانه.',
      createdAt: 'امروز - ۱۰:۳۰'
    }
  ],

  // ۱۰. نوتیفیکیشن‌ها و تایم‌لاین فعالیت‌ها
  notifications: [
    { id: 'n-1', text: 'هسته هوش مصنوعی Odysseus AI آماده تحلیل و تخصیص تسک‌های جدید است.', time: '۱۰ دقیقه پیش' },
    { id: 'n-2', text: 'پالت رنگی سبز (#7bb661) و طلایی (#b59a53) در تمام صفحات همگام‌سازی شد.', time: '۱ ساعت پیش' },
    { id: 'n-3', text: 'یادآوری: بررسی تسک‌های منتظر تایید مدیر در بورد پروژه.', time: 'امروز' }
  ],

  timeline: [
    { time: 'امروز - ۱۱:۲۰', actor: 'Odysseus AI', action: 'تحلیل مهارت‌های اعضای تیم و آماده‌سازی پیشنهادهای اسپرینت.' },
    { time: 'امروز - ۰۹:۴۵', actor: 'Aylin', action: 'ورود به پلتفرم یکپارچه اودیسئوس و بررسی داشبورد پروژه‌ها.' }
  ]
};

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...JSON.parse(JSON.stringify(defaultState)), ...parsed };
    }
  } catch (e) {}
  return JSON.parse(JSON.stringify(defaultState));
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {}
}

function toFaNum(num) {
  return String(num).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function getActiveProject() {
  return state.projects.find(p => p.id === state.activeProjectId) || state.projects[0];
}

function getActiveSheet() {
  return state.sheets.find(s => s.id === state.activeSheetId) || state.sheets[0];
}

function addTimelineLog(actor, action) {
  state.timeline.unshift({
    time: 'اکنون',
    actor: actor || state.user.name,
    action
  });
  saveState();
}

// ================= ۱. مدیریت تم روشن / تاریک در کل برنامه =================
function applyTheme() {
  const wsIcon = document.getElementById('themeIcon');
  const dashBtn = document.getElementById('dashThemeBtn');
  if (state.theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
    document.body.setAttribute('data-theme', 'dark');
    if (wsIcon) wsIcon.className = 'fa-solid fa-sun';
    if (dashBtn) dashBtn.innerHTML = '<i class="fa-solid fa-sun"></i>';
  } else {
    document.documentElement.removeAttribute('data-theme');
    document.body.removeAttribute('data-theme');
    if (wsIcon) wsIcon.className = 'fa-solid fa-moon';
    if (dashBtn) dashBtn.innerHTML = '<i class="fa-solid fa-moon"></i>';
  }
}

function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  saveState();
  applyTheme();
}

// ================= ۲. مسیریابی بین ۳ صفحه اصلی (Auth / Dashboard / Workspace) =================
function navigateToScreen(screenKey) {
  state.currentScreen = screenKey;
  document.querySelectorAll('.spa-screen').forEach(el => el.classList.remove('active-screen'));
  const target = document.getElementById(`screen-${screenKey}`);
  if (target) target.classList.add('active-screen');

  if (screenKey === 'dashboard') {
    renderDashboardView();
  } else if (screenKey === 'workspace') {
    renderUserProfileHeader();
    if (typeof renderTabs === 'function') renderTabs();
    if (typeof renderBoard === 'function') renderBoard();
    if (typeof renderChatSidebarList === 'function') renderChatSidebarList();
  }
  saveState();
}

function enterWorkspaceWithMenu(menuKey) {
  navigateToScreen('workspace');
  if (typeof switchMainMenu === 'function') {
    switchMainMenu(menuKey);
  }
}

// ================= ۳. منطق صفحات احراز هویت (Login / Forgot / Register) =================
function switchAuthCard(cardKey) {
  document.querySelectorAll('.auth-card').forEach(c => c.classList.remove('active-auth-card'));
  const map = {
    'login': 'auth-card-login',
    'forgot': 'auth-card-forgot',
    'forgot-success': 'auth-card-forgot-success',
    'register': 'auth-card-register'
  };
  const el = document.getElementById(map[cardKey]);
  if (el) el.classList.add('active-auth-card');
}

// ثبت فرم ورود
const loginFormEl = document.getElementById('loginForm');
if (loginFormEl) {
  loginFormEl.addEventListener('submit', function(e) {
    e.preventDefault();
    const uVal = document.getElementById('loginUsername').value.trim();
    const btn = document.getElementById('loginSubmitBtn');
    const orig = btn.innerText;

    btn.innerText = 'در حال ورود...';
    btn.style.opacity = '0.8';
    btn.style.pointerEvents = 'none';

    setTimeout(() => {
      btn.innerText = orig;
      btn.style.opacity = '1';
      btn.style.pointerEvents = 'auto';

      if (uVal) {
        state.user.name = uVal.includes('@') ? uVal.split('@')[0] : uVal;
      }
      state.isAuthenticated = true;
      addTimelineLog(state.user.name, 'ورود به حساب کاربری در پلتفرم اودیسئوس');
      navigateToScreen('dashboard');
    }, 500);
  });
}

function handleGoogleLogin() {
  state.user.name = 'Aylin';
  state.user.email = 'aylin@odysseus.ir';
  state.isAuthenticated = true;
  addTimelineLog('Aylin', 'ورود از طریق حساب Google');
  navigateToScreen('dashboard');
}

// ثبت فرم بازیابی رمز عبور -> رفتن به کارت تایید پردازش (Forget password 2)
const resetFormEl = document.getElementById('resetForm');
if (resetFormEl) {
  resetFormEl.addEventListener('submit', function(e) {
    e.preventDefault();
    const btn = document.getElementById('resetSubmitBtn');
    const orig = btn.innerText;
    btn.innerText = 'در حال ارسال...';
    btn.style.opacity = '0.8';

    setTimeout(() => {
      btn.innerText = orig;
      btn.style.opacity = '1';
      switchAuthCard('forgot-success');
    }, 600);
  });
}

// ثبت فرم ایجاد حساب کاربری جدید
const regFormEl = document.getElementById('registerForm');
if (regFormEl) {
  regFormEl.addEventListener('submit', function(e) {
    e.preventDefault();
    const name = document.getElementById('regName').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const role = document.getElementById('regRole').value;

    if (name) state.user.name = name;
    if (email) state.user.email = email;
    state.user.role = role;
    if (!state.allMembers.includes(state.user.name)) {
      state.allMembers.push(state.user.name);
    }
    state.isAuthenticated = true;
    addTimelineLog(state.user.name, `ایجاد حساب کاربری جدید با نقش «${role}»`);
    navigateToScreen('dashboard');
  });
}

function logoutToAuth() {
  const drop = document.getElementById('profileDropdown');
  if (drop) drop.classList.remove('show');
  state.isAuthenticated = false;
  saveState();
  switchAuthCard('login');
  navigateToScreen('auth');
}

function handleLogout() {
  logoutToAuth();
}

// ================= ۴. منطق داشبورد یکپارچه دوحالته (عمومی و شخصی) =================
function toggleDashDrawer(force) {
  const sidebar = document.getElementById('dashDrawerSidebar');
  const overlay = document.getElementById('dashSidebarOverlay');
  if (!sidebar || !overlay) return;
  const isAct = typeof force === 'boolean' ? force : !sidebar.classList.contains('active');
  sidebar.classList.toggle('active', isAct);
  overlay.classList.toggle('active', isAct);
}

function handleWorkspaceModeToggle(isPersonal) {
  state.isPersonalWorkspace = !!isPersonal;
  saveState();
  renderDashboardView();
}

function renderDashboardView() {
  renderUserProfileHeader();

  const sw = document.getElementById('personalWorkspaceSwitch');
  const wrap = document.getElementById('workspaceToggleWrap');
  if (sw) sw.checked = !!state.isPersonalWorkspace;
  if (wrap) {
    wrap.classList.toggle('active', !!state.isPersonalWorkspace);
    wrap.title = state.isPersonalWorkspace ? 'بازگشت به فضای عمومی' : 'ورود به فضای شخصی';
  }

  const welcomeTitle = document.getElementById('dashWelcomeTitle');
  const welcomeCard = document.getElementById('dashWelcomeCard');
  const sectionTitle = document.getElementById('dashSectionTitle');
  const notifBadge = document.getElementById('drawerNotifBadge');

  if (notifBadge) notifBadge.textContent = toFaNum(state.notifications.length);

  if (state.isPersonalWorkspace) {
    if (welcomeTitle) welcomeTitle.textContent = 'فضای شخصی شما';
    if (welcomeCard) welcomeCard.style.display = 'none';
    if (sectionTitle) {
      sectionTitle.innerHTML = `
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
        پروژه‌های شخصی
      `;
    }
  } else {
    if (welcomeTitle) welcomeTitle.textContent = `به اودیسئوس خوش آمدید، ${state.user.name}`;
    if (welcomeCard) welcomeCard.style.display = 'flex';
    if (sectionTitle) {
      sectionTitle.innerHTML = `
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
        پروژه‌های عمومی (${escapeHtml(state.organization.name)})
      `;
    }
  }

  renderDashboardProjects();
}

function renderDashboardProjects() {
  const grid = document.getElementById('dashProjectsGrid');
  if (!grid) return;

  const q = (document.getElementById('dashSearchInput')?.value || '').trim().toLowerCase();
  const targetScope = state.isPersonalWorkspace ? 'personal' : 'public';

  const filtered = state.projects.filter(p => {
    const scope = p.scope || 'public';
    if (scope !== targetScope) return false;
    if (!q) return true;
    return p.title.toLowerCase().includes(q) ||
           (p.department || '').toLowerCase().includes(q) ||
           (p.goal || '').toLowerCase().includes(q);
  });

  const countLabel = document.getElementById('dashProjectsCountLabel');
  if (countLabel) countLabel.textContent = `${toFaNum(filtered.length)} پروژه`;

  const cardsHtml = filtered.map(p => `
    <div class="dash-project-card" onclick="openProjectFromDashboard('${p.id}')">
      <div class="task-header">
        <span class="task-title">${escapeHtml(p.title)}</span>
        ${state.projects.length > 1 ? `<button class="corner-close-btn" title="حذف پروژه" onclick="deleteDashboardProject(event, '${p.id}')">×</button>` : ''}
      </div>
      <p style="font-size:13px; color:var(--text-muted); line-height:1.5;">
        ${escapeHtml(p.goal || 'فضای کاری پروژه در پلتفرم اودیسئوس')}
      </p>
      <div class="task-meta">
        <span class="task-badge">${escapeHtml(p.department || (p.scope === 'personal' ? 'خصوصی' : 'عمومی'))}</span>
        <div class="user-avatar" style="width:28px; height:28px; font-size:12px;">${(state.user.name || 'A')[0].toUpperCase()}</div>
      </div>
    </div>
  `).join('');

  const createLabel = state.isPersonalWorkspace ? 'ایجاد پروژه شخصی جدید' : 'ایجاد تسک / پروژه جدید';
  const createBadge = state.isPersonalWorkspace ? 'خصوصی' : 'برچسب سازمانی';

  const createCardHtml = `
    <div class="dash-project-card create-task-card" onclick="openCreateProjectModal()">
      <div style="display: flex; flex-direction: column; height: 100%; justify-content: center; gap: 16px;">
        <div style="display: flex; align-items: center; justify-content: center; gap: 8px; color: var(--primary-green); font-weight: 700; font-size: 16px;">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          ${createLabel}
        </div>
        <div class="task-meta" style="margin-top: 10px; border-top: 1px dashed var(--border-color); padding-top: 16px; opacity: 0.9;">
          <span class="task-badge">${createBadge}</span>
          <div class="user-avatar" style="width:28px; height:28px; font-size:16px; background-color:#b59a53;">+</div>
        </div>
      </div>
    </div>
  `;

  grid.innerHTML = cardsHtml + createCardHtml;
}

function openProjectFromDashboard(projId) {
  state.activeProjectId = projId;
  saveState();
  navigateToScreen('workspace');
  if (typeof switchMainMenu === 'function') {
    switchMainMenu('tasks');
  }
}

function openCreateProjectModal() {
  const modal = document.getElementById('createProjectModal');
  const titleEl = document.getElementById('createProjModalTitle');
  const deptSel = document.getElementById('newDashProjDept');

  document.getElementById('newDashProjTitle').value = '';
  document.getElementById('newDashProjGoal').value = '';

  if (state.isPersonalWorkspace) {
    titleEl.textContent = 'ایجاد پروژه شخصی جدید';
    deptSel.innerHTML = `<option value="شخصی">شخصی (فقط برای خودم)</option>`;
  } else {
    titleEl.textContent = 'ایجاد پروژه جدید';
    deptSel.innerHTML = state.departments.map(d => `<option value="${escapeHtml(d.name)}">${escapeHtml(d.name)}</option>`).join('') +
                        `<option value="شخصی">شخصی</option>`;
  }

  modal.classList.add('active');
  setTimeout(() => document.getElementById('newDashProjTitle').focus(), 80);
}

function closeCreateProjectModal() {
  document.getElementById('createProjectModal').classList.remove('active');
}

function loadSampleProjectTemplate() {
  document.getElementById('newDashProjTitle').value = state.isPersonalWorkspace
    ? 'برنامه توسعه فردی و مطالعه'
    : 'اسپرینت توسعه ماژول هوش مصنوعی';
  document.getElementById('newDashProjGoal').value = 'تحویل قابلیت‌های کلیدی در بازه دو هفته‌ای';
}

function submitCreateDashboardProject() {
  const inp = document.getElementById('newDashProjTitle');
  const title = inp.value.trim();
  if (!title) return inp.focus();

  const dept = document.getElementById('newDashProjDept').value;
  const goal = document.getElementById('newDashProjGoal').value.trim();
  const isPers = state.isPersonalWorkspace || dept === 'شخصی';

  const newProj = {
    id: 'proj-' + Date.now(),
    title,
    org: isPers ? 'شخصی' : state.organization.name,
    department: dept,
    scope: isPers ? 'personal' : 'public',
    goal: goal || 'پروژه تعریف‌شده در اودیسئوس'
  };

  state.projects.push(newProj);
  state.activeProjectId = newProj.id;
  addTimelineLog(state.user.name, `ایجاد پروژه جدید «${title}»`);
  closeCreateProjectModal();
  renderDashboardView();
}

function deleteDashboardProject(e, projId) {
  if (e) e.stopPropagation();
  if (state.projects.length <= 1) return;
  state.projects = state.projects.filter(p => p.id !== projId);
  if (state.activeProjectId === projId) {
    state.activeProjectId = state.projects[0].id;
  }
  saveState();
  renderDashboardView();
}

// ================= ۵. مدیریت پروفایل جامع و مهارت‌های کاربر =================
function renderUserProfileHeader() {
  const initial = (state.user.name || 'A')[0].toUpperCase();
  const hAvatar = document.getElementById('headerAvatar');
  const dAvatar = document.getElementById('dashUserAvatar');
  const pName = document.getElementById('profDropName');
  const pEmail = document.getElementById('profDropEmail');
  const sTitle = document.getElementById('sidebarProjectTitle');

  if (hAvatar) hAvatar.textContent = initial;
  if (dAvatar) dAvatar.textContent = initial;
  if (pName) pName.textContent = state.user.name;
  if (pEmail) pEmail.textContent = `${state.user.role} | ${state.user.email}`;

  const activeProj = getActiveProject();
  if (sTitle && activeProj) sTitle.textContent = activeProj.title;
}

function toggleProfileDropdown() {
  document.getElementById('profileDropdown').classList.toggle('show');
}

function openProfileEditModal() {
  const drop = document.getElementById('profileDropdown');
  if (drop) drop.classList.remove('show');

  document.getElementById('editProfileNameInput').value = state.user.name || '';
  document.getElementById('editProfileEmailInput').value = state.user.email || '';
  document.getElementById('editProfileRoleSelect').value = state.user.role || 'مدیر پروژه';
  document.getElementById('editProfileKnowledgeSelect').value = state.user.knowledgeLevel || 'Senior / ارشد';
  document.getElementById('editProfileHoursInput').value = state.user.availableHours || 7;
  document.getElementById('editProfileGoalsInput').value = state.user.goals || '';

  const deptSel = document.getElementById('editProfileDeptSelect');
  if (deptSel) {
    deptSel.innerHTML = state.departments.map(d =>
      `<option value="${escapeHtml(d.name)}" ${d.name === state.user.department ? 'selected' : ''}>${escapeHtml(d.name)}</option>`
    ).join('');
  }

  renderUserSkillsChips();
  document.getElementById('profileModalOverlay').classList.add('show');
}

function closeProfileModal() {
  document.getElementById('profileModalOverlay').classList.remove('show');
}

function renderUserSkillsChips() {
  const wrap = document.getElementById('userSkillsTags');
  if (!wrap) return;
  state.user.skills = state.user.skills || [];
  wrap.innerHTML = state.user.skills.map((sk, idx) => `
    <span class="skill-chip">
      ${escapeHtml(sk)}
      <button type="button" style="color:var(--danger); font-weight:bold;" onclick="removeUserSkill(${idx})">×</button>
    </span>
  `).join('');
}

function addUserSkill() {
  const inp = document.getElementById('newSkillInput');
  const val = inp.value.trim();
  if (!val) return;
  state.user.skills = state.user.skills || [];
  if (!state.user.skills.includes(val)) {
    state.user.skills.push(val);
  }
  inp.value = '';
  renderUserSkillsChips();
}

function removeUserSkill(idx) {
  state.user.skills.splice(idx, 1);
  renderUserSkillsChips();
}

function saveProfileChanges() {
  const name = document.getElementById('editProfileNameInput').value.trim();
  const email = document.getElementById('editProfileEmailInput').value.trim();
  if (name) state.user.name = name;
  if (email) state.user.email = email;
  state.user.role = document.getElementById('editProfileRoleSelect').value;
  state.user.department = document.getElementById('editProfileDeptSelect').value;
  state.user.knowledgeLevel = document.getElementById('editProfileKnowledgeSelect').value;
  state.user.availableHours = Number(document.getElementById('editProfileHoursInput').value) || 7;
  state.user.goals = document.getElementById('editProfileGoalsInput').value.trim();

  // به‌روزرسانی پروفایل در لیست اعضای تیم برای AI Agent
  const existingProf = state.memberProfiles.find(m => m.name === state.user.name);
  if (existingProf) {
    existingProf.role = state.user.role;
    existingProf.dept = state.user.department;
    existingProf.skills = [...state.user.skills];
    existingProf.capacityHours = state.user.availableHours;
  }

  saveState();
  renderUserProfileHeader();
  if (state.currentScreen === 'dashboard') renderDashboardView();
  closeProfileModal();
}

// ================= ۶. مودال جابجایی پروژه‌ها در فضای کاری =================
function openProjectSwitcherModal() {
  renderProjectsModalList();
  document.getElementById('projectModalOverlay').classList.add('show');
}

function closeProjectModal() {
  document.getElementById('projectModalOverlay').classList.remove('show');
}

function renderProjectsModalList() {
  const box = document.getElementById('projectsListContainer');
  if (!box) return;
  box.innerHTML = state.projects.map(p => `
    <div style="display:flex; align-items:center; justify-content:space-between; padding:10px 14px; border-radius:var(--radius-md); border:1px solid ${p.id === state.activeProjectId ? 'var(--primary-green)' : 'var(--border-color)'}; background:${p.id === state.activeProjectId ? 'var(--green-soft)' : 'var(--bg-body)'}; cursor:pointer;">
      <span style="font-weight:700; flex:1;" onclick="selectProject('${p.id}')">${escapeHtml(p.title)} <small style="color:var(--text-muted);">(${escapeHtml(p.department || 'عمومی')})</small></span>
      ${state.projects.length > 1 ? `<button class="corner-close-btn" title="حذف پروژه" onclick="deleteProject('${p.id}')">×</button>` : ''}
    </div>
  `).join('');
}

function createNewProject() {
  const inp = document.getElementById('newProjectTitleInput');
  const title = inp.value.trim();
  if (!title) return inp.focus();
  const newProj = {
    id: 'proj-' + Date.now(),
    title,
    org: state.organization.name,
    department: state.user.department,
    scope: 'public',
    goal: 'پروژه جدید سازمانی'
  };
  state.projects.push(newProj);
  state.activeProjectId = newProj.id;
  inp.value = '';
  saveState();
  renderUserProfileHeader();
  renderProjectsModalList();
}

function selectProject(projId) {
  state.activeProjectId = projId;
  saveState();
  renderUserProfileHeader();
  closeProjectModal();
}

function deleteProject(projId) {
  if (state.projects.length <= 1) return;
  state.projects = state.projects.filter(p => p.id !== projId);
  if (state.activeProjectId === projId) state.activeProjectId = state.projects[0].id;
  saveState();
  renderUserProfileHeader();
  renderProjectsModalList();
}

// ================= ۷. مودال‌های نوتیفیکیشن و تایم‌لاین =================
function openNotificationsModal() {
  const body = document.getElementById('notificationsListBody');
  if (!state.notifications.length) {
    body.innerHTML = `<div style="text-align:center; color:var(--text-muted); padding:20px;">هیچ نوتیفیکیشن جدیدی وجود ندارد.</div>`;
  } else {
    body.innerHTML = state.notifications.map((n, idx) => `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; padding:10px 14px; background:var(--bg-body); border-radius:var(--radius-md); border-right:4px solid var(--primary-green);">
        <div>
          <div style="font-size:13.5px;">${escapeHtml(n.text)}</div>
          <div style="font-size:11.5px; color:var(--text-muted); margin-top:4px;">${escapeHtml(n.time)}</div>
        </div>
        <button class="corner-close-btn" onclick="state.notifications.splice(${idx},1); saveState(); openNotificationsModal(); renderDashboardView();">×</button>
      </div>
    `).join('');
  }
  document.getElementById('notificationsModal').classList.add('active');
}

function clearAllNotifications() {
  state.notifications = [];
  saveState();
  openNotificationsModal();
  renderDashboardView();
}

function openTimelineModal() {
  const body = document.getElementById('timelineListBody');
  body.innerHTML = state.timeline.map(item => `
    <div style="padding:10px 14px; border-right:3px solid var(--gold-accent); background:var(--bg-body); border-radius:var(--radius-md);">
      <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px;">
        <strong style="color:var(--dark-green);">${escapeHtml(item.actor)}</strong>
        <span style="color:var(--text-muted);">${escapeHtml(item.time)}</span>
      </div>
      <div style="font-size:13.5px;">${escapeHtml(item.action)}</div>
    </div>
  `).join('');
  document.getElementById('timelineModal').classList.add('active');
}

// ================= ۸. ویجت چت شناور سراسری «تماس با ما» (Draggable) =================
function toggleAiChatWidget(forceState) {
  const w = document.getElementById('aiChatWidget');
  if (typeof forceState === 'boolean') {
    w.classList.toggle('show', forceState);
  } else {
    w.classList.toggle('show');
  }
  if (w.classList.contains('show')) {
    positionWidgetNearFab();
  }
}

function positionWidgetNearFab() {
  const fab = document.getElementById('aiFabBtn');
  const widget = document.getElementById('aiChatWidget');
  const rect = fab.getBoundingClientRect();
  const wWidth = 345;
  const wHeight = 425;

  let left = rect.left;
  if (left + wWidth > window.innerWidth - 12) left = window.innerWidth - wWidth - 12;
  if (left < 12) left = 12;

  let top = rect.top - wHeight - 12;
  if (top < 12) top = rect.bottom + 12;
  if (top + wHeight > window.innerHeight - 12) top = Math.max(12, window.innerHeight - wHeight - 12);

  widget.style.left = left + 'px';
  widget.style.top = top + 'px';
  widget.style.bottom = 'auto';
  widget.style.right = 'auto';
}

function setupDraggableAiChat() {
  const fab = document.getElementById('aiFabBtn');
  const widget = document.getElementById('aiChatWidget');
  const header = document.getElementById('aiWidgetHeader');

  if (state.aiFabPos && typeof state.aiFabPos.left === 'number' && typeof state.aiFabPos.top === 'number') {
    const clampedL = Math.max(10, Math.min(window.innerWidth - 66, state.aiFabPos.left));
    const clampedT = Math.max(10, Math.min(window.innerHeight - 66, state.aiFabPos.top));
    fab.style.left = clampedL + 'px';
    fab.style.top = clampedT + 'px';
    fab.style.bottom = 'auto';
    fab.style.right = 'auto';
  }

  let fabDragging = false, fabMoved = false, startX = 0, startY = 0, origLeft = 0, origTop = 0;

  function onFabDown(clientX, clientY) {
    fabDragging = true; fabMoved = false;
    const rect = fab.getBoundingClientRect();
    startX = clientX; startY = clientY; origLeft = rect.left; origTop = rect.top;
  }

  function onFabMove(clientX, clientY) {
    if (!fabDragging) return;
    const dx = clientX - startX, dy = clientY - startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) fabMoved = true;
    if (fabMoved) {
      fab.style.left = Math.max(8, Math.min(window.innerWidth - fab.offsetWidth - 8, origLeft + dx)) + 'px';
      fab.style.top = Math.max(8, Math.min(window.innerHeight - fab.offsetHeight - 8, origTop + dy)) + 'px';
      fab.style.bottom = 'auto'; fab.style.right = 'auto';
    }
  }

  function onFabUp() {
    if (!fabDragging) return;
    fabDragging = false;
    if (fabMoved) {
      const rect = fab.getBoundingClientRect();
      state.aiFabPos = { left: rect.left, top: rect.top };
      saveState();
    } else {
      toggleAiChatWidget();
    }
  }

  fab.addEventListener('mousedown', e => { if (e.button === 0) { e.preventDefault(); onFabDown(e.clientX, e.clientY); } });
  window.addEventListener('mousemove', e => onFabMove(e.clientX, e.clientY));
  window.addEventListener('mouseup', onFabUp);

  fab.addEventListener('touchstart', e => { const t = e.touches[0]; onFabDown(t.clientX, t.clientY); }, { passive: true });
  window.addEventListener('touchmove', e => { if (fabDragging) { const t = e.touches[0]; onFabMove(t.clientX, t.clientY); } }, { passive: true });
  window.addEventListener('touchend', onFabUp);

  let winDragging = false, wStartX = 0, wStartY = 0, wOrigLeft = 0, wOrigTop = 0;
  function onWinDown(clientX, clientY) {
    winDragging = true;
    const rect = widget.getBoundingClientRect();
    wStartX = clientX; wStartY = clientY; wOrigLeft = rect.left; wOrigTop = rect.top;
  }
  function onWinMove(clientX, clientY) {
    if (!winDragging) return;
    widget.style.left = Math.max(8, Math.min(window.innerWidth - widget.offsetWidth - 8, wOrigLeft + (clientX - wStartX))) + 'px';
    widget.style.top = Math.max(8, Math.min(window.innerHeight - widget.offsetHeight - 8, wOrigTop + (clientY - wStartY))) + 'px';
    widget.style.bottom = 'auto'; widget.style.right = 'auto';
  }

  header.addEventListener('mousedown', e => { if (!e.target.closest('button')) { e.preventDefault(); onWinDown(e.clientX, e.clientY); } });
  window.addEventListener('mousemove', e => onWinMove(e.clientX, e.clientY));
  window.addEventListener('mouseup', () => { winDragging = false; });
}

function sendAiWidgetMessage() {
  const inp = document.getElementById('aiWidgetInput');
  const text = inp.value.trim();
  if (!text) return;

  const box = document.getElementById('aiWidgetMessages');
  box.innerHTML += `<div class="ai-msg user">${escapeHtml(text)}</div>`;
  inp.value = '';

  setTimeout(() => {
    box.innerHTML += `<div class="ai-msg bot">درخواست شما در هسته پشتیبانی هوشمند <b>Odysseus Core</b> ثبت شد. برای تحلیل تخصصی تسک‌ها و پیشنهاد مسئول کار، می‌توانید از منوی «هسته هوشمند (AI Agent)» در سایدبار پروژه نیز استفاده کنید.</div>`;
    box.scrollTop = box.scrollHeight;
  }, 400);
  box.scrollTop = box.scrollHeight;
}

// ================= ۹. منوی راست‌کلیک اختصاصی (Context Menu) =================
function showContextMenu(e, items) {
  e.preventDefault();
  e.stopPropagation();
  const menu = document.getElementById('customContextMenu');
  menu.innerHTML = items.map((item, idx) => `
    <div class="context-menu-item ${item.danger ? 'danger' : ''}" id="ctx-item-${idx}">
      <i class="${item.icon}"></i>
      <span>${item.label}</span>
    </div>
  `).join('');

  menu.classList.add('show');
  const menuW = 195, menuH = items.length * 38 + 12;
  let posX = e.clientX, posY = e.clientY;
  if (posX + menuW > window.innerWidth) posX = window.innerWidth - menuW - 8;
  if (posY + menuH > window.innerHeight) posY = window.innerHeight - menuH - 8;

  menu.style.left = Math.max(8, posX) + 'px';
  menu.style.top = Math.max(8, posY) + 'px';

  items.forEach((item, idx) => {
    document.getElementById(`ctx-item-${idx}`).onclick = () => {
      closeContextMenu();
      item.action();
    };
  });
}

function closeContextMenu() {
  const menu = document.getElementById('customContextMenu');
  if (menu) menu.classList.remove('show');
}