import { useEffect, useRef } from 'react';

/** Focus the first dialog input after the opening animation, mirroring the old focusInput delay. */
export function useAutoFocus() {
  const ref = useRef(null);
  useEffect(() => {
    const t = setTimeout(() => {
      if (ref.current) ref.current.focus();
    }, 260);
    return () => clearTimeout(t);
  }, []);
  return ref;
}
