import { useRef, useState } from 'react';
import { useAppStore } from '../../store/appStore';
import { SendIcon } from '../../components/ui/Icons';

export function WriterInput() {
  const [text, setText] = useState('');
  const ref = useRef(null);
  const sendWriter = useAppStore((s) => s.sendWriter);
  const chapter = useAppStore((s) => s.chapter);

  const resize = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 80) + 'px';
  };

  const send = () => {
    const t = text.trim();
    if (!t || !chapter) return;
    setText('');
    if (ref.current) ref.current.style.height = 'auto';
    sendWriter(t);
  };

  return (
    <div className="writer-input">
      <textarea
        ref={ref}
        rows={1}
        placeholder="写点什么，或让 AI 续写…"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          resize();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (text.trim() && chapter) send();
          }
        }}
      />
      <button className="send" disabled={!text.trim() || !chapter} onClick={send}>
        <SendIcon />
      </button>
    </div>
  );
}
