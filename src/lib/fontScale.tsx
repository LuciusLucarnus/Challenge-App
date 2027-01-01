import React, { createContext, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * Text scale for web. Native text scales by itself (useWindowDimensions's
 * fontScale), but React Native Web text sizes are plain pixels. To follow the
 * browser/system base font size on web, we measure 1rem and use it as scale
 * (clamped to 150%).
 */
const FontScaleContext = createContext(1);

const MAX_SCALE = 1.5;

function measureWebScale(): number {
  if (typeof document === 'undefined') return 1;
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:absolute;visibility:hidden;pointer-events:none;font-size:1rem;line-height:1;';
  probe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(probe);
  const px = parseFloat(window.getComputedStyle(probe).fontSize) || 16;
  probe.remove();
  return Math.min(MAX_SCALE, Math.max(1, px / 16));
}

export function FontScaleProvider({ children }: { children: React.ReactNode }) {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const update = () => setScale(measureWebScale());
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  return (
    <FontScaleContext.Provider value={scale}>
      {children}
    </FontScaleContext.Provider>
  );
}

/** 1 to 1.5 text scale. Always 1 on native, where the OS scales text itself. */
export function useFontScale(): number {
  return useContext(FontScaleContext);
}

export { MAX_SCALE };
