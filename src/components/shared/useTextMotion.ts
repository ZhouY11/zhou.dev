import { useSyncExternalStore } from 'react';

const MOTION_QUERY = '(prefers-reduced-motion: no-preference)';

function subscribe(onChange: () => void) {
  const query = window.matchMedia(MOTION_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function canAnimate() {
  return typeof IntersectionObserver === 'function' && window.matchMedia(MOTION_QUERY).matches;
}

const serverSnapshot = () => false;

export function useTextMotion() {
  return useSyncExternalStore(subscribe, canAnimate, serverSnapshot);
}
