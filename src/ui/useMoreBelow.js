import { useEffect, useRef } from 'react';

/**
 * Marks a scrolling panel while more of it is hidden below, so the CSS can fade its bottom edge:
 * on a short screen it shows there is more to reach instead of a panel that just stops.
 */
export function useMoreBelow() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const update = () => el.toggleAttribute('data-more', el.scrollHeight - el.scrollTop - el.clientHeight > 4);
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    for (const child of el.children) ro.observe(child);
    return () => { el.removeEventListener('scroll', update); ro.disconnect(); };
  }, []);
  return ref;
}
