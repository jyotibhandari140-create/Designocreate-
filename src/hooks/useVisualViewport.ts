import { useEffect, useState } from 'react';

export interface VisualViewportState {
  width: number;
  height: number;
  keyboardInset: number;
  isKeyboardOpen: boolean;
  isLandscape: boolean;
}

export function useVisualViewport(): VisualViewportState {
  const readState = (): VisualViewportState => {
    if (typeof window === 'undefined') {
      return {
        width: 390,
        height: 844,
        keyboardInset: 0,
        isKeyboardOpen: false,
        isLandscape: false,
      };
    }
    const vv = window.visualViewport;
    const layoutW = window.innerWidth;
    const layoutH = window.innerHeight;
    const vvH = vv ? vv.height : layoutH;
    const offsetTop = vv ? vv.offsetTop : 0;
    const rawInset = Math.max(0, Math.round(layoutH - vvH - offsetTop));
    // Virtual keyboards on phones typically reduce visual viewport height by >= 120px
    const keyboardInset = rawInset > 100 ? rawInset : 0;

    return {
      width: vv ? Math.round(vv.width) : layoutW,
      height: Math.round(vvH),
      keyboardInset,
      isKeyboardOpen: keyboardInset > 0,
      isLandscape: layoutW > layoutH,
    };
  };

  const [state, setState] = useState<VisualViewportState>(readState);

  useEffect(() => {
    const update = () => setState(readState());
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
    };
  }, []);

  return state;
}
