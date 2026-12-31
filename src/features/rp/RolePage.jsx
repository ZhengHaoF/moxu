import { useEffect, useRef } from 'react';
import { useRpStore } from '../../store/rpStore';
import { openDialog, toast } from '../../store/uiStore';
import { friendlyErr } from '../../utils';

function fromCard(raw) {
  const data =
    raw && typeof raw === 'object' && raw.data && typeof raw.data === 'object' ? raw.data : raw || {};
  const str = (v) => (typeof v === 'string' ? v : '');
  const arr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  const first = str(data.first_mes || data.firstMes);
  return {
    name: str(data.name || data.char_name),
    tagline: str(data.tagline),
    avatar: '',
    description: str(data.description),
    personality: str(data.personality),
    scenario: str(data.scenario),
    firstMes: first,
    firstMesThird: str(data.first_mes_third || data.firstMesThird) || first,
    alternateGreetings: arr(data.alternate_greetings || data.alternateGreetings),
    mesExample: str(data.mes_example || data.mesExample),
    systemPrompt: str(data.system_prompt || data.systemPrompt),
    postHistoryInstructions: str(data.post_history_instructions || data.postHistoryInstructions),
    tags: arr(data.tags),
  };
}

function RoleCard({ character }) {
  const allSessions = useRpStore((s) => s.allSessions);
  const resumeCharacter = useRpStore((s) => s.resumeCharacter);
  const sessions = allSessions.filter((s) => s.characterId === character.id);
  const latest = sessions[0];
  const initial = (character.avatar || character.name || '角').trim().slice(0, 1);

  const handleOpen = async () => {
    try {
      const ok = await resumeCharacter(character.id);
      if (!ok) {
        openDialog('rp-mode', { character }, `与「${character.name}」开始对话`);
      }
    } catch (e) {
      toast('打开对话失败：' + friendlyErr(e));
    }
  };

  return (
    <div className="rp-char-card" onClick={handleOpen}>
      <div className="rp-avatar" aria-hidden="true">
        {initial}
      </div>
      <div className="rp-char-info">
        <div className="rp-char-t-row">
          <div className="rp-char-name">{character.name}</div>
          <button
            className="rp-char-more"
            title="管理角色"
            onClick={(e) => {
              e.stopPropagation();
              openDialog('rp-char-menu', { character }, `「${character.name}」`);
            }}
          >
            ⋯
          </button>
        </div>
        {character.tagline && <div className="rp-char-tagline">{character.tagline}</div>}
        {character.description && <div className="rp-char-desc">{character.description}</div>}
        <div className="rp-char-meta">
          {latest ? (
            <>
              <span className={`rp-mode-badge ${latest.mode === 'third' ? 'third' : 'first'}`}>
                {latest.mode === 'third' ? '第三人称' : '第一人称'}
              </span>
              <span>{sessions.length} 段对话</span>
            </>
          ) : (
            <span>还没有对话 · 点此开始</span>
          )}
        </div>
      </div>
    </div>
  );
}

export function RolePage() {
  const characters = useRpStore((s) => s.characters);
  const roleLoaded = useRpStore((s) => s.roleLoaded);
  const loadRoleData = useRpStore((s) => s.loadRoleData);
  const saveCharacter = useRpStore((s) => s.saveCharacter);
  const fileRef = useRef(null);

  useEffect(() => {
    loadRoleData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onFile = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const raw = JSON.parse(text);
      const input = fromCard(raw);
      if (!input.name.trim()) {
        toast('角色卡里没有名字，无法导入');
        return;
      }
      const saved = await saveCharacter(input, null);
      toast('已导入：' + saved.name);
    } catch (err) {
      toast('导入失败：' + friendlyErr(err));
    }
  };

  return (
    <div id="rpRoleList">
      <div className="rp-list-head">
        <span>
          {characters.length ? `${characters.length} 位角色 · 第一人称 / 第三人称` : '第一人称 / 第三人称扮演'}
        </span>
        <button className="rp-import-btn" onClick={() => fileRef.current?.click()}>
          导入 JSON 卡
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={onFile}
        />
      </div>
      {!characters.length ? (
        <div className="rp-empty">
          <b>{roleLoaded ? '还没有角色' : '正在加载…'}</b>
          {roleLoaded && '点击右上角「新建角色」选择自定义或 AI 生成，或导入 JSON 角色卡'}
        </div>
      ) : (
        <div className="rp-char-list">
          {characters.map((c) => (
            <RoleCard key={c.id} character={c} />
          ))}
        </div>
      )}
    </div>
  );
}
