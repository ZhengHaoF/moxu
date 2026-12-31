import { useEffect, useRef, useState } from 'react';
import { useRpStore } from '../../store/rpStore';
import { openDialog, toast } from '../../store/uiStore';
import { friendlyErr } from '../../utils';

export function RpChatPage() {
  const chatOpen = useRpStore((s) => s.chatOpen);
  if (!chatOpen) return null;
  return <RpChatScreen />;
}

function RpChatScreen() {
  const activeCharacterId = useRpStore((s) => s.activeCharacterId);
  const activeSessionId = useRpStore((s) => s.activeSessionId);
  const characters = useRpStore((s) => s.characters);
  const allSessions = useRpStore((s) => s.allSessions);
  const persona = useRpStore((s) => s.persona);
  const messages = useRpStore((s) => s.messages);
  const loadingMessages = useRpStore((s) => s.loadingMessages);
  const chatStats = useRpStore((s) => s.chatStats);
  const streaming = useRpStore((s) => s.streaming);
  const draftRescue = useRpStore((s) => s.draftRescue);
  const closeChat = useRpStore((s) => s.closeChat);
  const sendMessage = useRpStore((s) => s.sendMessage);
  const regenerate = useRpStore((s) => s.regenerate);
  const cancelStreaming = useRpStore((s) => s.cancelStreaming);
  const clearStreamError = useRpStore((s) => s.clearStreamError);
  const consumeDraftRescue = useRpStore((s) => s.consumeDraftRescue);
  const setSwipe = useRpStore((s) => s.setSwipe);
  const editMessage = useRpStore((s) => s.editMessage);
  const deleteMessage = useRpStore((s) => s.deleteMessage);

  const character = characters.find((c) => c.id === activeCharacterId) || null;
  const session = allSessions.find((s) => s.id === activeSessionId) || null;
  const isThird = session?.mode === 'third';
  const personaName = (persona?.name || '').trim() || '旅人';
  const charName = character?.name || '角色';
  const charInitial = (character?.avatar || character?.name || '角').trim().slice(0, 1);

  const [input, setInput] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const bodyRef = useRef(null);
  const taRef = useRef(null);

  useEffect(() => {
    setInput('');
    setEditingId(null);
    setConfirmDeleteId(null);
  }, [activeSessionId]);

  useEffect(() => {
    if (draftRescue) {
      setInput(draftRescue);
      consumeDraftRescue();
    }
  }, [draftRescue, consumeDraftRescue]);

  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  }, [input]);

  const streamingText = streaming.text;
  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, streamingText, streaming.busy, streaming.pendingUser, editingId, loadingMessages]);

  if (!session) return null;

  const lastMessage = messages.length ? messages[messages.length - 1] : null;
  const lastAssistantId =
    lastMessage && lastMessage.role === 'assistant' ? lastMessage.id : null;
  const hasUserMessage = messages.some((m) => m.role === 'user');

  const visibleMessages = messages.filter(
    (m) =>
      !(streaming.busy && streaming.action === 'regenerate' && streaming.targetId === m.id)
  );

  const submit = () => {
    const text = input.trim();
    if (!text || streaming.busy) return;
    setInput('');
    sendMessage(text);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  const startEdit = (msg) => {
    setEditingId(msg.id);
    setEditText(msg.content);
    setConfirmDeleteId(null);
  };

  const saveEdit = async () => {
    const text = editText.trim();
    if (!text) {
      toast('内容不能为空');
      return;
    }
    try {
      await editMessage(editingId, text);
      setEditingId(null);
      toast('已保存');
    } catch (e) {
      toast('保存失败：' + friendlyErr(e));
    }
  };

  const doDelete = async (id) => {
    try {
      await deleteMessage(id);
      setConfirmDeleteId(null);
      if (editingId === id) setEditingId(null);
      toast('已删除');
    } catch (e) {
      toast('删除失败：' + friendlyErr(e));
    }
  };

  const doSwipe = async (id, index) => {
    try {
      await setSwipe(id, index);
    } catch (e) {
      toast('切换版本失败：' + friendlyErr(e));
    }
  };

  const doRegenerate = async (id) => {
    if (streaming.busy) return;
    try {
      await regenerate(id);
    } catch (e) {
      toast('重新生成失败：' + friendlyErr(e));
    }
  };

  const renderEditBox = () => (
    <div className="rp-edit-box">
      <textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={4} />
      <div className="rp-edit-actions">
        <button onClick={() => setEditingId(null)}>取消</button>
        <button className="primary" onClick={saveEdit}>
          保存
        </button>
      </div>
    </div>
  );

  const renderActions = (msg, isUser, isLastAssistant) => {
    if (editingId === msg.id) return null;
    return (
      <div className="rp-msg-actions">
        {!isUser && isLastAssistant && hasUserMessage && (
          <button disabled={streaming.busy} onClick={() => doRegenerate(msg.id)}>
            重新生成
          </button>
        )}
        <button disabled={streaming.busy} onClick={() => startEdit(msg)}>
          编辑
        </button>
        {confirmDeleteId === msg.id ? (
          <>
            <button
              className="danger"
              disabled={streaming.busy}
              onClick={() => doDelete(msg.id)}
            >
              确认删除
            </button>
            <button onClick={() => setConfirmDeleteId(null)}>取消</button>
          </>
        ) : (
          <button
            disabled={streaming.busy}
            onClick={() => {
              setConfirmDeleteId(msg.id);
              setEditingId(null);
            }}
          >
            删除
          </button>
        )}
      </div>
    );
  };

  const renderSwipe = (msg) => {
    const swipes = Array.isArray(msg.swipes) ? msg.swipes : [];
    if (swipes.length <= 1) return null;
    const idx = Math.max(0, Math.min(msg.activeSwipe || 0, swipes.length - 1));
    return (
      <div className="rp-swipes">
        <button
          disabled={streaming.busy || idx <= 0}
          onClick={() => doSwipe(msg.id, idx - 1)}
          aria-label="上一个版本"
        >
          ‹
        </button>
        <span>
          {idx + 1} / {swipes.length}
        </span>
        <button
          disabled={streaming.busy || idx >= swipes.length - 1}
          onClick={() => doSwipe(msg.id, idx + 1)}
          aria-label="下一个版本"
        >
          ›
        </button>
      </div>
    );
  };

  const renderMessage = (msg) => {
    const isUser = msg.role === 'user';
    const editing = editingId === msg.id;
    const isLastAssistant = msg.id === lastAssistantId;
    const speaker = msg.speaker || (isUser ? personaName : charName);

    if (!isUser && isThird) {
      return (
        <div key={msg.id} className="rp-msg assistant third">
          <div className="rp-msg-name">{speaker}</div>
          {editing ? renderEditBox() : <div className="rp-prose">{msg.content}</div>}
          {renderSwipe(msg)}
          {renderActions(msg, isUser, isLastAssistant)}
        </div>
      );
    }

    if (!isUser && !isThird) {
      return (
        <div key={msg.id} className="rp-msg assistant first">
          <div className="rp-avatar sm" aria-hidden="true">
            {charInitial}
          </div>
          <div className="rp-msg-main">
            <div className="rp-msg-name">{speaker}</div>
            {editing ? renderEditBox() : <div className="rp-bubble-char">{msg.content}</div>}
            {renderSwipe(msg)}
            {renderActions(msg, isUser, isLastAssistant)}
          </div>
        </div>
      );
    }

    if (isUser && isThird) {
      return (
        <div key={msg.id} className="rp-msg user third">
          <div className="rp-user3">
            <div className="rp-user3-label">{speaker}</div>
            {editing ? renderEditBox() : <div className="rp-user3-text">{msg.content}</div>}
          </div>
          {renderActions(msg, isUser, false)}
        </div>
      );
    }

    return (
      <div key={msg.id} className="rp-msg user first">
        <div className="rp-msg-main user">
          {editing ? renderEditBox() : <div className="rp-bubble-user">{msg.content}</div>}
          {renderActions(msg, isUser, false)}
        </div>
      </div>
    );
  };

  const overBudget = !!(
    chatStats &&
    session.settings &&
    chatStats.chars > session.settings.contextChars
  );

  return (
    <div className="rp-chat-screen" role="dialog" aria-label={`与${charName}的对话`}>
      <div className="rp-chat-top">
        <button className="rp-top-btn" onClick={closeChat} aria-label="返回角色列表">
          ‹
        </button>
        <button
          className="rp-top-title"
          onClick={() =>
            openDialog('rp-sessions', { character }, `「${charName}」的对话`)
          }
        >
          <div className="rp-top-name">{charName}</div>
          <div className="rp-top-subline">
            <span className={`rp-mode-badge ${isThird ? 'third' : 'first'}`}>
              {isThird ? '第三人称' : '第一人称'}
            </span>
            <span className="rp-top-session">{session.title}</span>
          </div>
        </button>
        <button
          className="rp-top-btn"
          onClick={() =>
            openDialog('rp-chat-menu', { character, session }, '对话选项')
          }
          aria-label="更多"
        >
          ⋯
        </button>
      </div>

      {chatStats && (
        <div className={'rp-stats' + (overBudget ? ' warn' : '')}>
          带入 {chatStats.kept} 条 · 约 {chatStats.chars.toLocaleString()} 字
          {chatStats.dropped > 0 ? ` · 已省略 ${chatStats.dropped} 条较早消息` : ''}
          {overBudget ? ' · 超出预算，可能被模型截断' : ''}
        </div>
      )}

      <div className="rp-chat-body" ref={bodyRef}>
        <div className="rp-chat-inner">
          {loadingMessages && !messages.length && (
            <div className="rp-chat-loading">正在加载对话…</div>
          )}

          {!loadingMessages && !messages.length && !streaming.busy && !streaming.error && (
            <div className="rp-chat-empty">
              <div className="rp-empty-avatar">{charInitial}</div>
              <div className="rp-empty-name">{charName}</div>
              {character?.tagline && <div className="rp-empty-tag">{character.tagline}</div>}
              <div className="rp-empty-hint">
                {isThird
                  ? `用第三人称写下${personaName}做了什么，AI 会续写世界与角色的反应。`
                  : '以「我」的身份，直接对 TA 说点什么。'}
              </div>
            </div>
          )}

          {visibleMessages.map(renderMessage)}

          {streaming.busy && streaming.action === 'send' && streaming.pendingUser && (
            isThird ? (
              <div className="rp-msg user third">
                <div className="rp-user3">
                  <div className="rp-user3-label">{personaName}</div>
                  <div className="rp-user3-text">{streaming.pendingUser}</div>
                </div>
              </div>
            ) : (
              <div className="rp-msg user first">
                <div className="rp-msg-main user">
                  <div className="rp-bubble-user">{streaming.pendingUser}</div>
                </div>
              </div>
            )
          )}

          {streaming.busy && (
            <div className={`rp-msg assistant ${isThird ? 'third' : 'first'} streaming`}>
              {!isThird && (
                <div className="rp-avatar sm" aria-hidden="true">
                  {charInitial}
                </div>
              )}
              <div className="rp-msg-main">
                <div className="rp-msg-name">{charName}</div>
                {isThird ? (
                  <div className="rp-prose">
                    {streaming.text || <span className="rp-writing">{streaming.status || '正在写…'}</span>}
                  </div>
                ) : (
                  <div className="rp-bubble-char">
                    {streaming.text || <span className="rp-writing">{streaming.status || '正在写…'}</span>}
                  </div>
                )}
                {streaming.text && (
                  <div className="rp-msg-status">{streaming.status || '生成中…'}</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="rp-chat-footer">
        {streaming.error && !streaming.busy && (
          <div className="rp-error-bar">
            <span>出错：{streaming.error}</span>
            <button onClick={clearStreamError}>知道了</button>
          </div>
        )}
        <div className="rp-composer">
          <textarea
            ref={taRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            placeholder={
              isThird
                ? `用第三人称写下${personaName}做了什么…`
                : '以「我」的身份说点什么…'
            }
          />
          {streaming.busy ? (
            <button
              className="rp-send stop"
              onClick={cancelStreaming}
              disabled={streaming.stopping}
            >
              {streaming.stopping ? '停止中' : '停止'}
            </button>
          ) : (
            <button className="rp-send" onClick={submit} disabled={!input.trim()}>
              发送
            </button>
          )}
        </div>
        {isThird && (
          <div className="rp-input-hint">
            第三人称：写「名字 + 动作 / 对白」，AI 只续写世界与其他角色的反应。
          </div>
        )}
      </div>
    </div>
  );
}
