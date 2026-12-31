import { useEffect, useState } from 'react';
import { useRpStore } from '../../store/rpStore';
import { openDialog, toast } from '../../store/uiStore';
import { friendlyErr } from '../../utils';

const EMPTY = {
  name: '',
  tagline: '',
  description: '',
  personality: '',
  scenario: '',
  firstMes: '',
  firstMesThird: '',
  mesExample: '',
  systemPrompt: '',
  postHistoryInstructions: '',
  tags: '',
};

function Field({ label, hint, children }) {
  return (
    <div className="rp-field">
      <div className="rp-field-label">
        {label}
        {hint && <span>{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export function RpCharacterEditor() {
  const editor = useRpStore((s) => s.editor);
  const characters = useRpStore((s) => s.characters);
  const saveCharacter = useRpStore((s) => s.saveCharacter);
  const closeEditor = useRpStore((s) => s.closeEditor);

  const character = editor.open
    ? characters.find((c) => c.id === editor.characterId) || null
    : null;
  const isEdit = !!(editor.open && editor.characterId);
  const draft = editor.open ? editor.draft || null : null;
  const isAiDraft = !!(editor.open && !isEdit && draft);

  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editor.open) return;
    if (character) {
      setForm({
        name: character.name || '',
        tagline: character.tagline || '',
        description: character.description || '',
        personality: character.personality || '',
        scenario: character.scenario || '',
        firstMes: character.firstMes || '',
        firstMesThird: character.firstMesThird || '',
        mesExample: character.mesExample || '',
        systemPrompt: character.systemPrompt || '',
        postHistoryInstructions: character.postHistoryInstructions || '',
        tags: (character.tags || []).join('，'),
      });
    } else if (draft) {
      setForm({
        name: draft.name || '',
        tagline: draft.tagline || '',
        description: draft.description || '',
        personality: draft.personality || '',
        scenario: draft.scenario || '',
        firstMes: draft.firstMes || '',
        firstMesThird: draft.firstMesThird || '',
        mesExample: draft.mesExample || '',
        systemPrompt: draft.systemPrompt || '',
        postHistoryInstructions: draft.postHistoryInstructions || '',
        tags: Array.isArray(draft.tags) ? draft.tags.join('，') : '',
      });
    } else {
      setForm(EMPTY);
    }
    setSaving(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor.open, editor.characterId, draft]);

  if (!editor.open) return null;

  const bind = (key) => ({
    value: form[key],
    onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  const submit = async () => {
    if (saving) return;
    const name = form.name.trim();
    if (!name) {
      toast('请填写角色名');
      return;
    }
    const input = {
      name,
      tagline: form.tagline.trim(),
      avatar: character?.avatar || '',
      description: form.description.trim(),
      personality: form.personality.trim(),
      scenario: form.scenario.trim(),
      firstMes: form.firstMes.trim(),
      firstMesThird: form.firstMesThird.trim(),
      alternateGreetings: character?.alternateGreetings || [],
      mesExample: form.mesExample.trim(),
      systemPrompt: form.systemPrompt.trim(),
      postHistoryInstructions: form.postHistoryInstructions.trim(),
      tags: form.tags
        .split(/[，,]/)
        .map((s) => s.trim())
        .filter(Boolean),
    };
    setSaving(true);
    try {
      await saveCharacter(input, character?.id ?? null);
      toast(isEdit ? '角色已保存' : '角色已创建');
    } catch (e) {
      toast('保存失败：' + friendlyErr(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rp-editor" role="dialog" aria-label={isEdit ? '编辑角色' : '新建角色'}>
      <div className="rp-editor-top">
        <button className="rp-editor-back" onClick={closeEditor}>
          ‹ 返回
        </button>
        <div className="rp-editor-title">{isEdit ? '编辑角色' : '新建角色'}</div>
        <button className="rp-editor-save" onClick={submit} disabled={saving}>
          {saving ? '保存中…' : '保存'}
        </button>
      </div>

      <div className="rp-editor-body">
        {isAiDraft && (
          <div className="rp-ai-banner">以下内容由 AI 生成，请检查并按需修改后保存。</div>
        )}
        <Field label="角色名">
          <input
            type="text"
            {...bind('name')}
            placeholder="如：谢无咎"
            maxLength={40}
            autoComplete="off"
          />
        </Field>

        <Field label="一句话简介" hint="显示在角色卡片上">
          <input
            type="text"
            {...bind('tagline')}
            placeholder="如：落魄剑客 · 寡言"
            maxLength={120}
            autoComplete="off"
          />
        </Field>

        <Field label="设定描述" hint="身份、经历、说话方式、与你的关系">
          <textarea
            {...bind('description')}
            placeholder="写清角色是谁、经历过什么、怎么说话、习惯动作……"
            rows={5}
          />
        </Field>

        <div className="rp-field-row">
          <Field label="性格">
            <input type="text" {...bind('personality')} placeholder="如：寡言、克制" maxLength={200} />
          </Field>
          <Field label="场景">
            <input type="text" {...bind('scenario')} placeholder="如：雪夜渡口" maxLength={200} />
          </Field>
        </div>

        <Field label="第一人称开场白" hint="留空则第一句由你开始">
          <textarea
            {...bind('firstMes')}
            placeholder="用「你」称呼玩家，例如：雪落在旧蓑衣上，他抬眼看了看你……"
            rows={3}
          />
        </Field>

        <Field label="第三人称开场白" hint="留空则第一句由你开始">
          <textarea
            {...bind('firstMesThird')}
            placeholder="用名字称呼双方，例如：雪落在旧蓑衣上，谢无咎按了按斗笠。"
            rows={3}
          />
        </Field>

        <div className="rp-editor-tip">
          角色卡里可使用两个宏：<code>{'{{char}}'}</code> 代表角色名，<code>{'{{user}}'}</code>{' '}
          代表玩家（第一人称时为「你」，第三人称时为你的名字）。
        </div>

        <details className="rp-adv">
          <summary>示例对话与补充设定（高级）</summary>
          <Field label="示例对话" hint="让 AI 学习角色的说话方式，可留空">
            <textarea
              {...bind('mesExample')}
              placeholder={'用户: 还通船吗？\n角色: 再往前，就没有渡口了。'}
              rows={4}
            />
          </Field>
          <Field label="角色卡补充设定">
            <textarea {...bind('systemPrompt')} placeholder="额外的角色设定或写作要求，可留空" rows={3} />
          </Field>
          <Field label="补充要求" hint="更靠后的规则提示，可留空">
            <textarea
              {...bind('postHistoryInstructions')}
              placeholder="如：不要使用现代网络用语。"
              rows={2}
            />
          </Field>
          <Field label="标签" hint="用逗号分隔">
            <input type="text" {...bind('tags')} placeholder="如：武侠，古风" autoComplete="off" />
          </Field>
        </details>

        {isEdit && character && (
          <button
            className="rp-editor-del"
            onClick={() => openDialog('rp-char-delete', { character }, '删除角色')}
          >
            删除这个角色
          </button>
        )}
      </div>
    </div>
  );
}
