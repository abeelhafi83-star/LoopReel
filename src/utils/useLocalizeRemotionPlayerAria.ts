import { useEffect, type RefObject } from 'react';

const EN_TO_ES: Record<string, string> = {
  'Play video': 'Reproducir video',
  'Pause video': 'Pausar video',
  'Mute sound': 'Silenciar sonido',
  'Unmute sound': 'Activar sonido',
  'Enter Fullscreen': 'Pantalla completa',
  'Exit fullscreen': 'Salir de pantalla completa',
};

const ES_TO_EN: Record<string, string> = Object.fromEntries(
  Object.entries(EN_TO_ES).map(([en, es]) => [es, en])
);

function applyAriaTranslations(root: HTMLElement, isEs: boolean): void {
  const map = isEs ? EN_TO_ES : ES_TO_EN;
  const targets = root.querySelectorAll<HTMLElement>('[aria-label], [title]');
  targets.forEach((el) => {
    const aria = el.getAttribute('aria-label');
    if (aria && map[aria] && map[aria] !== aria) {
      el.setAttribute('aria-label', map[aria]);
    }
    const title = el.getAttribute('title');
    if (title && map[title] && map[title] !== title) {
      el.setAttribute('title', map[title]);
    }
  });
}

/**
 * Localizes @remotion/player's built-in English control labels
 * ("Play video", "Pause video", "Mute sound", "Unmute sound",
 * "Enter Fullscreen", "Exit fullscreen") into natural Spanish when ES is active.
 */
export function useLocalizeRemotionPlayerAria(
  containerRef: RefObject<HTMLElement | null>,
  isEs: boolean,
  active = true
): void {
  useEffect(() => {
    if (!active) return;
    const node = containerRef.current;
    if (!node) return;

    applyAriaTranslations(node, isEs);

    const observer = new MutationObserver(() => {
      applyAriaTranslations(node, isEs);
    });
    observer.observe(node, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['aria-label', 'title'],
    });

    return () => observer.disconnect();
  }, [containerRef, isEs, active]);
}
