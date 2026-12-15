import { invoke } from '@tauri-apps/api/core';
import { $, esc, toast, openDlg, closeDlg, focusInput } from './ui.js';
import { state, friendlyErr } from './state.js';

export async function loadAppSettings() {
  state.appSettings = await invoke('get_app_settings');
  renderSettingsPage();
}

export function renderSettingsPage() {
  const s = state.appSettings;
  if (!s) return;
  $('badgeName').textContent = s.llmModel || '未配置模型';
  const ready = !!(s.apiKeySet && s.llmModel && s.llmBaseUrl);
  const live = $('badgeLive');
  live.textContent = ready ? '● 已配置' : '未配置';
  live.className = 'live' + (ready ? '' : ' off');

  $('valBaseUrl').textContent = s.llmBaseUrl || '未设置';
  $('valApiKey').textContent = s.apiKeySet ? s.apiKeyMasked : '未设置';
  $('valModel').textContent = s.llmModel || '未设置';
  $('valParams').textContent = `${s.llmTemperature} · ${s.llmMaxTokens}`;
  $('valStyle').textContent = s.stylePreset || '未设置';
  $('valAutoCtx').textContent = s.autoContext ? '开' : '关';
  $('valAutoCtx').className = 'v' + (s.autoContext ? ' ok' : '');
  $('valAutoSum').textContent = s.autoSummary ? '开' : '关';
  $('valAutoSum').className = 'v' + (s.autoSummary ? ' ok' : '');
}

async function saveSettingValue(key, value) {
  try {
    state.appSettings = await invoke('set_app_setting', { key, value: String(value) });
    renderSettingsPage();
    return true;
  } catch (e) {
    toast(friendlyErr(e));
    return false;
  }
}

function editBaseUrl() {
  const cur = state.appSettings ? state.appSettings.llmBaseUrl : '';
  openDlg(
    '接口地址',
    `<div class="dlg-field"><div class="dlg-label">兼容 OpenAI 协议的接口根地址</div>` +
      `<input type="text" id="baseUrlInput" value="${esc(cur)}" placeholder="如：https://api.deepseek.com/v1" maxlength="200"></div>` +
      `<div class="dlg-hint">会向「该地址/chat/completions」发送流式请求。</div>`,
    [
      { text: '取消', cls: 'cancel', fn: closeDlg },
      {
        text: '保存',
        cls: 'primary',
        fn: async () => {
          const el = $('baseUrlInput');
          const v = el ? el.value.trim() : '';
          if (!v) {
            toast('请填写接口地址');
            return;
          }
          if (await saveSettingValue('llm_base_url', v)) {
            closeDlg();
            toast('已保存');
          }
        },
      },
    ]
  );
  focusInput('baseUrlInput');
}

function editApiKey() {
  const s = state.appSettings;
  const hint = s && s.apiKeySet ? `已配置 ${esc(s.apiKeyMasked)}` : '尚未配置';
  openDlg(
    'API Key',
    `<div class="dlg-field"><div class="dlg-label">${hint}</div>` +
      `<input type="password" id="apiKeyInput" placeholder="输入新的 API Key（留空不变）" maxlength="200" autocomplete="off"></div>` +
      `<div class="dlg-hint">密钥只保存在本机数据库里，不会在界面回显完整内容。</div>`,
    [
      { text: '取消', cls: 'cancel', fn: closeDlg },
      {
        text: '保存',
        cls: 'primary',
        fn: async () => {
          const el = $('apiKeyInput');
          const v = el ? el.value.trim() : '';
          if (!v) {
            toast('请输入 API Key');
            return;
          }
          if (await saveSettingValue('llm_api_key', v)) {
            closeDlg();
            toast('已保存，正在验证 Key…');
            try {
              await invoke('list_models');
              toast('已保存，Key 验证通过');
            } catch (e) {
              toast('已保存，但 Key 校验失败：' + friendlyErr(e));
            }
          }
        },
      },
    ]
  );
  focusInput('apiKeyInput');
}

function editModel() {
  const cur = state.appSettings ? state.appSettings.llmModel : '';
  openDlg(
    '默认模型',
    `<div class="dlg-field"><div class="dlg-label">模型名称</div>` +
      `<input type="text" id="modelInput" value="${esc(cur)}" placeholder="如：deepseek-chat" maxlength="120"></div>` +
      `<div class="model-pick-row">` +
      `<button type="button" class="dlg-chip model-fetch" id="fetchModelsBtn">获取所有模型</button>` +
      `<span class="model-fetch-hint" id="fetchModelsHint">从接口 /models 拉取</span>` +
      `</div>` +
      `<div class="model-list" id="modelList"></div>`,
    [
      { text: '取消', cls: 'cancel', fn: closeDlg },
      {
        text: '保存',
        cls: 'primary',
        fn: async () => {
          const el = $('modelInput');
          const v = el ? el.value.trim() : '';
          if (!v) {
            toast('请输入模型名称');
            return;
          }
          if (await saveSettingValue('llm_model', v)) {
            closeDlg();
            toast('已保存');
          }
        },
      },
    ]
  );
  const fetchBtn = $('fetchModelsBtn');
  if (fetchBtn) {
    fetchBtn.addEventListener('click', async () => {
      const hint = $('fetchModelsHint');
      fetchBtn.disabled = true;
      fetchBtn.textContent = '获取中…';
      if (hint) hint.textContent = '';
      try {
        const models = await invoke('list_models');
        renderModelList(models);
      } catch (e) {
        if (hint) hint.textContent = friendlyErr(e);
        toast(friendlyErr(e));
      } finally {
        fetchBtn.disabled = false;
        fetchBtn.textContent = '获取所有模型';
      }
    });
  }
  focusInput('modelInput');
}

function renderModelList(models) {
  const box = $('modelList');
  if (!box) return;
  const input = $('modelInput');
  const cur = input ? input.value.trim() : '';
  box.innerHTML = models
    .map(
      (m) =>
        `<button type="button" class="model-item${m === cur ? ' on' : ''}" data-m="${esc(m)}">${esc(m)}</button>`
    )
    .join('');
  box.classList.add('show');
  box.querySelectorAll('.model-item').forEach((it) => {
    it.addEventListener('click', () => {
      if (input) input.value = it.dataset.m;
      box.querySelectorAll('.model-item').forEach((x) => x.classList.remove('on'));
      it.classList.add('on');
    });
  });
  const hint = $('fetchModelsHint');
  if (hint) hint.textContent = `共 ${models.length} 个模型，点击选择`;
}

function editParams() {
  const s = state.appSettings || { llmTemperature: 0.8, llmMaxTokens: 2048 };
  openDlg(
    '温度 / 最大输出',
    `<div class="dlg-field"><div class="dlg-label">温度（0～2，越大越发散）</div>` +
      `<input type="text" id="tempInput" value="${esc(s.llmTemperature)}" inputmode="decimal"></div>` +
      `<div class="dlg-field"><div class="dlg-label">最大输出 token 数（64～32768）</div>` +
      `<input type="text" id="maxTokensInput" value="${esc(s.llmMaxTokens)}" inputmode="numeric"></div>`,
    [
      { text: '取消', cls: 'cancel', fn: closeDlg },
      {
        text: '保存',
        cls: 'primary',
        fn: async () => {
          const tEl = $('tempInput');
          const mEl = $('maxTokensInput');
          const t = tEl ? tEl.value.trim() : '';
          const m = mEl ? mEl.value.trim() : '';
          if (await saveSettingValue('llm_temperature', t)) {
            if (await saveSettingValue('llm_max_tokens', m)) {
              closeDlg();
              toast('已保存');
            }
          }
        },
      },
    ]
  );
  focusInput('tempInput');
}

function editStyle() {
  const presets = ['冷硬 · 短句', '细腻 · 长句', '古雅 · 半文白', '轻快 · 短段', '平实 · 叙述'];
  const cur = state.appSettings ? state.appSettings.stylePreset : '';
  const chips = presets
    .map(
      (p) =>
        `<button type="button" class="dlg-chip${p === cur ? ' on' : ''}" data-p="${esc(p)}">${esc(p)}</button>`
    )
    .join('');
  openDlg('文风预设', `<div class="dlg-chips" id="styleChips">${chips}</div>`, [
    { text: '取消', cls: 'cancel', fn: closeDlg },
    {
      text: '保存',
      cls: 'primary',
      fn: async () => {
        const on = document.querySelector('#styleChips .dlg-chip.on');
        if (!on) {
          toast('请选择一个文风');
          return;
        }
        if (await saveSettingValue('style_preset', on.dataset.p)) {
          closeDlg();
          toast('已保存');
        }
      },
    },
  ]);
  document.querySelectorAll('#styleChips .dlg-chip').forEach((c) => {
    c.addEventListener('click', () => {
      document.querySelectorAll('#styleChips .dlg-chip').forEach((x) => x.classList.remove('on'));
      c.classList.add('on');
    });
  });
}

async function exportBook(format) {
  try {
    const path = await invoke('export_book', {
      projectId: state.overview.project.id,
      format,
    });
    toast('已导出：' + path);
  } catch (e) {
    toast('导出失败：' + friendlyErr(e));
  }
}

async function backupDb() {
  try {
    const path = await invoke('backup_db');
    toast('已备份：' + path);
  } catch (e) {
    toast('备份失败：' + friendlyErr(e));
  }
}

export function bindSettingsPage() {
  $('rowBaseUrl').addEventListener('click', editBaseUrl);
  $('rowApiKey').addEventListener('click', editApiKey);
  $('rowModel').addEventListener('click', editModel);
  $('rowParams').addEventListener('click', editParams);
  $('rowStyle').addEventListener('click', editStyle);
  $('rowAutoCtx').addEventListener('click', async () => {
    const next = !(state.appSettings && state.appSettings.autoContext);
    if (await saveSettingValue('auto_context', next ? '1' : '0')) {
      toast('上下文自动带入：' + (next ? '开' : '关'));
    }
  });
  $('rowAutoSum').addEventListener('click', async () => {
    const next = !(state.appSettings && state.appSettings.autoSummary);
    if (await saveSettingValue('auto_summary', next ? '1' : '0')) {
      toast('章节摘要自动生成：' + (next ? '开' : '关'));
    }
  });
  $('rowExportMd').addEventListener('click', () => exportBook('md'));
  $('rowExportTxt').addEventListener('click', () => exportBook('txt'));
  $('rowBackup').addEventListener('click', backupDb);
}
