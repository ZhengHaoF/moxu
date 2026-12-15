export const state = {
  projects: [],
  projectId: null,
  overview: null,
  chapter: null,
  paras: [],
  selectedIdx: -1,
  editing: false,
  setTypes: [],
  setItems: [],
  activeSetType: 'all',
  appSettings: null,
  stream: emptyStream(),
};

export function emptyStream() {
  return { requestId: null, action: null, paraIndex: null, full: '', busy: false, req: null };
}

export function friendlyErr(e) {
  if (typeof e === 'string') return e;
  if (e && typeof e === 'object' && 'message' in e) return String(e.message);
  return String(e);
}

export function countWords(text) {
  return String(text || '').replace(/\s/g, '').length;
}

export function splitParas(content) {
  return String(content || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function toCn(n) {
  const digits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (n <= 10) return n === 10 ? '十' : digits[n];
  if (n < 20) return '十' + digits[n - 10];
  if (n < 100) {
    const t = Math.floor(n / 10);
    const o = n % 10;
    return digits[t] + '十' + (o ? digits[o] : '');
  }
  return String(n);
}

export function typeLabel(key) {
  const t = state.setTypes.find((x) => x.key === key);
  return t ? t.label : '';
}

export function avaClassOf(key) {
  return ['char', 'place', 'item', 'faction'].includes(key) ? key : 'other';
}
