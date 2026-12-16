import { useState } from 'react';
import { api } from '../../api';
import { useAppStore } from '../../store/appStore';
import { closeDialog, toast } from '../../store/uiStore';
import { friendlyErr } from '../../utils';
import { useAutoFocus } from '../../hooks/useAutoFocus';

export function NewChapterDialog() {
  const [title, setTitle] = useState('');
  const ref = useAutoFocus();
  const overview = useAppStore((s) => s.overview);
  const loadOverview = useAppStore((s) => s.loadOverview);
  const openChapter = useAppStore((s) => s.openChapter);
  const closeDrawer = useAppStore((s) => s.closeDrawer);

  const submit = async () => {
    const t = title.trim();
    if (!t) {
      toast('请填写章节标题');
      return;
    }
    try {
      const ch = await api.createChapter(overview.project.id, t);
      closeDialog();
      closeDrawer();
      await loadOverview();
      await openChapter(ch.id);
      toast('已新建章节：' + ch.title);
    } catch (e) {
      toast(friendlyErr(e));
    }
  };

  return (
    <>
      <div className="dlg-field">
        <div className="dlg-label">章节标题</div>
        <input
          ref={ref}
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="如：雪盲"
          maxLength={20}
        />
      </div>
      <div className="dlg-actions">
        <button className="cancel" onClick={closeDialog}>取消</button>
        <button className="primary" onClick={submit}>创建</button>
      </div>
    </>
  );
}

export function AskDialog({ paraIndex }) {
  const [question, setQuestion] = useState('');
  const ref = useAutoFocus();
  const startDraft = useAppStore((s) => s.startDraft);

  const submit = () => {
    const q = question.trim();
    if (!q) {
      toast('请输入问题');
      return;
    }
    closeDialog();
    startDraft('问一句', paraIndex != null && paraIndex >= 0 ? paraIndex : null, q);
  };

  return (
    <>
      <div className="dlg-field">
        <div className="dlg-label">想问 AI 什么？</div>
        <textarea
          ref={ref}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="如：对岸的灯是谁提的？"
        />
      </div>
      <div className="dlg-actions">
        <button className="cancel" onClick={closeDialog}>取消</button>
        <button className="primary" onClick={submit}>提问</button>
      </div>
    </>
  );
}
