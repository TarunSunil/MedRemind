import { useEffect, type RefObject } from 'react';
import { attachLiquidGlass, type GlassConfig } from './liquid-glass';

/** React hook: refraction on one large glass surface. Keep `config` stable (module constant) or omit it. */
export function useLiquidGlass(ref: RefObject<HTMLElement | null>, config?: Partial<GlassConfig>) {
  useEffect(() => {
    const el = ref.current;
    return el ? attachLiquidGlass(el, config) : undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref]);
}
