/**
 * Thin compatibility adapters isolating untouched legacy features from core domain services.
 * Preserves existing data shapes and observable behavior of:
 * - Chats
 * - Work-time tracking
 * - AI widget & agent runs
 * - Notifications
 * - Timeline
 * - Theme & user preferences (independent of team roles/memberships)
 * - Authentication snapshot
 */

const VALID_THEMES = Object.freeze(['light', 'dark']);
const VALID_CALENDARS = Object.freeze(['jalali', 'gregorian']);
const VALID_WORKSPACE_MODES = Object.freeze(['organization', 'personal']);

function ensureLegacySlice(draft) {
  if (!draft.legacyData || typeof draft.legacyData !== 'object') {
    draft.legacyData = {
      permissionGroups: [],
      chats: [],
      workTimes: [],
      notifications: [],
      timeline: [],
      aiAgentRuns: [],
      authSnapshot: null,
      allMembers: [],
      v1Roles: [],
    };
  }
  return draft.legacyData;
}

function ensurePreferencesSlice(draft) {
  if (!draft.userPreferences || typeof draft.userPreferences !== 'object') {
    draft.userPreferences = {
      theme: 'light',
      calendarSystem: 'jalali',
      workspaceMode: 'organization',
      sidebarCollapsed: false,
      aiFabPos: null,
    };
  }
  return draft.userPreferences;
}

export function createChatAdapter(store) {
  return {
    getChats() {
      return structuredClone(store.getState().legacyData?.chats || []);
    },
    saveChats(chats) {
      if (!Array.isArray(chats)) {
        return { ok: false, errorCode: 'INVALID_INPUT', message: 'chats must be an array' };
      }
      const draft = store.getState();
      ensureLegacySlice(draft).chats = structuredClone(chats);
      return store.save(draft);
    },
    addChat(chat) {
      if (!chat || typeof chat !== 'object' || typeof chat.id !== 'string' || !chat.id.trim()) {
        return { ok: false, errorCode: 'INVALID_INPUT', message: 'chat object with valid id is required' };
      }
      const draft = store.getState();
      const legacy = ensureLegacySlice(draft);
      legacy.chats = [...(legacy.chats || []), structuredClone(chat)];
      return store.save(draft);
    },
    deleteChat(chatId) {
      const draft = store.getState();
      const legacy = ensureLegacySlice(draft);
      legacy.chats = (legacy.chats || []).filter((c) => c.id !== chatId);
      return store.save(draft);
    },
    addMessage(chatId, message) {
      if (!message || typeof message !== 'object') {
        return { ok: false, errorCode: 'INVALID_INPUT', message: 'message must be an object' };
      }
      const draft = store.getState();
      const legacy = ensureLegacySlice(draft);
      const chat = (legacy.chats || []).find((c) => c.id === chatId);
      if (!chat) {
        return { ok: false, errorCode: 'NOT_FOUND', message: `Chat "${chatId}" not found` };
      }
      chat.messages = Array.isArray(chat.messages) ? chat.messages : [];
      chat.messages.push(structuredClone(message));
      return store.save(draft);
    },
  };
}

export function createWorkTimeAdapter(store) {
  return {
    getWorkTimes() {
      return structuredClone(store.getState().legacyData?.workTimes || []);
    },
    saveWorkTimes(workTimes) {
      if (!Array.isArray(workTimes)) {
        return { ok: false, errorCode: 'INVALID_INPUT', message: 'workTimes must be an array' };
      }
      const draft = store.getState();
      ensureLegacySlice(draft).workTimes = structuredClone(workTimes);
      return store.save(draft);
    },
    addWorkTime(record) {
      if (!record || typeof record !== 'object') {
        return { ok: false, errorCode: 'INVALID_INPUT', message: 'workTime record must be an object' };
      }
      const draft = store.getState();
      const legacy = ensureLegacySlice(draft);
      legacy.workTimes = [structuredClone(record), ...(legacy.workTimes || [])];
      return store.save(draft);
    },
    removeWorkTimeAt(index) {
      const draft = store.getState();
      const legacy = ensureLegacySlice(draft);
      const list = legacy.workTimes || [];
      if (!Number.isInteger(index) || index < 0 || index >= list.length) {
        return { ok: false, errorCode: 'OUT_OF_RANGE', message: `Invalid workTime index ${index}` };
      }
      list.splice(index, 1);
      legacy.workTimes = list;
      return store.save(draft);
    },
  };
}

export function createAiWidgetAdapter(store) {
  return {
    getAiState() {
      const s = store.getState();
      return {
        aiFabPos: structuredClone(s.userPreferences?.aiFabPos ?? null),
        aiAgentRuns: structuredClone(s.legacyData?.aiAgentRuns || []),
      };
    },
    setFabPosition(pos) {
      if (pos !== null && (typeof pos !== 'object' || typeof pos.left !== 'number' || typeof pos.top !== 'number')) {
        return {
          ok: false,
          errorCode: 'INVALID_INPUT',
          message: 'pos must be null or { left: number, top: number }',
        };
      }
      const draft = store.getState();
      ensurePreferencesSlice(draft).aiFabPos = pos === null ? null : { left: pos.left, top: pos.top };
      return store.save(draft);
    },
    saveAgentRuns(runs) {
      if (!Array.isArray(runs)) {
        return { ok: false, errorCode: 'INVALID_INPUT', message: 'runs must be an array' };
      }
      const draft = store.getState();
      ensureLegacySlice(draft).aiAgentRuns = structuredClone(runs);
      return store.save(draft);
    },
  };
}

export function createNotificationAdapter(store) {
  return {
    getNotifications() {
      return structuredClone(store.getState().legacyData?.notifications || []);
    },
    saveNotifications(notifications) {
      if (!Array.isArray(notifications)) {
        return { ok: false, errorCode: 'INVALID_INPUT', message: 'notifications must be an array' };
      }
      const draft = store.getState();
      ensureLegacySlice(draft).notifications = structuredClone(notifications);
      return store.save(draft);
    },
    clearAll() {
      const draft = store.getState();
      ensureLegacySlice(draft).notifications = [];
      return store.save(draft);
    },
  };
}

export function createTimelineAdapter(store) {
  return {
    getTimeline() {
      return structuredClone(store.getState().legacyData?.timeline || []);
    },
    prependEntry(entry) {
      if (!entry || typeof entry !== 'object') {
        return { ok: false, errorCode: 'INVALID_INPUT', message: 'timeline entry must be an object' };
      }
      const draft = store.getState();
      const legacy = ensureLegacySlice(draft);
      legacy.timeline = [structuredClone(entry), ...(legacy.timeline || [])];
      return store.save(draft);
    },
    saveTimeline(timeline) {
      if (!Array.isArray(timeline)) {
        return { ok: false, errorCode: 'INVALID_INPUT', message: 'timeline must be an array' };
      }
      const draft = store.getState();
      ensureLegacySlice(draft).timeline = structuredClone(timeline);
      return store.save(draft);
    },
  };
}

export function createThemePreferencesAdapter(store) {
  return {
    getPreferences() {
      return structuredClone(store.getState().userPreferences);
    },
    setTheme(theme) {
      if (!VALID_THEMES.includes(theme)) {
        return { ok: false, errorCode: 'INVALID_THEME', message: `Unsupported theme "${theme}"` };
      }
      const draft = store.getState();
      ensurePreferencesSlice(draft).theme = theme;
      return store.save(draft);
    },
    setWorkspaceMode(mode) {
      if (!VALID_WORKSPACE_MODES.includes(mode)) {
        return { ok: false, errorCode: 'INVALID_WORKSPACE_MODE', message: `Unsupported mode "${mode}"` };
      }
      const draft = store.getState();
      ensurePreferencesSlice(draft).workspaceMode = mode;
      return store.save(draft);
    },
    setCalendarSystem(calendarSystem) {
      if (!VALID_CALENDARS.includes(calendarSystem)) {
        return {
          ok: false,
          errorCode: 'INVALID_CALENDAR',
          message: `Unsupported calendarSystem "${calendarSystem}"`,
        };
      }
      const draft = store.getState();
      ensurePreferencesSlice(draft).calendarSystem = calendarSystem;
      return store.save(draft);
    },
  };
}

export function createAuthSnapshotAdapter(store) {
  return {
    getAuthSnapshot() {
      return structuredClone(store.getState().legacyData?.authSnapshot ?? null);
    },
    saveAuthSnapshot(snapshot) {
      if (snapshot !== null && typeof snapshot !== 'object') {
        return { ok: false, errorCode: 'INVALID_INPUT', message: 'authSnapshot must be an object or null' };
      }
      const draft = store.getState();
      ensureLegacySlice(draft).authSnapshot = snapshot === null ? null : structuredClone(snapshot);
      return store.save(draft);
    },
  };
}