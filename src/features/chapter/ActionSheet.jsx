import { useAppStore } from '../../store/appStore';
import { openDialog } from '../../store/uiStore';
import { countWords } from '../../utils';

const ACTIONS = [
  {
    act: '续写',
    ic: 'ic-cinnabar',
    d: '从这一段之后接着写，自动带入上下文',
    svg: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    ),
  },
  {
    act: '扩写',
    ic: 'ic-indigo',
    d: '展开细节、环境与心理，保持原有情节',
    svg: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 4v16M4 12h16" />
      </svg>
    ),
  },
  {
    act: '润色',
    ic: 'ic-gold',
    d: '只改表达，不改意思；对照文风预设',
    svg: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 6 9 17l-5-5" />
      </svg>
    ),
  },
  {
    act: '改写',
    ic: 'ic-ink',
    d: '换视角 / 换语气 / 压缩或拉长',
    svg: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 20h16M6 16l10-10 3 3-10 10z" />
      </svg>
    ),
  },
  {
    act: '问一句',
    ic: 'ic-ink',
    d: '向 AI 讨教设定与剧情，不写入正文',
    svg: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 .9-1 1.7" />
        <circle cx="12" cy="16.8" r=".4" fill="currentColor" />
      </svg>
    ),
  },
];

export function ActionSheet() {
  const sheetOpen = useAppStore((s) => s.sheetOpen);
  const selectedIdx = useAppStore((s) => s.selectedIdx);
  const paras = useAppStore((s) => s.paras) || [];
  const closeSheet = useAppStore((s) => s.closeSheet);
  const startDraft = useAppStore((s) => s.startDraft);

  const idx = selectedIdx;
  const chars = idx >= 0 ? countWords(paras[idx] || '') : 0;

  const run = (act) => {
    const paraIndex = idx >= 0 ? idx : null;
    if (act === '问一句') {
      openDialog('ask', { paraIndex }, '问一句');
      return;
    }
    startDraft(act, paraIndex, '');
  };

  return (
    <>
      <div className={'sheet-mask' + (sheetOpen ? ' show' : '')} onClick={closeSheet} />
      <div className={'sheet' + (sheetOpen ? ' show' : '')}>
        <div className="grab"></div>
        <div className="sel-info">
          <span>选中段落</span>
          <span>
            <b>{chars}</b> 字
          </span>
        </div>
        {ACTIONS.map((a) => (
          <button key={a.act} className="act" onClick={() => run(a.act)}>
            <span className={'ic ' + a.ic}>{a.svg}</span>
            <span className="txt">
              <span className="n">{a.act}</span>
              <span className="d">{a.d}</span>
            </span>
            <span className="arrow">›</span>
          </button>
        ))}
      </div>
    </>
  );
}
