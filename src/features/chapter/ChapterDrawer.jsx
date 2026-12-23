import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../../store/appStore';
import { openDialog } from '../../store/uiStore';
import { BackIcon, PlusIcon } from '../../components/ui/Icons';
import { GlassButton } from '../../components/liquid-glass/glass-button.tsx';
import { COVERS } from '../../utils';

const STATUS_LABEL = { done: '完稿', draft: '草稿', todo: '未写' };
const DELETE_W = 76;

export function ChapterDrawer() {
  const drawerOpen = useAppStore((s) => s.drawerOpen);
  const overview = useAppStore((s) => s.overview);
  const chapter = useAppStore((s) => s.chapter);
  const closeDrawer = useAppStore((s) => s.closeDrawer);
  const openChapter = useAppStore((s) => s.openChapter);
  const deleteChapter = useAppStore((s) => s.deleteChapter);

  const [openId, setOpenId] = useState(null);
  const [drag, setDrag] = useState(null); // { id, x } while dragging horizontally
  const dragRef = useRef(null);
  const suppressClickUntil = useRef(0);
  const deletingRef = useRef(false);

  const project = overview?.project;
  const chapters = overview?.chapters || [];
  const totalWords = overview?.totalWords || 0;
  const cover = COVERS[(project?.id || 0) % COVERS.length] || COVERS[0];
  const coverChar = (project?.title || '墨').trim().charAt(0) || '墨';

  useEffect(() => {
    if (!drawerOpen) {
      setOpenId(null);
      setDrag(null);
      dragRef.current = null;
    }
  }, [drawerOpen]);

  useEffect(() => {
    if (openId != null && !chapters.some((c) => c.id === openId)) setOpenId(null);
  }, [chapters, openId]);

  const offsetOf = (id) => {
    if (drag && drag.id === id) return drag.x;
    return openId === id ? -DELETE_W : 0;
  };

  const startSwipe = (e, c) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const startOffset = openId === c.id ? -DELETE_W : 0;
    dragRef.current = {
      id: c.id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startOffset,
      currentX: startOffset,
      axis: null,
      moved: false,
    };
  };

  const moveSwipe = (e) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.axis) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      d.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (d.axis === 'x') {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch (_) {
          /* ignore */
        }
      }
    }
    if (d.axis !== 'x') return;
    d.moved = true;
    const x = Math.max(-DELETE_W, Math.min(0, d.startOffset + dx));
    d.currentX = x;
    setDrag({ id: d.id, x });
    e.preventDefault();
  };

  const endSwipe = (e) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (d.axis === 'x') {
      if (d.moved) suppressClickUntil.current = Date.now() + 350;
      if (openId != null && openId !== d.id) setOpenId(null);
      setOpenId(d.currentX < -DELETE_W * 0.42 ? d.id : null);
    }
    setDrag(null);
  };

  const removeChapter = async (c) => {
    if (deletingRef.current) return;
    deletingRef.current = true;
    setOpenId(null);
    try {
      await deleteChapter(c.id);
    } finally {
      deletingRef.current = false;
    }
  };

  return (
    <>
      <div className={'drawer-mask' + (drawerOpen ? ' show' : '')} onClick={closeDrawer} />
      <div className={'drawer' + (drawerOpen ? ' show' : '')}>
        <div className="drawer-head">
        <div className="drawer-nav">
          <GlassButton
            size="sm"
            className="drawer-back"
            backdrop=".drawer"
            tint={0.5}
            icon={<BackIcon />}
            iconPosition="start"
            title="返回"
            onClick={closeDrawer}
          >
            返回
          </GlassButton>
        </div>
        <div className="drawer-book">
          <div className="bk-cover" style={{ background: cover }}>
            <span>{coverChar}</span>
          </div>
          <div className="bk-info">
            <div className="bk-name">{project?.title || '—'}</div>
            <div className="bk-meta">
              {project?.status ? <span className="bk-tag">{project.status}</span> : null}
              <span>作者：{project?.author || '未署名'}</span>
            </div>
            <div className="bk-stats">
              <span>
                <b>{chapters.length}</b> 章
              </span>
              <span className="dot" />
              <span>
                <b>{totalWords.toLocaleString()}</b> 字
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="drawer-sheet">
        <div className="drawer-title">
          <span>章节目录</span>
          <span className="count">共 {chapters.length} 章</span>
        </div>
        <div className="drawer-list">
          {!chapters.length && (
            <div className="chap-empty">还没有章节，点下方按钮新建第一章</div>
          )}
          {!!chapters.length && (
            <div className="chap-panel">
              {chapters.map((c) => (
                <div
                  key={c.id}
                  className={
                    'chap-swipe' +
                    (openId === c.id || (drag && drag.id === c.id) ? ' swiped' : '')
                  }
                >
                  <button
                    className="chap-del"
                    tabIndex={openId === c.id ? 0 : -1}
                    aria-label={'删除章节：' + c.title}
                    onClick={() => removeChapter(c)}
                  >
                    删除
                  </button>
                  <div
                    className={
                      'chap-item' +
                      (chapter && chapter.id === c.id ? ' cur' : '') +
                      (drag && drag.id === c.id ? ' dragging' : '')
                    }
                    style={{ transform: `translateX(${offsetOf(c.id)}px)` }}
                    onPointerDown={(e) => startSwipe(e, c)}
                    onPointerMove={moveSwipe}
                    onPointerUp={endSwipe}
                    onPointerCancel={endSwipe}
                    onClick={() => {
                      if (Date.now() < suppressClickUntil.current) return;
                      if (openId != null) {
                        setOpenId(null);
                        return;
                      }
                      closeDrawer();
                      openChapter(c.id);
                    }}
                  >
                    <span className="no">{String(c.idx).padStart(2, '0')}</span>
                    <span className="chap-main">
                      <span className="nm">{c.title}</span>
                      <span className="wc">{(c.wordCount || 0).toLocaleString()} 字</span>
                    </span>
                    <span className={'st is-' + c.status}>
                      {STATUS_LABEL[c.status] || c.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="drawer-foot">
          <GlassButton
            size="lg"
            className="w-full"
            icon={<PlusIcon size={18} />}
            iconPosition="start"
            onClick={() => openDialog('chapter-new', {}, '新建章节')}
          >
            新建章节
          </GlassButton>
        </div>
      </div>
      </div>
    </>
  );
}
