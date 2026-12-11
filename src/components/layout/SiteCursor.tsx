import { useSyncExternalStore } from 'react';

import TargetCursor from '@/components/reactbits/TargetCursor';

const CURSOR_MEDIA =
  '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)';
const NATIVE_CURSOR_DIALOG = 'dialog[data-native-cursor][open]';
const CURSOR_TARGETS =
  'a, button, summary, [role="tab"], [role="button"], input[type="range"], .cursor-target';

function subscribe(onChange: () => void) {
  const media = window.matchMedia(CURSOR_MEDIA);
  const dialogs = new MutationObserver(onChange);
  dialogs.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributeFilter: ['open'],
  });
  media.addEventListener('change', onChange);
  document.addEventListener('visibilitychange', onChange);

  return () => {
    dialogs.disconnect();
    media.removeEventListener('change', onChange);
    document.removeEventListener('visibilitychange', onChange);
  };
}

function canRenderCursor() {
  return (
    !document.hidden &&
    window.matchMedia(CURSOR_MEDIA).matches &&
    !document.querySelector(NATIVE_CURSOR_DIALOG)
  );
}

const getServerSnapshot = () => false;

export default function SiteCursor() {
  const enabled = useSyncExternalStore(subscribe, canRenderCursor, getServerSnapshot);
  if (!enabled) return null;

  return (
    <TargetCursor
      targetSelector={CURSOR_TARGETS}
      cursorColor="var(--site-brand)"
      cursorColorOnTarget="var(--site-fg)"
      blendMode="normal"
      size={26}
      cornerSize={10}
      thickness={1.5}
      padding={7}
      spinDuration={5.2}
      hoverDuration={0.22}
      showLabel={false}
      parallaxOn
    />
  );
}
