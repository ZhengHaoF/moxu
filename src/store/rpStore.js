import { create } from 'zustand';
import { api } from '../api';
import { toast } from './uiStore';
import { friendlyErr } from '../utils';

let reqSeq = 0;
function newRequestId() {
  reqSeq += 1;
  return 'rp' + Date.now() + '_' + reqSeq;
}

function emptyStreaming() {
  return {
    requestId: null,
    busy: false,
    stopping: false,
    action: null, // 'send' | 'regenerate'
    targetId: null,
    pendingUser: '',
    text: '',
    status: '',
    error: '',
    stopped: false,
    stats: null,
  };
}

function emptyAi() {
  return { open: false, busy: false, requestId: null, status: '', error: '' };
}

function handleAiEvent(requestId, ev, set, get) {
  const cur = get().ai;
  if (!cur.requestId || cur.requestId !== requestId) return;
  if (ev.type === 'reasoning') {
    set((s) => ({ ai: { ...s.ai, status: '思考中…' } }));
  } else if (ev.type === 'delta') {
    set((s) => ({ ai: { ...s.ai, status: '生成中…' } }));
  } else if (ev.type === 'done') {
    set((s) => ({ ai: { ...s.ai, status: '整理角色卡…' } }));
  } else if (ev.type === 'cancelled') {
    set((s) => ({
      ai: { ...s.ai, busy: false, requestId: null, status: '已取消生成', error: '' },
    }));
  }
}

function handleRpEvent(requestId, ev, set, get) {
  const cur = get().streaming;
  if (!cur.requestId || cur.requestId !== requestId) return;
  switch (ev.type) {
    case 'rpStats': {
      const stats = { kept: ev.kept, dropped: ev.dropped, chars: ev.chars };
      set((st) => ({ streaming: { ...st.streaming, stats }, chatStats: stats }));
      break;
    }
    case 'reasoning':
      set((st) => ({ streaming: { ...st.streaming, status: '思考中…' } }));
      break;
    case 'delta':
      set((st) => ({
        streaming: {
          ...st.streaming,
          text: st.streaming.text + (ev.text || ''),
          status: '生成中…',
        },
      }));
      break;
    case 'done':
      set((st) => ({
        streaming: {
          ...st.streaming,
          text: ev.text != null ? ev.text : st.streaming.text,
          status: '生成完毕',
        },
      }));
      break;
    case 'error':
      set((st) => ({
        streaming: {
          ...st.streaming,
          busy: false,
          text: '',
          status: '出错',
          error: ev.message || '未知错误',
        },
      }));
      break;
    case 'cancelled':
      set((st) => ({
        streaming: {
          ...st.streaming,
          busy: false,
          text: '',
          status: '已停止',
          stopped: true,
          error: '',
        },
      }));
      break;
    default:
      break;
  }
}

async function finishReply(requestId, sessionId, set, get) {
  if (get().streaming.requestId !== requestId) return;
  const error = get().streaming.error;
  try {
    if (get().activeSessionId === sessionId) {
      await get().loadMessages(sessionId);
    }
    await get().refreshSessions();
  } catch (_) {
    // Keep the chat usable even if a refresh fails.
  } finally {
    if (get().streaming.requestId === requestId) {
      set({ streaming: error ? { ...emptyStreaming(), error } : emptyStreaming() });
    }
  }
}

export const useRpStore = create((set, get) => ({
  characters: [],
  allSessions: [],
  persona: null,
  roleLoaded: false,

  chatOpen: false,
  activeCharacterId: null,
  activeSessionId: null,
  messages: [],
  loadingMessages: false,
  chatStats: null,
  streaming: emptyStreaming(),
  draftRescue: '',

  ai: emptyAi(),
  editor: { open: false, characterId: null, draft: null },

  /* ---------------- loading ---------------- */

  async loadRoleData() {
    try {
      const [characters, allSessions, persona] = await Promise.all([
        api.listRpCharacters(),
        api.listRpSessions(null),
        api.getRpPersona(),
      ]);
      set({ characters, allSessions, persona, roleLoaded: true });
    } catch (e) {
      toast('加载角色失败：' + friendlyErr(e));
    }
  },

  async refreshCharacters() {
    const characters = await api.listRpCharacters();
    set({ characters });
  },

  async refreshSessions() {
    const allSessions = await api.listRpSessions(null);
    set({ allSessions });
  },

  /* ---------------- character editor ---------------- */

  openEditor(characterId = null, draft = null) {
    set({ editor: { open: true, characterId: characterId ?? null, draft: draft ?? null } });
  },

  closeEditor() {
    set({ editor: { open: false, characterId: null, draft: null } });
  },

  async saveCharacter(input, characterId = null) {
    const saved = characterId
      ? await api.updateRpCharacter(characterId, input)
      : await api.createRpCharacter(input);
    await get().refreshCharacters();
    set({ editor: { open: false, characterId: null, draft: null } });
    return saved;
  },

  /* ---------------- AI character generation ---------------- */

  openAiGenerate() {
    set({ ai: { ...emptyAi(), open: true } });
  },

  closeAiGenerate() {
    const cur = get().ai;
    if (cur.busy && cur.requestId) {
      api.cancelStream(cur.requestId).catch(() => {});
    }
    set({ ai: emptyAi() });
  },

  cancelAiGenerate() {
    const cur = get().ai;
    if (cur.busy && cur.requestId) {
      api.cancelStream(cur.requestId).catch(() => {});
      set({ ai: { ...cur, status: '正在停止…' } });
    }
  },

  async generateCharacterFromPrompt(promptText) {
    const prompt = String(promptText || '').trim();
    if (!prompt) return;
    if (get().ai.busy) return;
    reqSeq += 1;
    const requestId = 'rpg' + Date.now() + '_' + reqSeq;
    set({ ai: { open: true, busy: true, requestId, status: '连接中…', error: '' } });
    try {
      const draft = await api.generateRpCharacter(requestId, prompt, (ev) =>
        handleAiEvent(requestId, ev, set, get)
      );
      if (get().ai.requestId !== requestId) return;
      set({
        ai: emptyAi(),
        editor: { open: true, characterId: null, draft },
      });
    } catch (e) {
      const cur = get().ai;
      if (cur.requestId !== requestId) return;
      const msg = friendlyErr(e);
      if (msg === 'cancelled') {
        set({ ai: { ...cur, busy: false, requestId: null, status: '已取消生成', error: '' } });
      } else {
        set({ ai: { ...cur, busy: false, requestId: null, status: '', error: msg } });
      }
    }
  },

  async deleteCharacter(id) {
    await api.deleteRpCharacter(id);
    if (get().activeCharacterId === id) {
      set({
        streaming: emptyStreaming(),
        chatOpen: false,
        activeCharacterId: null,
        activeSessionId: null,
        messages: [],
        chatStats: null,
      });
    }
    if (get().editor.characterId === id) {
      set({ editor: { open: false, characterId: null, draft: null } });
    }
    await Promise.all([get().refreshCharacters(), get().refreshSessions()]);
  },

  /* ---------------- sessions ---------------- */

  async loadMessages(sessionId) {
    if (!sessionId) return;
    set({ loadingMessages: true });
    try {
      const messages = await api.listRpMessages(sessionId, 300);
      if (get().activeSessionId !== sessionId) return;
      set({ messages });
    } catch (e) {
      if (get().activeSessionId === sessionId) {
        toast('加载对话失败：' + friendlyErr(e));
      }
    } finally {
      if (get().activeSessionId === sessionId) set({ loadingMessages: false });
    }
  },

  async enterSession(sessionId) {
    const session = get().allSessions.find((s) => s.id === sessionId);
    if (!session) return;
    const cur = get().streaming;
    if (cur.busy && cur.requestId) {
      api.cancelStream(cur.requestId).catch(() => {});
    }
    set({
      activeCharacterId: session.characterId,
      activeSessionId: session.id,
      chatOpen: true,
      messages: [],
      chatStats: null,
      streaming: emptyStreaming(),
      draftRescue: '',
    });
    await get().loadMessages(session.id);
  },

  async createSession(characterId, mode) {
    const session = await api.createRpSession(characterId, mode);
    await get().refreshSessions();
    await get().enterSession(session.id);
    return session;
  },

  async resumeCharacter(characterId) {
    await get().refreshSessions();
    const list = get().allSessions.filter((s) => s.characterId === characterId);
    if (!list.length) return false;
    await get().enterSession(list[0].id);
    return true;
  },

  async renameSession(id, title) {
    const session = await api.renameRpSession(id, title);
    await get().refreshSessions();
    return session;
  },

  async saveSessionSettings(id, settings) {
    const session = await api.setRpSessionSettings(id, settings);
    await get().refreshSessions();
    return session;
  },

  async deleteSession(id) {
    const wasActive = get().activeSessionId === id;
    const charId = get().activeCharacterId;
    const cur = get().streaming;
    if (wasActive && cur.busy && cur.requestId) {
      api.cancelStream(cur.requestId).catch(() => {});
    }
    await api.deleteRpSession(id);
    if (wasActive) set({ streaming: emptyStreaming() });
    await get().refreshSessions();
    if (wasActive) {
      const next = get().allSessions.filter((s) => s.characterId === charId)[0];
      if (next) await get().enterSession(next.id);
      else get().closeChat();
    }
    return get().allSessions.filter((s) => s.characterId === charId).length;
  },

  closeChat() {
    const cur = get().streaming;
    if (cur.busy && cur.requestId) {
      api.cancelStream(cur.requestId).catch(() => {});
    }
    set({
      chatOpen: false,
      activeCharacterId: null,
      activeSessionId: null,
      messages: [],
      loadingMessages: false,
      chatStats: null,
      streaming: emptyStreaming(),
      draftRescue: '',
    });
  },

  /* ---------------- persona ---------------- */

  async updatePersona(name, description) {
    const persona = await api.updateRpPersona(name, description);
    set({ persona });
    return persona;
  },

  /* ---------------- streaming ---------------- */

  consumeDraftRescue() {
    set({ draftRescue: '' });
  },

  clearStreamError() {
    const cur = get().streaming;
    if (!cur.busy) set({ streaming: emptyStreaming() });
  },

  cancelStreaming() {
    const cur = get().streaming;
    if (cur.busy && cur.requestId) {
      set({ streaming: { ...cur, stopping: true, status: '正在停止…' } });
      api.cancelStream(cur.requestId).catch(() => {});
    }
  },

  async sendMessage(content) {
    const trimmed = String(content || '').trim();
    if (!trimmed) return;
    const st = get();
    const sessionId = st.activeSessionId;
    if (!sessionId || st.streaming.busy) return;

    const requestId = newRequestId();
    set({
      draftRescue: '',
      streaming: {
        ...emptyStreaming(),
        requestId,
        busy: true,
        action: 'send',
        pendingUser: trimmed,
        status: '连接中…',
      },
    });

    try {
      await api.rpStreamReply(
        { requestId, sessionId, action: 'send', content: trimmed },
        (ev) => handleRpEvent(requestId, ev, set, get)
      );
    } catch (e) {
      if (get().streaming.requestId === requestId) {
        const msg = friendlyErr(e);
        set((s) => ({
          streaming: {
            ...s.streaming,
            busy: false,
            text: '',
            status: '出错',
            error: msg,
            pendingUser: '',
          },
          draftRescue: trimmed,
        }));
        toast('发送失败：' + msg);
        await finishReply(requestId, sessionId, set, get);
      }
      return;
    }
    await finishReply(requestId, sessionId, set, get);
  },

  async regenerate(messageId) {
    const st = get();
    const sessionId = st.activeSessionId;
    if (!sessionId || st.streaming.busy || !messageId) return;

    const requestId = newRequestId();
    set({
      draftRescue: '',
      streaming: {
        ...emptyStreaming(),
        requestId,
        busy: true,
        action: 'regenerate',
        targetId: messageId,
        status: '连接中…',
      },
    });

    try {
      await api.rpStreamReply(
        { requestId, sessionId, action: 'regenerate', messageId },
        (ev) => handleRpEvent(requestId, ev, set, get)
      );
    } catch (e) {
      if (get().streaming.requestId === requestId) {
        const msg = friendlyErr(e);
        set((s) => ({
          streaming: {
            ...s.streaming,
            busy: false,
            text: '',
            status: '出错',
            error: msg,
            pendingUser: '',
          },
        }));
        toast('重新生成失败：' + msg);
        await finishReply(requestId, sessionId, set, get);
      }
      return;
    }
    await finishReply(requestId, sessionId, set, get);
  },

  /* ---------------- messages ---------------- */

  async setSwipe(id, index) {
    const msg = await api.setRpSwipe(id, index);
    set((s) => ({
      messages: s.messages.map((m) => (m.id === id ? msg : m)),
    }));
    return msg;
  },

  async editMessage(id, content) {
    const msg = await api.editRpMessage(id, content);
    set((s) => ({
      messages: s.messages.map((m) => (m.id === id ? msg : m)),
    }));
    return msg;
  },

  async deleteMessage(id) {
    await api.deleteRpMessage(id);
    set((s) => ({ messages: s.messages.filter((m) => m.id !== id) }));
    get()
      .refreshSessions()
      .catch(() => {});
  },
}));
