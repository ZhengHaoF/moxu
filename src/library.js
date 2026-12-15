import { invoke } from '@tauri-apps/api/core';
import { $, esc, toast, openDlg, closeDlg, focusInput } from './ui.js';
import { state, typeLabel, avaClassOf, friendlyErr } from './state.js';

let longPressTimer = null;
let longPressAt = 0;

export async function loadSettingLibrary() {
  const [types, items] = await Promise.all([
    invoke('list_setting_types'),
    invoke('list_setting_items', { projectId: state.projectId }),
  ]);
  state.setTypes = types;
  state.setItems = items;
  if (state.activeSetType !== 'all' && !types.some((t) => t.key === state.activeSetType)) {
    state.activeSetType = 'all';
  }
  renderSetSeg();
  renderSetCards();
}

export function renderSetSeg() {
  const seg = $('setSeg');
  seg.innerHTML = state.setTypes
    .map(
      (t) =>
        `<button class="s${t.key === state.activeSetType ? ' on' : ''}" data-key="${esc(t.key)}">${esc(t.label)}</button>`
    )
    .join('');

  seg.querySelectorAll('.s').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (Date.now() - longPressAt < 700) return;
      state.activeSetType = btn.dataset.key;
      renderSetSeg();
      renderSetCards();
    });
    const start = () => {
      clearTimeout(longPressTimer);
      longPressTimer = setTimeout(() => {
        longPressAt = Date.now();
        openDeleteTab(btn.dataset.key);
      }, 550);
    };
    const stop = () => clearTimeout(longPressTimer);
    btn.addEventListener('pointerdown', start);
    btn.addEventListener('pointerup', stop);
    btn.addEventListener('pointerleave', stop);
    btn.addEventListener('pointercancel', stop);
  });
}

export function renderSetCards() {
  const list =
    state.activeSetType === 'all'
      ? state.setItems
      : state.setItems.filter((i) => i.typeKey === state.activeSetType);
  const box = $('setCards');
  const addLabel =
    state.activeSetType === 'all'
      ? '新建设定'
      : `新建「${esc(typeLabel(state.activeSetType))}」设定`;
  const addBtn = `<button class="add-card" id="addCardBtn"><span class="plus">＋</span> ${addLabel}</button>`;

  if (!list.length) {
    box.innerHTML = `<div class="empty"><b>还没有设定</b>点击下方「＋」新建一条</div>` + addBtn;
  } else {
    box.innerHTML =
      list
        .map((it) => {
          const cls = avaClassOf(it.typeKey);
          const metaHtml = (it.meta || [])
            .map((m) => {
              const pin = m.startsWith('本章出场') || m.startsWith('伏笔');
              return `<span${pin ? ' class="pin"' : ''}>${pin ? '● ' : ''}${esc(m)}</span>`;
            })
            .join('');
          return (
            `<div class="card" data-id="${it.id}">` +
            `<div class="ava ${cls}">${esc(it.ava || it.name.charAt(0))}</div>` +
            `<div class="info">` +
            `<div class="nm">${esc(it.name)}<span class="tp ${cls}">${esc(typeLabel(it.typeKey))}</span></div>` +
            `<div class="desc">${esc(it.description)}</div>` +
            (metaHtml ? `<div class="meta">${metaHtml}</div>` : '') +
            `</div>` +
            `</div>`
          );
        })
        .join('') + addBtn;
  }

  const add = $('addCardBtn');
  if (add) add.addEventListener('click', () => openSettingForm(null));
  box.querySelectorAll('.card').forEach((cardEl) => {
    cardEl.addEventListener('click', () => openSettingForm(Number(cardEl.dataset.id)));
  });
}

export function openNewTab() {
  openDlg(
    '新建分类',
    `<div class="dlg-field"><div class="dlg-label">分类名称</div>` +
      `<input type="text" id="tabNameInput" placeholder="如：事件、伏笔、种族" maxlength="8"></div>` +
      `<div class="dlg-hint">建好后这个分类会出现在 Tab 行。长按已有分类可以删除它。</div>`,
    [
      { text: '取消', cls: 'cancel', fn: closeDlg },
      {
        text: '创建',
        cls: 'primary',
        fn: async () => {
          const el = $('tabNameInput');
          const name = el ? el.value.trim() : '';
          if (!name) {
            toast('请填写分类名称');
            return;
          }
          try {
            const t = await invoke('add_setting_type', { label: name });
            state.setTypes.push(t);
            state.activeSetType = t.key;
            closeDlg();
            renderSetSeg();
            renderSetCards();
            toast('已新建分类：' + t.label);
          } catch (e) {
            toast(friendlyErr(e));
          }
        },
      },
    ]
  );
  focusInput('tabNameInput');
}

export function openDeleteTab(key) {
  if (key === 'all') return;
  const t = state.setTypes.find((x) => x.key === key);
  if (!t) return;
  const cnt = state.setItems.filter((i) => i.typeKey === key).length;
  openDlg(
    '删除分类',
    `<div class="dlg-text">确定删除分类「${esc(t.label)}」？</div>` +
      (cnt ? `<div class="dlg-hint">该分类下的 ${cnt} 条设定也会一并删除。</div>` : ''),
    [
      { text: '取消', cls: 'cancel', fn: closeDlg },
      {
        text: '删除',
        cls: 'danger-solid',
        fn: async () => {
          try {
            await invoke('delete_setting_type', { key });
            state.setTypes = state.setTypes.filter((x) => x.key !== key);
            state.setItems = state.setItems.filter((x) => x.typeKey !== key);
            if (state.activeSetType === key) state.activeSetType = 'all';
            closeDlg();
            renderSetSeg();
            renderSetCards();
            toast('已删除分类：' + t.label);
          } catch (e) {
            toast(friendlyErr(e));
          }
        },
      },
    ]
  );
}

export function openSettingForm(id) {
  const editing = id != null ? state.setItems.find((i) => i.id === id) : null;
  const types = state.setTypes;
  const defaultType =
    state.activeSetType !== 'all' && types.some((t) => t.key === state.activeSetType)
      ? state.activeSetType
      : types[0]
        ? types[0].key
        : 'char';
  const d = editing || { name: '', typeKey: defaultType, description: '' };

  const chips = types
    .map(
      (t) =>
        `<button type="button" class="dlg-chip${t.key === d.typeKey ? ' on' : ''}" data-k="${esc(t.key)}">${esc(t.label)}</button>`
    )
    .join('');

  openDlg(
    editing ? '编辑设定' : '新建设定',
    `<div class="dlg-field"><div class="dlg-label">名称</div>` +
      `<input type="text" id="setNameInput" value="${esc(d.name)}" placeholder="如：谢无咎" maxlength="20"></div>` +
      `<div class="dlg-field"><div class="dlg-label">分类</div>` +
      `<div class="dlg-chips" id="setTypeChips">${chips}</div></div>` +
      `<div class="dlg-field"><div class="dlg-label">描述</div>` +
      `<textarea id="setDescInput" placeholder="人物特征、地点氛围、物品来历…">${esc(d.description)}</textarea></div>`,
    editing
      ? [
          { text: '删除', cls: 'danger', fn: () => deleteSettingItem(editing.id) },
          { text: '保存', cls: 'primary', fn: () => saveSetting(editing.id) },
        ]
      : [
          { text: '取消', cls: 'cancel', fn: closeDlg },
          { text: '保存', cls: 'primary', fn: () => saveSetting(null) },
        ]
  );

  document.querySelectorAll('#setTypeChips .dlg-chip').forEach((c) => {
    c.addEventListener('click', () => {
      document.querySelectorAll('#setTypeChips .dlg-chip').forEach((x) => x.classList.remove('on'));
      c.classList.add('on');
    });
  });
  focusInput('setNameInput');
}

async function saveSetting(id) {
  const nameEl = $('setNameInput');
  const descEl = $('setDescInput');
  const chosen = document.querySelector('#setTypeChips .dlg-chip.on');
  const name = nameEl ? nameEl.value.trim() : '';
  const description = descEl ? descEl.value.trim() : '';
  const typeKey = chosen ? chosen.dataset.k : '';
  if (!name) {
    toast('请填写名称');
    return;
  }
  if (!typeKey) {
    toast('请选择分类');
    return;
  }
  try {
    if (id != null) {
      const updated = await invoke('update_setting_item', { id, typeKey, name, description });
      const i = state.setItems.findIndex((x) => x.id === id);
      if (i >= 0) state.setItems[i] = updated;
      toast('已保存');
    } else {
      const created = await invoke('add_setting_item', {
        projectId: state.projectId,
        typeKey,
        name,
        description,
      });
      state.setItems.push(created);
      if (state.activeSetType !== 'all' && state.activeSetType !== typeKey) {
        state.activeSetType = typeKey;
      }
      toast('已添加：' + created.name);
    }
    closeDlg();
    renderSetSeg();
    renderSetCards();
  } catch (e) {
    toast(friendlyErr(e));
  }
}

async function deleteSettingItem(id) {
  try {
    await invoke('delete_setting_item', { id });
    state.setItems = state.setItems.filter((x) => x.id !== id);
    closeDlg();
    renderSetCards();
    toast('已删除设定');
  } catch (e) {
    toast(friendlyErr(e));
  }
}
