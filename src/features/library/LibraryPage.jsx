import { useEffect, useRef, useState } from 'react';
import { GlassTabs } from '../../components/liquid-glass/glass-tabs.tsx';
import { GlassCard } from '../../components/liquid-glass/glass-card.tsx';
import { RangeSlider } from '../../components/liquid-glass/controls/RangeSlider.tsx';
import { useAppStore } from '../../store/appStore';
import { openDialog, toast } from '../../store/uiStore';
import { avaClassOf, friendlyErr } from '../../utils';

const PROTECTED_TABS = ['char', 'style', 'prompt'];
const PROMPT_TAB = { key: 'prompt', label: '设定' };

function SettingCard({ item, typeLabelText, styleMode, active, onEdit, onSelectStyle }) {
  const cls = avaClassOf(item.typeKey);
  const meta = item.meta || [];
  return (
    <GlassCard
      className={'card' + (styleMode && active ? ' cur' : '')}
      onClick={styleMode ? onSelectStyle : onEdit}
    >
      <div className={'ava ' + cls}>{item.ava || item.name.charAt(0)}</div>
      <div className="info">
        <div className="nm">
          {item.name}
          {!styleMode && <span className={'tp ' + cls}>{typeLabelText}</span>}
          {styleMode && (
            <button
              className="edit-btn"
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
            >
              编辑
            </button>
          )}
        </div>
        <div className="desc">{item.description}</div>
        {meta.length > 0 && (
          <div className="meta">
            {meta.map((m, i) => {
              const pin = m.startsWith('本章出场') || m.startsWith('伏笔');
              return (
                <span key={i} className={pin ? 'pin' : undefined}>
                  {pin ? '● ' : ''}
                  {m}
                </span>
              );
            })}
          </div>
        )}
      </div>
      {styleMode && active && <span className="card-badge">当前文风</span>}
    </GlassCard>
  );
}

function PromptEditor() {
  const systemPrompt = useAppStore((s) => s.systemPrompt);
  const saveSystemPrompt = useAppStore((s) => s.saveSystemPrompt);
  const savedWords = useAppStore((s) => s.overview?.project?.genWords ?? 400);
  const saveGenWords = useAppStore((s) => s.saveGenWords);
  const [text, setText] = useState(systemPrompt || '');
  const [words, setWords] = useState(savedWords);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setText(systemPrompt || '');
  }, [systemPrompt]);

  useEffect(() => {
    setWords(savedWords);
  }, [savedWords]);

  const promptDirty = text !== (systemPrompt || '');
  const wordsDirty = words !== savedWords;
  const dirty = promptDirty || wordsDirty;

  const save = async () => {
    if (saving || !dirty) return;
    setSaving(true);
    try {
      if (promptDirty) await saveSystemPrompt(text);
      if (wordsDirty) await saveGenWords(words);
      toast('设定已保存');
    } catch (e) {
      toast('保存失败：' + friendlyErr(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="cards prompt-cards">
      <div className="prompt-head">
        <div className="prompt-title">System 提示词</div>
        <div className="prompt-sub">
          每本小说独立保存。内容会追加在内置写作助手设定之后，世界观、文风与输出规则仍自动生效。
        </div>
      </div>
      <textarea
        className="prompt-input"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="例如：你是一位古典武侠小说家，叙述克制冷峻，善用环境与动作暗示人物心理；避免现代口语、网络词汇和总结性议论……"
        maxLength={4000}
        rows={10}
        spellCheck={false}
      />
      <div className="prompt-count-row">
        <span className="prompt-count">提示词 {text.length} / 4000 字</span>
      </div>
      <div className="prompt-words">
        <RangeSlider
          label="每次生成字数 · 100～1500 字"
          value={words}
          onChange={setWords}
          min={100}
          max={1500}
          step={50}
          color="#b4432e"
          size="md"
        />
        <div className="prompt-words-sub">
          作用于「按梗概写正文」与「续写」：每次让 AI 生成多少字。润色、改写、扩写、问一句不受影响。
        </div>
      </div>
      <div className="prompt-foot">
        <button className="prompt-save" disabled={!dirty || saving} onClick={save}>
          {saving ? '保存中…' : dirty ? '保存设定' : '已保存'}
        </button>
      </div>
      <div className="prompt-hint">
        留空则沿用内置提示词。保存后对续写、扩写、润色、改写、问一句全部生效，从下一次生成开始使用。
      </div>
    </div>
  );
}

export function LibraryPage() {
  const setTypes = useAppStore((s) => s.setTypes) || [];
  const setItems = useAppStore((s) => s.setItems) || [];
  const activeSetType = useAppStore((s) => s.activeSetType);
  const setActiveSetType = useAppStore((s) => s.setActiveSetType);
  const overview = useAppStore((s) => s.overview);
  const setProjectStyle = useAppStore((s) => s.setProjectStyle);

  const longPressTimer = useRef(null);
  const longPressAt = useRef(0);
  const segRef = useRef(null);

  const activeStyle = overview?.project?.stylePreset || '';
  const isStyleTab = activeSetType === 'style';
  const isPromptTab = activeSetType === 'prompt';
  const tabs = [PROMPT_TAB, ...setTypes.filter((t) => t.key !== PROMPT_TAB.key)];

  // 下方内容切换动效：按 tab 顺序决定新内容从右侧还是左侧轻轻进入。
  const panelIdx = tabs.findIndex((t) => t.key === activeSetType);
  const prevPanelIdx = useRef(-1);
  const panelFromRight = panelIdx >= prevPanelIdx.current;
  useEffect(() => {
    prevPanelIdx.current = panelIdx;
  }, [panelIdx]);

  // 切到新分类时回到页面顶部，避免停在上一分类的滚动位置。
  useEffect(() => {
    const page = document.getElementById('page-settings');
    if (page) page.scrollTop = 0;
  }, [activeSetType]);

  // When custom categories overflow the row, keep the selected tab visible.
  useEffect(() => {
    const seg = segRef.current;
    if (!seg || seg.scrollWidth <= seg.clientWidth + 1) return;
    const idx = tabs.findIndex((t) => t.key === activeSetType);
    const btn = seg.querySelectorAll('.glass-tabs button')[idx];
    if (btn) btn.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSetType, setTypes.length]);

  const typeLabel = (key) => {
    const t = tabs.find((x) => x.key === key);
    return t ? t.label : '';
  };

  const keyOfEvent = (wrapper, target) => {
    const btn = target && target.closest ? target.closest('button') : null;
    if (!btn || !wrapper.contains(btn)) return null;
    const btns = [...wrapper.querySelectorAll('button')];
    const idx = btns.indexOf(btn);
    return idx >= 0 && tabs[idx] ? tabs[idx].key : null;
  };

  const onPointerDown = (e) => {
    const key = keyOfEvent(e.currentTarget, e.target);
    if (!key) return;
    clearTimeout(longPressTimer.current);
    longPressTimer.current = setTimeout(() => {
      if (PROTECTED_TABS.includes(key)) {
        toast(`「${typeLabel(key)}」为内置分类，不可删除`);
        return;
      }
      longPressAt.current = Date.now();
      openDialog('type-delete', { typeKey: key }, '删除分类');
    }, 550);
  };
  const stopTimer = () => clearTimeout(longPressTimer.current);

  const list =
    activeSetType === 'all' ? setItems : setItems.filter((i) => i.typeKey === activeSetType);
  const addLabel =
    activeSetType === 'all' ? '新建设定' : `新建「${typeLabel(activeSetType)}」设定`;

  return (
    <>
      <div className="set-top">
        <span></span>
        <div className="titles">
          <div className="book">设定库</div>
          <div className="chapter-name">世界与人物</div>
        </div>
        {!isPromptTab ? (
          <button
            className="seg-add set-add"
            title="新建分类"
            onClick={() => openDialog('type-new', {}, '新建分类')}
          >
            ＋
          </button>
        ) : (
          <span></span>
        )}
      </div>
      <div className="seg-row">
        <div
          className="seg"
          ref={segRef}
          onPointerDown={onPointerDown}
          onPointerUp={stopTimer}
          onPointerLeave={stopTimer}
          onPointerCancel={stopTimer}
          onContextMenu={(e) => e.preventDefault()}
        >
          <GlassTabs
            aria-label="设定分类"
            value={activeSetType}
            onValueChange={(key) => {
              if (Date.now() - longPressAt.current < 700) return;
              if (!key || key === activeSetType) return;
              setActiveSetType(key);
            }}
            options={tabs.map((t) => ({ value: t.key, label: t.label }))}
            size="md"
            highlightClassName="bg-white"
            className="glass-tabs"
          />
        </div>
      </div>
      <div
        key={activeSetType}
        className={'set-panel ' + (panelFromRight ? 'from-right' : 'from-left')}
      >
      {isPromptTab ? (
        <PromptEditor />
      ) : (
        <div className="cards">
          {!list.length && (
            <div className="empty">
              <b>{isStyleTab ? '还没有文风' : '还没有设定'}</b>
              {isStyleTab ? '点击「＋」新建这个小说专属的文风' : '点击「＋」新建一条'}
            </div>
          )}
          {list.map((it) => (
            <SettingCard
              key={it.id}
              item={it}
              typeLabelText={typeLabel(it.typeKey)}
              styleMode={isStyleTab}
              active={isStyleTab && it.name === activeStyle}
              onSelectStyle={() => {
                if (it.name !== activeStyle) setProjectStyle(it.name);
              }}
              onEdit={() =>
                openDialog('setting-form', { item: it }, isStyleTab ? '编辑文风' : '编辑设定')
              }
            />
          ))}
          <button
            className="add-card"
            onClick={() =>
              openDialog('setting-form', {}, isStyleTab ? '新建文风' : '新建设定')
            }
          >
            <span className="plus">＋</span> {isStyleTab ? '新建文风' : addLabel}
          </button>
        </div>
      )}
      </div>
    </>
  );
}
