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

export function avaClassOf(key) {
  return ['char', 'place', 'item', 'faction'].includes(key) ? key : 'other';
}

export function detectAction(text) {
  if (/扩写|展开|细节/.test(text)) return '扩写';
  if (/润色|改表达/.test(text)) return '润色';
  if (/改写|换视角|换语气|压缩|拉长/.test(text)) return '改写';
  return '续写';
}

export const COVERS = [
  'linear-gradient(135deg, #2e3b3c, #1a2425)',
  'linear-gradient(135deg, #b4432e, #7f2d1f)',
  'linear-gradient(135deg, #3d5a5b, #243a3b)',
  'linear-gradient(135deg, #a8842c, #77591b)',
  'linear-gradient(135deg, #5a4a8a, #3b3060)',
];
