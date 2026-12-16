import { toPersianDigits } from '../utils/date-calendar.js';

export function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    '\'': '&#39;',
  }[ch]));
}

const ERROR_MESSAGES_FA = Object.freeze({
  INVALID_NAME: 'وارد کردن نام معتبر الزامی است.',
  INVALID_TITLE: 'وارد کردن عنوان معتبر الزامی است.',
  INVALID_SCOPE: 'نوع دامنه انتخاب‌شده معتبر نیست.',
  INVALID_SCOPE_TYPE: 'نوع سطح دسترسی انتخاب‌شده معتبر نیست.',
  INVALID_ORGANIZATION: 'سازمان انتخاب‌شده وجود ندارد.',
  INVALID_DEPARTMENT: 'دپارتمان انتخاب‌شده وجود ندارد.',
  INVALID_TEAM: 'تیم انتخاب‌شده وجود ندارد.',
  INVALID_OWNER: 'کاربر مالک انتخاب‌شده معتبر نیست.',
  INVALID_MANAGER: 'مدیر انتخاب‌شده معتبر نیست.',
  INVALID_LEADER: 'رهبر تیم انتخاب‌شده معتبر نیست.',
  INVALID_USER: 'کاربر انتخاب‌شده وجود ندارد.',
  INVALID_ROLE: 'نقش انتخاب‌شده وجود ندارد.',
  NOT_FOUND: 'مورد درخواستی یافت نشد.',
  DEPT_ORG_MISMATCH: 'دپارتمان انتخاب‌شده متعلق به این سازمان نیست.',
  SCOPE_TYPE_ROLE_MISMATCH: 'سطح نقش انتخاب‌شده با سطح عضویت (سازمان، دپارتمان یا تیم) هم‌خوانی ندارد.',
  JUNCTION_MIN_TWO_TEAMS: 'برای اشتراک‌گذاری میان چند تیم باید حداقل ۲ تیم متمایز انتخاب کنید؛ برای یک تیم از انتخاب تک‌تیمی استفاده کنید.',
  BOTH_TEAM_ID_AND_JUNCTION: 'امکان ثبت هم‌زمان تک‌تیمی و چندتیمی وجود ندارد.',
  DUPLICATE_SHARED_TEAM_ID: 'تیم تکراری در فهرست تیم‌های مشترک وجود دارد.',
  PERSONAL_PROJECT_CANNOT_HAVE_TEAMS: 'پروژه‌های شخصی نمی‌توانند به سازمان، دپارتمان یا تیم متصل شوند.',
  TEAM_ALREADY_ASSIGNED: 'این تیم از قبل به این مورد متصل شده است.',
  TEAM_NOT_ASSIGNED: 'این تیم به این مورد متصل نیست.',
  TEAM_IN_USE_BY_TASKS: 'امکان حذف این تیم از پروژه وجود ندارد زیرا یک یا چند تسک هنوز به این تیم متصل هستند.',
  INVALID_STATUS: 'وضعیت تسک معتبر نیست (فقط برای انجام، در حال انجام یا انجام‌شده مجاز است).',
  INVALID_DUE_DATE: 'تاریخ سررسید واردشده معتبر نیست.',
  EXPLICIT_TARGET_PROJECT_REQUIRED: 'برای تعیین تکلیف تسک بدون پروژه باید یک پروژه معتبر انتخاب کنید.',
  EXPLICIT_SCOPE_TYPE_REQUIRED: 'برای تبدیل به نقش، انتخاب صریح سطح دسترسی (سازمان، دپارتمان یا تیم) الزامی است.',
  EXPLICIT_PERMISSIONS_REQUIRED: 'فهرست مجوزهای نقش باید به‌صورت صریح مشخص شود.',
  EXPLICIT_VALID_ORG_DEPT_REQUIRED: 'برای تبدیل به تیم سازمانی باید سازمان و دپارتمان هم‌خوان و معتبر انتخاب کنید.',
  QUOTA_EXCEEDED: 'فضای ذخیره‌سازی مرورگر (LocalStorage) پر شده است. لطفاً پیش از ادامه از داده‌ها نسخه پشتیبان بگیرید.',
  CORRUPTED_LEGACY_SOURCE: 'ساختار داده‌های قدیمی آسیب دیده و قابل خواندن نیست.',
  BACKUP_NOT_FOUND: 'نسخه پشتیبان پیش از انتقال یافت نشد.',
  BACKUP_INTEGRITY_FAILED: 'اعتبارسنجی نسخه پشتیبان با خطا مواجه شد و عملیات بازگشت متوقف گردید.',
  STORAGE_UNAVAILABLE: 'دسترسی به حافظه مرورگر ممکن نیست.',
  P_3_DEPT_ORG_MISMATCH: 'دپارتمان انتخاب‌شده متعلق به سازمان پروژه نیست.',
  P_3_TEAM_DEPT_MISMATCH: 'تیم انتخاب‌شده متعلق به دپارتمان پروژه نیست.',
  P_3_TEAM_ORG_MISMATCH: 'تیم انتخاب‌شده متعلق به سازمان پروژه نیست.',
  P_5_SHARED_TEAM_ORG_MISMATCH: 'همه تیم‌های مشترک باید متعلق به سازمان پروژه باشند.',
  P_5_SHARED_TEAM_DEPT_MISMATCH: 'همه تیم‌های مشترک باید متعلق به دپارتمان پروژه باشند.',
  T_4_TEAM_OUTSIDE_SINGLE_TEAM_PROJECT: 'تیم تسک با تیم پروژه تک‌تیمی هم‌خوانی ندارد.',
  T_4_TEAM_OUTSIDE_SHARED_PROJECT: 'تیم تسک جزو تیم‌های مجاز این پروژه مشترک نیست.',
  T_4_TEAM_OUTSIDE_PROJECT_DEPT: 'تیم تسک متعلق به دپارتمان پروژه نیست.',
  T_4_TEAM_OUTSIDE_PROJECT_ORG: 'تیم تسک متعلق به سازمان پروژه نیست.',
  M_6_DUPLICATE_MEMBERSHIP: 'این کاربر از قبل در این بخش عضویت دارد.',
});

export function translateErrorToPersian(result) {
  if (!result || typeof result !== 'object') {
    return 'خطای غیرمنتظره‌ای رخ داد.';
  }

  if (result.errorCode === 'HAS_DEPENDENCIES') {
    const deps = result.dependencies || {};
    const parts = [];
    if (deps.departments?.length) parts.push(`${toPersianDigits(deps.departments.length)} دپارتمان`);
    if (deps.teams?.length) parts.push(`${toPersianDigits(deps.teams.length)} تیم`);
    if (deps.projects?.length) parts.push(`${toPersianDigits(deps.projects.length)} پروژه`);
    if (deps.singleTeamProjects?.length) parts.push(`${toPersianDigits(deps.singleTeamProjects.length)} پروژه تک‌تیمی`);
    if (deps.sharedProjects?.length) parts.push(`${toPersianDigits(deps.sharedProjects.length)} پروژه مشترک`);
    if (deps.tasks?.length) parts.push(`${toPersianDigits(deps.tasks.length)} تسک`);
    if (deps.singleTeamTasks?.length) parts.push(`${toPersianDigits(deps.singleTeamTasks.length)} تسک تیمی`);
    if (deps.sharedTasks?.length) parts.push(`${toPersianDigits(deps.sharedTasks.length)} تسک مشترک`);
    if (deps.memberships?.length) parts.push(`${toPersianDigits(deps.memberships.length)} عضویت`);
    if (deps.projectTeams?.length) parts.push(`${toPersianDigits(deps.projectTeams.length)} اتصال تیمی`);

    const detail = parts.length ? ` (${parts.join('، ')})` : '';
    return `امکان حذف وجود ندارد زیرا رکوردهای وابسته فعال هستند${detail}. ابتدا وابستگی‌ها را منتقل یا حذف کنید.`;
  }

  if (result.errorCode === 'VALIDATION_FAILED' && Array.isArray(result.errors) && result.errors.length > 0) {
    const firstCode = result.errors[0]?.code;
    if (firstCode && ERROR_MESSAGES_FA[firstCode]) {
      return ERROR_MESSAGES_FA[firstCode];
    }
    return 'اعتبارسنجی روابط داده‌ها با خطا مواجه شد و تغییری ذخیره نشد.';
  }

  if (result.errorCode && ERROR_MESSAGES_FA[result.errorCode]) {
    return ERROR_MESSAGES_FA[result.errorCode];
  }

  return 'عملیات انجام نشد. لطفاً ورودی‌ها را بررسی کنید.';
}

// ================= کمک‌کننده‌های DOM (فقط در محیط مرورگر) =================

export function showToast(message, { type = 'success', duration = 4200 } = {}) {
  if (typeof document === 'undefined') return;
  const stack = document.getElementById('toastStack');
  if (!stack) return;

  const item = document.createElement('div');
  item.className = `toast-item ${type}`;
  item.innerHTML = `
    <span>${escapeHtml(message)}</span>
    <button type="button" class="corner-close-btn" aria-label="بستن پیام">×</button>
  `;

  const remove = () => item.remove();
  item.querySelector('button').addEventListener('click', remove);
  stack.appendChild(item);

  if (duration > 0) {
    setTimeout(remove, duration);
  }
}

let activeModalEscHandler = null;

export function closeModal() {
  if (typeof document === 'undefined') return;
  const backdrop = document.getElementById('appModalBackdrop');
  if (backdrop) backdrop.hidden = true;
  if (activeModalEscHandler) {
    document.removeEventListener('keydown', activeModalEscHandler);
    activeModalEscHandler = null;
  }
}

export function openModal({ title, bodyHtml, footerHtml = '', onMount = null }) {
  if (typeof document === 'undefined') return;
  const backdrop = document.getElementById('appModalBackdrop');
  const titleEl = document.getElementById('appModalTitle');
  const bodyEl = document.getElementById('appModalBody');
  const footerEl = document.getElementById('appModalFooter');
  const closeBtn = document.getElementById('appModalCloseBtn');

  titleEl.textContent = title;
  bodyEl.innerHTML = bodyHtml;
  footerEl.innerHTML = footerHtml;
  backdrop.hidden = false;

  closeBtn.onclick = closeModal;
  backdrop.onclick = (e) => {
    if (e.target === backdrop) closeModal();
  };

  if (activeModalEscHandler) {
    document.removeEventListener('keydown', activeModalEscHandler);
  }
  activeModalEscHandler = (e) => {
    if (e.key === 'Escape') closeModal();
  };
  document.addEventListener('keydown', activeModalEscHandler);

  if (typeof onMount === 'function') {
    onMount({ bodyEl, footerEl, closeModal });
  }
}

export function openConfirmDialog({ title = 'تایید عملیات', message, confirmLabel = 'تایید و ادامه', danger = true }) {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(false);
      return;
    }
    const backdrop = document.getElementById('confirmBackdrop');
    const titleEl = document.getElementById('confirmTitle');
    const msgEl = document.getElementById('confirmMessage');
    const acceptBtn = document.getElementById('confirmAcceptBtn');
    const cancelBtn = document.getElementById('confirmCancelBtn');
    const closeBtn = document.getElementById('confirmCloseBtn');

    titleEl.textContent = title;
    msgEl.textContent = message;
    acceptBtn.textContent = confirmLabel;
    acceptBtn.className = danger ? 'btn-danger' : 'btn-primary';
    backdrop.hidden = false;

    const cleanup = (val) => {
      backdrop.hidden = true;
      document.removeEventListener('keydown', onKey);
      resolve(val);
    };

    const onKey = (e) => {
      if (e.key === 'Escape') cleanup(false);
    };

    acceptBtn.onclick = () => cleanup(true);
    cancelBtn.onclick = () => cleanup(false);
    closeBtn.onclick = () => cleanup(false);
    backdrop.onclick = (e) => {
      if (e.target === backdrop) cleanup(false);
    };
    document.addEventListener('keydown', onKey);
  });
}