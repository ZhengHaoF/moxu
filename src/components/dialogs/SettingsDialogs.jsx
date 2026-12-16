import { useState } from 'react';
import { api } from '../../api';
import { useAppStore } from '../../store/appStore';
import { closeDialog, toast } from '../../store/uiStore';
import { friendlyErr } from '../../utils';
import { useAutoFocus } from '../../hooks/useAutoFocus';
import { RangeSlider } from '../liquid-glass/controls/RangeSlider.tsx';

const THINKING_OPTIONS = [
  { value: '', label: '跟随模型' },
  { value: 'off', label: '关闭' },
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' },
];

export function ModelConfigDialog() {
  const appSettings = useAppStore((s) => s.appSettings) || {};
  const setAppSetting = useAppStore((s) => s.setAppSetting);

  const [baseUrl, setBaseUrl] = useState(appSettings.llmBaseUrl || '');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(appSettings.llmModel || '');
  const [temp, setTemp] = useState(Number(appSettings.llmTemperature ?? 0.8));
  const [maxTokens, setMaxTokens] = useState(Number(appSettings.llmMaxTokens ?? 2048));
  const [thinking, setThinking] = useState(appSettings.llmThinking || '');
  const [models, setModels] = useState([]);
  const [listShown, setListShown] = useState(false);
  const [filter, setFilter] = useState('');
  const [fetching, setFetching] = useState(false);
  const [testing, setTesting] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const baseRef = useAutoFocus();

  const q = filter.trim().toLowerCase();
  const shown = models.filter((m) => !q || m.toLowerCase().includes(q));
  const hintText = fetchError
    ? fetchError
    : !listShown
      ? '从接口 /models 拉取'
      : q
        ? shown.length
          ? `匹配 ${shown.length} / 共 ${models.length} 个模型，点击选择`
          : '没有匹配的模型'
        : `共 ${models.length} 个模型，点击选择`;

  const fetchModels = async () => {
    const bu = baseUrl.trim();
    const ak = apiKey.trim();
    if (!bu) {
      toast('请先填写接口地址');
      return;
    }
    setFetching(true);
    setFetchError('');
    try {
      const cur = useAppStore.getState().appSettings || {};
      if (bu !== (cur.llmBaseUrl || '')) await setAppSetting('llm_base_url', bu);
      if (ak) {
        await setAppSetting('llm_api_key', ak);
        setApiKey('');
      }
      const list = await api.listModels();
      setModels(list);
      setListShown(true);
    } catch (e) {
      setFetchError(friendlyErr(e));
      toast(friendlyErr(e));
    } finally {
      setFetching(false);
    }
  };

  const runTest = async () => {
    const bu = baseUrl.trim();
    const md = model.trim();
    if (!bu) {
      toast('请先填写接口地址');
      return;
    }
    if (!md) {
      toast('请先填写或选择默认模型');
      return;
    }
    setTesting(true);
    try {
      const latency = await api.testModel(bu, apiKey.trim(), md, thinking);
      toast(`测试通过：${md} 可访问${latency ? '（' + latency + '）' : ''}`);
    } catch (e) {
      toast('测试失败：' + friendlyErr(e));
    } finally {
      setTesting(false);
    }
  };

  const submit = async () => {
    const bu = baseUrl.trim();
    const ak = apiKey.trim();
    const md = model.trim();
    const tn = Number(temp);
    const mn = Math.round(Number(maxTokens));

    if (!bu) {
      toast('请填写接口地址');
      return;
    }
    if (!md) {
      toast('请输入模型名称');
      return;
    }
    if (!Number.isFinite(tn) || tn < 0 || tn > 2) {
      toast('温度需为 0～2 的数字');
      return;
    }
    if (!Number.isFinite(mn) || mn < 64 || mn > 32768) {
      toast('最大输出需为 64～32768 的整数');
      return;
    }

    const cur = useAppStore.getState().appSettings || {};
    try {
      if (bu !== (cur.llmBaseUrl || '')) await setAppSetting('llm_base_url', bu);
      if (ak) await setAppSetting('llm_api_key', ak);
      if (md !== (cur.llmModel || '')) await setAppSetting('llm_model', md);
      if (String(tn) !== String(cur.llmTemperature)) await setAppSetting('llm_temperature', String(tn));
      if (String(mn) !== String(cur.llmMaxTokens)) await setAppSetting('llm_max_tokens', String(mn));
      if ((thinking || '') !== (cur.llmThinking || '')) await setAppSetting('llm_thinking', thinking);
    } catch (e) {
      toast(friendlyErr(e));
      return;
    }

    closeDialog();
    if (ak) {
      toast('已保存，正在验证 Key…');
      try {
        await api.listModels();
        toast('已保存，Key 验证通过');
      } catch (e) {
        toast('已保存，但 Key 校验失败：' + friendlyErr(e));
      }
    } else {
      toast('已保存');
    }
  };

  const keyHint = appSettings.apiKeySet ? `已配置 ${appSettings.apiKeyMasked}` : '尚未配置';

  return (
    <>
      <div className="dlg-field">
        <div className="dlg-label">
          接口地址 <span className="dlg-sub">兼容 OpenAI 协议</span>
        </div>
        <input
          ref={baseRef}
          type="text"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          placeholder="如：https://api.deepseek.com/v1"
          maxLength={200}
          autoComplete="off"
        />
      </div>
      <div className="dlg-field">
        <div className="dlg-label">
          API Key <span className="dlg-sub">{keyHint}</span>
        </div>
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder={appSettings.apiKeySet ? '留空则保持当前 Key 不变' : '输入 API Key'}
          maxLength={200}
          autoComplete="off"
        />
      </div>
      <div className="dlg-field">
        <div className="dlg-label">默认模型</div>
        <div className="model-input-wrap">
          <input
            type="text"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="如：deepseek-chat"
            maxLength={120}
            autoComplete="off"
          />
          <button
            type="button"
            className="model-test-btn"
            disabled={testing || fetching}
            onClick={runTest}
          >
            {testing ? '测试中…' : '测试'}
          </button>
        </div>
        <div className="model-pick-row">
          <button type="button" className="dlg-chip model-fetch" disabled={fetching} onClick={fetchModels}>
            {fetching ? '获取中…' : '获取所有模型'}
          </button>
          <span className="model-fetch-hint">{hintText}</span>
        </div>
        <div className="model-filter-row">
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="筛选模型（输入关键词）"
            maxLength={60}
            autoComplete="off"
          />
        </div>
        <div className={'model-list' + (listShown ? ' show' : '')}>
          {shown.length ? (
            shown.map((m) => (
              <button
                type="button"
                key={m}
                className={'model-item' + (m === model.trim() ? ' on' : '')}
                onClick={() => setModel(m)}
              >
                {m}
              </button>
            ))
          ) : (
            <div className="model-empty">没有匹配「{filter.trim()}」的模型</div>
          )}
        </div>
      </div>
      <div className="dlg-field slider-field">
        <RangeSlider
          label="温度 · 0～2，越大越发散"
          value={temp}
          onChange={setTemp}
          min={0}
          max={2}
          step={0.1}
          color="#b4432e"
          size="md"
        />
      </div>
      <div className="dlg-field slider-field">
        <RangeSlider
          label="最大输出 token · 64～32768"
          value={maxTokens}
          onChange={setMaxTokens}
          min={64}
          max={32768}
          step={64}
          color="#b4432e"
          size="md"
        />
      </div>
      <div className="dlg-field">
        <div className="dlg-label">
          思考 <span className="dlg-sub">推理模型：关闭可减少等待；接口不支持时自动按默认发送</span>
        </div>
        <div className="dlg-chips">
          {THINKING_OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              className={'dlg-chip' + (thinking === o.value ? ' on' : '')}
              onClick={() => setThinking(o.value)}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
      <div className="dlg-hint">
        密钥只保存在本机数据库里，不会在界面回显完整内容。请求发往「接口地址/chat/completions」。
      </div>
      <div className="dlg-actions">
        <button className="cancel" onClick={closeDialog}>取消</button>
        <button className="primary" onClick={submit}>保存</button>
      </div>
    </>
  );
}
