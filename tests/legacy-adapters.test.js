import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMockStorage } from './helpers/mock-storage.js';
import { STORE_KEY, createEmptyState, createStore } from '../src/core/store.js';
import {
  createChatAdapter,
  createWorkTimeAdapter,
  createAiWidgetAdapter,
  createNotificationAdapter,
  createTimelineAdapter,
  createThemePreferencesAdapter,
  createAuthSnapshotAdapter,
} from '../src/core/legacy-adapters.js';

function setupAdapterStore({ maxChars = Infinity } = {}) {
  const now = '2026-12-08T08:00:00.000Z';
  const storage = createMockStorage({ maxChars });
  const initial = createEmptyState(now);
  initial.projects.push({
    id: 'p-1',
    scope: 'personal',
    ownerId: null,
    organizationId: null,
    departmentId: null,
    teamId: null,
    title: 'Preserved Project',
    createdAt: now,
  });
  const store = createStore({ storage, initialState: initial });
  assert.equal(store.save(initial).ok, true);
  return { store, storage };
}

describe('Legacy Adapters: Preservation & Isolation', () => {
  it('preserves chats, workTimes, AI widget, notifications, timeline, theme/prefs, and auth without altering domain entities', () => {
    const { store } = setupAdapterStore();

    const chats = createChatAdapter(store);
    const workTimes = createWorkTimeAdapter(store);
    const ai = createAiWidgetAdapter(store);
    const notifications = createNotificationAdapter(store);
    const timeline = createTimelineAdapter(store);
    const prefs = createThemePreferencesAdapter(store);
    const auth = createAuthSnapshotAdapter(store);

    assert.equal(
      chats.addChat({ id: 'chat-1', title: 'گفتگوی ۱', members: ['Aylin'], files: [], messages: [] }).ok,
      true,
    );
    assert.equal(
      chats.addMessage('chat-1', { sender: 'Aylin', text: 'سلام', time: 'اکنون' }).ok,
      true,
    );
    assert.equal(chats.getChats()[0].messages.length, 1);

    assert.equal(
      workTimes.addWorkTime({
        taskTitle: 'طراحی API',
        description: 'توسعه و کدنویسی',
        user: 'Aylin',
        duration: '01:30:00',
      }).ok,
      true,
    );
    assert.equal(workTimes.getWorkTimes().length, 1);

    assert.equal(ai.setFabPosition({ left: 120, top: 240 }).ok, true);
    assert.equal(ai.saveAgentRuns([{ id: 'ai-1', confidence: 94 }]).ok, true);
    assert.deepEqual(ai.getAiState().aiFabPos, { left: 120, top: 240 });
    assert.equal(ai.getAiState().aiAgentRuns.length, 1);

    assert.equal(
      notifications.saveNotifications([{ id: 'n-1', text: 'پیام', time: 'اکنون' }]).ok,
      true,
    );
    assert.equal(notifications.getNotifications().length, 1);
    assert.equal(notifications.clearAll().ok, true);
    assert.equal(notifications.getNotifications().length, 0);

    assert.equal(
      timeline.prependEntry({ time: 'اکنون', actor: 'Aylin', action: 'ورود' }).ok,
      true,
    );
    assert.equal(timeline.getTimeline().length, 1);

    assert.equal(prefs.setTheme('dark').ok, true);
    assert.equal(prefs.setWorkspaceMode('personal').ok, true);
    assert.equal(prefs.setCalendarSystem('gregorian').ok, true);
    assert.equal(prefs.getPreferences().theme, 'dark');
    assert.equal(prefs.getPreferences().workspaceMode, 'personal');
    assert.equal(prefs.getPreferences().calendarSystem, 'gregorian');

    assert.equal(
      auth.saveAuthSnapshot({ isAuthenticated: true, currentScreen: 'dashboard', welcomeStarred: true }).ok,
      true,
    );
    assert.equal(auth.getAuthSnapshot().isAuthenticated, true);

    // Core domain entities remain completely intact
    assert.equal(store.getState().projects.length, 1);
    assert.equal(store.getState().projects[0].title, 'Preserved Project');
  });

  it('handles invalid inputs and QuotaExceededError cleanly without mutating existing store data', () => {
    const { store, storage } = setupAdapterStore();
    const chats = createChatAdapter(store);
    const prefs = createThemePreferencesAdapter(store);
    const ai = createAiWidgetAdapter(store);

    const rawBeforeInvalid = storage.getItem(STORE_KEY);
    const stateBeforeInvalid = store.getState();

    assert.equal(prefs.setTheme('neon').errorCode, 'INVALID_THEME');
    assert.equal(prefs.setCalendarSystem('hijri').errorCode, 'INVALID_CALENDAR');
    assert.equal(ai.setFabPosition({ left: 'bad', top: 10 }).errorCode, 'INVALID_INPUT');
    assert.equal(chats.addMessage('missing-chat', { text: 'x' }).errorCode, 'NOT_FOUND');

    assert.deepEqual(store.getState(), stateBeforeInvalid);
    assert.equal(storage.getItem(STORE_KEY), rawBeforeInvalid);

    // Quota failure must leave store & raw storage untouched
    storage.setMaxChars(rawBeforeInvalid.length + 10);
    const quotaRes = chats.addChat({
      id: 'chat-large',
      title: 'گفتگوی بزرگ',
      members: ['Aylin'],
      files: [],
      messages: [{ sender: 'Aylin', text: 'x'.repeat(200), time: 'now' }],
    });
    assert.equal(quotaRes.ok, false);
    assert.equal(quotaRes.errorCode, 'QUOTA_EXCEEDED');
    assert.deepEqual(store.getState(), stateBeforeInvalid);
    assert.equal(storage.getItem(STORE_KEY), rawBeforeInvalid);
  });
});