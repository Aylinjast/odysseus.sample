import { nowUtcTimestamp } from '../utils/date-calendar.js';
import { buildHashPath } from '../core/router.js';
import { createOrganization, updateOrganization } from '../modules/organization.js';
import { createDepartment, updateDepartment } from '../modules/department.js';
import { createTeam, updateTeam } from '../modules/team.js';
import { createProject, updateProject } from '../modules/project.js';
import {
  escapeHtml,
  translateErrorToPersian,
  showToast,
  openModal,
} from '../ui/feedback.js';

const DEPARTMENT_TEMPLATES = Object.freeze([
  { id: '', label: 'بدون قالب (نام سفارشی)' },
  { id: 'engineering', label: 'فنی و مهندسی' },
  { id: 'product-design', label: 'طراحی محصول و تجربه کاربری' },
  { id: 'ai-data', label: 'هوش مصنوعی و تحلیل داده' },
  { id: 'marketing-sales', label: 'بازاریابی و فروش' },
  { id: 'operations-hr', label: 'عملیات و منابع انسانی' },
]);

function navigateTo(hash) {
  window.location.hash = hash;
}

export function openCreateOrgModal(store, existingOrg = null) {
  const isEdit = Boolean(existingOrg);
  openModal({
    title: isEdit ? 'ویرایش سازمان' : 'ایجاد سازمان جدید',
    bodyHtml: `
      <form id="orgForm" class="form-stack">
        <div class="form-group">
          <label for="orgNameInput">نام سازمان</label>
          <input type="text" id="orgNameInput" class="input-field" required placeholder="مثلاً: سازمان فناوری اودیسئوس" value="${escapeHtml(existingOrg?.name || '')}">
        </div>
        <div class="form-group">
          <label for="orgGoalInput">هدف استراتژیک سازمان (اختیاری)</label>
          <textarea id="orgGoalInput" class="textarea-field" rows="3" placeholder="هدف کلان این سازمان را بنویسید...">${escapeHtml(existingOrg?.goal || '')}</textarea>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn-outline" id="modalCancelBtn">انصراف</button>
      <button type="submit" form="orgForm" class="btn-primary">${isEdit ? 'ذخیره تغییرات' : 'ایجاد سازمان'}</button>
    `,
    onMount({ bodyEl, footerEl, closeModal }) {
      footerEl.querySelector('#modalCancelBtn').addEventListener('click', closeModal);
      const form = bodyEl.querySelector('#orgForm');
      form.querySelector('#orgNameInput').focus();
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = form.querySelector('#orgNameInput').value;
        const goal = form.querySelector('#orgGoalInput').value;
        const res = isEdit
          ? updateOrganization(store, existingOrg.id, { name, goal })
          : createOrganization(store, { name, goal });
        if (!res.ok) {
          showToast(translateErrorToPersian(res), { type: 'error' });
          return;
        }
        closeModal();
        showToast(isEdit ? 'اطلاعات سازمان با موفقیت به‌روزرسانی شد.' : 'سازمان جدید با موفقیت ایجاد شد.');
        if (!isEdit) navigateTo(buildHashPath('organization', { orgId: res.organization.id }));
      });
    },
  });
}

export function openCreateDeptModal(store, defaultOrgId = '', existingDept = null) {
  const state = store.getState();
  const isEdit = Boolean(existingDept);
  if (!isEdit && state.organizations.length === 0) {
    showToast('ابتدا باید حداقل یک سازمان ایجاد کنید.', { type: 'warning' });
    return;
  }

  const orgOptions = state.organizations
    .map(
      (o) =>
        `<option value="${escapeHtml(o.id)}" ${o.id === (existingDept?.organizationId || defaultOrgId) ? 'selected' : ''}>${escapeHtml(o.name)}</option>`,
    )
    .join('');

  const tplOptions = DEPARTMENT_TEMPLATES.map(
    (t) =>
      `<option value="${escapeHtml(t.id)}" ${t.id === (existingDept?.template || '') ? 'selected' : ''}>${escapeHtml(t.label)}</option>`,
  ).join('');

  openModal({
    title: isEdit ? 'ویرایش دپارتمان' : 'ایجاد دپارتمان جدید',
    bodyHtml: `
      <form id="deptForm" class="form-stack">
        ${
          !isEdit
            ? `<div class="form-group">
            <label for="deptOrgSelect">سازمان والد</label>
            <select id="deptOrgSelect" class="select-field" required>${orgOptions}</select>
          </div>`
            : ''
        }
        <div class="form-group">
          <label for="deptTemplateSelect">قالب آماده (اختیاری)</label>
          <select id="deptTemplateSelect" class="select-field">${tplOptions}</select>
          <span class="form-hint">با انتخاب قالب، نام پیشنهادی درج می‌شود و همچنان می‌توانید نام دلخواه خود را بنویسید.</span>
        </div>
        <div class="form-group">
          <label for="deptNameInput">نام دپارتمان</label>
          <input type="text" id="deptNameInput" class="input-field" required placeholder="نام دپارتمان را وارد کنید..." value="${escapeHtml(existingDept?.name || '')}">
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn-outline" id="modalCancelBtn">انصراف</button>
      <button type="submit" form="deptForm" class="btn-primary">${isEdit ? 'ذخیره تغییرات' : 'ایجاد دپارتمان'}</button>
    `,
    onMount({ bodyEl, footerEl, closeModal }) {
      footerEl.querySelector('#modalCancelBtn').addEventListener('click', closeModal);
      const form = bodyEl.querySelector('#deptForm');
      const tplSel = form.querySelector('#deptTemplateSelect');
      const nameInput = form.querySelector('#deptNameInput');

      tplSel.addEventListener('change', () => {
        const chosen = DEPARTMENT_TEMPLATES.find((t) => t.id === tplSel.value);
        if (chosen && chosen.id && !nameInput.value.trim()) {
          nameInput.value = `دپارتمان ${chosen.label}`;
        }
      });

      nameInput.focus();
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = nameInput.value;
        const template = tplSel.value || null;
        const res = isEdit
          ? updateDepartment(store, existingDept.id, { name, template })
          : createDepartment(store, {
              organizationId: form.querySelector('#deptOrgSelect').value,
              name,
              template,
            });
        if (!res.ok) {
          showToast(translateErrorToPersian(res), { type: 'error' });
          return;
        }
        closeModal();
        showToast(isEdit ? 'اطلاعات دپارتمان به‌روزرسانی شد.' : 'دپارتمان جدید با موفقیت ایجاد شد.');
        if (!isEdit) navigateTo(buildHashPath('department', { deptId: res.department.id }));
      });
    },
  });
}

export function openCreateTeamModal(store, { orgId = '', deptId = '', existingTeam = null } = {}) {
  const state = store.getState();
  const isEdit = Boolean(existingTeam);

  if (!isEdit && state.departments.length === 0) {
    showToast('برای ساخت تیم، ابتدا باید یک دپارتمان داخل سازمان ایجاد کنید.', { type: 'warning' });
    return;
  }

  const deptOptions = state.departments
    .map((d) => {
      const org = state.organizations.find((o) => o.id === d.organizationId);
      const label = org ? `${d.name} (${org.name})` : d.name;
      return `<option value="${escapeHtml(d.id)}" ${d.id === (existingTeam?.departmentId || deptId) ? 'selected' : ''}>${escapeHtml(label)}</option>`;
    })
    .join('');

  const userOptions =
    `<option value="">بدون رهبر تیم</option>` +
    state.users
      .map(
        (u) =>
          `<option value="${escapeHtml(u.id)}" ${u.id === existingTeam?.leaderId ? 'selected' : ''}>${escapeHtml(u.name)}</option>`,
      )
      .join('');

  openModal({
    title: isEdit ? 'ویرایش تیم' : 'ایجاد تیم جدید',
    bodyHtml: `
      <form id="teamForm" class="form-stack">
        ${
          !isEdit
            ? `<div class="form-group">
            <label for="teamDeptSelect">دپارتمان والد</label>
            <select id="teamDeptSelect" class="select-field" required>${deptOptions}</select>
          </div>`
            : ''
        }
        <div class="form-group">
          <label for="teamNameInput">نام تیم</label>
          <input type="text" id="teamNameInput" class="input-field" required placeholder="مثلاً: تیم هسته محصول" value="${escapeHtml(existingTeam?.name || '')}">
        </div>
        <div class="form-group">
          <label for="teamLeaderSelect">رهبر تیم (اختیاری)</label>
          <select id="teamLeaderSelect" class="select-field">${userOptions}</select>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn-outline" id="modalCancelBtn">انصراف</button>
      <button type="submit" form="teamForm" class="btn-primary">${isEdit ? 'ذخیره تغییرات' : 'ایجاد تیم'}</button>
    `,
    onMount({ bodyEl, footerEl, closeModal }) {
      footerEl.querySelector('#modalCancelBtn').addEventListener('click', closeModal);
      const form = bodyEl.querySelector('#teamForm');
      form.querySelector('#teamNameInput').focus();
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = form.querySelector('#teamNameInput').value;
        const leaderId = form.querySelector('#teamLeaderSelect').value || null;
        let res;
        if (isEdit) {
          res = updateTeam(store, existingTeam.id, { name, leaderId });
        } else {
          const deptSel = form.querySelector('#teamDeptSelect');
          const chosenDept = state.departments.find((d) => d.id === deptSel.value);
          res = createTeam(store, {
            organizationId: chosenDept?.organizationId || orgId,
            departmentId: deptSel.value,
            name,
            leaderId,
          });
        }
        if (!res.ok) {
          showToast(translateErrorToPersian(res), { type: 'error' });
          return;
        }
        closeModal();
        showToast(isEdit ? 'تیم با موفقیت ویرایش شد.' : 'تیم جدید با موفقیت ایجاد شد.');
        if (!isEdit) navigateTo(buildHashPath('team', { teamId: res.team.id }));
      });
    },
  });
}

export function openCreateProjectModal(store, defaults = {}) {
  const state = store.getState();
  const initialScope = defaults.scope === 'personal' ? 'personal' : 'scoped';
  const initialOrgId = defaults.organizationId || '';
  const initialDeptId = defaults.departmentId || '';
  const initialTeamId = defaults.teamId || '';

  openModal({
    title: initialScope === 'personal' ? 'ایجاد پروژه شخصی جدید' : 'ایجاد پروژه جدید',
    bodyHtml: `
      <form id="projectForm" class="form-stack">
        <div class="form-group">
          <label for="projTitleInput">عنوان پروژه</label>
          <input type="text" id="projTitleInput" class="input-field" required placeholder="عنوان پروژه را وارد کنید...">
        </div>
        <div class="form-group">
          <label for="projGoalInput">هدف پروژه (اختیاری)</label>
          <textarea id="projGoalInput" class="textarea-field" rows="2" placeholder="توضیح یا هدف کلیدی پروژه..."></textarea>
        </div>
        <div class="form-group">
          <label for="projScopeSelect">نوع فضای پروژه</label>
          <select id="projScopeSelect" class="select-field">
            <option value="scoped" ${initialScope === 'scoped' ? 'selected' : ''}>سازمانی / مستقل (روابط اختیاری)</option>
            <option value="personal" ${initialScope === 'personal' ? 'selected' : ''}>شخصی (کاملاً مستقل از سازمان و تیم)</option>
          </select>
        </div>
        <div id="scopedRelationsBlock" class="form-stack" ${initialScope === 'personal' ? 'hidden' : ''}>
          <div class="form-group">
            <label for="projOrgSelect">سازمان (اختیاری)</label>
            <select id="projOrgSelect" class="select-field"></select>
          </div>
          <div class="form-group">
            <label for="projDeptSelect">دپارتمان (اختیاری)</label>
            <select id="projDeptSelect" class="select-field"></select>
          </div>
          <div class="form-group">
            <label for="projTeamModeSelect">نحوه اتصال به تیم (اختیاری)</label>
            <select id="projTeamModeSelect" class="select-field">
              <option value="none" ${!initialTeamId ? 'selected' : ''}>بدون تیم (خالی)</option>
              <option value="single" ${initialTeamId ? 'selected' : ''}>متعلق به یک تیم مشخص</option>
              <option value="shared">مشترک میان چند تیم (حداقل ۲ تیم)</option>
            </select>
          </div>
          <div class="form-group" id="singleTeamWrap" ${initialTeamId ? '' : 'hidden'}>
            <label for="projSingleTeamSelect">انتخاب تیم</label>
            <select id="projSingleTeamSelect" class="select-field"></select>
          </div>
          <div class="form-group" id="sharedTeamsWrap" hidden>
            <label>انتخاب تیم‌های مشترک (حداقل ۲ تیم متمایز)</label>
            <div id="projSharedTeamsList" class="form-stack" style="gap:6px;"></div>
          </div>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn-outline" id="modalCancelBtn">انصراف</button>
      <button type="submit" form="projectForm" class="btn-primary">ایجاد پروژه</button>
    `,
    onMount({ bodyEl, footerEl, closeModal }) {
      footerEl.querySelector('#modalCancelBtn').addEventListener('click', closeModal);
      const form = bodyEl.querySelector('#projectForm');
      const scopeSel = form.querySelector('#projScopeSelect');
      const scopedBlock = form.querySelector('#scopedRelationsBlock');
      const orgSel = form.querySelector('#projOrgSelect');
      const deptSel = form.querySelector('#projDeptSelect');
      const teamModeSel = form.querySelector('#projTeamModeSelect');
      const singleWrap = form.querySelector('#singleTeamWrap');
      const singleTeamSel = form.querySelector('#projSingleTeamSelect');
      const sharedWrap = form.querySelector('#sharedTeamsWrap');
      const sharedList = form.querySelector('#projSharedTeamsList');

      function populateOrgs() {
        orgSel.innerHTML =
          `<option value="">بدون سازمان (خالی)</option>` +
          state.organizations
            .map(
              (o) =>
                `<option value="${escapeHtml(o.id)}" ${o.id === initialOrgId ? 'selected' : ''}>${escapeHtml(o.name)}</option>`,
            )
            .join('');
      }

      function populateDepts(selectedDept = '') {
        const chosenOrgId = orgSel.value || null;
        const allowedDepts = chosenOrgId
          ? state.departments.filter((d) => d.organizationId === chosenOrgId)
          : state.departments;
        deptSel.innerHTML =
          `<option value="">بدون دپارتمان (خالی)</option>` +
          allowedDepts
            .map(
              (d) =>
                `<option value="${escapeHtml(d.id)}" ${d.id === selectedDept ? 'selected' : ''}>${escapeHtml(d.name)}</option>`,
            )
            .join('');
      }

      function populateTeams(selectedTeam = '') {
        const chosenOrgId = orgSel.value || null;
        const chosenDeptId = deptSel.value || null;
        const allowedTeams = state.teams.filter((t) => {
          if (chosenOrgId && t.organizationId !== chosenOrgId) return false;
          if (chosenDeptId && t.departmentId !== chosenDeptId) return false;
          return true;
        });

        singleTeamSel.innerHTML = allowedTeams.length
          ? allowedTeams
              .map(
                (t) =>
                  `<option value="${escapeHtml(t.id)}" ${t.id === selectedTeam ? 'selected' : ''}>${escapeHtml(t.name)}</option>`,
              )
              .join('')
          : `<option value="">تیمی در این محدوده موجود نیست</option>`;

        sharedList.innerHTML = allowedTeams.length
          ? allowedTeams
              .map(
                (t) => `
              <label style="display:flex; align-items:center; gap:8px; font-weight:400;">
                <input type="checkbox" class="shared-team-chk" value="${escapeHtml(t.id)}">
                <span>${escapeHtml(t.name)}</span>
              </label>
            `,
              )
              .join('')
          : `<span class="form-hint">حداقل ۲ تیم در این محدوده برای اشتراک‌گذاری لازم است.</span>`;
      }

      function syncVisibility() {
        const isPersonal = scopeSel.value === 'personal';
        scopedBlock.hidden = isPersonal;
        singleWrap.hidden = isPersonal || teamModeSel.value !== 'single';
        sharedWrap.hidden = isPersonal || teamModeSel.value !== 'shared';
      }

      populateOrgs();
      populateDepts(initialDeptId);
      populateTeams(initialTeamId);
      syncVisibility();

      scopeSel.addEventListener('change', syncVisibility);
      teamModeSel.addEventListener('change', syncVisibility);
      orgSel.addEventListener('change', () => {
        populateDepts('');
        populateTeams('');
      });
      deptSel.addEventListener('change', () => populateTeams(''));

      form.querySelector('#projTitleInput').focus();
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const scope = scopeSel.value;
        const title = form.querySelector('#projTitleInput').value;
        const goal = form.querySelector('#projGoalInput').value;

        let payload;
        if (scope === 'personal') {
          payload = { scope: 'personal', title, goal };
        } else {
          const organizationId = orgSel.value || null;
          const departmentId = deptSel.value || null;
          const mode = teamModeSel.value;
          const teamId = mode === 'single' ? singleTeamSel.value || null : null;
          const sharedTeamIds =
            mode === 'shared'
              ? Array.from(sharedList.querySelectorAll('.shared-team-chk:checked')).map((el) => el.value)
              : [];

          payload = { scope: 'scoped', organizationId, departmentId, teamId, sharedTeamIds, title, goal };
        }

        const res = createProject(store, payload);
        if (!res.ok) {
          showToast(translateErrorToPersian(res), { type: 'error' });
          return;
        }
        closeModal();
        showToast('پروژه جدید با موفقیت ایجاد شد.');
        navigateTo(buildHashPath('project', { projectId: res.project.id }));
      });
    },
  });
}

export function openEditProjectModal(store, project) {
  openModal({
    title: 'ویرایش اطلاعات پروژه',
    bodyHtml: `
      <form id="editProjForm" class="form-stack">
        <div class="form-group">
          <label for="editProjTitle">عنوان پروژه</label>
          <input type="text" id="editProjTitle" class="input-field" required value="${escapeHtml(project.title)}">
        </div>
        <div class="form-group">
          <label for="editProjGoal">هدف پروژه</label>
          <textarea id="editProjGoal" class="textarea-field" rows="3">${escapeHtml(project.goal || '')}</textarea>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn-outline" id="modalCancelBtn">انصراف</button>
      <button type="submit" form="editProjForm" class="btn-primary">ذخیره تغییرات</button>
    `,
    onMount({ bodyEl, footerEl, closeModal }) {
      footerEl.querySelector('#modalCancelBtn').addEventListener('click', closeModal);
      bodyEl.querySelector('#editProjForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const res = updateProject(store, project.id, {
          title: bodyEl.querySelector('#editProjTitle').value,
          goal: bodyEl.querySelector('#editProjGoal').value,
        });
        if (!res.ok) {
          showToast(translateErrorToPersian(res), { type: 'error' });
          return;
        }
        closeModal();
        showToast('اطلاعات پروژه با موفقیت ویرایش شد.');
      });
    },
  });
}

export function openCreateUserOrRoleModal(store, mode, defaultScopeType = 'team') {
  if (mode === 'user') {
    openModal({
      title: 'افزودن کاربر جدید به سامانه',
      bodyHtml: `
        <form id="newUserForm" class="form-stack">
          <div class="form-group">
            <label for="userNameInput">نام و نام خانوادگی</label>
            <input type="text" id="userNameInput" class="input-field" required placeholder="نام کاربر...">
          </div>
          <div class="form-group">
            <label for="userEmailInput">ایمیل (اختیاری)</label>
            <input type="email" id="userEmailInput" class="input-field" dir="ltr" placeholder="name@example.com">
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn-outline" id="modalCancelBtn">انصراف</button>
        <button type="submit" form="newUserForm" class="btn-primary">ثبت کاربر</button>
      `,
      onMount({ bodyEl, footerEl, closeModal }) {
        footerEl.querySelector('#modalCancelBtn').addEventListener('click', closeModal);
        const form = bodyEl.querySelector('#newUserForm');
        form.querySelector('#userNameInput').focus();
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const name = form.querySelector('#userNameInput').value.trim();
          const email = form.querySelector('#userEmailInput').value.trim();
          if (!name) return;
          const draft = store.getState();
          draft.users.push({
            id: `u-${globalThis.crypto.randomUUID()}`,
            name,
            email,
            skills: [],
            goals: '',
          });
          const res = store.save(draft);
          if (!res.ok) {
            showToast(translateErrorToPersian(res), { type: 'error' });
            return;
          }
          closeModal();
          showToast('کاربر جدید با موفقیت ثبت شد.');
        });
      },
    });
    return;
  }

  openModal({
    title: 'تعریف نقش دامنه‌دار جدید',
    bodyHtml: `
      <form id="newRoleForm" class="form-stack">
        <div class="form-group">
          <label for="roleNameInput">عنوان نقش</label>
          <input type="text" id="roleNameInput" class="input-field" required placeholder="مثلاً: رهبر تیم یا عضو تیم">
        </div>
        <div class="form-group">
          <label for="roleScopeSelect">سطح دامنه نقش</label>
          <select id="roleScopeSelect" class="select-field">
            <option value="team" ${defaultScopeType === 'team' ? 'selected' : ''}>تیم</option>
            <option value="department" ${defaultScopeType === 'department' ? 'selected' : ''}>دپارتمان</option>
            <option value="organization" ${defaultScopeType === 'organization' ? 'selected' : ''}>سازمان</option>
          </select>
        </div>
        <div class="form-group">
          <label for="rolePermsInput">مجوزها (با ویرگول انگلیسی جدا کنید)</label>
          <input type="text" id="rolePermsInput" class="input-field" dir="ltr" value="task.create, task.edit">
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn-outline" id="modalCancelBtn">انصراف</button>
      <button type="submit" form="newRoleForm" class="btn-primary">ایجاد نقش</button>
    `,
    onMount({ bodyEl, footerEl, closeModal }) {
      footerEl.querySelector('#modalCancelBtn').addEventListener('click', closeModal);
      const form = bodyEl.querySelector('#newRoleForm');
      form.querySelector('#roleNameInput').focus();
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = form.querySelector('#roleNameInput').value.trim();
        const scopeType = form.querySelector('#roleScopeSelect').value;
        const permissions = form
          .querySelector('#rolePermsInput')
          .value.split(',')
          .map((p) => p.trim())
          .filter(Boolean);
        if (!name) return;
        const draft = store.getState();
        draft.roles.push({
          id: `role-${globalThis.crypto.randomUUID()}`,
          name,
          scopeType,
          permissions,
          isSystem: false,
          createdAt: nowUtcTimestamp(),
        });
        const res = store.save(draft);
        if (!res.ok) {
          showToast(translateErrorToPersian(res), { type: 'error' });
          return;
        }
        closeModal();
        showToast('نقش جدید با موفقیت تعریف شد.');
      });
    },
  });
}