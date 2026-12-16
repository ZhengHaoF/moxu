import { useAppStore } from '../../store/appStore';
import { openDialog, toast } from '../../store/uiStore';
import { friendlyErr } from '../../utils';
import { SettingGroup, SettingRow } from '../../components/ui/SettingRow';

export function SettingsPanel() {
  const s = useAppStore((st) => st.appSettings);
  const setAppSetting = useAppStore((st) => st.setAppSetting);
  const exportBook = useAppStore((st) => st.exportBook);
  const backupDb = useAppStore((st) => st.backupDb);

  if (!s) return null;

  const ready = !!(s.apiKeySet && s.llmModel && s.llmBaseUrl);

  const toggleSetting = async (field, key, label) => {
    const next = !s[field];
    try {
      await setAppSetting(key, next ? '1' : '0');
      toast(`${label}：${next ? '开' : '关'}`);
    } catch (e) {
      toast(friendlyErr(e));
    }
  };

  const openModelConfig = () => openDialog('model-config', {}, '模型配置');

  return (
    <>
      <div className="badge-model" role="button" title="配置模型" onClick={openModelConfig}>
        <div className="logo">✦</div>
        <div className="badge-info">
          <div className="t1">{s.llmModel || '未配置模型'}</div>
          <div className="t2">兼容 OpenAI 协议 · 流式</div>
        </div>
        <span className={'live' + (ready ? '' : ' off')}>{ready ? '● 已配置' : '未配置'}</span>
        <span className="badge-chev">›</span>
      </div>

      <SettingGroup title="写作">
        <SettingRow
          label="上下文自动带入"
          value={s.autoContext ? '开' : '关'}
          ok={s.autoContext}
          onClick={() => toggleSetting('autoContext', 'auto_context', '上下文自动带入')}
        />
        <SettingRow
          label="章节摘要自动生成"
          value={s.autoSummary ? '开' : '关'}
          ok={s.autoSummary}
          onClick={() => toggleSetting('autoSummary', 'auto_summary', '章节摘要自动生成')}
        />
      </SettingGroup>

      <SettingGroup title="导出与备份">
        <SettingRow label="导出 Markdown" onClick={() => exportBook('md')} />
        <SettingRow label="导出 TXT" onClick={() => exportBook('txt')} />
        <SettingRow label="备份到文件" onClick={backupDb} />
      </SettingGroup>
    </>
  );
}
