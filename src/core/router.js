/**
 * Pure hash router, dynamic database-driven breadcrumbs builder, and SEO robots policy.
 * - Public route (`#/public`) -> `index, follow`
 * - All private workspace/dashboard routes -> `noindex, nofollow`
 */

function safeDecode(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function buildHashPath(name, params = {}) {
  switch (name) {
    case 'public':
      return '#/public';
    case 'dashboard':
      return '#/dashboard';
    case 'personal':
      return '#/personal';
    case 'organization':
      return `#/org/${encodeURIComponent(params.orgId || '')}`;
    case 'department':
      return `#/department/${encodeURIComponent(params.deptId || '')}`;
    case 'team':
      return `#/team/${encodeURIComponent(params.teamId || '')}`;
    case 'project':
      return `#/project/${encodeURIComponent(params.projectId || '')}`;
    case 'migration-review':
      return '#/migration-review';
    default:
      return '#/dashboard';
  }
}

export function parseHashRoute(hashStr = '') {
  const cleaned = String(hashStr || '')
    .replace(/^#/, '')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '');

  if (!cleaned || cleaned === 'dashboard') {
    return { name: 'dashboard', params: {}, isPrivate: true, hash: '#/dashboard' };
  }

  const parts = cleaned.split('/');
  const head = parts[0];
  const id = parts[1] ? safeDecode(parts[1]) : '';

  if (head === 'public') {
    return { name: 'public', params: {}, isPrivate: false, hash: '#/public' };
  }
  if (head === 'personal') {
    return { name: 'personal', params: {}, isPrivate: true, hash: '#/personal' };
  }
  if (head === 'migration-review') {
    return { name: 'migration-review', params: {}, isPrivate: true, hash: '#/migration-review' };
  }
  if (head === 'org' && id) {
    return { name: 'organization', params: { orgId: id }, isPrivate: true, hash: buildHashPath('organization', { orgId: id }) };
  }
  if (head === 'department' && id) {
    return { name: 'department', params: { deptId: id }, isPrivate: true, hash: buildHashPath('department', { deptId: id }) };
  }
  if (head === 'team' && id) {
    return { name: 'team', params: { teamId: id }, isPrivate: true, hash: buildHashPath('team', { teamId: id }) };
  }
  if (head === 'project' && id) {
    return { name: 'project', params: { projectId: id }, isPrivate: true, hash: buildHashPath('project', { projectId: id }) };
  }

  return { name: 'dashboard', params: {}, isPrivate: true, hash: '#/dashboard' };
}

/**
 * Dynamically builds breadcrumbs strictly from real database relationships in `state`.
 * Never invents placeholder parents or falsely assigns a single team to a multi-team project.
 */
export function buildBreadcrumbs(state, route) {
  const safeState = state || {};
  const orgs = safeState.organizations || [];
  const depts = safeState.departments || [];
  const teams = safeState.teams || [];
  const projects = safeState.projects || [];

  if (route.name === 'public') {
    return [{ label: 'معرفی اودیسئوس', hash: '#/public', current: true }];
  }

  const crumbs = [{ label: 'نمای کلی', hash: '#/dashboard', current: route.name === 'dashboard' }];

  if (route.name === 'dashboard') {
    return crumbs;
  }

  if (route.name === 'personal') {
    crumbs.push({ label: 'فضای شخصی', hash: '#/personal', current: true });
    return crumbs;
  }

  if (route.name === 'migration-review') {
    crumbs.push({ label: 'بازبینی انتقال داده‌ها', hash: '#/migration-review', current: true });
    return crumbs;
  }

  if (route.name === 'organization') {
    const org = orgs.find((o) => o.id === route.params.orgId);
    crumbs.push({
      label: org ? org.name : 'سازمان یافت نشد',
      hash: route.hash,
      current: true,
    });
    return crumbs;
  }

  if (route.name === 'department') {
    const dept = depts.find((d) => d.id === route.params.deptId);
    if (!dept) {
      crumbs.push({ label: 'دپارتمان یافت نشد', hash: route.hash, current: true });
      return crumbs;
    }
    const org = orgs.find((o) => o.id === dept.organizationId);
    if (org) {
      crumbs.push({ label: org.name, hash: buildHashPath('organization', { orgId: org.id }), current: false });
    }
    crumbs.push({ label: dept.name, hash: route.hash, current: true });
    return crumbs;
  }

  if (route.name === 'team') {
    const team = teams.find((t) => t.id === route.params.teamId);
    if (!team) {
      crumbs.push({ label: 'تیم یافت نشد', hash: route.hash, current: true });
      return crumbs;
    }
    const org = orgs.find((o) => o.id === team.organizationId);
    const dept = depts.find((d) => d.id === team.departmentId);
    if (org) {
      crumbs.push({ label: org.name, hash: buildHashPath('organization', { orgId: org.id }), current: false });
    }
    if (dept) {
      crumbs.push({ label: dept.name, hash: buildHashPath('department', { deptId: dept.id }), current: false });
    }
    crumbs.push({ label: team.name, hash: route.hash, current: true });
    return crumbs;
  }

  if (route.name === 'project') {
    const proj = projects.find((p) => p.id === route.params.projectId);
    if (!proj) {
      crumbs.push({ label: 'پروژه یافت نشد', hash: route.hash, current: true });
      return crumbs;
    }
    if (proj.scope === 'personal') {
      crumbs.push({ label: 'فضای شخصی', hash: '#/personal', current: false });
    } else {
      const org = proj.organizationId ? orgs.find((o) => o.id === proj.organizationId) : null;
      const dept = proj.departmentId ? depts.find((d) => d.id === proj.departmentId) : null;
      const team = proj.teamId ? teams.find((t) => t.id === proj.teamId) : null;

      if (org) {
        crumbs.push({ label: org.name, hash: buildHashPath('organization', { orgId: org.id }), current: false });
      }
      if (dept) {
        crumbs.push({ label: dept.name, hash: buildHashPath('department', { deptId: dept.id }), current: false });
      }
      if (team) {
        crumbs.push({ label: team.name, hash: buildHashPath('team', { teamId: team.id }), current: false });
      }
    }
    crumbs.push({ label: proj.title, hash: route.hash, current: true });
    return crumbs;
  }

  return crumbs;
}

export function getSeoMetadataForRoute(state, route) {
  const crumbs = buildBreadcrumbs(state, route);
  const leaf = crumbs[crumbs.length - 1]?.label || 'اودیسئوس';
  const isPublic = route.name === 'public';

  return {
    title: isPublic
      ? 'اودیسئوس | پلتفرم مدیریت سازمان، تیم‌ها و پروژه‌ها'
      : `${leaf} | اودیسئوس`,
    robots: isPublic ? 'index, follow' : 'noindex, nofollow',
    isIndexable: isPublic,
  };
}

export function applyRouteSeoToDocument(doc, seoMeta) {
  if (!doc) return;
  doc.title = seoMeta.title;
  const robotsEl = doc.getElementById('metaRobots');
  if (robotsEl) {
    robotsEl.setAttribute('content', seoMeta.robots);
  }
}