import { create } from 'zustand';

let toastTimer = null;

export const useUiStore = create((set, get) => ({
  toast: { msg: '', show: false, key: 0 },
  dialog: null,
  dialogOpenedAt: 0,

  showToast(msg) {
    clearTimeout(toastTimer);
    set((s) => ({ toast: { msg: String(msg), show: true, key: s.toast.key + 1 } }));
    toastTimer = setTimeout(() => {
      set((s) => ({ toast: { ...s.toast, show: false } }));
    }, 2400);
  },

  openDialog(type, props = {}, title = '') {
    set({ dialog: { type, props, title }, dialogOpenedAt: Date.now() });
  },

  closeDialog() {
    set({ dialog: null });
  },
}));

export function toast(msg) {
  useUiStore.getState().showToast(msg);
}

export function openDialog(type, props = {}, title = '') {
  useUiStore.getState().openDialog(type, props, title);
}

export function closeDialog() {
  useUiStore.getState().closeDialog();
}
