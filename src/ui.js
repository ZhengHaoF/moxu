export const $ = (id) => document.getElementById(id);

export function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

let toastTimer = null;
export function toast(msg) {
  const t = $('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

let dlgOpenedAt = 0;
export function openDlg(title, bodyHtml, actions) {
  $('dlgTitle').textContent = title;
  $('dlgBody').innerHTML = bodyHtml;
  const act = $('dlgActions');
  act.innerHTML = '';
  actions.forEach((a) => {
    const b = document.createElement('button');
    b.className = a.cls || 'cancel';
    b.textContent = a.text;
    b.addEventListener('click', a.fn);
    act.appendChild(b);
  });
  $('dlgMask').classList.add('show');
  $('dlg').classList.add('show');
  dlgOpenedAt = Date.now();
}

export function closeDlg() {
  $('dlgMask').classList.remove('show');
  $('dlg').classList.remove('show');
}

// Guard against the click that ends a long-press closing a freshly opened dialog.
export function maybeCloseDlg() {
  if (Date.now() - dlgOpenedAt < 350) return;
  closeDlg();
}

export function focusInput(id) {
  setTimeout(() => {
    const el = $(id);
    if (el) el.focus();
  }, 260);
}
