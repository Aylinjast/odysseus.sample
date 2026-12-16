import {
  formatDateForDisplay,
  isValidIsoDate,
  toPersianDigits,
} from '../utils/date-calendar.js';
import { buildHashPath } from '../core/router.js';
import { deleteOrganization } from '../modules/organization.js';
import { deleteDepartment } from '../modules/department.js';
import {
  deleteTeam,
  assignMembership,
  updateMembershipRole,
  removeMembership,
} from '../modules/team.js';
import {
  addTeamToProject,
  removeTeamFromProject,
  deleteProject,
  getProjectTeamIds,
} from '../modules/project.js';
import {
  escapeHtml,
  translateErrorToPersian,
  showToast,
  openConfirmDialog,
} from '../ui/feedback.js';
import {
  openCreateOrgModal,
  openCreateDeptModal,
  openCreateTeamModal,
  openCreateProjectModal,
  openEditProjectModal,
  openCreateUserOrRoleModal,
} from './entity-modals.js';

const TASK_STATUS_LABELS_FA = Object.freeze({
  todo: 'برای انجام',
  in_progress: 'در حال انجام',
  done: 'انجام‌شده',
});

function getCalendarSystem(state) {
  return state.userPreferences?.calendarSystem === 'gregorian' ? 'gregorian' : 'jalali';
}

function formatDateValue(value, calendarSystem) {
  if (!value || typeof value !== 'string') return 'ثبت نشده';
  const datePart = value.length >= 10 ? value.slice(0, 10) : value;
  if (!isValidIsoDate(datePart)) return 'ثبت نشده';
  return formatDateForDisplay(datePart, {
    calendar: calendarSystem,
    format: 'long',
    persianDigits: calendarSystem === 'jalali',
  });
}

function renderProjectCards(state, projects) {
  const calendar = getCalendarSystem(state);
  if (!projects.length) {
    return `
      <div class="empty-state">
        <i class="fa-regular fa-folder-open" aria-hidden="true"></i>
        <p>هنوز پروژه‌ای در این بخش ثبت نشده است.</p>
      </div>
    `;
  }

  return `
    <div class="cards-grid">
      ${projects
        .map((proj) => {
          const teamIds = getProjectTeamIds(state, proj.id);
          const taskCount = state.tasks.filter((t) => t.projectId === proj.id && !t.archived).length;
          let scopeBadge = 'مستقل';
          if (proj.scope === 'personal') scopeBadge = 'شخصی';
          else if (teamIds.length >= 2) scopeBadge = `مشترک (${toPersianDigits(teamIds.length)} تیم)`;
          else if (teamIds.length === 1) {
            const tm = state.teams.find((t) => t.id === teamIds[0]);
            scopeBadge = tm ? `تیم: ${tm.name}` : 'تک‌تیمی';
          } else if (proj.departmentId) {
            const dp = state.departments.find((d) => d.id === proj.departmentId);
            scopeBadge = dp ? `دپارتمان: ${dp.name}` : 'دپارتمانی';
          } else if (proj.organizationId) {
            const og = state.organizations.find((o) => o.id === proj.organizationId);
            scopeBadge = og ? `سازمان: ${og.name}` : 'سازمانی';
          }

          return `
          <article class="entity-card">
            <div class="entity-card-head">
              <a href="${buildHashPath('project', { projectId: proj.id })}" class="entity-card-title">${escapeHtml(proj.title)}</a>
              <span class="badge ${proj.scope === 'personal' ? 'gold' : ''}">${escapeHtml(scopeBadge)}</span>
            </div>
            <p class="entity-card-desc">${escapeHtml(proj.goal || 'بدون توضیح ثبت‌شده')}</p>
            <div class="entity-card-footer">
              <span class="form-hint">${toPersianDigits(taskCount)} تسک فعال</span>
              <span class="form-hint">${escapeHtml(formatDateValue(proj.createdAt, calendar))}</span>
            </div>
          </article>
        `;
        })
        .join('')}
    </div>
  `;
}

export function renderDashboardView({ route, state, store, hero, container }) {
  const calendar = getCalendarSystem(state);

  // ۱. صفحه عمومی معرفی
  if (route.name === 'public') {
    hero.titleEl.textContent = 'اودیسئوس؛ پلتفرم مدیریت سازمان، تیم‌ها و پروژه‌ها';
    hero.subtitleEl.textContent =
      'ساختار شفاف سازمان ← دپارتمان ← تیم با روابط اختیاری پروژه، فضای شخصی مستقل و پشتیبانی کامل از زبان فارسی و تقویم شمسی و میلادی.';
    hero.actionsEl.innerHTML = `<a href="#/dashboard" class="btn-primary"><i class="fa-solid fa-arrow-left"></i> ورود به فضای کاری</a>`;
    container.innerHTML = `
      <div class="cards-grid">
        <article class="entity-card">
          <h2 class="entity-card-title">سلسله‌مراتب سازمانی انعطاف‌پذیر</h2>
          <p class="entity-card-desc">مدیریت چند سازمان، دپارتمان‌ها با نام سفارشی یا قالب آماده و تیم‌های تخصصی با کنترل وابستگی هنگام حذف.</p>
        </article>
        <article class="entity-card">
          <h2 class="entity-card-title">پروژه‌های شخصی و مشترک چندتیمی</h2>
          <p class="entity-card-desc">پروژه‌ها بدون اجبار به ساختار سازمانی می‌توانند شخصی، دپارتمانی، تک‌تیمی یا مشترک میان چند تیم باشند.</p>
        </article>
        <article class="entity-card">
          <h2 class="entity-card-title">تقویم شمسی و میلادی استاندارد</h2>
          <p class="entity-card-desc">ذخیره‌سازی استاندارد ISO و UTC با نمایش دقیق تقویم هجری شمسی و میلادی برای هماهنگی کامل با بک‌اند آینده.</p>
        </article>
      </div>
    `;
    return;
  }

  // ۲. نمای کلی (Dashboard)
  if (route.name === 'dashboard') {
    hero.titleEl.textContent = 'نمای کلی فضای کاری اودیسئوس';
    hero.subtitleEl.textContent = 'آمار و دسترسی سریع بر اساس داده‌های واقعی ذخیره‌شده در سامانه.';
    hero.actionsEl.innerHTML = `
      <button type="button" class="btn-primary" id="dashCreateOrgBtn"><i class="fa-solid fa-plus"></i> سازمان جدید</button>
      <button type="button" class="btn-gold" id="dashCreateProjBtn"><i class="fa-solid fa-folder-plus"></i> پروژه جدید</button>
    `;

    const personalCount = state.projects.filter((p) => p.scope === 'personal').length;
    const activeTasksCount = state.tasks.filter((t) => !t.archived).length;

    container.innerHTML = `
      <section class="stats-grid" aria-label="آمار کلی">
        <div class="stat-card"><span class="stat-label">سازمان‌ها</span><span class="stat-value">${toPersianDigits(state.organizations.length)}</span></div>
        <div class="stat-card"><span class="stat-label">دپارتمان‌ها</span><span class="stat-value">${toPersianDigits(state.departments.length)}</span></div>
        <div class="stat-card"><span class="stat-label">تیم‌ها</span><span class="stat-value">${toPersianDigits(state.teams.length)}</span></div>
        <div class="stat-card"><span class="stat-label">کل پروژه‌ها (شخصی: ${toPersianDigits(personalCount)})</span><span class="stat-value">${toPersianDigits(state.projects.length)}</span></div>
        <div class="stat-card"><span class="stat-label">تسک‌های فعال</span><span class="stat-value">${toPersianDigits(activeTasksCount)}</span></div>
      </section>

      <section class="section-block">
        <div class="section-header"><h2 class="section-title"><i class="fa-solid fa-building"></i> سازمان‌ها</h2></div>
        ${
          state.organizations.length
            ? `<div class="cards-grid">
            ${state.organizations
              .map((org) => {
                const dCount = state.departments.filter((d) => d.organizationId === org.id).length;
                const tCount = state.teams.filter((t) => t.organizationId === org.id).length;
                const pCount = state.projects.filter((p) => p.organizationId === org.id).length;
                return `
                <article class="entity-card">
                  <div class="entity-card-head">
                    <a href="${buildHashPath('organization', { orgId: org.id })}" class="entity-card-title">${escapeHtml(org.name)}</a>
                    <span class="badge">${toPersianDigits(dCount)} دپارتمان</span>
                  </div>
                  <p class="entity-card-desc">${escapeHtml(org.goal || 'هدفی برای این سازمان ثبت نشده است.')}</p>
                  <div class="entity-card-footer">
                    <span class="form-hint">${toPersianDigits(tCount)} تیم | ${toPersianDigits(pCount)} پروژه</span>
                    <span class="form-hint">${escapeHtml(formatDateValue(org.createdAt, calendar))}</span>
                  </div>
                </article>
              `;
              })
              .join('')}
          </div>`
            : `<div class="empty-state">
            <i class="fa-solid fa-building" aria-hidden="true"></i>
            <p>هنوز سازمانی ایجاد نکرده‌اید. از دکمه «سازمان جدید» ساختار سازمانی خود را بسازید یا مستقیماً پروژه مستقل و شخصی ایجاد کنید.</p>
          </div>`
        }
      </section>

      <section class="section-block">
        <div class="section-header"><h2 class="section-title"><i class="fa-solid fa-layer-group"></i> همه پروژه‌ها</h2></div>
        ${renderProjectCards(state, state.projects)}
      </section>
    `;

    hero.actionsEl.querySelector('#dashCreateOrgBtn').addEventListener('click', () => openCreateOrgModal(store));
    hero.actionsEl.querySelector('#dashCreateProjBtn').addEventListener('click', () => openCreateProjectModal(store));
    return;
  }

  // ۳. فضای شخصی
  if (route.name === 'personal') {
    const personalProjects = state.projects.filter((p) => p.scope === 'personal');
    hero.titleEl.textContent = 'فضای شخصی';
    hero.subtitleEl.textContent = 'پروژه‌های شخصی کاملاً مستقل از سازمان‌ها، دپارتمان‌ها و تیم‌ها نگهداری می‌شوند.';
    hero.actionsEl.innerHTML = `<button type="button" class="btn-primary" id="newPersonalProjBtn"><i class="fa-solid fa-plus"></i> پروژه شخصی جدید</button>`;
    container.innerHTML = `<section class="section-block">${renderProjectCards(state, personalProjects)}</section>`;
    hero.actionsEl.querySelector('#newPersonalProjBtn').addEventListener('click', () =>
      openCreateProjectModal(store, { scope: 'personal' }),
    );
    return;
  }

  // ۴. داشبورد سازمان
  if (route.name === 'organization') {
    const org = state.organizations.find((o) => o.id === route.params.orgId);
    if (!org) {
      hero.titleEl.textContent = 'سازمان یافت نشد';
      hero.subtitleEl.textContent = 'سازمان مورد نظر وجود ندارد یا حذف شده است.';
      hero.actionsEl.innerHTML = `<a href="#/dashboard" class="btn-outline">بازگشت به نمای کلی</a>`;
      container.innerHTML = '';
      return;
    }

    const depts = state.departments.filter((d) => d.organizationId === org.id);
    const teams = state.teams.filter((t) => t.organizationId === org.id);
    const projects = state.projects.filter((p) => p.organizationId === org.id);

    hero.titleEl.textContent = org.name;
    hero.subtitleEl.textContent = org.goal || 'داشبورد مدیریت دپارتمان‌ها، تیم‌ها و پروژه‌های این سازمان.';
    hero.actionsEl.innerHTML = `
      <button type="button" class="btn-primary" id="orgAddDeptBtn"><i class="fa-solid fa-plus"></i> دپارتمان جدید</button>
      <button type="button" class="btn-gold" id="orgAddProjBtn"><i class="fa-solid fa-folder-plus"></i> پروژه در این سازمان</button>
      <button type="button" class="btn-outline" id="orgEditBtn"><i class="fa-solid fa-pen"></i> ویرایش</button>
      <button type="button" class="btn-danger" id="orgDeleteBtn"><i class="fa-solid fa-trash-can"></i> حذف</button>
    `;

    container.innerHTML = `
      <section class="stats-grid">
        <div class="stat-card"><span class="stat-label">دپارتمان‌ها</span><span class="stat-value">${toPersianDigits(depts.length)}</span></div>
        <div class="stat-card"><span class="stat-label">تیم‌ها</span><span class="stat-value">${toPersianDigits(teams.length)}</span></div>
        <div class="stat-card"><span class="stat-label">پروژه‌های سازمان</span><span class="stat-value">${toPersianDigits(projects.length)}</span></div>
        <div class="stat-card"><span class="stat-label">تاریخ ایجاد</span><span class="stat-value" style="font-size:15px;">${escapeHtml(formatDateValue(org.createdAt, calendar))}</span></div>
      </section>

      <section class="section-block">
        <div class="section-header"><h2 class="section-title"><i class="fa-solid fa-sitemap"></i> دپارتمان‌های سازمان</h2></div>
        ${
          depts.length
            ? `<div class="cards-grid">
            ${depts
              .map((d) => {
                const dtCount = teams.filter((t) => t.departmentId === d.id).length;
                const dpCount = state.projects.filter((p) => p.departmentId === d.id).length;
                return `
                <article class="entity-card">
                  <div class="entity-card-head">
                    <a href="${buildHashPath('department', { deptId: d.id })}" class="entity-card-title">${escapeHtml(d.name)}</a>
                    ${d.template ? `<span class="badge neutral">قالب: ${escapeHtml(d.template)}</span>` : ''}
                  </div>
                  <div class="entity-card-footer">
                    <span class="form-hint">${toPersianDigits(dtCount)} تیم | ${toPersianDigits(dpCount)} پروژه</span>
                    <a href="${buildHashPath('department', { deptId: d.id })}" class="btn-outline btn-sm">مشاهده</a>
                  </div>
                </article>
              `;
              })
              .join('')}
          </div>`
            : `<div class="empty-state"><i class="fa-solid fa-sitemap"></i><p>هنوز دپارتمانی در این سازمان ثبت نشده است.</p></div>`
        }
      </section>

      <section class="section-block">
        <div class="section-header"><h2 class="section-title"><i class="fa-solid fa-folder-tree"></i> پروژه‌های این سازمان</h2></div>
        ${renderProjectCards(state, projects)}
      </section>
    `;

    hero.actionsEl.querySelector('#orgAddDeptBtn').addEventListener('click', () => openCreateDeptModal(store, org.id));
    hero.actionsEl.querySelector('#orgAddProjBtn').addEventListener('click', () =>
      openCreateProjectModal(store, { scope: 'scoped', organizationId: org.id }),
    );
    hero.actionsEl.querySelector('#orgEditBtn').addEventListener('click', () => openCreateOrgModal(store, org));
    hero.actionsEl.querySelector('#orgDeleteBtn').addEventListener('click', async () => {
      const ok = await openConfirmDialog({
        title: 'حذف سازمان',
        message: `آیا از حذف سازمان «${org.name}» اطمینان دارید؟ در صورت وجود رکوردهای وابسته، سیستم از حذف جلوگیری می‌کند.`,
        confirmLabel: 'حذف سازمان',
      });
      if (!ok) return;
      const res = deleteOrganization(store, org.id);
      if (!res.ok) {
        showToast(translateErrorToPersian(res), { type: 'error', duration: 6000 });
        return;
      }
      showToast('سازمان با موفقیت حذف شد.');
      window.location.hash = '#/dashboard';
    });
    return;
  }

  // ۵. داشبورد دپارتمان
  if (route.name === 'department') {
    const dept = state.departments.find((d) => d.id === route.params.deptId);
    if (!dept) {
      hero.titleEl.textContent = 'دپارتمان یافت نشد';
      hero.subtitleEl.textContent = 'دپارتمان مورد نظر وجود ندارد یا حذف شده است.';
      hero.actionsEl.innerHTML = `<a href="#/dashboard" class="btn-outline">بازگشت به نمای کلی</a>`;
      container.innerHTML = '';
      return;
    }

    const teams = state.teams.filter((t) => t.departmentId === dept.id);
    const projects = state.projects.filter((p) => p.departmentId === dept.id);

    hero.titleEl.textContent = dept.name;
    hero.subtitleEl.textContent = 'مدیریت تیم‌ها و پروژه‌های متصل به این دپارتمان.';
    hero.actionsEl.innerHTML = `
      <button type="button" class="btn-primary" id="deptAddTeamBtn"><i class="fa-solid fa-plus"></i> تیم جدید</button>
      <button type="button" class="btn-gold" id="deptAddProjBtn"><i class="fa-solid fa-folder-plus"></i> پروژه در این دپارتمان</button>
      <button type="button" class="btn-outline" id="deptEditBtn"><i class="fa-solid fa-pen"></i> ویرایش</button>
      <button type="button" class="btn-danger" id="deptDeleteBtn"><i class="fa-solid fa-trash-can"></i> حذف</button>
    `;

    container.innerHTML = `
      <section class="stats-grid">
        <div class="stat-card"><span class="stat-label">تیم‌های زیرمجموعه</span><span class="stat-value">${toPersianDigits(teams.length)}</span></div>
        <div class="stat-card"><span class="stat-label">پروژه‌های دپارتمان</span><span class="stat-value">${toPersianDigits(projects.length)}</span></div>
      </section>

      <section class="section-block">
        <div class="section-header"><h2 class="section-title"><i class="fa-solid fa-people-group"></i> تیم‌ها</h2></div>
        ${
          teams.length
            ? `<div class="cards-grid">
            ${teams
              .map((t) => {
                const memCount = state.memberships.filter(
                  (m) => m.scopeType === 'team' && m.scopeId === t.id,
                ).length;
                return `
                <article class="entity-card">
                  <div class="entity-card-head">
                    <a href="${buildHashPath('team', { teamId: t.id })}" class="entity-card-title">${escapeHtml(t.name)}</a>
                    <span class="badge">${toPersianDigits(memCount)} عضو</span>
                  </div>
                  <div class="entity-card-footer">
                    <span class="form-hint">${escapeHtml(formatDateValue(t.createdAt, calendar))}</span>
                    <a href="${buildHashPath('team', { teamId: t.id })}" class="btn-outline btn-sm">داشبورد تیم</a>
                  </div>
                </article>
              `;
              })
              .join('')}
          </div>`
            : `<div class="empty-state"><i class="fa-solid fa-people-group"></i><p>هنوز تیمی در این دپارتمان ایجاد نشده است.</p></div>`
        }
      </section>

      <section class="section-block">
        <div class="section-header"><h2 class="section-title"><i class="fa-solid fa-folder"></i> پروژه‌های این دپارتمان</h2></div>
        ${renderProjectCards(state, projects)}
      </section>
    `;

    hero.actionsEl.querySelector('#deptAddTeamBtn').addEventListener('click', () =>
      openCreateTeamModal(store, { orgId: dept.organizationId, deptId: dept.id }),
    );
    hero.actionsEl.querySelector('#deptAddProjBtn').addEventListener('click', () =>
      openCreateProjectModal(store, {
        scope: 'scoped',
        organizationId: dept.organizationId,
        departmentId: dept.id,
      }),
    );
    hero.actionsEl.querySelector('#deptEditBtn').addEventListener('click', () =>
      openCreateDeptModal(store, dept.organizationId, dept),
    );
    hero.actionsEl.querySelector('#deptDeleteBtn').addEventListener('click', async () => {
      const ok = await openConfirmDialog({
        title: 'حذف دپارتمان',
        message: `آیا از حذف دپارتمان «${dept.name}» اطمینان دارید؟`,
        confirmLabel: 'حذف دپارتمان',
      });
      if (!ok) return;
      const res = deleteDepartment(store, dept.id);
      if (!res.ok) {
        showToast(translateErrorToPersian(res), { type: 'error', duration: 6000 });
        return;
      }
      showToast('دپارتمان با موفقیت حذف شد.');
      window.location.hash = buildHashPath('organization', { orgId: dept.organizationId });
    });
    return;
  }

  // ۶. داشبورد تیم (اعضا و نقش‌های مستقل تیمی)
  if (route.name === 'team') {
    const team = state.teams.find((t) => t.id === route.params.teamId);
    if (!team) {
      hero.titleEl.textContent = 'تیم یافت نشد';
      hero.subtitleEl.textContent = 'تیم مورد نظر وجود ندارد یا حذف شده است.';
      hero.actionsEl.innerHTML = `<a href="#/dashboard" class="btn-outline">بازگشت به نمای کلی</a>`;
      container.innerHTML = '';
      return;
    }

    const teamMemberships = state.memberships.filter(
      (m) => m.scopeType === 'team' && m.scopeId === team.id,
    );
    const teamRoles = state.roles.filter((r) => r.scopeType === 'team');
    const teamProjects = state.projects.filter(
      (p) =>
        p.teamId === team.id ||
        state.projectTeams.some((pt) => pt.projectId === p.id && pt.teamId === team.id),
    );

    hero.titleEl.textContent = team.name;
    hero.subtitleEl.textContent = 'مدیریت اعضا، نقش‌های مستقل این تیم و پروژه‌های متصل.';
    hero.actionsEl.innerHTML = `
      <button type="button" class="btn-primary" id="teamAddProjBtn"><i class="fa-solid fa-folder-plus"></i> پروژه برای این تیم</button>
      <button type="button" class="btn-outline" id="teamEditBtn"><i class="fa-solid fa-pen"></i> ویرایش تیم</button>
      <button type="button" class="btn-danger" id="teamDeleteBtn"><i class="fa-solid fa-trash-can"></i> حذف تیم</button>
    `;

    container.innerHTML = `
      <section class="stats-grid">
        <div class="stat-card"><span class="stat-label">اعضای این تیم</span><span class="stat-value">${toPersianDigits(teamMemberships.length)}</span></div>
        <div class="stat-card"><span class="stat-label">پروژه‌های مرتبط</span><span class="stat-value">${toPersianDigits(teamProjects.length)}</span></div>
      </section>

      <section class="section-block">
        <div class="section-header">
          <h2 class="section-title"><i class="fa-solid fa-user-shield"></i> اعضا و نقش‌های مستقل تیم</h2>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn-outline btn-sm" id="addUserBtn">+ کاربر جدید</button>
            <button type="button" class="btn-outline btn-sm" id="addTeamRoleBtn">+ نقش تیمی جدید</button>
          </div>
        </div>

        <form id="assignMemberForm" class="entity-card" style="flex-direction:row; flex-wrap:wrap; align-items:flex-end; gap:10px;">
          <div class="form-group" style="flex:1; min-width:180px;">
            <label for="memUserSelect">کاربر</label>
            <select id="memUserSelect" class="select-field">
              ${
                state.users.length
                  ? state.users.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name)}</option>`).join('')
                  : `<option value="">کاربری ثبت نشده است</option>`
              }
            </select>
          </div>
          <div class="form-group" style="flex:1; min-width:180px;">
            <label for="memRoleSelect">نقش در این تیم</label>
            <select id="memRoleSelect" class="select-field">
              ${
                teamRoles.length
                  ? teamRoles.map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.name)}</option>`).join('')
                  : `<option value="">نقش تیمی تعریف نشده است</option>`
              }
            </select>
          </div>
          <button type="submit" class="btn-primary">افزودن عضو</button>
        </form>

        ${
          teamMemberships.length
            ? `<div class="cards-grid">
            ${teamMemberships
              .map((m) => {
                const user = state.users.find((u) => u.id === m.userId);
                return `
                <article class="entity-card">
                  <div class="entity-card-head">
                    <span class="entity-card-title">${escapeHtml(user?.name || m.userId)}</span>
                    <button type="button" class="corner-close-btn" data-remove-mem="${escapeHtml(m.id)}" title="حذف عضویت از این تیم">×</button>
                  </div>
                  <div class="form-group">
                    <label>نقش در این تیم</label>
                    <select class="select-field" data-change-role-mem="${escapeHtml(m.id)}">
                      ${teamRoles
                        .map(
                          (r) =>
                            `<option value="${escapeHtml(r.id)}" ${r.id === m.roleId ? 'selected' : ''}>${escapeHtml(r.name)}</option>`,
                        )
                        .join('')}
                    </select>
                  </div>
                </article>
              `;
              })
              .join('')}
          </div>`
            : `<div class="empty-state"><i class="fa-solid fa-users"></i><p>هنوز عضوی به این تیم اختصاص داده نشده است. تغییر نقش در این تیم هیچ اثری روی سایر تیم‌ها ندارد.</p></div>`
        }
      </section>

      <section class="section-block">
        <div class="section-header"><h2 class="section-title"><i class="fa-solid fa-folder-open"></i> پروژه‌های این تیم</h2></div>
        ${renderProjectCards(state, teamProjects)}
      </section>
    `;

    hero.actionsEl.querySelector('#teamAddProjBtn').addEventListener('click', () =>
      openCreateProjectModal(store, {
        scope: 'scoped',
        organizationId: team.organizationId,
        departmentId: team.departmentId,
        teamId: team.id,
      }),
    );
    hero.actionsEl.querySelector('#teamEditBtn').addEventListener('click', () =>
      openCreateTeamModal(store, { existingTeam: team }),
    );
    hero.actionsEl.querySelector('#teamDeleteBtn').addEventListener('click', async () => {
      const ok = await openConfirmDialog({
        title: 'حذف تیم',
        message: `آیا از حذف تیم «${team.name}» اطمینان دارید؟`,
        confirmLabel: 'حذف تیم',
      });
      if (!ok) return;
      const res = deleteTeam(store, team.id);
      if (!res.ok) {
        showToast(translateErrorToPersian(res), { type: 'error', duration: 6000 });
        return;
      }
      showToast('تیم با موفقیت حذف شد.');
      window.location.hash = buildHashPath('department', { deptId: team.departmentId });
    });

    container.querySelector('#addUserBtn').addEventListener('click', () => openCreateUserOrRoleModal(store, 'user'));
    container.querySelector('#addTeamRoleBtn').addEventListener('click', () =>
      openCreateUserOrRoleModal(store, 'role', 'team'),
    );

    container.querySelector('#assignMemberForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const userId = container.querySelector('#memUserSelect').value;
      const roleId = container.querySelector('#memRoleSelect').value;
      if (!userId || !roleId) {
        showToast('ابتدا کاربر و نقش سطح تیم را ایجاد و انتخاب کنید.', { type: 'warning' });
        return;
      }
      const res = assignMembership(store, { userId, roleId, scopeType: 'team', scopeId: team.id });
      if (!res.ok) {
        showToast(translateErrorToPersian(res), { type: 'error' });
        return;
      }
      showToast('عضویت کاربر با نقش مستقل در این تیم ثبت شد.');
    });

    container.querySelectorAll('[data-change-role-mem]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const res = updateMembershipRole(store, sel.dataset.changeRoleMem, sel.value);
        if (!res.ok) {
          showToast(translateErrorToPersian(res), { type: 'error' });
          return;
        }
        showToast('نقش عضو در این تیم به‌روزرسانی شد.');
      });
    });

    container.querySelectorAll('[data-remove-mem]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await openConfirmDialog({
          title: 'حذف عضویت تیمی',
          message: 'آیا می‌خواهید عضویت این کاربر از این تیم حذف شود؟',
          confirmLabel: 'حذف عضویت',
        });
        if (!ok) return;
        const res = removeMembership(store, btn.dataset.removeMem);
        if (!res.ok) {
          showToast(translateErrorToPersian(res), { type: 'error' });
          return;
        }
        showToast('عضویت از تیم حذف شد.');
      });
    });
    return;
  }

  // ۷. داشبورد پروژه (روابط اختیاری و خلاصه تسک‌ها؛ کانبان تعاملی در فاز ۴)
  if (route.name === 'project') {
    const project = state.projects.find((p) => p.id === route.params.projectId);
    if (!project) {
      hero.titleEl.textContent = 'پروژه یافت نشد';
      hero.subtitleEl.textContent = 'پروژه مورد نظر وجود ندارد یا حذف شده است.';
      hero.actionsEl.innerHTML = `<a href="#/dashboard" class="btn-outline">بازگشت به نمای کلی</a>`;
      container.innerHTML = '';
      return;
    }

    const assignedTeamIds = getProjectTeamIds(state, project.id);
    const assignedTeams = assignedTeamIds
      .map((tid) => state.teams.find((t) => t.id === tid))
      .filter(Boolean);
    const eligibleTeamsToAdd =
      project.scope === 'personal'
        ? []
        : state.teams.filter((t) => {
            if (assignedTeamIds.includes(t.id)) return false;
            if (project.organizationId && t.organizationId !== project.organizationId) return false;
            if (project.departmentId && t.departmentId !== project.departmentId) return false;
            return true;
          });

    const projectTasks = state.tasks.filter((t) => t.projectId === project.id && !t.archived);

    hero.titleEl.textContent = project.title;
    hero.subtitleEl.textContent = project.goal || 'نمای مدیریت روابط و اطلاعات کلان پروژه.';
    hero.actionsEl.innerHTML = `
      <button type="button" class="btn-outline" id="projEditBtn"><i class="fa-solid fa-pen"></i> ویرایش عنوان و هدف</button>
      <button type="button" class="btn-danger" id="projDeleteBtn"><i class="fa-solid fa-trash-can"></i> حذف پروژه</button>
    `;

    const relationModeLabel =
      project.scope === 'personal'
        ? 'پروژه شخصی (مستقل)'
        : assignedTeamIds.length >= 2
          ? `مشترک میان ${toPersianDigits(assignedTeamIds.length)} تیم`
          : assignedTeamIds.length === 1
            ? 'تک‌تیمی'
            : 'بدون اتصال تیمی (خالی)';

    container.innerHTML = `
      <section class="stats-grid">
        <div class="stat-card"><span class="stat-label">نوع رابطه پروژه</span><span class="stat-value" style="font-size:15px;">${escapeHtml(relationModeLabel)}</span></div>
        <div class="stat-card"><span class="stat-label">تسک‌های فعال</span><span class="stat-value">${toPersianDigits(projectTasks.length)}</span></div>
        <div class="stat-card"><span class="stat-label">تاریخ ایجاد</span><span class="stat-value" style="font-size:15px;">${escapeHtml(formatDateValue(project.createdAt, calendar))}</span></div>
      </section>

      ${
        project.scope !== 'personal'
          ? `
        <section class="section-block">
          <div class="section-header"><h2 class="section-title"><i class="fa-solid fa-diagram-project"></i> تیم‌های متصل به این پروژه</h2></div>
          <div class="entity-card">
            <div style="display:flex; flex-wrap:wrap; gap:8px;">
              ${
                assignedTeams.length
                  ? assignedTeams
                      .map(
                        (tm) => `
                    <span class="badge" style="padding:6px 12px;">
                      <a href="${buildHashPath('team', { teamId: tm.id })}">${escapeHtml(tm.name)}</a>
                      <button type="button" class="corner-close-btn" style="width:20px;height:20px;font-size:14px;" data-remove-proj-team="${escapeHtml(tm.id)}" title="جدا کردن تیم از پروژه">×</button>
                    </span>
                  `,
                      )
                      .join('')
                  : `<span class="form-hint">این پروژه فعلاً به هیچ تیمی متصل نیست.</span>`
              }
            </div>
            ${
              eligibleTeamsToAdd.length
                ? `<div style="display:flex; gap:8px; margin-top:12px; flex-wrap:wrap;">
                <select id="addProjTeamSelect" class="select-field" style="max-width:280px;">
                  ${eligibleTeamsToAdd.map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`).join('')}
                </select>
                <button type="button" class="btn-primary btn-sm" id="addProjTeamBtn">+ اتصال تیم به پروژه</button>
              </div>`
                : ''
            }
          </div>
        </section>
      `
          : ''
      }

      <section class="section-block">
        <div class="section-header"><h2 class="section-title"><i class="fa-solid fa-table-columns"></i> خلاصه تسک‌های پروژه (کانبان تعاملی در فاز ۴)</h2></div>
        <div class="empty-state" style="text-align:right; align-items:flex-start;">
          <p><strong>محدوده فاز ۳:</strong> بورد کانبان تعاملی با <code>SortableJS</code>، مودال جزئیات تسک و تقویم تسک‌ها در <strong>فاز ۴</strong> به همین صفحه متصل می‌شود.</p>
          ${
            projectTasks.length
              ? `<div style="width:100%; display:flex; flex-direction:column; gap:8px; margin-top:8px;">
              ${projectTasks
                .map(
                  (t) => `
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding:10px 12px; background:var(--bg-body); border-radius:var(--radius-md); border:1px solid var(--border-color);">
                  <span><strong>${escapeHtml(t.title)}</strong></span>
                  <div style="display:flex; gap:8px; align-items:center;">
                    <span class="badge">${escapeHtml(TASK_STATUS_LABELS_FA[t.status] || t.status)}</span>
                    <span class="form-hint">سررسید: ${t.dueDate ? escapeHtml(formatDateValue(t.dueDate, calendar)) : t.legacyDueDate?.raw ? `${escapeHtml(t.legacyDueDate.raw)} (نیازمند بازبینی)` : 'ندارد'}</span>
                  </div>
                </div>
              `,
                )
                .join('')}
            </div>`
              : `<p class="form-hint">هیچ تسک فعالی در این پروژه ثبت نشده است.</p>`
          }
        </div>
      </section>
    `;

    hero.actionsEl.querySelector('#projEditBtn').addEventListener('click', () => openEditProjectModal(store, project));
    hero.actionsEl.querySelector('#projDeleteBtn').addEventListener('click', async () => {
      const ok = await openConfirmDialog({
        title: 'حذف پروژه',
        message: `آیا از حذف پروژه «${project.title}» اطمینان دارید؟ در صورت وجود تسک یا اتصال‌های تیمی وابسته، حذف متوقف می‌شود.`,
        confirmLabel: 'حذف پروژه',
      });
      if (!ok) return;
      const res = deleteProject(store, project.id);
      if (!res.ok) {
        showToast(translateErrorToPersian(res), { type: 'error', duration: 6000 });
        return;
      }
      showToast('پروژه با موفقیت حذف شد.');
      window.location.hash = project.scope === 'personal' ? '#/personal' : '#/dashboard';
    });

    const addTeamBtn = container.querySelector('#addProjTeamBtn');
    if (addTeamBtn) {
      addTeamBtn.addEventListener('click', () => {
        const teamId = container.querySelector('#addProjTeamSelect').value;
        const res = addTeamToProject(store, project.id, teamId);
        if (!res.ok) {
          showToast(translateErrorToPersian(res), { type: 'error' });
          return;
        }
        showToast('تیم با موفقیت به پروژه متصل شد.');
      });
    }

    container.querySelectorAll('[data-remove-proj-team]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await openConfirmDialog({
          title: 'جدا کردن تیم از پروژه',
          message: 'آیا می‌خواهید این تیم از پروژه جدا شود؟ در صورت کاهش از ۲ تیم به ۱ تیم، ساختار به‌صورت اتمیک به تک‌تیمی تبدیل می‌شود.',
          confirmLabel: 'جدا کردن تیم',
        });
        if (!ok) return;
        const res = removeTeamFromProject(store, project.id, btn.dataset.removeProjTeam);
        if (!res.ok) {
          showToast(translateErrorToPersian(res), { type: 'error', duration: 6000 });
          return;
        }
        showToast('اتصال تیم از پروژه حذف شد.');
      });
    });
  }
}