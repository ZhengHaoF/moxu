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

export function OutlineEditorDialog({ chapterId }) {
  const meta = useAppStore((s) =>
    (s.overview?.chapters || []).find((c) => c.id === chapterId)
  );
  const [title, setTitle] = useState(meta?.title || '');
  const [outline, setOutline] = useState(meta?.outline || '');
  const [status, setStatus] = useState(meta?.status || 'todo');
  const [busy, setBusy] = useState(false);
  const ref = useAutoFocus();
  const loadOverview = useAppStore((s) => s.loadOverview);

  if (!meta) {
    return (
      <>
        <div className="dlg-field">
          <div className="outline-missing">章节不存在，可能已被删除。</div>
        </div>
        <div className="dlg-actions">
          <button className="cancel" onClick={closeDialog}>关闭</button>
        </div>
      </>
    );
  }

  const hasContent = (meta.wordCount || 0) > 0;
  const outlineChars = Array.from(outline.trim()).length;

  const persist = async (requireOutline) => {
    const t = title.trim();
    if (!t) {
      toast('请填写章节标题');
      return false;
    }
    if (requireOutline && !outline.trim()) {
      toast('请先填写本章纲，再让 AI 按纲写作');
      return false;
    }
    if (outlineChars > 4000) {
      toast('章纲最多 4000 字');
      return false;
    }
    setBusy(true);
    try {
      await api.updateChapterMeta(meta.id, t, outline, status);
      await loadOverview();
      const cur = useAppStore.getState().chapter;
      if (cur && cur.id === meta.id) {
        useAppStore.setState({
          chapter: { ...cur, title: t, outline: outline.trim(), status },
        });
      }
      return true;
    } catch (e) {
      toast(friendlyErr(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (await persist(false)) {
      closeDialog();
      toast('章纲已保存');
    }
  };

  const writeByOutline = async () => {
    if (!(await persist(true))) return;
    closeDialog();
    const st = useAppStore.getState();
    st.switchTab('page-chapter');
    await st.openChapter(meta.id);
    st.startDraft(
      '续写',
      null,
      hasContent
        ? '请继续按照【本章细纲】推进后续情节，紧接现有正文续写，不要重复已写内容。'
        : '请严格按照【本章细纲】写出本章正文，完整展开所有情节节拍，只输出正文，不要复述细纲。'
    );
  };

  const extractOutline = async () => {
    if (!hasContent) {
      toast('本章还没有正文，无法提炼章纲');
      return;
    }
    if (!(await persist(false))) return;
    closeDialog();
    useAppStore.getState().startOutlineAi(meta.id);
  };

  const goWrite = async () => {
    closeDialog();
    const st = useAppStore.getState();
    st.switchTab('page-chapter');
    await st.openChapter(meta.id);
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
          placeholder="如：雪夜渡口"
          maxLength={60}
        />
      </div>
      <div className="dlg-field">
        <div className="dlg-label">章节状态</div>
        <div className="dlg-chips">
          {[
            { value: 'todo', label: '未写' },
            { value: 'draft', label: '草稿' },
            { value: 'done', label: '完稿' },
          ].map((s) => (
            <button
              key={s.value}
              type="button"
              className={'dlg-chip' + (status === s.value ? ' on' : '')}
              onClick={() => setStatus(s.value)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div className="dlg-field">
        <div className="dlg-label">
          本章章纲 <span className="dlg-sub">每行一个情节节拍；AI 会按它写正文</span>
        </div>
        <textarea
          className="outline-edit"
          value={outline}
          onChange={(e) => setOutline(e.target.value)}
          placeholder={'如：\n- 谢无咎回到渡口，发现灯还亮着\n- 猫与半块冷饼，交代三年流亡\n- 远处有人认出残铁剑'}
          maxLength={4000}
          rows={7}
          spellCheck={false}
        />
        <div className="outline-edit-foot">
          <span>{outlineChars} / 4000</span>
          <button
            type="button"
            className="oa-link"
            disabled={busy || !hasContent}
            title={hasContent ? '根据本章正文提炼章纲' : '本章还没有正文'}
            onClick={extractOutline}
          >
            {hasContent ? '从正文提炼章纲' : '正文为空，无法提炼'}
          </button>
        </div>
      </div>
      <div className="outline-actions">
        <button type="button" className="outline-ai-btn" disabled={busy} onClick={writeByOutline}>
          {hasContent ? '按纲续写' : '按纲写正文'}
        </button>
        <button type="button" className="outline-go-btn" disabled={busy} onClick={goWrite}>
          去写这一章
        </button>
      </div>
      <div className="dlg-actions">
        <button className="cancel" onClick={closeDialog} disabled={busy}>取消</button>
        <button className="primary" onClick={save} disabled={busy}>
          {busy ? '保存中…' : '保存'}
        </button>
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
