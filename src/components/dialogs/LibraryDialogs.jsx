import { useState } from 'react';
import { useAppStore } from '../../store/appStore';
import { closeDialog, toast } from '../../store/uiStore';
import { friendlyErr } from '../../utils';
import { useAutoFocus } from '../../hooks/useAutoFocus';

export function SettingFormDialog({ item }) {
  const editing = !!item;
  const setTypes = useAppStore((s) => s.setTypes);
  const activeSetType = useAppStore((s) => s.activeSetType);
  const saveSettingItem = useAppStore((s) => s.saveSettingItem);
  const deleteSettingItem = useAppStore((s) => s.deleteSettingItem);

  const fallbackType =
    activeSetType !== 'all' && setTypes.some((t) => t.key === activeSetType)
      ? activeSetType
      : setTypes[0]
        ? setTypes[0].key
        : 'char';

  const [name, setName] = useState(item?.name || '');
  const [description, setDescription] = useState(item?.description || '');
  const ref = useAutoFocus();
  // 分类由打开弹窗时所在的 Tab 决定（编辑时保持原分类），因此表单里不再单独选分类。
  const typeKey = item?.typeKey || fallbackType;
  const isStyle = typeKey === 'style';

  const submit = async () => {
    const n = name.trim();
    const desc = description.trim();
    if (!n) {
      toast(isStyle ? '请填写文风名称' : '请填写名称');
      return;
    }
    if (!typeKey) {
      toast('请选择分类');
      return;
    }
    try {
      if (editing) {
        await saveSettingItem({ id: item.id, typeKey, name: n, description: desc });
        toast('已保存');
      } else {
        const created = await saveSettingItem({ id: null, typeKey, name: n, description: desc });
        toast('已添加：' + created.name);
      }
      closeDialog();
    } catch (e) {
      toast(friendlyErr(e));
    }
  };

  const remove = async () => {
    try {
      await deleteSettingItem(item.id);
      closeDialog();
      toast('已删除设定');
    } catch (e) {
      toast(friendlyErr(e));
    }
  };

  return (
    <>
      <div className="dlg-field">
        <div className="dlg-label">{isStyle ? '文风名称' : '名称'}</div>
        <input
          ref={ref}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={isStyle ? '如：冷硬 · 短句' : '如：谢无咎'}
          maxLength={isStyle ? 16 : 20}
        />
      </div>
      <div className="dlg-field">
        <div className="dlg-label">{isStyle ? '文风说明（会写入 AI 提示词）' : '描述'}</div>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={
            isStyle
              ? '如：句子短促，动词有力，少用形容词和修饰语…'
              : '人物特征、地点氛围、物品来历…'
          }
        />
      </div>
      <div className="dlg-actions">
        {editing ? (
          <>
            <button className="danger" onClick={remove}>删除</button>
            <button className="primary" onClick={submit}>保存</button>
          </>
        ) : (
          <>
            <button className="cancel" onClick={closeDialog}>取消</button>
            <button className="primary" onClick={submit}>保存</button>
          </>
        )}
      </div>
    </>
  );
}

export function TypeNewDialog() {
  const [name, setName] = useState('');
  const ref = useAutoFocus();
  const addSettingType = useAppStore((s) => s.addSettingType);

  const submit = async () => {
    const n = name.trim();
    if (!n) {
      toast('请填写分类名称');
      return;
    }
    try {
      const t = await addSettingType(n);
      closeDialog();
      toast('已新建分类：' + t.label);
    } catch (e) {
      toast(friendlyErr(e));
    }
  };

  return (
    <>
      <div className="dlg-field">
        <div className="dlg-label">分类名称</div>
        <input
          ref={ref}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="如：事件、伏笔、种族"
          maxLength={8}
        />
      </div>
      <div className="dlg-hint">建好后这个分类会出现在 Tab 行。长按已有分类可以删除它。</div>
      <div className="dlg-actions">
        <button className="cancel" onClick={closeDialog}>取消</button>
        <button className="primary" onClick={submit}>创建</button>
      </div>
    </>
  );
}

export function TypeDeleteDialog({ typeKey }) {
  const setTypes = useAppStore((s) => s.setTypes);
  const setItems = useAppStore((s) => s.setItems);
  const deleteSettingType = useAppStore((s) => s.deleteSettingType);
  const t = setTypes.find((x) => x.key === typeKey);
  if (!t) return null;
  const cnt = setItems.filter((i) => i.typeKey === typeKey).length;

  const submit = async () => {
    try {
      await deleteSettingType(typeKey);
      closeDialog();
      toast('已删除分类：' + t.label);
    } catch (e) {
      toast(friendlyErr(e));
    }
  };

  return (
    <>
      <div className="dlg-text">确定删除分类「{t.label}」？</div>
      {cnt > 0 && <div className="dlg-hint">该分类下的 {cnt} 条设定也会一并删除。</div>}
      <div className="dlg-actions">
        <button className="cancel" onClick={closeDialog}>取消</button>
        <button className="danger-solid" onClick={submit}>删除</button>
      </div>
    </>
  );
}
