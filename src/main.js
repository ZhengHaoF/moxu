import { invoke, Channel } from '@tauri-apps/api/core';
import './style.css';
import { $, esc, toast, openDlg, closeDlg, maybeCloseDlg, focusInput } from './ui.js';
import { state, emptyStream, friendlyErr, countWords, splitParas, toCn } from './state.js';
import { loadSettingLibrary, openNewTab } from './library.js';
import { loadAppSettings, bindSettingsPage } from './settings_page.js';

/* ============================================================
   home / projects
   ============================================================ */

const COVERS = [
  'linear-gradient(135deg, #2e3b3c, #1a2425)',
  'linear-gradient(135deg, #b4432e, #7f2d1f)',
  'linear-gradient(135deg, #3d5a5b, #243a3b)',
  'linear-gradient(135deg, #a8842c, #77591b)',
  'linear-gradient(135deg, #5a4a8a, #3b3060)',
];

async function loadProjects() {
  state.projects = await invoke('list_projects');
  renderBooks();
}

function renderBooks() {
  const box = $('bookList');
  const list = state.projects || [];
  const addBtn = `<button class="add-card" id="addNovelBottom"><span class="plus">＋</span> 新建小说</button>`;
  if (!list.length) {
    box.innerHTML =
      `<div class="empty"><b>还没有小说</b>点击右上角「＋ 新建」开始写第一本</div>` + addBtn;
    return;
  }
  box.innerHTML =
    list
      .map((p) => {
        const cover = COVERS[p.id % COVERS.length] || COVERS[0];
        return (
          `<div class="book-card" data-id="${p.id}">` +
          `<div class="book-cover" style="background:${cover}"><span>${esc(p.title)}</span></div>` +
          `<div class="info">` +
          `<div class="t-row"><div class="t">${esc(p.title)}</div>` +
          `<button class="more" data-more="${p.id}" title="管理">⋯</button></div>` +
          `<div class="a">${esc(p.author ? '作者：' + p.author : '作者：未署名')}</div>` +
          `<div class="meta"><span>${p.chapterCount} 章 · ${p.totalWords.toLocaleString()} 字</span>` +
          `<span class="st">${esc(p.status || '')}</span></div>` +
          `</div>` +
          `</div>`
        );
      })
      .join('') + addBtn;
}

function newNovelDialog() {
  openDlg(
    '新建小说',
    `<div class="dlg-field"><div class="dlg-label">书名</div>` +
      `<input type="text" id="novelTitleInput" placeholder="如：雪满弓刀" maxlength="30"></div>` +
      `<div class="dlg-field"><div class="dlg-label">作者（可不填）</div>` +
      `<input type="text" id="novelAuthorInput" placeholder="如：未署名" maxlength="20"></div>`,
    [
      { text: '取消', cls: 'cancel', fn: closeDlg },
      {
        text: '创建',
        cls: 'primary',
        fn: async () => {
          const tEl = $('novelTitleInput');
          const aEl = $('novelAuthorInput');
          const title = tEl ? tEl.value.trim() : '';
          const author = aEl ? aEl.value.trim() : '';
          if (!title) {
            toast('请填写书名');
            return;
          }
          try {
            const p = await invoke('create_project', { title, author });
            closeDlg();
            await enterProject(p.id);
            toast('已创建：' + p.title);
          } catch (e) {
            toast(friendlyErr(e));
          }
        },
      },
    ]
  );
  focusInput('novelTitleInput');
}

function openBookMenu(id) {
  const p = (state.projects || []).find((x) => x.id === id);
  if (!p) return;
  openDlg(
    '《' + p.title + '》',
    `<div class="dlg-text">${p.chapterCount} 章 · ${p.totalWords.toLocaleString()} 字</div>` +
      `<div class="dlg-hint">可以修改书名与作者，或删除整本小说（正文与设定会一并删除）。</div>`,
    [
      { text: '删除', cls: 'danger', fn: () => confirmDeleteNovel(p) },
      { text: '取消', cls: 'cancel', fn: closeDlg },
      { text: '编辑信息', cls: 'primary', fn: () => editNovelDialog(p) },
    ]
  );
}

function editNovelDialog(p) {
  openDlg(
    '编辑小说',
    `<div class="dlg-field"><div class="dlg-label">书名</div>` +
      `<input type="text" id="novelTitleInput" value="${esc(p.title)}" maxlength="30"></div>` +
      `<div class="dlg-field"><div class="dlg-label">作者（可不填）</div>` +
      `<input type="text" id="novelAuthorInput" value="${esc(p.author)}" maxlength="20"></div>`,
    [
      { text: '取消', cls: 'cancel', fn: closeDlg },
      {
        text: '保存',
        cls: 'primary',
        fn: async () => {
          const tEl = $('novelTitleInput');
          const aEl = $('novelAuthorInput');
          const title = tEl ? tEl.value.trim() : '';
          const author = aEl ? aEl.value.trim() : '';
          if (!title) {
            toast('请填写书名');
            return;
          }
          try {
            await invoke('update_project', { projectId: p.id, title, author });
            closeDlg();
            await loadProjects();
            toast('已保存');
          } catch (e) {
            toast(friendlyErr(e));
          }
        },
      },
    ]
  );
  focusInput('novelTitleInput');
}

function confirmDeleteNovel(p) {
  openDlg(
    '删除小说',
    `<div class="dlg-text">确定删除《${esc(p.title)}》吗？</div>` +
      `<div class="dlg-hint">其下 ${p.chapterCount} 章正文与设定会一并删除，无法恢复。</div>`,
    [
      { text: '取消', cls: 'cancel', fn: closeDlg },
      {
        text: '删除',
        cls: 'danger-solid',
        fn: async () => {
          try {
            await invoke('delete_project', { projectId: p.id });
            closeDlg();
            await loadProjects();
            toast('已删除：' + p.title);
          } catch (e) {
            toast(friendlyErr(e));
          }
        },
      },
    ]
  );
}

async function showHome() {
  if (state.editing && state.chapter) {
    await commitEdit();
    state.editing = false;
  }
  cancelCurrentStream();
  $('draft').classList.remove('show');
  closeSheet();
  closeDrawer();
  closeDlg();
  $('writerInput').style.display = 'none';
  $('tabbar').style.display = 'none';
  document.querySelectorAll('.tab').forEach((x) => x.classList.remove('active'));
  document.querySelectorAll('.page').forEach((p) => p.classList.remove('active'));
  $('page-home').classList.add('active');
  await loadProjects();
}

async function enterProject(projectId) {
  if (state.editing && state.chapter) {
    await commitEdit();
  }
  state.editing = false;
  state.projectId = projectId;
  state.chapter = null;
  state.paras = [];
  state.selectedIdx = -1;
  state.activeSetType = 'all';
  closeSheet();
  closeDraft();
  closeDlg();
  document.querySelectorAll('.page').forEach((p) => p.classList.remove('active'));
  $('page-home').classList.remove('active');
  document.querySelectorAll('.tab').forEach((x) => {
    x.classList.toggle('active', x.dataset.page === 'page-chapter');
  });
  $('page-chapter').classList.add('active');
  $('tabbar').style.display = 'flex';
  $('writerInput').style.display = 'flex';
  try {
    await loadOverview();
    await loadSettingLibrary();
    await loadAppSettings();
    if (state.overview.chapters.length) {
      await openChapter(state.overview.chapters[0].id);
    }
  } catch (e) {
    toast('打开小说失败：' + friendlyErr(e));
  }
}

/* ============================================================
   chapters
   ============================================================ */

async function loadOverview() {
  state.overview = await invoke('get_overview', { projectId: state.projectId });
  renderDrawer();
  $('bookTitle').textContent = state.overview.project.title || '未命名作品';
}

function renderDrawer() {
  const ov = state.overview;
  if (!ov) return;
  $('drawerStatus').textContent = ov.project.status || '';
  $('drawerTitle').textContent = ov.project.title || '未命名作品';
  $('drawerAuthor').textContent = '作者：' + (ov.project.author || '未署名');
  $('drawerStats').textContent = `${ov.chapters.length} 章 · ${ov.totalWords.toLocaleString()} 字`;
  const statusLabel = { done: '完稿', draft: '草稿', todo: '未写' };
  $('drawerList').innerHTML = ov.chapters
    .map((c) => {
      const cur = state.chapter && state.chapter.id === c.id ? ' cur' : '';
      return (
        `<div class="chap-item${cur}" data-id="${c.id}">` +
        `<span class="no">${String(c.idx).padStart(2, '0')}</span>` +
        `<span class="nm">${esc(c.title)}</span>` +
        `<span class="st ${esc(c.status)}">${statusLabel[c.status] || esc(c.status)}</span>` +
        `</div>`
      );
    })
    .join('') +
    `<button class="add-chapter" id="btnAddChapterBottom"><span class="plus">＋</span> 新建章节</button>`;
}

async function openChapter(id) {
  if (state.editing) {
    await commitEdit();
    state.editing = false;
  }
  closeDraft();
  closeSheet();
  const ch = await invoke('get_chapter', { chapterId: id });
  state.chapter = ch;
  state.paras = splitParas(ch.content);
  state.selectedIdx = -1;
  renderChapter();
  renderDrawer();
  $('page-chapter').scrollTop = 0;
}

function renderChapter() {
  const ch = state.chapter;
  if (!ch) return;
  $('chapterTitle').textContent = `第${toCn(ch.idx)}章 ${ch.title}`;
  $('wordCount').textContent = (ch.wordCount ?? countWords(ch.content)).toLocaleString() + ' 字';
  $('btnEdit').title = state.editing ? '完成编辑' : '编辑正文';
  $('iconEdit').innerHTML = state.editing
    ? '<path d="M20 6 9 17l-5-5"/>'
    : '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/>';
  const prose = $('prose');
  const editor = $('editor');
  if (state.editing) {
    prose.style.display = 'none';
    editor.style.display = 'block';
    editor.value = ch.content;
    autoSizeEditor();
  } else {
    editor.style.display = 'none';
    prose.style.display = 'block';
    renderParas();
  }
}

function renderParas() {
  const prose = $('prose');
  prose.innerHTML = '';
  if (!state.paras.length) {
    const d = document.createElement('div');
    d.className = 'empty';
    d.innerHTML = '这一章还没有正文<br><button id="btnStartWrite">开始写这一章</button>';
    prose.appendChild(d);
    const btn = $('btnStartWrite');
    if (btn) btn.addEventListener('click', startEditing);
    return;
  }
  state.paras.forEach((t, i) => {
    const d = document.createElement('div');
    d.className = 'para' + (i === state.selectedIdx ? ' selected' : '');
    d.textContent = t;
    d.addEventListener('click', () => selectPara(i));
    prose.appendChild(d);
  });
}

function selectPara(i) {
  state.selectedIdx = i;
  renderParas();
  $('selChars').textContent = countWords(state.paras[i] || '');
  $('mask').classList.add('show');
  $('sheet').classList.add('show');
}

function closeSheet() {
  $('mask').classList.remove('show');
  $('sheet').classList.remove('show');
  if (state.selectedIdx !== -1) {
    state.selectedIdx = -1;
    if (state.chapter && !state.editing) renderParas();
  }
}

/* ============================================================
   editing
   ============================================================ */

function autoSizeEditor() {
  const el = $('editor');
  el.style.height = 'auto';
  el.style.height = Math.max(el.scrollHeight, 420) + 'px';
}

async function startEditing() {
  if (!state.chapter) return;
  state.editing = true;
  closeSheet();
  renderChapter();
  $('editor').focus();
}

let saveTimer = null;

function onEditorInput() {
  if (!state.chapter) return;
  autoSizeEditor();
  state.chapter.content = $('editor').value;
  state.chapter.wordCount = countWords(state.chapter.content);
  $('wordCount').textContent = state.chapter.wordCount.toLocaleString() + ' 字';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    flushSave();
  }, 600);
}

async function flushSave() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (!state.chapter) return;
  try {
    const wc = await invoke('save_chapter_content', {
      chapterId: state.chapter.id,
      content: state.chapter.content,
    });
    state.chapter.wordCount = wc;
    const meta = state.overview.chapters.find((c) => c.id === state.chapter.id);
    if (meta) meta.wordCount = wc;
    state.overview.totalWords = state.overview.chapters.reduce((a, c) => a + c.wordCount, 0);
    renderDrawer();
    $('wordCount').textContent = wc.toLocaleString() + ' 字';
  } catch (e) {
    toast('保存失败：' + friendlyErr(e));
  }
}

async function commitEdit() {
  if (!state.chapter || !state.editing) return;
  state.chapter.content = $('editor').value;
  await flushSave();
  state.paras = splitParas(state.chapter.content);
  state.selectedIdx = -1;
}

async function toggleEdit() {
  if (!state.chapter) return;
  if (state.editing) {
    await commitEdit();
    state.editing = false;
    renderChapter();
  } else {
    await startEditing();
  }
}

/* ============================================================
   streaming draft
   ============================================================ */

function resetDraftUI(action) {
  $('draftTitle').textContent = '草稿 · ' + action;
  $('draftStatus').textContent = '连接中…';
  $('streamDot').style.display = '';
  const body = $('draftBody');
  body.className = 'draft-body';
  body.innerHTML = '<span id="draftText"></span><span class="cursor" id="draftCursor"></span>';
  $('acceptBtn').disabled = true;
  $('acceptBtn').textContent = action === '问一句' ? '记录' : '接受并入正文';
  $('ctxToggle').classList.remove('open');
  $('ctxList').classList.remove('open');
  $('ctxCount').textContent = '0';
  $('ctxList').innerHTML = '';
  $('draft').classList.add('show');
}

async function startDraft(action, paraIndex, instruction) {
  if (!state.chapter) return;
  // Make sure unsaved edits are in the DB before the backend builds the prompt.
  if (state.editing) await flushSave();
  if (state.stream.busy) cancelCurrentStream();
  const requestId = 'r' + Date.now() + '_' + Math.floor(Math.random() * 10000);
  const req = {
    requestId,
    chapterId: state.chapter.id,
    action,
    paraIndex: paraIndex == null ? null : paraIndex,
    instruction: instruction || '',
  };
  state.stream = {
    requestId,
    action,
    paraIndex: req.paraIndex,
    full: '',
    busy: true,
    req,
  };
  resetDraftUI(action);
  closeSheet();

  const channel = new Channel();
  channel.onmessage = (ev) => onStreamEvent(requestId, ev);
  invoke('stream_draft', { req, onEvent: channel }).catch((err) => {
    if (state.stream.requestId === requestId && state.stream.busy) {
      streamError(requestId, friendlyErr(err));
    }
  });
}

function onStreamEvent(requestId, ev) {
  if (!state.stream || state.stream.requestId !== requestId) return;
  switch (ev.type) {
    case 'context':
      renderCtx(ev.items || []);
      break;
    case 'reasoning':
      $('draftStatus').textContent = '思考中…';
      break;
    case 'delta': {
      state.stream.full += ev.text || '';
      $('draftStatus').textContent = '生成中…';
      const t = $('draftText');
      if (t) t.textContent = state.stream.full;
      const body = $('draftBody');
      body.scrollTop = body.scrollHeight;
      break;
    }
    case 'done':
      finishStream(requestId, ev.text != null ? ev.text : state.stream.full);
      break;
    case 'error':
      streamError(requestId, ev.message || '未知错误');
      break;
    case 'cancelled':
      state.stream.busy = false;
      $('draft').classList.remove('show');
      break;
  }
}

function renderCtx(items) {
  $('ctxCount').textContent = items.length;
  $('ctxList').innerHTML = items.length
    ? items
        .map(
          (it) =>
            `<div class="ctx-card"><span class="tag ${esc(it.tagClass)}">${esc(it.tag)}</span>` +
            `<span class="c-body">${esc(it.text)}</span></div>`
        )
        .join('')
    : '<div class="ctx-card"><span class="c-body">本次没有带入任何上下文</span></div>';
}

function finishStream(requestId, text) {
  if (state.stream.requestId !== requestId) return;
  state.stream.busy = false;
  state.stream.full = text || '';
  $('streamDot').style.display = 'none';
  const cur = $('draftCursor');
  if (cur) cur.style.display = 'none';
  const t = $('draftText');
  if (t) t.textContent = state.stream.full;
  if (!state.stream.full.trim()) {
    $('draftStatus').textContent = '没有内容';
    if (t) t.textContent = '模型没有返回内容，可以点「重试」。';
    return;
  }
  $('draftBody').className = 'draft-body done';
  $('draftStatus').textContent = '生成完毕';
  $('acceptBtn').disabled = false;
}

function streamError(requestId, message) {
  if (state.stream.requestId !== requestId) return;
  state.stream.busy = false;
  state.stream.full = '';
  $('streamDot').style.display = 'none';
  $('draftStatus').textContent = '出错';
  const body = $('draftBody');
  body.className = 'draft-body';
  body.innerHTML =
    `<span style="color:var(--cinnabar);font-family:inherit;font-size:13px;white-space:pre-wrap">${esc(message)}</span>`;
  $('acceptBtn').disabled = true;
}

function retryStream() {
  const r = state.stream.req;
  if (!r) return;
  startDraft(r.action, r.paraIndex, r.instruction);
}

function cancelCurrentStream() {
  const s = state.stream;
  if (s && s.requestId && s.busy) {
    invoke('cancel_stream', { requestId: s.requestId }).catch(() => {});
    s.busy = false;
  }
}

function closeDraft() {
  cancelCurrentStream();
  $('draft').classList.remove('show');
}

async function acceptDraft() {
  const s = state.stream;
  if (!s || s.busy || !s.full.trim() || !state.chapter) return;
  const action = s.action;
  const full = s.full;
  if (action === '问一句') {
    closeDraft();
    toast('已记录，不入正文');
    return;
  }
  // In edit mode `paras` may be stale; rebuild it from the editor first so
  // manual edits are never overwritten.
  if (state.editing) {
    state.chapter.content = $('editor').value;
    state.paras = splitParas(state.chapter.content);
  }
  const replaceMode = action === '润色' || action === '改写';
  const idx = s.paraIndex;
  let targetIdx;
  if (replaceMode) {
    if (state.paras.length === 0) {
      state.paras.push(full);
      targetIdx = 0;
    } else if (idx != null && idx >= 0 && idx < state.paras.length) {
      state.paras[idx] = full;
      targetIdx = idx;
    } else {
      state.paras[state.paras.length - 1] = full;
      targetIdx = state.paras.length - 1;
    }
  } else {
    targetIdx = idx != null && idx >= 0 && idx < state.paras.length ? idx + 1 : state.paras.length;
    state.paras.splice(targetIdx, 0, full);
  }
  state.chapter.content = state.paras.join('\n\n');
  state.selectedIdx = -1;
  state.stream = emptyStream();
  $('draft').classList.remove('show');
  renderChapter();
  try {
    const wc = await invoke('save_chapter_content', {
      chapterId: state.chapter.id,
      content: state.chapter.content,
    });
    state.chapter.wordCount = wc;
    const meta = state.overview.chapters.find((c) => c.id === state.chapter.id);
    if (meta) meta.wordCount = wc;
    state.overview.totalWords = state.overview.chapters.reduce((a, c) => a + c.wordCount, 0);
    renderDrawer();
  } catch (e) {
    toast('保存失败：' + friendlyErr(e));
  }
  const nodes = document.querySelectorAll('#prose .para');
  const node = nodes[targetIdx] || nodes[nodes.length - 1];
  if (node) node.classList.add('just-added');
  toast('已并入正文');
}

/* ============================================================
   writer input / questions
   ============================================================ */

function onWriterInput() {
  const el = $('writerText');
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 80) + 'px';
  $('writerSendBtn').disabled = !el.value.trim();
}

function detectAction(text) {
  if (/扩写|展开|细节/.test(text)) return '扩写';
  if (/润色|改表达/.test(text)) return '润色';
  if (/改写|换视角|换语气|压缩|拉长/.test(text)) return '改写';
  return '续写';
}

function sendWriter() {
  const el = $('writerText');
  const text = el.value.trim();
  if (!text || !state.chapter) return;
  el.value = '';
  el.style.height = 'auto';
  $('writerSendBtn').disabled = true;
  const action = detectAction(text);
  const paraIndex = state.selectedIdx >= 0 ? state.selectedIdx : null;
  startDraft(action, paraIndex, text);
}

function askQuestion() {
  const idx = state.selectedIdx;
  openDlg(
    '问一句',
    `<div class="dlg-field"><div class="dlg-label">想问 AI 什么？</div>` +
      `<textarea id="questionInput" placeholder="如：对岸的灯是谁提的？"></textarea></div>`,
    [
      { text: '取消', cls: 'cancel', fn: closeDlg },
      {
        text: '提问',
        cls: 'primary',
        fn: () => {
          const el = $('questionInput');
          const q = el ? el.value.trim() : '';
          if (!q) {
            toast('请输入问题');
            return;
          }
          closeDlg();
          startDraft('问一句', idx >= 0 ? idx : null, q);
        },
      },
    ]
  );
  focusInput('questionInput');
}

/* ============================================================
   drawer
   ============================================================ */

function openDrawer() {
  renderDrawer();
  $('drawer').classList.add('show');
}

function closeDrawer() {
  $('drawer').classList.remove('show');
}

function newChapterDialog() {
  openDlg(
    '新建章节',
    `<div class="dlg-field"><div class="dlg-label">章节标题</div>` +
      `<input type="text" id="newChapterInput" placeholder="如：雪盲" maxlength="20"></div>`,
    [
      { text: '取消', cls: 'cancel', fn: closeDlg },
      {
        text: '创建',
        cls: 'primary',
        fn: async () => {
          const el = $('newChapterInput');
          const title = el ? el.value.trim() : '';
          if (!title) {
            toast('请填写章节标题');
            return;
          }
          try {
            const ch = await invoke('create_chapter', {
              projectId: state.overview.project.id,
              title,
            });
            closeDlg();
            closeDrawer();
            await loadOverview();
            await openChapter(ch.id);
            toast('已新建章节：' + ch.title);
          } catch (e) {
            toast(friendlyErr(e));
          }
        },
      },
    ]
  );
  focusInput('newChapterInput');
}

/* ============================================================
   misc
   ============================================================ */

function toggleCtx() {
  $('ctxToggle').classList.toggle('open');
  $('ctxList').classList.toggle('open');
}

function bindEvents() {
  $('btnDrawer').addEventListener('click', openDrawer);
  $('btnCloseDrawer').addEventListener('click', closeDrawer);
  $('btnDrawerHome').addEventListener('click', () => {
    showHome().catch((err) => toast(friendlyErr(err)));
  });
  $('drawer').addEventListener('click', (e) => {
    if (e.target === $('drawer')) closeDrawer();
  });
  $('drawerList').addEventListener('click', (e) => {
    if (e.target.closest('.add-chapter')) {
      newChapterDialog();
      return;
    }
    const item = e.target.closest('.chap-item');
    if (!item) return;
    closeDrawer();
    openChapter(Number(item.dataset.id)).catch((err) => toast(friendlyErr(err)));
  });
  $('btnAddChapter').addEventListener('click', newChapterDialog);

  // home page
  $('btnNewNovel').addEventListener('click', newNovelDialog);
  $('bookList').addEventListener('click', (e) => {
    const more = e.target.closest('.more');
    if (more) {
      e.stopPropagation();
      openBookMenu(Number(more.dataset.more));
      return;
    }
    if (e.target.closest('.add-card')) {
      newNovelDialog();
      return;
    }
    const card = e.target.closest('.book-card');
    if (card) {
      enterProject(Number(card.dataset.id)).catch((err) => toast(friendlyErr(err)));
    }
  });
  $('rowBackHome').addEventListener('click', () => {
    showHome().catch((err) => toast(friendlyErr(err)));
  });

  $('btnEdit').addEventListener('click', toggleEdit);
  $('editor').addEventListener('input', onEditorInput);
  $('mask').addEventListener('click', closeSheet);

  $('writerText').addEventListener('input', onWriterInput);
  $('writerText').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!$('writerSendBtn').disabled) sendWriter();
    }
  });
  $('writerSendBtn').addEventListener('click', sendWriter);

  $('btnCloseDraft').addEventListener('click', closeDraft);
  $('btnRetry').addEventListener('click', retryStream);
  $('btnDiscard').addEventListener('click', closeDraft);
  $('acceptBtn').addEventListener('click', acceptDraft);
  $('ctxToggle').addEventListener('click', toggleCtx);
  $('dlgMask').addEventListener('click', maybeCloseDlg);
  $('addTabBtn').addEventListener('click', openNewTab);

  document.querySelectorAll('.act').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      if (act === '问一句') {
        askQuestion();
        return;
      }
      startDraft(act, state.selectedIdx >= 0 ? state.selectedIdx : null, '');
    });
  });

  document.querySelectorAll('.tab').forEach((t) => {
    t.addEventListener('click', () => {
      cancelCurrentStream();
      $('draft').classList.remove('show');
      $('mask').classList.remove('show');
      $('sheet').classList.remove('show');
      $('drawer').classList.remove('show');
      closeDlg();
      document.querySelectorAll('.tab').forEach((x) => x.classList.remove('active'));
      t.classList.add('active');
      document.querySelectorAll('.page').forEach((p) => p.classList.remove('active'));
      const page = $(t.dataset.page);
      if (page) page.classList.add('active');
      const onChapter = t.dataset.page === 'page-chapter';
      $('writerInput').style.display = onChapter ? 'flex' : 'none';
    });
  });

  bindSettingsPage();
}

async function init() {
  bindEvents();
  try {
    await showHome();
  } catch (e) {
    console.error(e);
    toast('初始化失败：' + friendlyErr(e));
  }
}

init();
