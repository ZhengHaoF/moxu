import { useAppStore } from '../../store/appStore';
import { openDialog } from '../../store/uiStore';
import { toCn } from '../../utils';

const STATUS_LABEL = { done: '完稿', draft: '草稿', todo: '未写' };

export function OutlinePage() {
  const overview = useAppStore((s) => s.overview);
  const chapters = overview?.chapters || [];
  const totalWords = overview?.totalWords || 0;
  const projectTitle = overview?.project?.title || '—';

  return (
    <>
      <div className="set-top">
        <span></span>
        <div className="titles">
          <div className="book">大纲</div>
          <div className="chapter-name">各章梗概</div>
        </div>
        <span></span>
      </div>
      <div className="outline-summary">
        <span className="book-name">{projectTitle}</span>
        <span>
          {chapters.length} 章 · {totalWords.toLocaleString()} 字
        </span>
      </div>
      {!chapters.length ? (
        <div className="cards">
          <div className="empty">
            <b>还没有章节</b>
            先到「章节」或目录新建章节，再回来填写章节梗概。
          </div>
        </div>
      ) : (
        <div className="outline-list">
          {chapters.map((c) => (
            <div
              key={c.id}
              className="ol-card"
              onClick={() =>
                openDialog(
                  'chapter-outline',
                  { chapterId: c.id },
                  `第${toCn(c.idx)}章 · 梗概`
                )
              }
            >
              <div className="ol-head">
                <span className="no">{String(c.idx).padStart(2, '0')}</span>
                <span className="nm">{c.title}</span>
                <span className={'ol-st is-' + c.status}>{STATUS_LABEL[c.status] || c.status}</span>
              </div>
              <div className={'ol-body' + (c.outline?.trim() ? '' : ' empty')}>
                {c.outline?.trim() || '还没有梗概，点击填写，或从正文生成'}
              </div>
              <div className="ol-foot">
                <span>{(c.wordCount || 0).toLocaleString()} 字</span>
                <span>{c.outline?.trim() ? '点击编辑 / AI 双向' : '待补梗概'}</span>
              </div>
            </div>
          ))}
          <div className="outline-hint">
            点击章节编辑梗概。空章节写好梗概后可「按梗概写正文」；已有正文可「从正文生成梗概」。
          </div>
        </div>
      )}
    </>
  );
}
