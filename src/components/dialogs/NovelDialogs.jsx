import { useState } from 'react';
import { api } from '../../api';
import { useAppStore } from '../../store/appStore';
import { closeDialog, openDialog, toast } from '../../store/uiStore';
import { friendlyErr } from '../../utils';
import { useAutoFocus } from '../../hooks/useAutoFocus';

export function NovelFormDialog({ project }) {
  const editing = !!project;
  const [title, setTitle] = useState(project?.title || '');
  const [author, setAuthor] = useState(project?.author || '');
  const titleRef = useAutoFocus();
  const enterProject = useAppStore((s) => s.enterProject);
  const loadProjects = useAppStore((s) => s.loadProjects);

  const submit = async () => {
    const t = title.trim();
    const a = author.trim();
    if (!t) {
      toast('请填写书名');
      return;
    }
    try {
      if (editing) {
        await api.updateProject(project.id, t, a);
        closeDialog();
        await loadProjects();
        toast('已保存');
      } else {
        const p = await api.createProject(t, a);
        closeDialog();
        await enterProject(p.id);
        toast('已创建：' + p.title);
      }
    } catch (e) {
      toast(friendlyErr(e));
    }
  };

  return (
    <>
      <div className="dlg-field">
        <div className="dlg-label">书名</div>
        <input
          ref={titleRef}
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="如：雪满弓刀"
          maxLength={30}
        />
      </div>
      <div className="dlg-field">
        <div className="dlg-label">作者（可不填）</div>
        <input
          type="text"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          placeholder="如：未署名"
          maxLength={20}
        />
      </div>
      <div className="dlg-actions">
        <button className="cancel" onClick={closeDialog}>取消</button>
        <button className="primary" onClick={submit}>{editing ? '保存' : '创建'}</button>
      </div>
    </>
  );
}

export function BookMenuDialog({ project }) {
  const p = project;
  return (
    <>
      <div className="dlg-text">
        {p.chapterCount} 章 · {p.totalWords.toLocaleString()} 字
      </div>
      <div className="dlg-hint">可以修改书名与作者，或删除整本小说（正文与设定会一并删除）。</div>
      <div className="dlg-actions">
        <button className="danger" onClick={() => openDialog('novel-delete', { project: p }, '删除小说')}>
          删除
        </button>
        <button className="cancel" onClick={closeDialog}>取消</button>
        <button className="primary" onClick={() => openDialog('novel-edit', { project: p }, '编辑小说')}>
          编辑信息
        </button>
      </div>
    </>
  );
}

export function NovelDeleteDialog({ project }) {
  const p = project;
  const loadProjects = useAppStore((s) => s.loadProjects);
  const submit = async () => {
    try {
      await api.deleteProject(p.id);
      closeDialog();
      await loadProjects();
      toast('已删除：' + p.title);
    } catch (e) {
      toast(friendlyErr(e));
    }
  };
  return (
    <>
      <div className="dlg-text">确定删除《{p.title}》吗？</div>
      <div className="dlg-hint">其下 {p.chapterCount} 章正文与设定会一并删除，无法恢复。</div>
      <div className="dlg-actions">
        <button className="cancel" onClick={closeDialog}>取消</button>
        <button className="danger-solid" onClick={submit}>删除</button>
      </div>
    </>
  );
}
