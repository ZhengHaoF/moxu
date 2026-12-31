import { GlassButton } from '../../components/liquid-glass/glass-button.tsx';
import { useAppStore } from '../../store/appStore';
import { openDialog } from '../../store/uiStore';
import { COVERS } from '../../utils';
import { PlusIcon } from '../../components/ui/Icons';
import { SettingsPanel } from '../settings/SettingsPanel';
import { RolePage } from '../rp/RolePage';
import { useRpStore } from '../../store/rpStore';
import { GlassSelect } from '../../components/liquid-glass/glass-select.tsx';

function BookCard({ project }) {
  const p = project;
  const cover = COVERS[p.id % COVERS.length] || COVERS[0];
  const enterProject = useAppStore((s) => s.enterProject);
  return (
    <div className="book-card" onClick={() => enterProject(Number(p.id))}>
      <div className="book-cover" style={{ background: cover }}>
        <span>{p.title}</span>
      </div>
      <div className="info">
        <div className="t-row">
          <div className="t">{p.title}</div>
          <button
            className="more"
            title="管理"
            onClick={(e) => {
              e.stopPropagation();
              openDialog('book-menu', { project: p }, `《${p.title}》`);
            }}
          >
            ⋯
          </button>
        </div>
        <div className="a">作者：{p.author || '未署名'}</div>
        <div className="meta">
          <span>
            {p.chapterCount} 章 · {p.totalWords.toLocaleString()} 字
          </span>
          <span className="st">{p.status}</span>
        </div>
      </div>
    </div>
  );
}

function NovelList() {
  const projects = useAppStore((s) => s.projects) || [];
  return (
    <div id="homeNovels">
      <div className="books">
        {!projects.length ? (
          <div className="empty">
            <b>还没有小说</b>点击右上角「＋ 新建」开始写第一本
          </div>
        ) : (
          projects.map((p) => <BookCard key={p.id} project={p} />)
        )}
      </div>
    </div>
  );
}

export function HomePage() {
  const homeTab = useAppStore((s) => s.homeTab);
  const inSettings = homeTab === 'settings';
  const inRole = homeTab === 'rp';
  const openRoleEditor = useRpStore((s) => s.openEditor);
  const openAiGenerate = useRpStore((s) => s.openAiGenerate);

  return (
    <>
      <div className="home-top">
        <div className="titles">
          <div className="book">
            {inSettings ? '墨续 · 模型与导出' : inRole ? '墨续 · 角色扮演' : '墨续 · 小说写作'}
          </div>
          <div className="chapter-name">{inSettings ? '设置' : inRole ? '角色' : '我的小说'}</div>
        </div>
        {inRole && (
          <GlassSelect
            className="rp-new-select"
            label="新建角色"
            placeholder="＋ 新建角色"
            value={null}
            onValueChange={(v) => {
              if (v === 'custom') openRoleEditor(null);
              else if (v === 'ai') openAiGenerate();
            }}
            options={[
              { value: 'custom', label: '自定义角色' },
              { value: 'ai', label: 'AI 生成角色' },
            ]}
          />
        )}
        {!inSettings && !inRole && (
          <GlassButton
            icon={<PlusIcon size={16} />}
            iconPosition="start"
            onClick={() => openDialog('novel-new', {}, '新建小说')}
          >
            新建
          </GlassButton>
        )}
      </div>
      {inSettings ? (
        <div id="homeSettings">
          <SettingsPanel />
        </div>
      ) : inRole ? (
        <RolePage />
      ) : (
        <NovelList />
      )}
    </>
  );
}
