import { useEffect, useRef } from 'react';
import { useAppStore } from '../../store/appStore';
import { countWords, toCn } from '../../utils';
import { MenuIcon } from '../../components/ui/Icons';

function ProseView() {
  const paras = useAppStore((s) => s.paras) || [];
  const selectedIdx = useAppStore((s) => s.selectedIdx);
  const editing = useAppStore((s) => s.editing);
  const selectPara = useAppStore((s) => s.selectPara);
  const toggleEdit = useAppStore((s) => s.toggleEdit);
  const justAddedIdx = useAppStore((s) => s.justAddedIdx);
  const justAddedTick = useAppStore((s) => s.justAddedTick);
  const clearJustAdded = useAppStore((s) => s.clearJustAdded);

  useEffect(() => {
    if (justAddedIdx == null) return;
    const t = setTimeout(() => clearJustAdded(), 1600);
    return () => clearTimeout(t);
  }, [justAddedIdx, justAddedTick, clearJustAdded]);

  if (!paras.length) {
    return (
      <div className="prose" id="prose" title="双击可手动输入" onDoubleClick={() => toggleEdit()}>
        <div className="empty">这一章还没有正文</div>
      </div>
    );
  }

  return (
    <div
      className="prose"
      id="prose"
      title="双击正文进入编辑"
      onDoubleClick={() => toggleEdit()}
    >
      {paras.map((t, i) => (
        <div
          key={i + '-' + (justAddedIdx === i ? justAddedTick : 0)}
          className={
            'para' +
            (i === selectedIdx && !editing ? ' selected' : '') +
            (i === justAddedIdx ? ' just-added' : '')
          }
          onClick={() => {
            if (!editing) selectPara(i);
          }}
        >
          {t}
        </div>
      ))}
    </div>
  );
}

function EditorView() {
  const chapter = useAppStore((s) => s.chapter);
  const onEditorInput = useAppStore((s) => s.onEditorInput);
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.max(el.scrollHeight, 420) + 'px';
  }, [chapter?.content]);

  return (
    <textarea
      ref={ref}
      className="editor"
      style={{ display: 'block' }}
      spellCheck={false}
      placeholder="在这里写正文…每段之间空一行"
      value={chapter?.content || ''}
      onChange={(e) => onEditorInput(e.target.value)}
    />
  );
}

export function ChapterPage() {
  const overview = useAppStore((s) => s.overview);
  const chapter = useAppStore((s) => s.chapter);
  const editing = useAppStore((s) => s.editing);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const toggleEdit = useAppStore((s) => s.toggleEdit);

  useEffect(() => {
    const el = document.getElementById('page-chapter');
    if (el) el.scrollTop = 0;
  }, [chapter?.id]);

  const bookTitle = overview?.project?.title || '—';
  const chapterTitle = chapter ? `第${toCn(chapter.idx)}章 ${chapter.title}` : '—';
  const wordCount = chapter
    ? (chapter.wordCount ?? countWords(chapter.content)).toLocaleString() + ' 字'
    : '— 字';

  return (
    <>
      <div className="editor-top">
        <button className="icon-btn" title="目录" onClick={openDrawer}>
          <MenuIcon />
        </button>
        <div className="titles">
          <div className="book">{bookTitle}</div>
          <div className="chapter-name">{chapterTitle}</div>
        </div>
        <div className="word-count">{wordCount}</div>
        {editing && (
          <button className="edit-done" title="完成编辑" onClick={() => toggleEdit()}>
            完成
          </button>
        )}
      </div>
      {chapter ? (
        editing ? (
          <EditorView />
        ) : (
          <ProseView />
        )
      ) : (
        <div className="prose">
          <div className="empty">还没有章节，打开目录新建一章</div>
        </div>
      )}
    </>
  );
}
