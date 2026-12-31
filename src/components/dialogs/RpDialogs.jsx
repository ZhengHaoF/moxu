import { useState } from 'react';
import { useRpStore } from '../../store/rpStore';
import { closeDialog, openDialog, toast } from '../../store/uiStore';
import { friendlyErr } from '../../utils';
import { useAutoFocus } from '../../hooks/useAutoFocus';
import { RangeSlider } from '../liquid-glass/controls/RangeSlider.tsx';

function modeLabel(mode) {
  return mode === 'third' ? '第三人称' : '第一人称';
}

function fmtDate(ms) {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
  } catch {
    return '';
  }
}

export function RpModeDialog({ character }) {
  const createSession = useRpStore((s) => s.createSession);
  const [busyMode, setBusyMode] = useState('');

  if (!character) return null;

  const choose = async (mode) => {
    if (busyMode) return;
    setBusyMode(mode);
    try {
      await createSession(character.id, mode);
      closeDialog();
    } catch (e) {
      toast('创建对话失败：' + friendlyErr(e));
    } finally {
      setBusyMode('');
    }
  };

  return (
    <>
      <div className="dlg-text" style={{ marginBottom: 12 }}>
        选择与「{character.name}」的扮演视角。视角属于这段对话，开始后不可中途切换，可另开一段。
      </div>
      <div className="rp-mode-options">
        <button className="rp-mode-card" onClick={() => choose('first')} disabled={!!busyMode}>
          <div className="rp-mode-title">第一人称扮演</div>
          <div className="rp-mode-desc">
            我以「我」说话、行动，{character.name} 用「你」回应我。
          </div>
          <div className="rp-mode-eg">例：我把斗笠压低：「还通船吗？」</div>
          <div className="rp-mode-go">{busyMode === 'first' ? '创建中…' : '开始第一人称'}</div>
        </button>
        <button
          className="rp-mode-card third"
          onClick={() => choose('third')}
          disabled={!!busyMode}
        >
          <div className="rp-mode-title">第三人称扮演</div>
          <div className="rp-mode-desc">我写我的角色做了什么，AI 演世界与所有角色的反应。</div>
          <div className="rp-mode-eg">例：谢无咎把斗笠压低，问船家还通不通船。</div>
          <div className="rp-mode-go">{busyMode === 'third' ? '创建中…' : '开始第三人称'}</div>
        </button>
      </div>
      <div className="dlg-actions">
        <button className="cancel" onClick={closeDialog}>
          取消
        </button>
      </div>
    </>
  );
}

export function RpCharacterMenuDialog({ character }) {
  const allSessions = useRpStore((s) => s.allSessions);
  const resumeCharacter = useRpStore((s) => s.resumeCharacter);
  const openEditor = useRpStore((s) => s.openEditor);

  if (!character) return null;
  const sessions = allSessions.filter((s) => s.characterId === character.id);

  const resume = async () => {
    closeDialog();
    try {
      const ok = await resumeCharacter(character.id);
      if (!ok) openDialog('rp-mode', { character }, `与「${character.name}」开始对话`);
    } catch (e) {
      toast('打开对话失败：' + friendlyErr(e));
    }
  };

  return (
    <>
      <div className="rp-menu">
        {!!sessions.length && (
          <button className="rp-menu-item" onClick={resume}>
            继续最近对话
            <span>回到「{character.name}」的上一段对话</span>
          </button>
        )}
        <button
          className="rp-menu-item"
          onClick={() => openDialog('rp-mode', { character }, `与「${character.name}」开始对话`)}
        >
          新开对话
          <span>选择第一人称或第三人称</span>
        </button>
        <button
          className="rp-menu-item"
          onClick={() => {
            closeDialog();
            openEditor(character.id);
          }}
        >
          编辑角色
          <span>修改设定、开场白与示例对话</span>
        </button>
        <button
          className="rp-menu-item danger"
          onClick={() => openDialog('rp-char-delete', { character }, '删除角色')}
        >
          删除角色
          <span>角色与全部对话会一并删除</span>
        </button>
      </div>
      <div className="dlg-actions">
        <button className="cancel" onClick={closeDialog}>
          取消
        </button>
      </div>
    </>
  );
}

export function RpDeleteCharacterDialog({ character }) {
  const deleteCharacter = useRpStore((s) => s.deleteCharacter);
  const [busy, setBusy] = useState(false);
  if (!character) return null;

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const count = useRpStore
        .getState()
        .allSessions.filter((s) => s.characterId === character.id).length;
      await deleteCharacter(character.id);
      closeDialog();
      toast(`已删除角色：${character.name}${count ? `（含 ${count} 段对话）` : ''}`);
    } catch (e) {
      toast('删除失败：' + friendlyErr(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="dlg-text">确定删除角色「{character.name}」吗？</div>
      <div className="dlg-hint">该角色及其全部对话记录会一并删除，无法恢复。</div>
      <div className="dlg-actions">
        <button className="cancel" onClick={closeDialog}>
          取消
        </button>
        <button className="danger-solid" onClick={submit} disabled={busy}>
          {busy ? '删除中…' : '删除'}
        </button>
      </div>
    </>
  );
}

export function RpSessionsDialog({ character }) {
  const allSessions = useRpStore((s) => s.allSessions);
  const activeSessionId = useRpStore((s) => s.activeSessionId);
  const enterSession = useRpStore((s) => s.enterSession);
  const deleteSession = useRpStore((s) => s.deleteSession);
  const [confirmId, setConfirmId] = useState(null);

  if (!character) return null;
  const sessions = allSessions.filter((s) => s.characterId === character.id);

  const pick = async (id) => {
    try {
      if (id !== activeSessionId) await enterSession(id);
      closeDialog();
    } catch (e) {
      toast('切换对话失败：' + friendlyErr(e));
    }
  };

  const remove = async (id) => {
    try {
      await deleteSession(id);
      setConfirmId(null);
      toast('已删除对话');
      if (!useRpStore.getState().chatOpen) closeDialog();
    } catch (e) {
      toast('删除失败：' + friendlyErr(e));
    }
  };

  return (
    <>
      <div className="rp-session-list">
        {!sessions.length && <div className="dlg-hint">还没有对话。</div>}
        {sessions.map((s) => (
          <div key={s.id} className={'rp-session-row' + (s.id === activeSessionId ? ' on' : '')}>
            <button className="rp-session-main" onClick={() => pick(s.id)}>
              <div className="rp-session-title">{s.title}</div>
              <div className="rp-session-meta">
                <span className={`rp-mode-badge ${s.mode === 'third' ? 'third' : 'first'}`}>
                  {modeLabel(s.mode)}
                </span>
                <span>
                  {s.messageCount} 条 · {fmtDate(s.lastMessageAt)}
                </span>
              </div>
            </button>
            {confirmId === s.id ? (
              <div className="rp-session-del-confirm">
                <button className="danger" onClick={() => remove(s.id)}>
                  确认
                </button>
                <button onClick={() => setConfirmId(null)}>取消</button>
              </div>
            ) : (
              <button className="rp-session-del" onClick={() => setConfirmId(s.id)}>
                删除
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="dlg-actions">
        <button className="cancel" onClick={closeDialog}>
          关闭
        </button>
        <button
          className="primary"
          onClick={() => openDialog('rp-mode', { character }, `与「${character.name}」开始对话`)}
        >
          ＋ 新开对话
        </button>
      </div>
    </>
  );
}

export function RpChatMenuDialog({ character, session }) {
  if (!character || !session) return null;
  return (
    <>
      <div className="rp-menu">
        <button
          className="rp-menu-item"
          onClick={() => openDialog('rp-mode', { character }, `与「${character.name}」开始对话`)}
        >
          新开一段对话
          <span>重新选择第一 / 第三人称</span>
        </button>
        <button
          className="rp-menu-item"
          onClick={() => openDialog('rp-sessions', { character }, `「${character.name}」的对话`)}
        >
          对话列表
          <span>切换或删除历史对话</span>
        </button>
        <button
          className="rp-menu-item"
          onClick={() => openDialog('rp-session-settings', { session }, '会话设置')}
        >
          会话设置
          <span>温度、上下文预算、我的人设</span>
        </button>
        <button
          className="rp-menu-item"
          onClick={() => openDialog('rp-rename', { session }, '重命名对话')}
        >
          重命名对话
        </button>
        <button
          className="rp-menu-item"
          onClick={() => {
            closeDialog();
            useRpStore.getState().openEditor(character.id);
          }}
        >
          角色设定
          <span>编辑角色卡</span>
        </button>
        <button
          className="rp-menu-item danger"
          onClick={() => openDialog('rp-delete-session', { session }, '删除对话')}
        >
          删除这段对话
        </button>
      </div>
      <div className="dlg-actions">
        <button className="cancel" onClick={closeDialog}>
          取消
        </button>
      </div>
    </>
  );
}

export function RpSessionSettingsDialog({ session }) {
  const liveSession = useRpStore(
    (s) => s.allSessions.find((x) => x.id === session?.id) || session
  );
  const persona = useRpStore((s) => s.persona);
  const saveSessionSettings = useRpStore((s) => s.saveSessionSettings);
  const updatePersona = useRpStore((s) => s.updatePersona);

  const initSettings = liveSession?.settings || {
    temperature: 0.85,
    maxTokens: 2048,
    contextChars: 8000,
  };
  const [pName, setPName] = useState(persona?.name || '旅人');
  const [pDesc, setPDesc] = useState(persona?.description || '');
  const [temp, setTemp] = useState(Number(initSettings.temperature ?? 0.85));
  const [maxTokens, setMaxTokens] = useState(
    Math.max(256, Math.min(32768, Number(initSettings.maxTokens ?? 2048)))
  );
  const [contextChars, setContextChars] = useState(
    Math.max(1000, Math.min(30000, Number(initSettings.contextChars ?? 8000)))
  );
  const [saving, setSaving] = useState(false);

  if (!liveSession) return null;

  const submit = async () => {
    if (saving) return;
    const name = pName.trim();
    if (!name) {
      toast('请填写你的名字');
      return;
    }
    const tn = Number(temp);
    const mt = Math.round(Number(maxTokens));
    const cc = Math.round(Number(contextChars));
    if (!Number.isFinite(tn) || tn < 0 || tn > 2) {
      toast('温度需在 0～2 之间');
      return;
    }
    if (!Number.isFinite(mt) || mt < 64 || mt > 32768) {
      toast('最大输出需在 64～32768 之间');
      return;
    }
    if (!Number.isFinite(cc) || cc < 500 || cc > 60000) {
      toast('带入上下文需在 500～60000 字之间');
      return;
    }
    setSaving(true);
    try {
      if (name !== (persona?.name || '') || pDesc.trim() !== (persona?.description || '')) {
        await updatePersona(name, pDesc.trim());
      }
      await saveSessionSettings(liveSession.id, {
        temperature: tn,
        maxTokens: mt,
        contextChars: cc,
      });
      closeDialog();
      toast('会话设置已保存');
    } catch (e) {
      toast('保存失败：' + friendlyErr(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="rp-form-section">我的人设（所有角色共用）</div>
      <div className="dlg-field">
        <div className="dlg-label">
          我的名字 <span className="dlg-sub">第三人称时作为你的角色名</span>
        </div>
        <input
          type="text"
          value={pName}
          onChange={(e) => setPName(e.target.value)}
          placeholder="如：沈青"
          maxLength={40}
          autoComplete="off"
        />
      </div>
      <div className="dlg-field">
        <div className="dlg-label">我的人设（可不填）</div>
        <textarea
          value={pDesc}
          onChange={(e) => setPDesc(e.target.value)}
          placeholder="身份、外貌、性格、与角色的关系……"
          rows={3}
        />
      </div>

      <div className="rp-form-section">本段对话</div>
      <div className="dlg-field slider-field">
        <RangeSlider
          label="温度 · 0～2，越大越发散"
          value={temp}
          onChange={setTemp}
          min={0}
          max={2}
          step={0.1}
          color="#b4432e"
          size="md"
        />
      </div>
      <div className="dlg-field slider-field">
        <RangeSlider
          label="带入上下文 · 约按字符估算"
          value={contextChars}
          onChange={setContextChars}
          min={1000}
          max={30000}
          step={500}
          color="#b4432e"
          size="md"
        />
      </div>
      <div className="dlg-field slider-field">
        <RangeSlider
          label="最大输出 token"
          value={maxTokens}
          onChange={setMaxTokens}
          min={256}
          max={32768}
          step={256}
          color="#b4432e"
          size="md"
        />
      </div>
      <div className="dlg-hint">
        上下文按字符估算（约 1 字 ≈ 1 token），超出后会自动省略最早的整条消息，始终保留最新一条和系统规则。
      </div>
      <div className="dlg-actions">
        <button className="cancel" onClick={closeDialog}>
          取消
        </button>
        <button className="primary" onClick={submit} disabled={saving}>
          {saving ? '保存中…' : '保存'}
        </button>
      </div>
    </>
  );
}

export function RpRenameDialog({ session }) {
  const renameSession = useRpStore((s) => s.renameSession);
  const [title, setTitle] = useState(session?.title || '');
  const [saving, setSaving] = useState(false);
  const ref = useAutoFocus();
  if (!session) return null;

  const submit = async () => {
    if (saving) return;
    const t = title.trim();
    if (!t) {
      toast('请填写对话名');
      return;
    }
    setSaving(true);
    try {
      await renameSession(session.id, t);
      closeDialog();
      toast('已重命名');
    } catch (e) {
      toast('重命名失败：' + friendlyErr(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="dlg-field">
        <div className="dlg-label">对话名</div>
        <input
          ref={ref}
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={40}
          placeholder="如：雪夜渡口"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent?.isComposing) submit();
          }}
        />
      </div>
      <div className="dlg-actions">
        <button className="cancel" onClick={closeDialog}>
          取消
        </button>
        <button className="primary" onClick={submit} disabled={saving}>
          {saving ? '保存中…' : '保存'}
        </button>
      </div>
    </>
  );
}

export function RpDeleteSessionDialog({ session }) {
  const deleteSession = useRpStore((s) => s.deleteSession);
  const [busy, setBusy] = useState(false);
  if (!session) return null;

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await deleteSession(session.id);
      closeDialog();
      toast('已删除对话');
    } catch (e) {
      toast('删除失败：' + friendlyErr(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="dlg-text">确定删除对话「{session.title}」吗？</div>
      <div className="dlg-hint">其中的全部消息会被删除，无法恢复。</div>
      <div className="dlg-actions">
        <button className="cancel" onClick={closeDialog}>
          取消
        </button>
        <button className="danger-solid" onClick={submit} disabled={busy}>
          {busy ? '删除中…' : '删除'}
        </button>
      </div>
    </>
  );
}
