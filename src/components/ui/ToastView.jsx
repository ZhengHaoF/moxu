import { useUiStore } from '../../store/uiStore';

export function ToastView() {
  const toast = useUiStore((s) => s.toast);
  return (
    <div className={'toast' + (toast.show ? ' show' : '')}>
      {toast.msg}
    </div>
  );
}
