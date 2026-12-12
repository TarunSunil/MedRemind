import { useEffect, type RefObject } from 'react';
import { attachLiquidGlass, type GlassConfig } from './liquid-glass';

/** React hook: refraction on one large glass surface. Keep `config` stable (module constant) or omit it. */
export function useLiquidGlass(ref: RefObject<HTMLElement | null>, config?: Partial<GlassConfig>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    let cleanup = attachLiquidGlass(el, config);
    const refresh = () => {
      cleanup();
      cleanup = attachLiquidGlass(el, config);
    };
    const observer = new MutationObserver(refresh);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-glass'],
    });
    const reducedTransparency = matchMedia('(prefers-reduced-transparency: reduce)');
    const increasedContrast = matchMedia('(prefers-contrast: more)');
    reducedTransparency.addEventListener('change', refresh);
    increasedContrast.addEventListener('change', refresh);

    return () => {
      observer.disconnect();
      reducedTransparency.removeEventListener('change', refresh);
      increasedContrast.removeEventListener('change', refresh);
      cleanup();
    };
  }, [ref, config]);
}
