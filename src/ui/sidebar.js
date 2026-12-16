import { buildHashPath } from '../core/router.js';
import { toPersianDigits } from '../utils/date-calendar.js';
import { escapeHtml } from './feedback.js';

/**
 * مدل خالص درخت سایدبار بر پایه روابط واقعی دیتابیس:
 * - پروژه‌های شخصی کاملاً مستقل می‌مانند.
 * - پروژه‌های مشترک چندتیمی فقط یک‌بار در بخش مشترک نمایش داده می‌شوند (بدون تکرار رکورد).
 */
export function buildSidebarModel(state) {
  const safe = state || {};
  const orgs = safe.organizations || [];
  const depts = safe.departments || [];
  const teams = safe.teams || [];
  const projects = safe.projects || [];
  const projectTeams = safe.projectTeams || [];

  const sharedTeamIdsByProject = new Map();
  for (const row of projectTeams) {
    if (!sharedTeamIdsByProject.has(row.projectId)) {
      sharedTeamIdsByProject.set(row.projectId, []);
    }
    sharedTeamIdsByProject.get(row.projectId).push(row.teamId);
  }

  const orgTree = orgs.map((org) => {
    const orgDepts = depts
      .filter((d) => d.organizationId === org.id)
      .map((dept) => {
        const deptTeams = teams
          .filter((t) => t.departmentId === dept.id)
          .map((team) => {
            const directCount = projects.filter(
              (p) => p.scope === 'scoped' && p.teamId === team.id,
            ).length;
            const sharedCount = projectTeams.filter((pt) => pt.teamId === team.id).length;
            return {
              id: team.id,
              name: team.name,
              projectCount: directCount + sharedCount,
            };
          });

        return { id: dept.id, name: dept.name, teams: deptTeams };
      });

    return { id: org.id, name: org.name, departments: orgDepts };
  });

  const personalProjects = projects
    .filter((p) => p.scope === 'personal')
    .map((p) => ({ id: p.id, title: p.title }));

  const sharedProjects = projects
    .filter((p) => p.scope === 'scoped' && (sharedTeamIdsByProject.get(p.id)?.length || 0) >= 2)
    .map((p) => ({
      id: p.id,
      title: p.title,
      teamCount: sharedTeamIdsByProject.get(p.id).length,
    }));

  const unlinkedScopedProjects = projects
    .filter(
      (p) =>
        p.scope === 'scoped' &&
        p.organizationId === null &&
        p.departmentId === null &&
        p.teamId === null &&
        (sharedTeamIdsByProject.get(p.id)?.length || 0) === 0,
    )
    .map((p) => ({ id: p.id, title: p.title }));

  const review = safe.migrationReview || {};
  const pendingConflicts = (review.conflicts || []).filter(
    (c) => c.resolutionStatus === 'pending',
  ).length;
  const pendingReviewCount =
    (review.unassignedTasks?.length || 0) +
    (review.unmappedPermissionGroups?.length || 0) +
    (review.incompleteDates?.length || 0) +
    pendingConflicts;

  return {
    orgTree,
    personalProjects,
    sharedProjects,
    unlinkedScopedProjects,
    pendingReviewCount,
  };
}

export function renderSidebar(container, state, route, handlers = {}) {
  if (!container) return null;
  const model = buildSidebarModel(state);

  const isActive = (name, paramKey, paramVal) => {
    if (route.name !== name) return false;
    if (!paramKey) return true;
    return route.params?.[paramKey] === paramVal;
  };

  const orgTreeHtml = model.orgTree.length
    ? model.orgTree
        .map(
          (org) => `
      <div class="tree-node">
        <div class="tree-row ${isActive('organization', 'orgId', org.id) ? 'active' : ''}">
          <a href="${buildHashPath('organization', { orgId: org.id })}" class="tree-link" title="داشبورد سازمان ${escapeHtml(org.name)}">
            <i class="fa-solid fa-building" aria-hidden="true"></i>
            <span class="sidebar-label">${escapeHtml(org.name)}</span>
          </a>
          <button type="button" class="ctx-add-btn" data-action="create-dept" data-org-id="${escapeHtml(org.id)}" title="افزودن دپارتمان جدید" aria-label="افزودن دپارتمان جدید">+</button>
        </div>
        ${
          org.departments.length
            ? `<div class="tree-children">
            ${org.departments
              .map(
                (dept) => `
              <div class="tree-node">
                <div class="tree-row ${isActive('department', 'deptId', dept.id) ? 'active' : ''}">
                  <a href="${buildHashPath('department', { deptId: dept.id })}" class="tree-link" title="داشبورد دپارتمان ${escapeHtml(dept.name)}">
                    <i class="fa-solid fa-sitemap" aria-hidden="true"></i>
                    <span class="sidebar-label">${escapeHtml(dept.name)}</span>
                  </a>
                  <button type="button" class="ctx-add-btn" data-action="create-team" data-org-id="${escapeHtml(org.id)}" data-dept-id="${escapeHtml(dept.id)}" title="افزودن تیم جدید" aria-label="افزودن تیم جدید">+</button>
                </div>
                ${
                  dept.teams.length
                    ? `<div class="tree-children">
                    ${dept.teams
                      .map(
                        (team) => `
                      <div class="tree-row ${isActive('team', 'teamId', team.id) ? 'active' : ''}">
                        <a href="${buildHashPath('team', { teamId: team.id })}" class="tree-link" title="داشبورد تیم ${escapeHtml(team.name)}">
                          <i class="fa-solid fa-people-group" aria-hidden="true"></i>
                          <span class="sidebar-label">${escapeHtml(team.name)}</span>
                        </a>
                        ${team.projectCount > 0 ? `<span class="count-pill">${toPersianDigits(team.projectCount)}</span>` : ''}
                      </div>
                    `,
                      )
                      .join('')}
                  </div>`
                    : ''
                }
              </div>
            `,
              )
              .join('')}
          </div>`
            : ''
        }
      </div>
    `,
        )
        .join('')
    : `<div class="form-hint" style="padding: 4px 10px;">هنوز سازمانی ثبت نشده است.</div>`;

  const personalHtml = model.personalProjects
    .map(
      (p) => `
      <div class="tree-row ${isActive('project', 'projectId', p.id) ? 'active' : ''}">
        <a href="${buildHashPath('project', { projectId: p.id })}" class="tree-link" title="پروژه شخصی ${escapeHtml(p.title)}">
          <i class="fa-solid fa-lock" aria-hidden="true"></i>
          <span class="sidebar-label">${escapeHtml(p.title)}</span>
        </a>
      </div>
    `,
    )
    .join('');

  const sharedHtml = model.sharedProjects.length
    ? `
      <div class="sidebar-section">
        <div class="sidebar-section-header"><span>پروژه‌های مشترک چندتیمی</span></div>
        ${model.sharedProjects
          .map(
            (p) => `
          <div class="tree-row ${isActive('project', 'projectId', p.id) ? 'active' : ''}">
            <a href="${buildHashPath('project', { projectId: p.id })}" class="tree-link" title="پروژه مشترک ${escapeHtml(p.title)}">
              <i class="fa-solid fa-diagram-project" aria-hidden="true"></i>
              <span class="sidebar-label">${escapeHtml(p.title)}</span>
            </a>
            <span class="count-pill">${toPersianDigits(p.teamCount)} تیم</span>
          </div>
        `,
          )
          .join('')}
      </div>
    `
    : '';

  const unlinkedHtml = model.unlinkedScopedProjects.length
    ? `
      <div class="sidebar-section">
        <div class="sidebar-section-header"><span>پروژه‌های مستقل (بدون سازمان)</span></div>
        ${model.unlinkedScopedProjects
          .map(
            (p) => `
          <div class="tree-row ${isActive('project', 'projectId', p.id) ? 'active' : ''}">
            <a href="${buildHashPath('project', { projectId: p.id })}" class="tree-link" title="${escapeHtml(p.title)}">
              <i class="fa-regular fa-folder" aria-hidden="true"></i>
              <span class="sidebar-label">${escapeHtml(p.title)}</span>
            </a>
          </div>
        `,
          )
          .join('')}
      </div>
    `
    : '';

  container.innerHTML = `
    <div class="sidebar-section">
      <div class="tree-row ${isActive('dashboard') ? 'active' : ''}">
        <a href="#/dashboard" class="tree-link" title="نمای کلی فضای کاری">
          <i class="fa-solid fa-house" aria-hidden="true"></i>
          <span class="sidebar-label">نمای کلی</span>
        </a>
        <button type="button" class="ctx-add-btn" data-action="create-project" title="ایجاد پروژه جدید" aria-label="ایجاد پروژه جدید">+</button>
      </div>
    </div>

    <div class="sidebar-section">
      <div class="sidebar-section-header">
        <span>سازمان‌ها و ساختار تیمی</span>
        <button type="button" class="ctx-add-btn" data-action="create-org" title="ایجاد سازمان جدید" aria-label="ایجاد سازمان جدید">+</button>
      </div>
      ${orgTreeHtml}
    </div>

    ${sharedHtml}
    ${unlinkedHtml}

    <div class="sidebar-section">
      <div class="sidebar-section-header">
        <span>فضای شخصی</span>
        <button type="button" class="ctx-add-btn" data-action="create-personal-project" title="ایجاد پروژه شخصی جدید" aria-label="ایجاد پروژه شخصی جدید">+</button>
      </div>
      <div class="tree-row ${isActive('personal') ? 'active' : ''}">
        <a href="#/personal" class="tree-link" title="مدیریت پروژه‌های شخصی">
          <i class="fa-solid fa-user-shield" aria-hidden="true"></i>
          <span class="sidebar-label">همه پروژه‌های شخصی</span>
        </a>
        <span class="count-pill">${toPersianDigits(model.personalProjects.length)}</span>
      </div>
      ${personalHtml ? `<div class="tree-children">${personalHtml}</div>` : ''}
    </div>
  `;

  container.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const action = btn.dataset.action;
      if (action === 'create-org' && handlers.onCreateOrg) handlers.onCreateOrg();
      if (action === 'create-dept' && handlers.onCreateDept) handlers.onCreateDept(btn.dataset.orgId);
      if (action === 'create-team' && handlers.onCreateTeam) {
        handlers.onCreateTeam(btn.dataset.orgId, btn.dataset.deptId);
      }
      if (action === 'create-project' && handlers.onCreateProject) handlers.onCreateProject({});
      if (action === 'create-personal-project' && handlers.onCreateProject) {
        handlers.onCreateProject({ scope: 'personal' });
      }
    });
  });

  return model;
}