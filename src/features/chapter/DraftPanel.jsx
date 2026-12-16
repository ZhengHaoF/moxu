import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../../store/appStore';
import { CloseIcon, PlusIcon } from '../../components/ui/Icons';
import { GlassButton } from '../../components/liquid-glass/glass-button.tsx';

export function DraftPanel() {
  const draft = useAppStore((s) => s.draft);
  const closeDraft = useAppStore((s) => s.closeDraft);
  const retryDraft = useAppStore((s) => s.retryDraft);
  const acceptDraft = useAppStore((s) => s.acceptDraft);

  const [ctxOpen, setCtxOpen] = useState(false);
  const bodyRef = useRef(null);

  useEffect(() => {
    setCtxOpen(false);
  }, [draft.requestId]);

  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [draft.full, draft.status]);

  const hasContent = !!draft.full.trim();
  const canAccept = draft.done && hasContent && !draft.busy;

  let bodyContent;
  if (draft.error) {
    bodyContent = (
      <span style={{ color: 'var(--cinnabar)', fontFamily: 'inherit', fontSize: 13, whiteSpace: 'pre-wrap' }}>
        {draft.error}
      </span>
    );
  } else if (draft.status === '没有内容') {
    bodyContent = '模型没有返回内容，可以点「重试」。';
  } else {
    bodyContent = (
      <>
        {draft.full}
        {draft.busy && <span className="cursor" />}
      </>
    );
  }

  return (
    <div className={'draft' + (draft.open ? ' show' : '')}>
      <div className="draft-head">
        {draft.busy && <span className="dot" />}
        <span className="title">草稿 · {draft.action || ''}</span>
        <span className="status">{draft.status}</span>
        <button className="icon-btn" style={{ marginLeft: 4 }} title="关闭" onClick={closeDraft}>
          <CloseIcon />
        </button>
      </div>
      <div
        className={'ctx-toggle' + (ctxOpen ? ' open' : '')}
        onClick={() => setCtxOpen((o) => !o)}
      >
        <PlusIcon />
        <span>
          已带入 <b>{draft.ctxItems.length}</b> 项上下文
        </span>
        <span className="chev">⌄</span>
      </div>
      <div className={'ctx-list' + (ctxOpen ? ' open' : '')}>
        {draft.ctxItems.length ? (
          draft.ctxItems.map((it, i) => (
            <div className="ctx-card" key={i}>
              <span className={'tag ' + it.tagClass}>{it.tag}</span>
              <span className="c-body">{it.text}</span>
            </div>
          ))
        ) : (
          <div className="ctx-card">
            <span className="c-body">本次没有带入任何上下文</span>
          </div>
        )}
      </div>
      <div ref={bodyRef} className={'draft-body' + (draft.done ? ' done' : '')}>
        {bodyContent}
      </div>
      <div className="draft-foot">
        <GlassButton size="md" className="draft-glass" onClick={retryDraft}>
          重试
        </GlassButton>
        <GlassButton size="md" className="draft-glass" onClick={closeDraft}>
          丢弃
        </GlassButton>
        <GlassButton
          size="md"
          className="draft-glass"
          disabled={!canAccept}
          onClick={acceptDraft}
        >
          {draft.action === '问一句' ? '记录' : '接受并入正文'}
        </GlassButton>
      </div>
    </div>
  );
}
