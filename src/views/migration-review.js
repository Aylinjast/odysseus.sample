import {
  inspectLegacyStorage,
  rollbackMigration,
  runMigration,
} from '../core/migration.js';
import {
  resolveUnassignedTask,
  resolveUnmappedPermissionGroup,
  updateTask,
} from '../modules/task-service.js';
import {
  formatDateForDisplay,
  parseUserDateInput,
  toPersianDigits,
} from '../utils/date-calendar.js';
import {
  escapeHtml,
  translateErrorToPersian,
  showToast,
  openConfirmDialog,
} from '../ui/feedback.js';

const CONFLICT_LABELS_FA = Object.freeze({
  USER_IDENTITY_CONFLICT: 'تعارض هویت کاربر میان دو منبع قدیمی',
  PROJECT_COLLISION: 'تداخل شناسه یا عنوان پروژه میان دو منبع قدیمی',
  PREFERENCE_CONFLICT: 'اختلاف تنظیمات ظاهری (تم) میان دو منبع قدیمی',
  ORPHAN_TASKS_DETECTED: 'تسک‌های بدون پروژه معتبر',
  ORPHAN_DEPARTMENTS_WITHOUT_ORG: 'دپارتمان‌های بدون سازمان والد',
});

const RESOLUTION_LABELS_FA = Object.freeze({
  UNASSIGNED_TASK_RESOLVED: 'تعیین تکلیف تسک بدون پروژه',
  PERMISSION_GROUP_RESOLVED: 'تعیین تکلیف گروه دسترسی قدیمی',
  INCOMPLETE_DATE_RESOLVED: 'اصلاح تاریخ ناقص قدیمی',
});

function formatTimestampSafe(ts, calendar) {
  if (!ts || typeof ts !== 'string' || ts.length < 10) return 'ثبت نشده';
  try {
    return formatDateForDisplay(ts.slice(0, 10), {
      calendar,
      format: 'long',
      persianDigits: calendar === 'jalali',
    });
  } catch {
    return 'ثبت نشده';
  }
}

export function renderMigrationReviewView({
  state,
  store,
  storage,
  hero,
  container,
  rolledBack = false,
  onAfterRollback,
  onRunMigrationAgain,
}) {
  const calendar = state.userPreferences?.calendarSystem === 'gregorian' ? 'gregorian' : 'jalali';
  const review = state.migrationReview || {};
  const unassigned = review.unassignedTasks || [];
  const unmappedGroups = review.unmappedPermissionGroups || [];
  const incompleteDates = review.incompleteDates || [];
  const conflicts = review.conflicts || [];
  const resolutions = review.resolutions || [];
  const inspection = inspectLegacyStorage(storage);

  hero.titleEl.textContent = 'بازبینی انتقال داده‌ها (Migration Review)';
  hero.subtitleEl.textContent =
    'تصمیم‌گیری صریح برای موارد حل‌نشده و ممیزی داده‌های منتقل‌شده از نسخه‌های قبلی بدون حدس خودکار.';

  if (rolledBack) {
    hero.actionsEl.innerHTML = `
      <button type="button" class="btn-primary" id="rerunMigrationBtn">
        <i class="fa-solid fa-play"></i> اجرای مجدد انتقال داده‌ها
      </button>
    `;
    container.innerHTML = `
      <div class="empty-state">
        <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
        <p><strong>بازگشت امن (Rollback) با موفقیت انجام شد.</strong></p>
        <p class="form-hint">
          کلیدهای قدیمی به وضعیت دقیق قبل از انتقال بازگردانده شدند و یک نسخه پشتیبان پیش از بازگشت از داده‌های جدید ذخیره شد.
          می‌توانید فایل‌های HTML اصلی قبلی را باز کنید یا در صورت تمایل انتقال داده‌ها را دوباره اجرا نمایید.
        </p>
      </div>
    `;
    hero.actionsEl.querySelector('#rerunMigrationBtn').addEventListener('click', () => {
      const res = runMigration(storage);
      if (!res.ok) {
        showToast(translateErrorToPersian(res), { type: 'error', duration: 6000 });
        return;
      }
      showToast('انتقال داده‌ها مجدداً با موفقیت انجام شد.');
      if (typeof onRunMigrationAgain === 'function') onRunMigrationAgain();
    });
    return;
  }

  hero.actionsEl.innerHTML = inspection.hasBackup
    ? `<button type="button" class="btn-danger" id="rollbackMigrationBtn"><i class="fa-solid fa-rotate-left"></i> بازگشت امن به نسخه قبل (Rollback)</button>`
    : '';

  const projectOptions = state.projects
    .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.title)}</option>`)
    .join('');

  const deptOptions = state.departments
    .map((d) => {
      const org = state.organizations.find((o) => o.id === d.organizationId);
      return `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}${org ? ` (${escapeHtml(org.name)})` : ''}</option>`;
    })
    .join('');

  container.innerHTML = `
    <section class="stats-grid">
      <div class="stat-card"><span class="stat-label">تسک‌های بدون پروژه</span><span class="stat-value">${toPersianDigits(unassigned.length)}</span></div>
      <div class="stat-card"><span class="stat-label">گروه‌های دسترسی قدیمی</span><span class="stat-value">${toPersianDigits(unmappedGroups.length)}</span></div>
      <div class="stat-card"><span class="stat-label">تاریخ‌های ناقص نیازمند بازبینی</span><span class="stat-value">${toPersianDigits(incompleteDates.length)}</span></div>
      <div class="stat-card"><span class="stat-label">تعارض‌های ثبت‌شده</span><span class="stat-value">${toPersianDigits(conflicts.length)}</span></div>
      <div class="stat-card"><span class="stat-label">سابقه تصمیم‌ها (ممیزی)</span><span class="stat-value">${toPersianDigits(resolutions.length)}</span></div>
    </section>

    <section class="section-block">
      <div class="section-header"><h2 class="section-title"><i class="fa-solid fa-list-check"></i> تسک‌های بدون پروژه معتبر</h2></div>
      ${
        unassigned.length
          ? `<div class="cards-grid">
          ${unassigned
            .map(
              (t) => `
            <article class="entity-card">
              <div class="entity-card-head">
                <span class="entity-card-title">${escapeHtml(t.title)}</span>
                <span class="badge gold">نیازمند تعیین تکلیف</span>
              </div>
              <p class="entity-card-desc">منبع قدیمی: ${escapeHtml(t.legacySource?.sheetTitle || 'نامشخص')} / ${escapeHtml(t.legacySource?.listTitle || 'نامشخص')}</p>
              <div class="form-group">
                <label>انتخاب پروژه مقصد</label>
                <select class="select-field" data-unassigned-proj="${escapeHtml(t.id)}">
                  ${projectOptions || `<option value="">ابتدا یک پروژه بسازید</option>`}
                </select>
              </div>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button type="button" class="btn-primary btn-sm" data-assign-task="${escapeHtml(t.id)}">انتقال به پروژه</button>
                <button type="button" class="btn-outline btn-sm" data-discard-task="${escapeHtml(t.id)}">حذف از صف بازبینی</button>
              </div>
            </article>
          `,
            )
            .join('')}
        </div>`
          : `<div class="empty-state"><i class="fa-solid fa-circle-check"></i><p>تسک بدون پروژه‌ای در صف بازبینی وجود ندارد.</p></div>`
      }
    </section>

    <section class="section-block">
      <div class="section-header"><h2 class="section-title"><i class="fa-solid fa-shield-halved"></i> گروه‌های دسترسی قدیمی (teams[] در فایل workspace قبلی)</h2></div>
      ${
        unmappedGroups.length
          ? `<div class="cards-grid">
          ${unmappedGroups
            .map(
              (g) => `
            <article class="entity-card">
              <div class="entity-card-head">
                <span class="entity-card-title">${escapeHtml(g.title)}</span>
                <span class="badge gold">${toPersianDigits(g.members?.length || 0)} عضو قدیمی</span>
              </div>
              <p class="entity-card-desc">اعضای ثبت‌شده در نسخه قبلی: ${escapeHtml((g.members || []).join('، ') || 'خالی')}</p>
              <div class="form-group">
                <label>تبدیل صریح به نقش در سطح:</label>
                <select class="select-field" data-group-scope="${escapeHtml(g.id)}">
                  <option value="team">تیم</option>
                  <option value="department">دپارتمان</option>
                  <option value="organization">سازمان</option>
                </select>
              </div>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button type="button" class="btn-primary btn-sm" data-map-role="${escapeHtml(g.id)}">تبدیل به نقش</button>
                <button type="button" class="btn-outline btn-sm" data-keep-legacy="${escapeHtml(g.id)}">نگهداری صرفاً به‌عنوان داده قدیمی</button>
              </div>
              ${
                deptOptions
                  ? `<div class="form-group" style="margin-top:6px; border-top:1px solid var(--border-color); padding-top:8px;">
                  <label>یا تبدیل صریح به تیم سازمانی زیر دپارتمان:</label>
                  <div style="display:flex; gap:6px;">
                    <select class="select-field" data-group-dept="${escapeHtml(g.id)}">${deptOptions}</select>
                    <button type="button" class="btn-gold btn-sm" data-map-team="${escapeHtml(g.id)}">تبدیل به تیم</button>
                  </div>
                </div>`
                  : ''
              }
            </article>
          `,
            )
            .join('')}
        </div>`
          : `<div class="empty-state"><i class="fa-solid fa-circle-check"></i><p>گروه دسترسی حل‌نشده‌ای وجود ندارد.</p></div>`
      }
    </section>

    <section class="section-block">
      <div class="section-header"><h2 class="section-title"><i class="fa-regular fa-calendar-xmark"></i> تاریخ‌های ناقص قدیمی نیازمند اصلاح</h2></div>
      ${
        incompleteDates.length
          ? `<div class="cards-grid">
          ${incompleteDates
            .map((d) => {
              const liveTask = state.tasks.find((t) => t.id === d.taskId);
              const placeholder = calendar === 'jalali' ? 'مثلاً: ۱۴۰۵/۰۹/۱۴' : 'مثلاً: 2026-12-05';
              return `
              <article class="entity-card">
                <div class="entity-card-head">
                  <span class="entity-card-title">${escapeHtml(liveTask?.title || d.taskId)}</span>
                  <span class="badge gold">متن قدیمی: ${escapeHtml(d.rawDueDate)}</span>
                </div>
                ${
                  liveTask
                    ? `<div class="form-group">
                    <label>تاریخ کامل (${calendar === 'jalali' ? 'شمسی YYYY/MM/DD' : 'میلادی YYYY-MM-DD'})</label>
                    <div style="display:flex; gap:6px;">
                      <input type="text" class="input-field" data-date-input="${escapeHtml(d.taskId)}" placeholder="${placeholder}">
                      <button type="button" class="btn-primary btn-sm" data-save-date="${escapeHtml(d.taskId)}">ثبت تاریخ</button>
                    </div>
                  </div>`
                    : `<p class="form-hint">ابتدا این تسک را در بخش بالا به یک پروژه معتبر متصل کنید.</p>`
                }
              </article>
            `;
            })
            .join('')}
        </div>`
          : `<div class="empty-state"><i class="fa-solid fa-calendar-check"></i><p>همه تاریخ‌های تسک‌ها معتبر و کامل هستند.</p></div>`
      }
    </section>

    <section class="section-block">
      <div class="section-header"><h2 class="section-title"><i class="fa-solid fa-file-shield"></i> گزارش تعارض‌ها و سابقه ممیزی تصمیم‌ها</h2></div>
      <div class="entity-card">
        <div class="form-stack" style="gap:8px;">
          ${
            conflicts.length
              ? conflicts
                  .map(
                    (c) => `
                <div style="padding:8px 12px; background:var(--bg-body); border-radius:var(--radius-sm); border-right:3px solid var(--gold-accent); font-size:13px; display:flex; justify-content:space-between; flex-wrap:wrap; gap:6px;">
                  <span><strong>${escapeHtml(CONFLICT_LABELS_FA[c.type] || c.type)}</strong></span>
                  <span class="badge ${c.resolutionStatus === 'pending' ? 'gold' : ''}">${c.resolutionStatus === 'pending' ? 'در انتظار بررسی' : 'بررسی‌شده'}</span>
                </div>
              `,
                  )
                  .join('')
              : `<span class="form-hint">هیچ تعارضی میان منابع قدیمی ثبت نشده است.</span>`
          }
          ${
            resolutions.length
              ? resolutions
                  .map(
                    (r) => `
                <div style="padding:8px 12px; background:var(--bg-body); border-radius:var(--radius-sm); border-right:3px solid var(--primary-green); font-size:13px;">
                  <strong>${escapeHtml(RESOLUTION_LABELS_FA[r.type] || r.type)}</strong> — تاریخ ثبت: ${escapeHtml(formatTimestampSafe(r.resolvedAt, calendar))}
                </div>
              `,
                  )
                  .join('')
              : `<span class="form-hint">هنوز تصمیمی در تاریخچه ممیزی ثبت نشده است.</span>`
          }
        </div>
      </div>
    </section>
  `;

  // رویدادهای تعیین تکلیف تسک بدون پروژه
  container.querySelectorAll('[data-assign-task]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const taskId = btn.dataset.assignTask;
      const targetProjectId = container.querySelector(`[data-unassigned-proj="${CSS.escape(taskId)}"]`)?.value;
      const res = resolveUnassignedTask(store, taskId, { action: 'assign_to_project', targetProjectId });
      if (!res.ok) {
        showToast(translateErrorToPersian(res), { type: 'error' });
        return;
      }
      showToast('تسک به پروژه انتخاب‌شده منتقل و در سابقه ممیزی ثبت شد.');
    });
  });

  container.querySelectorAll('[data-discard-task]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ok = await openConfirmDialog({
        title: 'حذف از صف بازبینی',
        message: 'این تسک وارد پروژه‌ها نمی‌شود اما نسخه اصلی آن در سابقه ممیزی نگهداری خواهد شد. ادامه می‌دهید؟',
        confirmLabel: 'تایید و حذف از صف',
      });
      if (!ok) return;
      const res = resolveUnassignedTask(store, btn.dataset.discardTask, { action: 'discard' });
      if (!res.ok) {
        showToast(translateErrorToPersian(res), { type: 'error' });
        return;
      }
      showToast('تصمیم با حفظ سابقه اصلی ثبت شد.');
    });
  });

  // رویدادهای تعیین تکلیف گروه‌های دسترسی قدیمی
  container.querySelectorAll('[data-map-role]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const groupId = btn.dataset.mapRole;
      const scopeType = container.querySelector(`[data-group-scope="${CSS.escape(groupId)}"]`).value;
      const res = resolveUnmappedPermissionGroup(store, groupId, {
        action: 'map_to_role',
        scopeType,
        permissions: ['task.create', 'task.edit'],
      });
      if (!res.ok) {
        showToast(translateErrorToPersian(res), { type: 'error' });
        return;
      }
      showToast('گروه دسترسی به نقش دامنه‌دار تبدیل و سابقه اصلی حفظ شد.');
    });
  });

  container.querySelectorAll('[data-map-team]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const groupId = btn.dataset.mapTeam;
      const deptSel = container.querySelector(`[data-group-dept="${CSS.escape(groupId)}"]`);
      const dept = state.departments.find((d) => d.id === deptSel?.value);
      const res = resolveUnmappedPermissionGroup(store, groupId, {
        action: 'map_to_team',
        organizationId: dept?.organizationId,
        departmentId: dept?.id,
      });
      if (!res.ok) {
        showToast(translateErrorToPersian(res), { type: 'error' });
        return;
      }
      showToast('گروه به تیم سازمانی تبدیل و داده اصلی در ممیزی حفظ شد.');
    });
  });

  container.querySelectorAll('[data-keep-legacy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const res = resolveUnmappedPermissionGroup(store, btn.dataset.keepLegacy, {
        action: 'keep_legacy_only',
      });
      if (!res.ok) {
        showToast(translateErrorToPersian(res), { type: 'error' });
        return;
      }
      showToast('تصمیم نگهداری به‌عنوان داده قدیمی ثبت شد.');
    });
  });

  // رویداد اصلاح تاریخ‌های ناقص
  container.querySelectorAll('[data-save-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const taskId = btn.dataset.saveDate;
      const inputEl = container.querySelector(`[data-date-input="${CSS.escape(taskId)}"]`);
      const parsed = parseUserDateInput(inputEl.value, calendar);
      if (!parsed.ok) {
        showToast(
          calendar === 'jalali'
            ? 'تاریخ شمسی معتبر نیست. قالب صحیح: ۱۴۰۵/۰۹/۱۴'
            : 'تاریخ میلادی معتبر نیست. قالب صحیح: 2026-12-05',
          { type: 'error' },
        );
        return;
      }
      const res = updateTask(store, taskId, { dueDate: parsed.isoDate });
      if (!res.ok) {
        showToast(translateErrorToPersian(res), { type: 'error' });
        return;
      }
      showToast('تاریخ سررسید اصلاح شد و متن تاریخ قدیمی در سابقه حفظ گردید.');
    });
  });

  // رویداد Rollback امن (بدون اجرای خودکار مجدد Migration)
  const rollbackBtn = hero.actionsEl.querySelector('#rollbackMigrationBtn');
  if (rollbackBtn) {
    rollbackBtn.addEventListener('click', async () => {
      const ok = await openConfirmDialog({
        title: 'بازگشت امن به نسخه قبل از انتقال (Rollback)',
        message:
          'پیش از بازگردانی کلیدهای قدیمی، یک نسخه پشتیبان از وضعیت فعلی ذخیره می‌شود و اعتبارسنجی Checksum انجام می‌گردد. آیا ادامه می‌دهید؟',
        confirmLabel: 'اجرای Rollback امن',
      });
      if (!ok) return;
      const rb = rollbackMigration(storage);
      if (!rb.ok) {
        showToast(translateErrorToPersian(rb), { type: 'error', duration: 6000 });
        return;
      }
      showToast('بازگشت امن با موفقیت انجام شد.');
      if (typeof onAfterRollback === 'function') onAfterRollback();
    });
  }
}