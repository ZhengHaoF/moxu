import { useEffect, useRef } from 'react';
import { useAppStore } from '../../store/appStore';
import { CloseIcon } from '../../components/ui/Icons';

export function OutlineAiPanel() {
  const ai = useAppStore((s) => s.outlineAi);
  const closeOutlineAi = useAppStore((s) => s.closeOutlineAi);
  const retryOutlineAi = useAppStore((s) => s.retryOutlineAi);
  const applyOutlineAi = useAppStore((s) => s.applyOutlineAi);
  const bodyRef = useRef(null);

  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [ai.full, ai.status]);

  const hasContent = !!ai.full.trim();
  const canApply = ai.done && hasContent && !ai.busy;

  let body;
  if (ai.error) {
    body = (
      <span
        style={{
          color: 'var(--cinnabar)',
          fontFamily: 'inherit',
          fontSize: 13,
          whiteSpace: 'pre-wrap',
        }}
      >
        {ai.error}
      </span>
    );
  } else if (ai.status === '没有内容') {
    body = '模型没有返回内容，可以点「重试」。';
  } else {
    body = (
      <>
        {ai.full}
        {ai.busy && <span className="cursor" />}
      </>
    );
  }

  return (
    <div className={'outline-ai' + (ai.open ? ' show' : '')}>
      <div className="draft-head">
        {ai.busy && <span className="dot" />}
        <span className="title">AI 生成章节梗概{ai.chapterTitle ? ` · ${ai.chapterTitle}` : ''}</span>
        <span className="status">{ai.status}</span>
        <button className="icon-btn" style={{ marginLeft: 4 }} title="关闭" onClick={closeOutlineAi}>
          <CloseIcon />
        </button>
      </div>
      <div ref={bodyRef} className={'draft-body' + (ai.done ? ' done' : '')}>
        {body}
      </div>
      <div className="outline-ai-tip">
        只写入本章梗概，不会改动正文。请检查后再应用。
      </div>
      <div className="draft-foot outline-ai-foot">
        <button className="oa-btn" disabled={ai.busy} onClick={retryOutlineAi}>
          重试
        </button>
        <button className="oa-btn" onClick={closeOutlineAi}>
          放弃
        </button>
        <button
          className="oa-btn"
          disabled={!canApply}
          onClick={() => applyOutlineAi('append')}
        >
          追加
        </button>
        <button
          className="oa-btn primary"
          disabled={!canApply}
          onClick={() => applyOutlineAi('replace')}
        >
          替换梗概
        </button>
      </div>
    </div>
  );
}
