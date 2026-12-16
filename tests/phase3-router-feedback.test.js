import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyState } from '../src/core/store.js';
import {
  buildHashPath,
  parseHashRoute,
  buildBreadcrumbs,
  getSeoMetadataForRoute,
} from '../src/core/router.js';
import { translateErrorToPersian, escapeHtml } from '../src/ui/feedback.js';

function createRoutingFixture() {
  const now = '2026-12-08T08:00:00.000Z';
  const state = createEmptyState(now);
  state.organizations.push({ id: 'org-1', name: 'سازمان فناوری اودیسئوس', createdAt: now });
  state.departments.push({ id: 'dept-1', organizationId: 'org-1', name: 'دپارتمان فنی', createdAt: now });
  state.teams.push(
    { id: 'team-1', organizationId: 'org-1', departmentId: 'dept-1', name: 'تیم هسته', createdAt: now },
    { id: 'team-2', organizationId: 'org-1', departmentId: 'dept-1', name: 'تیم هوش مصنوعی', createdAt: now },
  );
  state.projects.push(
    {
      id: 'p-personal',
      scope: 'personal',
      organizationId: null,
      departmentId: null,
      teamId: null,
      title: 'برنامه شخصی',
      createdAt: now,
    },
    {
      id: 'p-standalone',
      scope: 'scoped',
      organizationId: null,
      departmentId: null,
      teamId: null,
      title: 'پروژه مستقل',
      createdAt: now,
    },
    {
      id: 'p-single',
      scope: 'scoped',
      organizationId: 'org-1',
      departmentId: 'dept-1',
      teamId: 'team-1',
      title: 'پروژه تک‌تیمی',
      createdAt: now,
    },
    {
      id: 'p-shared',
      scope: 'scoped',
      organizationId: 'org-1',
      departmentId: 'dept-1',
      teamId: null,
      title: 'پروژه مشترک چندتیمی',
      createdAt: now,
    },
  );
  state.projectTeams.push(
    { id: 'pt-1', projectId: 'p-shared', teamId: 'team-1', createdAt: now },
    { id: 'pt-2', projectId: 'p-shared', teamId: 'team-2', createdAt: now },
  );
  return state;
}

describe('Phase 3 Router, Dynamic Breadcrumbs & SEO Indexing Policy', () => {
  it('parses and builds hash routes accurately', () => {
    const r = parseHashRoute(buildHashPath('team', { teamId: 'team-1' }));
    assert.equal(r.name, 'team');
    assert.equal(r.params.teamId, 'team-1');
    assert.equal(r.isPrivate, true);

    const pub = parseHashRoute('#/public');
    assert.equal(pub.name, 'public');
    assert.equal(pub.isPrivate, false);

    const fallback = parseHashRoute('#/unknown/path');
    assert.equal(fallback.name, 'dashboard');
    assert.equal(fallback.isPrivate, true);
  });

  it('builds breadcrumbs strictly from actual database relationships without fabricating parents', () => {
    const state = createRoutingFixture();

    // Personal project -> نمای کلی > فضای شخصی > برنامه شخصی
    const personalCrumbs = buildBreadcrumbs(state, parseHashRoute('#/project/p-personal'));
    assert.deepEqual(personalCrumbs.map((c) => c.label), ['نمای کلی', 'فضای شخصی', 'برنامه شخصی']);

    // Standalone project with null org/dept/team -> نمای کلی > پروژه مستقل
    const standaloneCrumbs = buildBreadcrumbs(state, parseHashRoute('#/project/p-standalone'));
    assert.deepEqual(standaloneCrumbs.map((c) => c.label), ['نمای کلی', 'پروژه مستقل']);

    // Single-team project -> full chain
    const singleCrumbs = buildBreadcrumbs(state, parseHashRoute('#/project/p-single'));
    assert.deepEqual(singleCrumbs.map((c) => c.label), [
      'نمای کلی',
      'سازمان فناوری اودیسئوس',
      'دپارتمان فنی',
      'تیم هسته',
      'پروژه تک‌تیمی',
    ]);

    // Shared multi-team project -> org + dept + project (never falsely picks one team)
    const sharedCrumbs = buildBreadcrumbs(state, parseHashRoute('#/project/p-shared'));
    assert.deepEqual(sharedCrumbs.map((c) => c.label), [
      'نمای کلی',
      'سازمان فناوری اودیسئوس',
      'دپارتمان فنی',
      'پروژه مشترک چندتیمی',
    ]);
  });

  it('enforces SEO robots policy: public page indexable, all private views noindex/nofollow', () => {
    const state = createRoutingFixture();

    const pubSeo = getSeoMetadataForRoute(state, parseHashRoute('#/public'));
    assert.equal(pubSeo.robots, 'index, follow');
    assert.equal(pubSeo.isIndexable, true);

    const privateHashes = [
      '#/dashboard',
      '#/personal',
      '#/org/org-1',
      '#/department/dept-1',
      '#/team/team-1',
      '#/project/p-single',
      '#/migration-review',
    ];
    for (const h of privateHashes) {
      const seo = getSeoMetadataForRoute(state, parseHashRoute(h));
      assert.equal(seo.robots, 'noindex, nofollow', `Expected noindex for ${h}`);
      assert.equal(seo.isIndexable, false);
    }
  });
});

describe('Phase 3 Persian Error Translator & HTML Escaping', () => {
  it('translates domain error codes and dependency counts into Persian', () => {
    const depMsg = translateErrorToPersian({
      ok: false,
      errorCode: 'HAS_DEPENDENCIES',
      dependencies: { departments: ['d1'], teams: ['t1', 't2'] },
    });
    assert.equal(depMsg.includes('۱ دپارتمان'), true);
    assert.equal(depMsg.includes('۲ تیم'), true);

    const cardMsg = translateErrorToPersian({ ok: false, errorCode: 'JUNCTION_MIN_TWO_TEAMS' });
    assert.equal(cardMsg.includes('حداقل ۲ تیم'), true);

    const valMsg = translateErrorToPersian({
      ok: false,
      errorCode: 'VALIDATION_FAILED',
      errors: [{ code: 'P_3_DEPT_ORG_MISMATCH' }],
    });
    assert.equal(valMsg.includes('دپارتمان'), true);
    assert.equal(escapeHtml('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
  });
});