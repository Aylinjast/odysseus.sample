import { createStore } from './core/store.js';
import { runMigration } from './core/migration.js';
import {
  parseHashRoute,
  buildBreadcrumbs,
  getSeoMetadataForRoute,
  applyRouteSeoToDocument,
} from './core/router.js';
import {
  createThemePreferencesAdapter,
  createNotificationAdapter,
  createTimelineAdapter,
  createAiWidgetAdapter,
} from './core/legacy-adapters.js';
import { toPersianDigits } from './utils/date-calendar.js';
import { renderSidebar } from './ui/sidebar.js';
import {
  escapeHtml,
  translateErrorToPersian,
  showToast,
  openModal,
} from './ui/feedback.js';
import {
  openCreateOrgModal,
  openCreateDeptModal,
  openCreateTeamModal,
  openCreateProjectModal,
} from './views/entity-modals.js';
import { renderDashboardView } from './views/dashboards.js';
import { renderMigrationReviewView } from './views/migration-review.js';

const storage = window.localStorage;
const store = createStore({ storage });

const themePrefsAdapter = createThemePreferencesAdapter(store);
const notifAdapter = createNotificationAdapter(store);
const timelineAdapter = createTimelineAdapter(store);
const aiAdapter = createAiWidgetAdapter(store);

let isRolledBackSession = false;

function bootstrapStore() {
  const migRes = runMigration(storage);
  if (!migRes.ok) {
    showToast(translateErrorToPersian(migRes), { type: 'error', duration: 7000 });
  }
  const loadRes = store.load();
  if (!loadRes.ok) {
    showToast(translateErrorToPersian(loadRes), { type: 'error', duration: 7000 });
  }
}

function applyThemeAndCalendarUi(state) {
  const theme = state.userPreferences?.theme === 'dark' ? 'dark' : 'light';
  if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }

  const themeIcon = document.getElementById('themeToggleIcon');
  if (themeIcon) {
    themeIcon.className = theme === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
  }

  const cal = state.userPreferences?.calendarSystem === 'gregorian' ? 'gregorian' : 'jalali';
  const calLabel = document.getElementById('calendarToggleLabel');
  if (calLabel) {
    calLabel.textContent = cal === 'jalali' ? 'تقویم: شمسی' : 'تقویم: میلادی';
  }

  const avatarEl = document.getElementById('topbarUserAvatar');
  const firstUser = state.users?.[0];
  if (avatarEl) {
    avatarEl.textContent = firstUser?.name ? firstUser.name[0].toUpperCase() : 'ا';
    avatarEl.title = firstUser?.name ? `کاربر فعال: ${firstUser.name}` : 'فضای کاری اودیسئوس';
  }

  const notifs = notifAdapter.getNotifications();
  const notifBadge = document.getElementById('notifCountBadge');
  if (notifBadge) {
    notifBadge.hidden = notifs.length === 0;
    notifBadge.textContent = toPersianDigits(notifs.length);
  }
}

function renderBreadcrumbsUi(state, route) {
  const nav = document.getElementById('breadcrumbsNav');
  if (!nav) return;
  const crumbs = buildBreadcrumbs(state, route);
  nav.innerHTML = crumbs
    .map((c, idx) => {
      const sep = idx > 0 ? `<span class="breadcrumb-sep" aria-hidden="true">/</span>` : '';
      if (c.current) {
        return `${sep}<span class="breadcrumb-current" aria-current="page">${escapeHtml(c.label)}</span>`;
      }
      return `${sep}<a href="${escapeHtml(c.hash)}" class="breadcrumb-link">${escapeHtml(c.label)}</a>`;
    })
    .join('');
}

function renderApp() {
  const state = store.getState();
  const route = parseHashRoute(window.location.hash || '#/dashboard');

  applyThemeAndCalendarUi(state);
  applyRouteSeoToDocument(document, getSeoMetadataForRoute(state, route));
  renderBreadcrumbsUi(state, route);

  const sidebarModel = renderSidebar(
    document.getElementById('sidebarTreeContainer'),
    state,
    route,
    {
      onCreateOrg: () => openCreateOrgModal(store),
      onCreateDept: (orgId) => openCreateDeptModal(store, orgId),
      onCreateTeam: (orgId, deptId) => openCreateTeamModal(store, { orgId, deptId }),
      onCreateProject: (defaults) => openCreateProjectModal(store, defaults),
    },
  );

  const reviewBadge = document.getElementById('migrationReviewBadge');
  if (reviewBadge && sidebarModel) {
    reviewBadge.hidden = sidebarModel.pendingReviewCount === 0;
    reviewBadge.textContent = toPersianDigits(sidebarModel.pendingReviewCount);
  }

  document.getElementById('navMigrationReviewLink')?.classList.toggle(
    'active',
    route.name === 'migration-review',
  );
  document.getElementById('navPublicInfoLink')?.classList.toggle('active', route.name === 'public');

  const hero = {
    titleEl: document.getElementById('activeViewTitle'),
    subtitleEl: document.getElementById('activeViewSubtitle'),
    actionsEl: document.getElementById('activeViewActions'),
  };
  const container = document.getElementById('viewContainer');

  if (route.name === 'migration-review') {
    renderMigrationReviewView({
      state,
      store,
      storage,
      hero,
      container,
      rolledBack: isRolledBackSession,
      onAfterRollback: () => {
        isRolledBackSession = true;
        renderApp();
      },
      onRunMigrationAgain: () => {
        isRolledBackSession = false;
        store.load();
        renderApp();
      },
    });
  } else {
    renderDashboardView({ route, state, store, hero, container });
  }

  document.getElementById('appShell')?.classList.remove('mobile-sidebar-open');
}

function setupGlobalControls() {
  const shell = document.getElementById('appShell');

  document.getElementById('sidebarCollapseBtn')?.addEventListener('click', () => {
    shell.classList.toggle('sidebar-collapsed');
  });

  document.getElementById('mobileSidebarBtn')?.addEventListener('click', () => {
    shell.classList.add('mobile-sidebar-open');
  });

  document.getElementById('sidebarBackdrop')?.addEventListener('click', () => {
    shell.classList.remove('mobile-sidebar-open');
  });

  document.getElementById('themeToggleBtn')?.addEventListener('click', () => {
    const current = themePrefsAdapter.getPreferences().theme;
    const res = themePrefsAdapter.setTheme(current === 'dark' ? 'light' : 'dark');
    if (!res.ok) showToast(translateErrorToPersian(res), { type: 'error' });
  });

  document.getElementById('calendarToggleBtn')?.addEventListener('click', () => {
    const current = themePrefsAdapter.getPreferences().calendarSystem;
    const next = current === 'gregorian' ? 'jalali' : 'gregorian';
    const res = themePrefsAdapter.setCalendarSystem(next);
    if (!res.ok) {
      showToast(translateErrorToPersian(res), { type: 'error' });
      return;
    }
    showToast(
      next === 'jalali'
        ? 'نمایش تاریخ به تقویم هجری شمسی تغییر یافت.'
        : 'نمایش تاریخ به تقویم میلادی تغییر یافت.',
    );
  });

  document.getElementById('notificationsBtn')?.addEventListener('click', () => {
    const list = notifAdapter.getNotifications();
    openModal({
      title: 'اعلان‌های سامانه',
      bodyHtml: list.length
        ? list
            .map(
              (n) => `
            <div style="padding:10px 12px; background:var(--bg-body); border-radius:var(--radius-md); border-right:3px solid var(--primary-green);">
              <div>${escapeHtml(n.text)}</div>
              <div class="form-hint">${escapeHtml(n.time || '')}</div>
            </div>
          `,
            )
            .join('')
        : `<p class="form-hint">اعلان جدیدی وجود ندارد.</p>`,
      footerHtml: `
        ${list.length ? `<button type="button" class="btn-outline" id="clearNotifsBtn">پاک کردن همه</button>` : ''}
        <button type="button" class="btn-primary" id="closeNotifsBtn">بستن</button>
      `,
      onMount({ footerEl, closeModal }) {
        footerEl.querySelector('#closeNotifsBtn').addEventListener('click', closeModal);
        footerEl.querySelector('#clearNotifsBtn')?.addEventListener('click', () => {
          notifAdapter.clearAll();
          closeModal();
          showToast('همه اعلان‌ها پاک شدند.');
        });
      },
    });
  });

  document.getElementById('timelineBtn')?.addEventListener('click', () => {
    const entries = timelineAdapter.getTimeline();
    openModal({
      title: 'تایم‌لاین فعالیت‌ها',
      bodyHtml: entries.length
        ? entries
            .map(
              (item) => `
            <div style="padding:10px 12px; background:var(--bg-body); border-radius:var(--radius-md); border-right:3px solid var(--gold-accent);">
              <div style="display:flex; justify-content:space-between; font-size:12.5px;">
                <strong>${escapeHtml(item.actor || 'سیستم')}</strong>
                <span class="form-hint">${escapeHtml(item.time || '')}</span>
              </div>
              <div style="margin-top:4px;">${escapeHtml(item.action)}</div>
            </div>
          `,
            )
            .join('')
        : `<p class="form-hint">هنوز فعالیتی در تایم‌لاین ثبت نشده است.</p>`,
      footerHtml: `<button type="button" class="btn-primary" id="closeTimelineBtn">بستن</button>`,
      onMount({ footerEl, closeModal }) {
        footerEl.querySelector('#closeTimelineBtn').addEventListener('click', closeModal);
      },
    });
  });

  setupAiSupportWidget();
}

function setupAiSupportWidget() {
  const fab = document.getElementById('aiFabBtn');
  const widget = document.getElementById('aiChatWidget');
  const header = document.getElementById('aiWidgetHeader');
  const closeBtn = document.getElementById('aiWidgetCloseBtn');
  const form = document.getElementById('aiWidgetForm');
  const input = document.getElementById('aiWidgetInput');
  const messagesBox = document.getElementById('aiWidgetMessages');

  if (!fab || !widget) return;

  const savedPos = aiAdapter.getAiState().aiFabPos;
  if (savedPos && typeof savedPos.left === 'number' && typeof savedPos.top === 'number') {
    fab.style.left = `${Math.max(8, Math.min(window.innerWidth - 60, savedPos.left))}px`;
    fab.style.top = `${Math.max(8, Math.min(window.innerHeight - 60, savedPos.top))}px`;
    fab.style.right = 'auto';
    fab.style.bottom = 'auto';
  }

  let dragging = false;
  let moved = false;
  let sx = 0;
  let sy = 0;
  let ol = 0;
  let ot = 0;

  fab.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    fab.setPointerCapture(e.pointerId);
    dragging = true;
    moved = false;
    const rect = fab.getBoundingClientRect();
    sx = e.clientX;
    sy = e.clientY;
    ol = rect.left;
    ot = rect.top;
  });

  fab.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - sx;
    const dy = e.clientY - sy;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
    if (moved) {
      fab.style.left = `${Math.max(8, Math.min(window.innerWidth - fab.offsetWidth - 8, ol + dx))}px`;
      fab.style.top = `${Math.max(8, Math.min(window.innerHeight - fab.offsetHeight - 8, ot + dy))}px`;
      fab.style.right = 'auto';
      fab.style.bottom = 'auto';
    }
  });

  fab.addEventListener('pointerup', () => {
    if (!dragging) return;
    dragging = false;
    if (moved) {
      const rect = fab.getBoundingClientRect();
      aiAdapter.setFabPosition({ left: rect.left, top: rect.top });
    } else {
      widget.hidden = !widget.hidden;
    }
  });

  closeBtn?.addEventListener('click', () => {
    widget.hidden = true;
  });

  if (header) {
    let wDrag = false;
    let wsx = 0;
    let wsy = 0;
    let wol = 0;
    let wot = 0;
    header.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      wDrag = true;
      header.setPointerCapture(e.pointerId);
      const r = widget.getBoundingClientRect();
      wsx = e.clientX;
      wsy = e.clientY;
      wol = r.left;
      wot = r.top;
    });
    header.addEventListener('pointermove', (e) => {
      if (!wDrag) return;
      widget.style.left = `${Math.max(8, Math.min(window.innerWidth - widget.offsetWidth - 8, wol + (e.clientX - wsx)))}px`;
      widget.style.top = `${Math.max(8, Math.min(window.innerHeight - widget.offsetHeight - 8, wot + (e.clientY - wsy)))}px`;
      widget.style.right = 'auto';
      widget.style.bottom = 'auto';
    });
    header.addEventListener('pointerup', () => {
      wDrag = false;
    });
  }

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    messagesBox.insertAdjacentHTML('beforeend', `<div class="ai-msg user">${escapeHtml(text)}</div>`);
    input.value = '';
    setTimeout(() => {
      messagesBox.insertAdjacentHTML(
        'beforeend',
        `<div class="ai-msg bot">پیام شما در رابط شبیه‌سازی‌شده پشتیبانی اودیسئوس ثبت شد. اتصال واقعی به سرور در مراحل بک‌اند انجام خواهد شد.</div>`,
      );
      messagesBox.scrollTop = messagesBox.scrollHeight;
    }, 300);
    messagesBox.scrollTop = messagesBox.scrollHeight;
  });
}

bootstrapStore();
setupGlobalControls();
store.subscribe(() => renderApp());
window.addEventListener('hashchange', () => renderApp());
renderApp();