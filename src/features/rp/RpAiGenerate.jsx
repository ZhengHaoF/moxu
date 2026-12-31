import { useState } from 'react';
import { useRpStore } from '../../store/rpStore';

const EXAMPLES = [
  {
    label: '雪夜渡口的落魄剑客',
    prompt:
      '雪夜里守渡口的落魄剑客，寡言克制，左手有旧伤，三年前离开故乡，说话带点古意。',
  },
  {
    label: '爱擦杯子的酒肆掌柜',
    prompt:
      '渡口酒肆的掌柜，说话慢，总在擦同一只杯子，知道很多旧事，对客人疏离又心软。',
  },
  {
    label: '笑里藏刀的年轻家主',
    prompt:
      '表面温和有礼、暗中掌控一切的年轻家主，说话滴水不漏，从不把真实想法写在脸上。',
  },
];

export function RpAiGenerate() {
  const open = useRpStore((s) => s.ai.open);
  if (!open) return null;
  return <RpAiGenerateScreen />;
}

function RpAiGenerateScreen() {
  const busy = useRpStore((s) => s.ai.busy);
  const status = useRpStore((s) => s.ai.status);
  const error = useRpStore((s) => s.ai.error);
  const closeAiGenerate = useRpStore((s) => s.closeAiGenerate);
  const cancelAiGenerate = useRpStore((s) => s.cancelAiGenerate);
  const generateCharacterFromPrompt = useRpStore((s) => s.generateCharacterFromPrompt);
  const [prompt, setPrompt] = useState('');

  const run = () => {
    const text = prompt.trim();
    if (!text || busy) return;
    generateCharacterFromPrompt(text);
  };

  return (
    <div className="rp-ai-page" role="dialog" aria-label="AI 生成角色">
      <div className="rp-editor-top">
        <button className="rp-editor-back" onClick={closeAiGenerate}>
          ‹ 返回
        </button>
        <div className="rp-editor-title">AI 生成角色</div>
        <div className="rp-ai-head-spacer" />
      </div>

      <div className="rp-ai-body">
        <div className="rp-ai-intro">
          用一两句话描述你想要的角色：身份、性格、说话方式、与你的关系、故事氛围……AI
          会生成完整角色卡，之后仍可逐项检查修改。
        </div>

        <textarea
          className="rp-ai-textarea"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="例如：雪夜里守渡口的落魄剑客，话少克制，左手有旧伤，说话带点古意……"
          maxLength={4000}
          disabled={busy}
        />

        <div className="rp-ai-chip-label">试试这些描述</div>
        <div className="rp-ai-chips">
          {EXAMPLES.map((eg) => (
            <button
              key={eg.label}
              type="button"
              className="rp-ai-chip"
              disabled={busy}
              onClick={() => setPrompt(eg.prompt)}
            >
              {eg.label}
            </button>
          ))}
        </div>

        {busy && (
          <div className="rp-ai-status">
            <span className="dot" />
            {status || '生成中…'}
          </div>
        )}
        {!busy && status && !error && <div className="rp-ai-status">{status}</div>}
        {error && !busy && <div className="rp-ai-error">{error}</div>}

        <div className="rp-ai-actions">
          {busy ? (
            <button type="button" className="rp-ai-submit stop" onClick={cancelAiGenerate}>
              停止生成
            </button>
          ) : (
            <button
              type="button"
              className="rp-ai-submit"
              onClick={run}
              disabled={!prompt.trim()}
            >
              {prompt.trim() ? '生成角色' : '请先描述角色'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
