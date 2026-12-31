import { useEffect } from 'react';
import { exit, onBackButtonPress } from '@tauri-apps/api/app';
import { useAppStore } from '../store/appStore';
import { useRpStore } from '../store/rpStore';
import { closeDialog, toast, useUiStore } from '../store/uiStore';

// 与 toast 展示时长接近：第一次侧滑提示后，在此窗口内再次侧滑即退出
const EXIT_CONFIRM_MS = 2400;
let lastBackAt = 0;
let handling = false;

/** 按最上层优先的顺序处理一次系统返回（Android 侧滑 / 返回键） */
export async function handleBackPress() {
  if (handling) return;
  // 键盘若处于弹出状态，先收起，不消耗本次返回
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();

  if (useUiStore.getState().dialog) {
    lastBackAt = 0;
    closeDialog();
    return;
  }

  const rp = useRpStore.getState();
  if (rp.ai.open) {
    lastBackAt = 0;
    rp.closeAiGenerate();
    return;
  }
  if (rp.editor.open) {
    lastBackAt = 0;
    rp.closeEditor();
    return;
  }
  if (rp.chatOpen) {
    lastBackAt = 0;
    rp.closeChat();
    return;
  }

  const app = useAppStore.getState();
  if (app.outlineAi.open) {
    lastBackAt = 0;
    app.closeOutlineAi();
    return;
  }
  if (app.draft.open) {
    lastBackAt = 0;
    app.closeDraft();
    return;
  }
  if (app.sheetOpen) {
    lastBackAt = 0;
    app.closeSheet();
    return;
  }
  if (app.drawerOpen) {
    lastBackAt = 0;
    app.closeDrawer();
    return;
  }

  if (app.homeView !== 'home') {
    lastBackAt = 0;
    handling = true;
    try {
      await app.showHome();
    } finally {
      handling = false;
    }
    return;
  }

  if (app.homeTab === 'rp') {
    lastBackAt = 0;
    app.setHomeTab('novels');
    return;
  }

  const now = Date.now();
  if (now - lastBackAt <= EXIT_CONFIRM_MS) {
    lastBackAt = 0;
    await exit(0);
  } else {
    lastBackAt = now;
    toast('再次返回退出应用');
  }
}

/** 注册 Android 返回手势监听，接管系统返回 navigation */
export function useBackNavigation() {
  useEffect(() => {
    let disposed = false;
    let listener = null;
    onBackButtonPress(() => {
      void handleBackPress();
    })
      .then((l) => {
        if (disposed) {
          l.unregister?.();
        } else {
          listener = l;
        }
      })
      .catch((e) => console.error('注册返回监听失败', e));
    return () => {
      disposed = true;
      listener?.unregister?.();
    };
  }, []);
}
