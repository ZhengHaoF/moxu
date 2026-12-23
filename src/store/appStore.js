import { create } from 'zustand';
import { api } from '../api';
import { useUiStore, toast } from './uiStore';
import { friendlyErr, countWords, splitParas, detectAction } from '../utils';

let saveTimer = null;

function emptyDraft() {
  return {
    open: false,
    requestId: null,
    action: null,
    paraIndex: null,
    full: '',
    busy: false,
    status: '',
    error: '',
    done: false,
    ctxItems: [],
    req: null,
  };
}

function emptyOutlineAi() {
  return {
    open: false,
    requestId: null,
    chapterId: null,
    chapterTitle: '',
    full: '',
    busy: false,
    status: '',
    error: '',
    done: false,
  };
}

function finishOutlineStream(requestId, text, set, get) {
  if (!get().outlineAi.requestId || get().outlineAi.requestId !== requestId) return;
  const full = text || '';
  const hasContent = !!full.trim();
  set((s) => ({
    outlineAi: {
      ...s.outlineAi,
      busy: false,
      full,
      done: hasContent,
      status: hasContent ? '生成完毕' : '没有内容',
      error: '',
    },
  }));
}

function handleOutlineStreamEvent(requestId, ev, set, get) {
  const d = get().outlineAi;
  if (!d.requestId || d.requestId !== requestId) return;
  switch (ev.type) {
    case 'reasoning':
      set((s) => ({ outlineAi: { ...s.outlineAi, status: '思考中…' } }));
      break;
    case 'delta':
      set((s) => ({
        outlineAi: {
          ...s.outlineAi,
          full: s.outlineAi.full + (ev.text || ''),
          status: '生成中…',
        },
      }));
      break;
    case 'done':
      finishOutlineStream(requestId, ev.text != null ? ev.text : get().outlineAi.full, set, get);
      break;
    case 'error':
      set((s) => ({
        outlineAi: {
          ...s.outlineAi,
          busy: false,
          full: '',
          done: false,
          status: '出错',
          error: ev.message || '未知错误',
        },
      }));
      break;
    case 'cancelled':
      set({ outlineAi: emptyOutlineAi() });
      break;
    default:
      break;
  }
}

function finishStream(requestId, text, set, get) {
  if (!get().draft.requestId || get().draft.requestId !== requestId) return;
  const full = text || '';
  const hasContent = !!full.trim();
  set((s) => ({
    draft: {
      ...s.draft,
      busy: false,
      full,
      done: hasContent,
      status: hasContent ? '生成完毕' : '没有内容',
      error: '',
    },
  }));
}

function streamError(requestId, message, set, get) {
  if (!get().draft.requestId || get().draft.requestId !== requestId) return;
  set((s) => ({
    draft: { ...s.draft, busy: false, full: '', done: false, status: '出错', error: message },
  }));
}

function handleStreamEvent(requestId, ev, set, get) {
  const d = get().draft;
  if (!d.requestId || d.requestId !== requestId) return;
  switch (ev.type) {
    case 'context':
      set((s) => ({ draft: { ...s.draft, ctxItems: ev.items || [] } }));
      break;
    case 'reasoning':
      set((s) => ({ draft: { ...s.draft, status: '思考中…' } }));
      break;
    case 'delta':
      set((s) => ({
        draft: { ...s.draft, full: s.draft.full + (ev.text || ''), status: '生成中…' },
      }));
      break;
    case 'done':
      finishStream(requestId, ev.text != null ? ev.text : get().draft.full, set, get);
      break;
    case 'error':
      streamError(requestId, ev.message || '未知错误', set, get);
      break;
    case 'cancelled':
      if (d.requestId === requestId) {
        set((s) => ({ draft: { ...s.draft, busy: false, open: false } }));
      }
      break;
    default:
      break;
  }
}

export const useAppStore = create((set, get) => ({
  homeView: 'home',
  homeTab: 'novels',
  activeTab: 'page-chapter',
  projects: [],
  projectId: null,
  overview: null,
  chapter: null,
  systemPrompt: '',
  paras: [],
  selectedIdx: -1,
  editing: false,
  setTypes: [],
  setItems: [],
  activeSetType: 'char',
  appSettings: null,
  drawerOpen: false,
  sheetOpen: false,
  draft: emptyDraft(),
  outlineAi: emptyOutlineAi(),
  justAddedIdx: null,
  justAddedTick: 0,

  /* ---------------- projects ---------------- */

  async loadProjects() {
    const projects = await api.listProjects();
    set({ projects });
  },

  async showHome() {
    if (get().editing) await get().commitEdit();
    get().cancelCurrentStream();
    get().closeOutlineAi();
    get().closeSheet();
    get().closeDrawer();
    useUiStore.getState().closeDialog();
    set({
      editing: false,
      homeView: 'home',
      homeTab: 'novels',
      drawerOpen: false,
      selectedIdx: -1,
      systemPrompt: '',
      draft: emptyDraft(),
    });
    await get().loadProjects();
  },

  async enterProject(projectId) {
    if (get().editing) await get().commitEdit();
    get().cancelCurrentStream();
    get().closeOutlineAi();
    get().closeSheet();
    useUiStore.getState().closeDialog();
    set({
      editing: false,
      projectId,
      chapter: null,
      systemPrompt: '',
      paras: [],
      selectedIdx: -1,
      activeSetType: 'char',
      homeView: 'project',
      activeTab: 'page-chapter',
      drawerOpen: false,
      sheetOpen: false,
      draft: emptyDraft(),
      justAddedIdx: null,
    });
    try {
      await get().loadOverview();
      await get().loadSystemPrompt();
      await get().loadSettingLibrary();
      await get().loadAppSettings();
      const ov = get().overview;
      if (ov && ov.chapters.length) await get().openChapter(ov.chapters[0].id);
    } catch (e) {
      toast('打开小说失败：' + friendlyErr(e));
    }
  },

  setHomeTab(tab) {
    set({ homeTab: tab });
  },

  switchTab(pageId) {
    if (!pageId || pageId === get().activeTab) return;
    get().cancelCurrentStream();
    get().closeOutlineAi();
    get().closeSheet();
    get().closeDrawer();
    useUiStore.getState().closeDialog();
    set((s) => ({
      activeTab: pageId,
      activeSetType: pageId === 'page-settings' ? 'char' : s.activeSetType,
      draft: { ...s.draft, open: false },
    }));
  },

  openDrawer() {
    set({ drawerOpen: true });
  },

  closeDrawer() {
    set({ drawerOpen: false });
  },

  /* ---------------- chapters ---------------- */

  async loadOverview() {
    const overview = await api.getOverview(get().projectId);
    set({ overview });
  },

  async loadSystemPrompt() {
    const pid = get().projectId;
    if (!pid) {
      set({ systemPrompt: '' });
      return;
    }
    try {
      const systemPrompt = await api.getSystemPrompt(pid);
      // Ignore the result if the user already switched to another project.
      if (get().projectId !== pid) return;
      set({ systemPrompt: systemPrompt || '' });
    } catch (_) {
      set({ systemPrompt: '' });
    }
  },

  async saveSystemPrompt(content) {
    const pid = get().projectId;
    if (!pid) return '';
    const saved = await api.setSystemPrompt(pid, content);
    if (get().projectId === pid) set({ systemPrompt: saved || '' });
    return saved || '';
  },

  async saveGenWords(words) {
    const pid = get().projectId;
    if (!pid) return 400;
    const saved = await api.setGenWords(pid, words);
    const ov = get().overview;
    if (ov && ov.project && ov.project.id === pid) {
      set({ overview: { ...ov, project: { ...ov.project, genWords: saved } } });
    }
    return saved;
  },

  async openChapter(id) {
    if (get().editing) {
      await get().commitEdit();
      set({ editing: false });
    }
    get().closeDraft();
    get().closeSheet();
    try {
      const ch = await api.getChapter(id);
      set({
        chapter: ch,
        paras: splitParas(ch.content),
        selectedIdx: -1,
        editing: false,
        justAddedIdx: null,
      });
    } catch (e) {
      toast(friendlyErr(e));
    }
  },

  async deleteChapter(id) {
    const st = get();
    const ov = st.overview;
    if (!ov) return;
    const idx = ov.chapters.findIndex((c) => c.id === id);
    if (idx < 0) return;
    const target = ov.chapters[idx];
    const wasCurrent = st.chapter?.id === id;
    if (wasCurrent) {
      clearTimeout(saveTimer);
      saveTimer = null;
      get().cancelCurrentStream();
      get().closeDraft();
      set({ editing: false, selectedIdx: -1, sheetOpen: false });
    }
    try {
      await api.deleteChapter(id);
      await get().loadOverview();
      const chapters = get().overview?.chapters || [];
      if (wasCurrent) {
        const next = chapters[Math.min(idx, chapters.length - 1)] || null;
        if (next) {
          await get().openChapter(next.id);
        } else {
          set({ chapter: null, paras: [], selectedIdx: -1, editing: false, justAddedIdx: null });
        }
      } else {
        const cur = get().chapter;
        const updated = chapters.find((c) => c.id === cur?.id);
        if (cur && updated) {
          set({ chapter: { ...cur, idx: updated.idx, wordCount: updated.wordCount } });
        }
      }
      toast('已删除章节：' + target.title);
    } catch (e) {
      toast('删除章节失败：' + friendlyErr(e));
    }
  },

  selectPara(i) {
    set({ selectedIdx: i, sheetOpen: true });
  },

  closeSheet() {
    const { sheetOpen, selectedIdx } = get();
    if (!sheetOpen && selectedIdx === -1) return;
    set({ sheetOpen: false, selectedIdx: -1 });
  },

  clearJustAdded() {
    set({ justAddedIdx: null });
  },

  /* ---------------- editing / autosave ---------------- */

  onEditorInput(value) {
    const { chapter } = get();
    if (!chapter) return;
    set({ chapter: { ...chapter, content: value, wordCount: countWords(value) } });
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      get().flushSave();
    }, 600);
  },

  async flushSave() {
    clearTimeout(saveTimer);
    saveTimer = null;
    const { chapter } = get();
    if (!chapter) return;
    const chapterId = chapter.id;
    const content = chapter.content;
    try {
      const wc = await api.saveChapterContent(chapterId, content);
      const cur = get();
      if (!cur.chapter || cur.chapter.id !== chapterId) return;
      const chapters = (cur.overview?.chapters || []).map((c) =>
        c.id === chapterId ? { ...c, wordCount: wc } : c
      );
      const totalWords = chapters.reduce((a, c) => a + c.wordCount, 0);
      set({
        chapter: { ...cur.chapter, wordCount: wc },
        overview: cur.overview ? { ...cur.overview, chapters, totalWords } : cur.overview,
      });
    } catch (e) {
      toast('保存失败：' + friendlyErr(e));
    }
  },

  async commitEdit() {
    const { chapter, editing } = get();
    if (!chapter || !editing) return;
    await get().flushSave();
    const cur = get().chapter || chapter;
    set({ paras: splitParas(cur.content), selectedIdx: -1 });
  },

  async toggleEdit() {
    const { chapter, editing } = get();
    if (!chapter) return;
    if (editing) {
      await get().commitEdit();
      set({ editing: false });
    } else {
      get().closeSheet();
      set({ editing: true });
    }
  },

  /* ---------------- outline AI (chapter content → outline) ---------------- */

  async startOutlineAi(chapterId) {
    const ov = get().overview;
    const meta = ov?.chapters.find((c) => c.id === chapterId);
    if (!meta) return;
    if (!meta.wordCount) {
      toast('本章还没有正文，无法生成章节梗概');
      return;
    }
    if (get().outlineAi.busy) get().cancelOutlineAiStream();
    const requestId = 'o' + Date.now() + '_' + Math.floor(Math.random() * 10000);
    set({
      outlineAi: {
        open: true,
        requestId,
        chapterId,
        chapterTitle: meta.title,
        full: '',
        busy: true,
        status: '连接中…',
        error: '',
        done: false,
      },
    });
    api
      .streamChapterOutline({ requestId, chapterId }, (ev) =>
        handleOutlineStreamEvent(requestId, ev, set, get)
      )
      .catch((err) => {
        const d = get().outlineAi;
        if (d.requestId === requestId) {
          set({
            outlineAi: {
              ...d,
              busy: false,
              status: '出错',
              error: friendlyErr(err),
            },
          });
        }
      });
  },

  retryOutlineAi() {
    const d = get().outlineAi;
    if (d.chapterId && !d.busy) get().startOutlineAi(d.chapterId);
  },

  cancelOutlineAiStream() {
    const d = get().outlineAi;
    if (d.requestId && d.busy) {
      api.cancelStream(d.requestId).catch(() => {});
      set((s) => ({ outlineAi: { ...s.outlineAi, busy: false } }));
    }
  },

  closeOutlineAi() {
    const d = get().outlineAi;
    if (d.requestId && d.busy) api.cancelStream(d.requestId).catch(() => {});
    set({ outlineAi: emptyOutlineAi() });
  },

  async applyOutlineAi(mode = 'replace') {
    const d = get().outlineAi;
    if (!d || d.busy || !d.full.trim() || !d.chapterId) return;
    const ov = get().overview;
    const meta = ov?.chapters.find((c) => c.id === d.chapterId);
    if (!meta) {
      get().closeOutlineAi();
      toast('章节不存在');
      return;
    }
    const generated = d.full.trim();
    const existing = (meta.outline || '').trim();
    const next =
      mode === 'append' && existing ? existing + '\n\n' + generated : generated;
    if (Array.from(next).length > 4000) {
      toast('章节梗概最多 4000 字，请先精简再应用');
      return;
    }
    try {
      await api.updateChapterMeta(meta.id, meta.title, next, meta.status);
      await get().loadOverview();
      const cur = get().chapter;
      if (cur && cur.id === meta.id) {
        set({ chapter: { ...cur, outline: next } });
      }
      set({ outlineAi: emptyOutlineAi() });
      toast(mode === 'append' && existing ? '已追加到梗概' : '已替换梗概');
    } catch (e) {
      toast('保存梗概失败：' + friendlyErr(e));
    }
  },

  /* ---------------- streaming draft ---------------- */

  async startDraft(action, paraIndex, instruction) {
    if (!get().chapter) return;
    if (get().editing) await get().flushSave();
    if (get().draft.busy) get().cancelCurrentStream();
    const requestId = 'r' + Date.now() + '_' + Math.floor(Math.random() * 10000);
    const req = {
      requestId,
      chapterId: get().chapter.id,
      action,
      paraIndex: paraIndex == null ? null : paraIndex,
      instruction: instruction || '',
    };
    set({
      sheetOpen: false,
      selectedIdx: -1,
      draft: {
        open: true,
        requestId,
        action,
        paraIndex: req.paraIndex,
        full: '',
        busy: true,
        status: '连接中…',
        error: '',
        done: false,
        ctxItems: [],
        req,
      },
    });
    api
      .streamDraft(req, (ev) => handleStreamEvent(requestId, ev, set, get))
      .catch((err) => {
        const d = get().draft;
        if (d.requestId === requestId && d.busy) {
          streamError(requestId, friendlyErr(err), set, get);
        }
      });
  },

  sendWriter(text) {
    const t = String(text || '').trim();
    if (!t || !get().chapter) return;
    const idx = get().selectedIdx;
    get().startDraft(detectAction(t), idx >= 0 ? idx : null, t);
  },

  retryDraft() {
    const r = get().draft.req;
    if (!r) return;
    get().startDraft(r.action, r.paraIndex, r.instruction);
  },

  cancelCurrentStream() {
    const s = get().draft;
    if (s.requestId && s.busy) {
      api.cancelStream(s.requestId).catch(() => {});
      set({ draft: { ...s, busy: false } });
    }
  },

  closeDraft() {
    get().cancelCurrentStream();
    set((s) => ({ draft: { ...s.draft, open: false, busy: false } }));
  },

  async acceptDraft() {
    const s = get().draft;
    const st = get();
    if (!s || s.busy || !s.full.trim() || !st.chapter) return;
    if (s.action === '问一句') {
      get().closeDraft();
      toast('已记录，不入正文');
      return;
    }
    const full = s.full;
    let paras;
    if (st.editing) {
      set({ chapter: { ...st.chapter, content: st.chapter.content } });
      paras = splitParas(st.chapter.content);
    } else {
      paras = [...st.paras];
    }
    const replaceMode = s.action === '润色' || s.action === '改写';
    const idx = s.paraIndex;
    let targetIdx;
    if (replaceMode) {
      if (paras.length === 0) {
        paras.push(full);
        targetIdx = 0;
      } else if (idx != null && idx >= 0 && idx < paras.length) {
        paras[idx] = full;
        targetIdx = idx;
      } else {
        paras[paras.length - 1] = full;
        targetIdx = paras.length - 1;
      }
    } else {
      targetIdx = idx != null && idx >= 0 && idx < paras.length ? idx + 1 : paras.length;
      paras.splice(targetIdx, 0, full);
    }
    const content = paras.join('\n\n');
    const chapterId = st.chapter.id;
    set((prev) => ({
      chapter: { ...prev.chapter, content },
      paras,
      selectedIdx: -1,
      justAddedIdx: targetIdx,
      justAddedTick: prev.justAddedTick + 1,
      draft: { ...prev.draft, open: false, busy: false, done: false },
    }));
    try {
      const wc = await api.saveChapterContent(chapterId, content);
      const cur = get();
      if (cur.chapter && cur.chapter.id === chapterId) {
        const chapters = (cur.overview?.chapters || []).map((c) =>
          c.id === chapterId ? { ...c, wordCount: wc } : c
        );
        const totalWords = chapters.reduce((a, c) => a + c.wordCount, 0);
        set({
          chapter: { ...cur.chapter, wordCount: wc },
          overview: cur.overview ? { ...cur.overview, chapters, totalWords } : cur.overview,
        });
      }
    } catch (e) {
      toast('保存失败：' + friendlyErr(e));
    }
    toast('已并入正文');
  },

  /* ---------------- setting library ---------------- */

  async loadSettingLibrary() {
    const [types, items] = await Promise.all([
      api.listSettingTypes(),
      api.listSettingItems(get().projectId),
    ]);
    let active = get().activeSetType;
    if (active !== 'prompt' && !types.some((t) => t.key === active)) {
      active = types[0] ? types[0].key : 'char';
    }
    set({ setTypes: types, setItems: items, activeSetType: active });
  },

  setActiveSetType(key) {
    set({ activeSetType: key });
  },

  async addSettingType(label) {
    const t = await api.addSettingType(label);
    set((s) => ({ setTypes: [...s.setTypes, t], activeSetType: t.key }));
    return t;
  },

  async deleteSettingType(key) {
    await api.deleteSettingType(key);
    set((s) => ({
      setTypes: s.setTypes.filter((t) => t.key !== key),
      setItems: s.setItems.filter((i) => i.typeKey !== key),
      activeSetType: s.activeSetType === key ? 'char' : s.activeSetType,
    }));
  },

  async setProjectStyle(stylePreset) {
    const ov = get().overview;
    if (!ov || !ov.project) return;
    try {
      const project = await api.setProjectStyle(ov.project.id, stylePreset);
      set((s) => ({ overview: s.overview ? { ...s.overview, project } : s.overview }));
      toast('已设为当前文风：' + stylePreset);
    } catch (e) {
      toast(friendlyErr(e));
    }
  },

  async saveSettingItem({ id, typeKey, name, description }) {
    let result;
    if (id != null) {
      result = await api.updateSettingItem(id, typeKey, name, description);
      set((s) => ({ setItems: s.setItems.map((i) => (i.id === id ? result : i)) }));
    } else {
      result = await api.addSettingItem(get().projectId, typeKey, name, description);
      set((s) => ({
        setItems: [...s.setItems, result],
        activeSetType:
          s.activeSetType !== 'all' && s.activeSetType !== typeKey ? typeKey : s.activeSetType,
      }));
    }
    // Style cards may rename / move / replace the novel's active style; refresh project info.
    try {
      await get().loadOverview();
    } catch (_) {
      /* ignore overview refresh errors */
    }
    return result;
  },

  async deleteSettingItem(id) {
    await api.deleteSettingItem(id);
    set((s) => ({ setItems: s.setItems.filter((i) => i.id !== id) }));
    try {
      await get().loadOverview();
    } catch (_) {
      /* ignore overview refresh errors */
    }
  },

  /* ---------------- app settings ---------------- */

  async loadAppSettings() {
    const appSettings = await api.getAppSettings();
    set({ appSettings });
  },

  async setAppSetting(key, value) {
    const appSettings = await api.setAppSetting(key, value);
    set({ appSettings });
    return appSettings;
  },

  async exportBook(format) {
    const ov = get().overview;
    if (!ov || !ov.project) {
      toast('请先打开一本小说再导出');
      return;
    }
    try {
      const path = await api.exportBook(ov.project.id, format);
      toast('已导出：' + path);
    } catch (e) {
      toast('导出失败：' + friendlyErr(e));
    }
  },

  async backupDb() {
    try {
      const path = await api.backupDb();
      toast('已备份：' + path);
    } catch (e) {
      toast('备份失败：' + friendlyErr(e));
    }
  },
}));
