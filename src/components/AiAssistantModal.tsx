import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  RotateCcw,
  Send,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { useAppLanguage } from '../data/i18n';
import { fetchCompactOwnerAnalyticsForLumi } from '../data/ownerLumiAnalytics';

export interface AiAssistantContext {
  currentTitle: string;
  sceneCount: number;
  hasWebhook: boolean;
  hasVoiceover: boolean;
  activeTab?: string;
  activeStep?: number;
  activeStepLabel?: string;
  skitMode?: boolean;
  voiceoverEnabled?: boolean;
  captionsEnabled?: boolean;
  artStyle?: string;
  viralStyleId?: string;
  promptText?: string;
  isRunningPipeline?: boolean;
  renderError?: string;
  lastAudioError?: string;
}

export interface AiAssistantAction {
  type: 'fix_story_mode' | 'reset_stuck_render' | 'open_step' | 'open_tab';
  label: string;
  step?: 1 | 2 | 3 | 4 | 5 | 6;
  tab?: 'scenes' | 'audio' | 'captions' | 'transform' | 'autopilot' | 'dashboard' | 'settings';
}

interface AiAssistantModalProps {
  isOpen: boolean;
  onOpen?: () => void;
  onClose: () => void;
  context: AiAssistantContext;
  onSelectTopic?: (topic: string) => void;
  onRunAction?: (action: AiAssistantAction) => void;
  onFixSilentSkit?: () => void;
  onFixStoryMode?: () => void;
  onResetRender?: () => void;
  onShowToast?: (message: string, type?: 'success' | 'info' | 'error') => void;
  onToast?: (message: string, type?: 'success' | 'info' | 'error') => void;
  aboveBottomNav?: boolean;
  inWizard?: boolean;
  hideFloatingOrb?: boolean;
  authUser?: User | null;
  isVerifiedOwner?: boolean;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  suggestedTopics?: string[];
  actions?: AiAssistantAction[];
  isError?: boolean;
  retryPrompt?: string;
}

const FAB_SIZE = 44;
const MARGIN_X = 8;
const DEFAULT_RIGHT_OFFSET = 14;
const DEFAULT_BOTTOM_OFFSET = 176;
const DEFAULT_BOTTOM_OFFSET_WIZARD = 164;
const MARGIN_TOP = 64;
const MARGIN_BOTTOM_NAV = 176;
const MARGIN_BOTTOM_WIZARD = 164;
const MARGIN_BOTTOM_FLAT = 20;
const DRAG_THRESHOLD_MOUSE_PX = 10;
const DRAG_THRESHOLD_TOUCH_PX = 18;
const POS_STORAGE_KEY = 'loopreel_lumi_pos_v11';
const LEGACY_POS_STORAGE_KEYS = [
  'loopreel_lumi_pos_v10',
  'loopreel_lumi_pos_v9',
  'loopreel_lumi_pos_v8',
  'loopreel_lumi_pos_v7',
  'loopreel_lumi_pos_v6',
  'loopreel_lumi_pos_v5',
  'loopreel_lumi_pos_v4',
  'loopreel_lumi_pos_v3',
  'loopreel_lumi_pos_v2',
  'loopreel_lumi_pos_v1',
] as const;
const GREET_SEEN_KEY = 'loopreel_lumi_greet_seen_v1';

interface BoxRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function getEffectiveBottomMargin(aboveBottomNav: boolean, inWizard = false): number {
  const baseReserve = inWizard
    ? MARGIN_BOTTOM_WIZARD
    : aboveBottomNav
      ? MARGIN_BOTTOM_NAV
      : MARGIN_BOTTOM_FLAT;
  if (typeof window === 'undefined') return baseReserve;
  let reserve = baseReserve;
  // Clear sticky mobile CTA, wizard footer, or bottom nav bar so Lumi never overlaps Continue > or Export MP4
  const stickyEls = document.querySelectorAll<HTMLElement>(
    '[data-testid="sticky-mobile-free-cta-wrap"], [data-testid="bottom-idea-input-bar"], [data-testid="creator-sticky-footer"], [data-testid="preview-bottom-bar"]'
  );
  for (const stickyEl of stickyEls) {
    const r = stickyEl.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && r.top < window.innerHeight) {
      reserve = Math.max(reserve, Math.ceil(window.innerHeight - r.top) + 12);
    }
  }
  return Math.min(reserve, Math.max(MARGIN_BOTTOM_FLAT, window.innerHeight - MARGIN_TOP - FAB_SIZE - 8));
}

function clampOrbPos(
  x: number,
  y: number,
  aboveBottomNav = true,
  inWizard = false
): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 14, y: 72 };
  const maxX = Math.max(MARGIN_X, window.innerWidth - (FAB_SIZE + MARGIN_X));
  const bottomMargin = getEffectiveBottomMargin(aboveBottomNav, inWizard);
  const maxY = Math.max(MARGIN_TOP, window.innerHeight - bottomMargin - FAB_SIZE);
  return {
    x: Math.round(Math.min(Math.max(MARGIN_X, x), maxX)),
    y: Math.round(Math.min(Math.max(MARGIN_TOP, y), maxY)),
  };
}

function collectObstacleRects(): BoxRect[] {
  if (typeof document === 'undefined') return [];
  const selectors = [
    'h1',
    'h2',
    'button',
    'a[href]',
    'input',
    'textarea',
    'select',
    '[role="button"]',
    '[role="tab"]',
    'header',
    'nav',
    '[data-testid="sticky-mobile-free-cta-wrap"]',
    '[data-testid="bottom-idea-input-bar"]',
    '[data-testid="creator-sticky-footer"]',
    '[data-testid="creator-continue-btn"]',
    '[data-testid="creator-footer-export-btn"]',
    '[data-testid="unified-export-1080p-btn"]',
    '[data-testid="preview-bottom-bar"]',
    '[data-testid="hero-honest-label"]',
    '[data-testid="storyboard-honest-label"]',
    '[data-testid="storyboard-scene-pill"]',
    '[data-testid="preview-download-mp4-btn"]',
    '[data-testid="preview-upload-post-btn"]',
    '[data-testid="wizard-generate-story-btn"]',
    '[data-testid="wizard-story-topic-input"]',
    '[data-testid="step1-empty-idea-error"]',
  ].join(',');
  const rects: BoxRect[] = [];
  const els = document.querySelectorAll<HTMLElement>(selectors);
  for (const el of els) {
    if (el.closest('[data-testid="lumi-floating-wrap"]')) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    if (r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth) {
      continue;
    }
    rects.push({
      left: r.left - 6,
      top: r.top - 6,
      right: r.right + 6,
      bottom: r.bottom + 6,
    });
  }
  return rects;
}

function computeOverlapArea(x: number, y: number, obstacles: BoxRect[]): number {
  const right = x + FAB_SIZE;
  const bottom = y + FAB_SIZE;
  let total = 0;
  for (const o of obstacles) {
    const ix = Math.max(0, Math.min(right, o.right) - Math.max(x, o.left));
    if (ix <= 0) continue;
    const iy = Math.max(0, Math.min(bottom, o.bottom) - Math.max(y, o.top));
    if (iy > 0) total += ix * iy;
  }
  return total;
}

function findNonOverlappingOrbPos(
  preferred: { x: number; y: number },
  aboveBottomNav = true,
  inWizard = false
): { x: number; y: number } {
  if (typeof window === 'undefined') return preferred;
  const clamped = clampOrbPos(preferred.x, preferred.y, aboveBottomNav, inWizard);
  const obstacles = collectObstacleRects();
  if (computeOverlapArea(clamped.x, clamped.y, obstacles) === 0) {
    return clamped;
  }

  const rightX = Math.max(MARGIN_X, window.innerWidth - FAB_SIZE - DEFAULT_RIGHT_OFFSET);
  const bottomMargin = getEffectiveBottomMargin(aboveBottomNav, inWizard);
  const maxY = Math.max(MARGIN_TOP, window.innerHeight - bottomMargin - FAB_SIZE);
  // Keep scanning in the lower half first so Lumi never jumps up onto top hero titles or header
  const minScanY = Math.min(maxY, Math.max(MARGIN_TOP, Math.round(window.innerHeight * 0.45)));

  const candidates: Array<{ x: number; y: number }> = [];
  const xColumns = [rightX, MARGIN_X + 8];
  // Scan vertically every 20px from bottom-right upward
  for (let y = maxY; y >= minScanY; y -= 20) {
    for (const x of xColumns) {
      candidates.push(clampOrbPos(x, y, aboveBottomNav, inWizard));
    }
  }
  candidates.push(clampOrbPos(rightX, maxY, aboveBottomNav, inWizard));

  let best = clamped;
  let bestScore = computeOverlapArea(clamped.x, clamped.y, obstacles);

  for (const cand of candidates) {
    const overlap = computeOverlapArea(cand.x, cand.y, obstacles);
    if (overlap === 0) {
      return cand;
    }
    if (overlap < bestScore) {
      bestScore = overlap;
      best = cand;
    }
  }
  return best;
}

function getDefaultOrbPos(aboveBottomNav = true, inWizard = false): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 320, y: 520 };
  const bottomOffset = inWizard
    ? DEFAULT_BOTTOM_OFFSET_WIZARD
    : aboveBottomNav
      ? DEFAULT_BOTTOM_OFFSET
      : MARGIN_BOTTOM_FLAT;
  const preferredX = Math.max(MARGIN_X, window.innerWidth - FAB_SIZE - DEFAULT_RIGHT_OFFSET);
  const preferredY = Math.max(MARGIN_TOP, window.innerHeight - FAB_SIZE - bottomOffset);
  return clampOrbPos(preferredX, preferredY, aboveBottomNav, inWizard);
}

function purgeLegacyOrbPositions() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    for (const legacyKey of LEGACY_POS_STORAGE_KEYS) {
      window.localStorage.removeItem(legacyKey);
    }
  } catch {
    // ignore storage errors
  }
}

function loadSavedOrbPos(aboveBottomNav = true, inWizard = false): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 320, y: 520 };
  purgeLegacyOrbPositions();
  // Always start Lumi cleanly above the wizard footer on mobile instead of reusing a home/desktop position
  if (inWizard) {
    return getDefaultOrbPos(aboveBottomNav, true);
  }
  try {
    const raw = localStorage.getItem(POS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
        return clampOrbPos(parsed.x, parsed.y, aboveBottomNav, inWizard);
      }
    }
  } catch {
    // ignore storage errors
  }
  return getDefaultOrbPos(aboveBottomNav, inWizard);
}

function saveOrbPos(pos: { x: number; y: number }) {
  try {
    localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(pos));
  } catch {
    // ignore storage errors
  }
}

/** Animated LoopReel cinema-helper mascot ("Lumi") with blinking eyes, pulsing reel-spark, and friendly wave */
const LumiMascot: React.FC<{
  className?: string;
  mood?: 'idle' | 'thinking';
  showWave?: boolean;
}> = ({ className = 'h-10 w-10', mood = 'idle', showWave = false }) => {
  const uid = React.useId().replace(/:/g, '');
  const shellGradId = `lumiShell_${uid}`;
  const visorGradId = `lumiVisor_${uid}`;
  const sparkGradId = `lumiSpark_${uid}`;

  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={shellGradId} x1="12" y1="12" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5A08B" />
          <stop offset="50%" stopColor="#E06D53" />
          <stop offset="100%" stopColor="#B84B34" />
        </linearGradient>
        <linearGradient id={visorGradId} x1="18" y1="22" x2="46" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E222E" />
          <stop offset="100%" stopColor="#0B0C10" />
        </linearGradient>
        <radialGradient id={sparkGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFF7F4" />
          <stop offset="55%" stopColor="#F28B74" />
          <stop offset="100%" stopColor="#E06D53" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Top glowing story-spark antenna */}
      <line
        x1="32"
        y1="17"
        x2="32"
        y2="11"
        stroke="#F28B74"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <g className="lumi-antenna">
        <circle cx="32" cy="8.5" r="5.5" fill={`url(#${sparkGradId})`} />
        <path
          d="M32 3.8L33.2 7.1L36.5 8.3L33.2 9.5L32 12.8L30.8 9.5L27.5 8.3L30.8 7.1L32 3.8Z"
          fill="#FFF7F4"
        />
      </g>

      {/* Director/helper headset ear-reels */}
      <rect x="7.5" y="28" width="5.5" height="13" rx="2.75" fill="#2A2E3B" stroke="#E06D53" strokeWidth="1.4" />
      <rect x="51" y="28" width="5.5" height="13" rx="2.75" fill="#2A2E3B" stroke="#E06D53" strokeWidth="1.4" />
      {/* Tiny headset mic arm so users instantly recognize a friendly helper */}
      <path
        d="M52.5 39.5C52.5 44.5 47.5 47.8 41.5 48.2"
        stroke="#F28B74"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="40.5" cy="48.3" r="1.9" fill="#FFF7F4" />

      {/* Main rounded terracotta-coral bot head */}
      <rect
        x="12"
        y="16.5"
        width="40"
        height="34.5"
        rx="15"
        fill={`url(#${shellGradId})`}
      />
      {/* Top glossy highlight rim */}
      <path
        d="M21 19.5H43"
        stroke="#FFF7F4"
        strokeOpacity="0.45"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Dark obsidian visor face */}
      <rect
        x="16.5"
        y="22.5"
        width="31"
        height="22.5"
        rx="10.5"
        fill={`url(#${visorGradId})`}
        stroke="#0D0E12"
        strokeOpacity="0.5"
        strokeWidth="1"
      />

      {/* Expressive eyes (blink naturally when idle, scan smoothly when thinking) */}
      <g className={mood === 'thinking' ? 'lumi-thinking-eyes' : 'lumi-blink'}>
        {/* Left eye */}
        <ellipse cx="25.2" cy="32.2" rx="3.1" ry="3.6" fill="#F5F5F7" />
        <circle cx="26.2" cy="31" r="1.15" fill="#F28B74" />
        {/* Right eye */}
        <ellipse cx="38.8" cy="32.2" rx="3.1" ry="3.6" fill="#F5F5F7" />
        <circle cx="39.8" cy="31" r="1.15" fill="#F28B74" />
      </g>

      {/* Soft warm coral cheek blushes */}
      <ellipse cx="21.5" cy="37.2" rx="2.3" ry="1.15" fill="#F28B74" fillOpacity="0.45" />
      <ellipse cx="42.5" cy="37.2" rx="2.3" ry="1.15" fill="#F28B74" fillOpacity="0.45" />

      {/* Friendly smile (or thoughtful little oval when thinking) */}
      {mood === 'thinking' ? (
        <ellipse cx="32" cy="39.2" rx="2.2" ry="1.6" fill="#F28B74" />
      ) : (
        <path
          d="M27.8 38.2C29.1 40.3 34.9 40.3 36.2 38.2"
          stroke="#F5F5F7"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      )}

      {/* Subtle LoopReel infinity emblem on chin */}
      <path
        d="M29.4 47.4C28.4 47.4 27.8 48 27.8 48.7C27.8 49.4 28.4 50 29.4 50C30.4 50 31.1 49.1 32 48.7C32.9 48.3 33.6 47.4 34.6 47.4C35.6 47.4 36.2 48 36.2 48.7C36.2 49.4 35.6 50 34.6 50C33.6 50 32.9 49.1 32 48.7C31.1 48.3 30.4 47.4 29.4 47.4Z"
        stroke="#FFF7F4"
        strokeOpacity="0.85"
        strokeWidth="1.25"
        strokeLinecap="round"
      />

      {/* Optional cute waving helper hand on floating orb */}
      {showWave && (
        <g className="lumi-wave-hand">
          <circle cx="56" cy="49" r="4.2" fill="#F28B74" stroke="#0D0E12" strokeWidth="1.4" />
          <circle cx="57.2" cy="47.8" r="1.2" fill="#FFF7F4" fillOpacity="0.8" />
        </g>
      )}
    </svg>
  );
};

export const AiAssistantModal: React.FC<AiAssistantModalProps> = ({
  isOpen,
  onOpen,
  onClose,
  context,
  onSelectTopic,
  onRunAction,
  onFixSilentSkit,
  onFixStoryMode,
  onResetRender,
  onShowToast,
  onToast,
  aboveBottomNav = true,
  inWizard = false,
  hideFloatingOrb = false,
  authUser,
  isVerifiedOwner = false,
}) => {
  const notifyToast = onShowToast || onToast;
  const { copy, lang } = useAppLanguage();
  const ownerAdvisorActive = Boolean(isVerifiedOwner && authUser);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [dynamicQuickReplies, setDynamicQuickReplies] = useState<string[] | null>(null);
  const welcomeContent = ownerAdvisorActive
    ? `${copy.lumi.welcome}\n\nOwner Advisor active — ask me where visitors are stopping, why exit feedback is low, or to review live traffic, conversions, and AI spend.`
    : copy.lumi.welcome;
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      content: welcomeContent,
    },
  ]);

  // Keep welcome message synced with active language / owner status when it's the only message
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [{ ...prev[0], content: welcomeContent }];
      }
      return prev;
    });
  }, [welcomeContent]);

  // Warm cached owner traffic & feedback summary when verified owner opens Lumi
  useEffect(() => {
    if (!isOpen || !ownerAdvisorActive || !authUser) return;
    void fetchCompactOwnerAnalyticsForLumi({
      ownerUid: authUser.uid,
      ownerDisplayName: authUser.displayName,
    }).catch(() => {});
  }, [isOpen, ownerAdvisorActive, authUser]);

  // Clamped 2D orb position — unified left/top only (never mixing transform + left/top)
  const [orbPos, setOrbPos] = useState<{ x: number; y: number }>(() =>
    loadSavedOrbPos(aboveBottomNav, inWizard)
  );
  const [isDragging, setIsDragging] = useState(false);
  const [showHelperCue, setShowHelperCue] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(GREET_SEEN_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const orbRef = useRef<HTMLButtonElement | null>(null);
  const orbWrapRef = useRef<HTMLDivElement | null>(null);
  const suppressNextClickUntilRef = useRef<number>(0);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    pointerType: string;
    startClientX: number;
    startClientY: number;
    startPosX: number;
    startPosY: number;
    currentX: number;
    currentY: number;
    moved: boolean;
  } | null>(null);

  const dismissHelperCue = useCallback(() => {
    setShowHelperCue(false);
    try {
      window.sessionStorage.setItem(GREET_SEEN_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (isOpen && showHelperCue) {
      dismissHelperCue();
    }
  }, [isOpen, showHelperCue, dismissHelperCue]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const resetPosition = useCallback(() => {
    const def = getDefaultOrbPos(aboveBottomNav, inWizard);
    setOrbPos(def);
    saveOrbPos(def);
    notifyToast?.(copy.lumi.resetToast, 'info');
  }, [aboveBottomNav, inWizard, copy.lumi.resetToast, notifyToast]);

  // Continuously keep Lumi clear of buttons, CTAs, nav bars & viewport edges
  const ensureSafePosition = useCallback(() => {
    if (dragRef.current?.active) return;
    setOrbPos((prev) => {
      const base = inWizard ? getDefaultOrbPos(aboveBottomNav, true) : prev;
      const safe = findNonOverlappingOrbPos(base, aboveBottomNav, inWizard);
      if (safe.x === prev.x && safe.y === prev.y) return prev;
      return safe;
    });
  }, [aboveBottomNav, inWizard]);

  useEffect(() => {
    if (isOpen || hideFloatingOrb) return;
    let rafId = window.requestAnimationFrame(() => ensureSafePosition());
    const settleTimer = window.setTimeout(() => ensureSafePosition(), 180);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
    };
  }, [
    isOpen,
    hideFloatingOrb,
    inWizard,
    context.activeTab,
    context.activeStep,
    ensureSafePosition,
  ]);

  // Clamp & avoid interactive controls on resize/scroll + listen for open / reset events
  useEffect(() => {
    let scrollTimer: number | null = null;
    const onResize = () => {
      setOrbPos((prev) => {
        const safe = findNonOverlappingOrbPos(prev, aboveBottomNav, inWizard);
        saveOrbPos(safe);
        return safe;
      });
    };
    const onScroll = () => {
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        ensureSafePosition();
      }, 110);
    };
    const onOpenEvent = () => onOpen?.();
    const onResetEvent = () => resetPosition();

    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('loopreel:open-lumi', onOpenEvent);
    window.addEventListener('loopreel:reset-lumi-pos', onResetEvent);
    return () => {
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('loopreel:open-lumi', onOpenEvent);
      window.removeEventListener('loopreel:reset-lumi-pos', onResetEvent);
    };
  }, [aboveBottomNav, inWizard, ensureSafePosition, onOpen, resetPosition]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const openLumiSheet = useCallback(() => {
    dismissHelperCue();
    onOpen?.();
  }, [dismissHelperCue, onOpen]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      pointerType: e.pointerType || 'mouse',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPosX: orbPos.x,
      startPosY: orbPos.y,
      currentX: orbPos.x,
      currentY: orbPos.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragRef.current;
    if (!st || !st.active || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startClientX;
    const dy = e.clientY - st.startClientY;
    const threshold =
      st.pointerType === 'touch' ? DRAG_THRESHOLD_TOUCH_PX : DRAG_THRESHOLD_MOUSE_PX;
    if (!st.moved && Math.hypot(dx, dy) >= threshold) {
      st.moved = true;
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors on touch browsers
      }
    }
    if (st.moved) {
      const clamped = clampOrbPos(st.startPosX + dx, st.startPosY + dy, aboveBottomNav, inWizard);
      st.currentX = clamped.x;
      st.currentY = clamped.y;
      if (orbWrapRef.current) {
        orbWrapRef.current.style.left = `${clamped.x}px`;
        orbWrapRef.current.style.top = `${clamped.y}px`;
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    if (st.moved) {
      suppressNextClickUntilRef.current = Date.now() + 350;
      const safe = findNonOverlappingOrbPos(
        clampOrbPos(st.currentX, st.currentY, aboveBottomNav, inWizard),
        aboveBottomNav,
        inWizard
      );
      setOrbPos(safe);
      saveOrbPos(safe);
    } else {
      // Suppress duplicate native click after opening cleanly on pointerup
      suppressNextClickUntilRef.current = Date.now() + 350;
      openLumiSheet();
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const handleOrbClick = () => {
    if (Date.now() < suppressNextClickUntilRef.current) return;
    openLumiSheet();
  };

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || isLoading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    const nextHistory = [...messages.filter((m) => !m.isError), userMsg];
    setMessages(nextHistory);
    setInput('');
    setIsLoading(true);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      let ownerAnalytics: unknown = undefined;

      if (authUser) {
        try {
          const idToken = await authUser.getIdToken();
          if (idToken) {
            headers.Authorization = `Bearer ${idToken}`;
          }
        } catch {
          // Proceed without auth header if token lookup fails transiently
        }
      }

      if (ownerAdvisorActive && authUser) {
        ownerAnalytics = await fetchCompactOwnerAnalyticsForLumi({
          ownerUid: authUser.uid,
          ownerDisplayName: authUser.displayName,
        }).catch(() => undefined);
      }

      const res = await fetch('/api/ai-assistant', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: trimmed,
          prompt: trimmed,
          language: lang,
          history: nextHistory
            .filter((m) => m.id !== 'welcome')
            .slice(-10)
            .map((m) => ({ role: m.role, content: m.content, text: m.content })),
          context,
          ...(ownerAnalytics ? { ownerAnalytics } : {}),
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || typeof data?.reply !== 'string' || !data.reply.trim()) {
        throw new Error(
          (typeof data?.error === 'string' && data.error.trim()) ||
            'Lumi could not connect right now. Please try again.'
        );
      }

      const topicsFromServer = Array.isArray(data.suggestedTopics)
        ? data.suggestedTopics.filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0)
        : typeof data.suggestedTopic === 'string' && data.suggestedTopic.trim()
        ? [data.suggestedTopic.trim()]
        : undefined;

      if (Array.isArray(data.quickReplies) && data.quickReplies.length > 0) {
        setDynamicQuickReplies(
          data.quickReplies
            .filter((q: unknown): q is string => typeof q === 'string' && q.trim().length > 0)
            .slice(0, 3)
        );
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply.trim(),
          suggestedTopics: topicsFromServer && topicsFromServer.length > 0 ? topicsFromServer : undefined,
          actions: Array.isArray(data?.actions) ? data.actions : undefined,
        },
      ]);
    } catch (err: any) {
      const errMessage =
        typeof err?.message === 'string' && err.message.trim()
          ? err.message.trim()
          : 'Lumi could not connect right now. Please try again.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: errMessage,
          isError: true,
          retryPrompt: trimmed,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const starterChips =
    dynamicQuickReplies && dynamicQuickReplies.length > 0
      ? dynamicQuickReplies
      : ownerAdvisorActive
      ? [
          'Where are visitors stopping?',
          "Why aren't people giving feedback?",
          'Review traffic, spend & conversions',
        ]
      : [copy.lumi.chip1, copy.lumi.chip2, copy.lumi.chip3];

  const isOnRightHalf =
    typeof window !== 'undefined' ? orbPos.x + FAB_SIZE / 2 > window.innerWidth / 2 : true;

  return (
    <>
      {/* Clamped 2D Movable Animated Helper Mascot ("Lumi") */}
      {!isOpen && !hideFloatingOrb && (
        <div
          ref={orbWrapRef}
          data-testid="lumi-floating-wrap"
          data-bottom-reserve={inWizard ? DEFAULT_BOTTOM_OFFSET_WIZARD : DEFAULT_BOTTOM_OFFSET}
          data-right-offset={DEFAULT_RIGHT_OFFSET}
          style={{
            position: 'fixed',
            left: `${orbPos.x}px`,
            top: `${orbPos.y}px`,
            width: `${FAB_SIZE}px`,
            height: `${FAB_SIZE}px`,
          }}
          className="z-[30] select-none"
        >
          {/* Friendly auto-positioned "Ask Lumi" helper cue only on wide desktop gutters */}
          {showHelperCue && !isDragging && (
            <button
              type="button"
              onClick={() => {
                dismissHelperCue();
                onOpen?.();
              }}
              aria-label={
                lang === 'es' ? `Abrir asistente ${copy.lumi.name}` : `Open ${copy.lumi.name} helper`
              }
              className={`lumi-greet-pop hidden xl:inline-flex items-center max-w-[168px] truncate absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded-2xl border border-[#E06D53]/45 bg-[#171920]/95 px-2.5 py-1.5 text-xs font-semibold text-[#F5F5F7] shadow-[0_8px_24px_rgba(0,0,0,0.55)] backdrop-blur-md transition hover:border-[#F28B74] hover:bg-[#1E212B] cursor-pointer ${
                isOnRightHalf ? 'right-[calc(100%+10px)]' : 'left-[calc(100%+10px)]'
              }`}
            >
              <span className="text-[#F28B74] font-bold">{copy.lumi.name}</span>
              <span className="mx-1 text-[#9CA3AF]">·</span>
              <span className="truncate">
                {ownerAdvisorActive
                  ? lang === 'es'
                    ? 'Asesor'
                    : 'Owner Advisor'
                  : lang === 'es'
                    ? '¿Ayuda?'
                    : 'Need help?'}
              </span>
            </button>
          )}

          {/* Soft breathing warm aura behind Lumi */}
          <span
            aria-hidden="true"
            className="lumi-aura pointer-events-none absolute -inset-1 rounded-full bg-gradient-to-br from-[#F28B74]/30 via-[#E06D53]/20 to-transparent blur-md"
          />

          <button
            ref={orbRef}
            type="button"
            data-testid="lumi-floating-orb"
            aria-label={`${copy.lumi.name} — ${copy.lumi.subtitle}`}
            onClick={handleOrbClick}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            style={{
              width: `${FAB_SIZE}px`,
              height: `${FAB_SIZE}px`,
              touchAction: 'none',
            }}
            className="relative flex items-center justify-center rounded-[18px] rounded-br-[7px] opacity-92 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F28B74] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D0E12] cursor-pointer active:scale-95 transition"
          >
            <span className="lumi-float flex h-full w-full items-center justify-center rounded-[18px] rounded-br-[7px] bg-gradient-to-br from-[#F28B74] via-[#E06D53] to-[#B84B34] p-[1.5px] shadow-[0_8px_22px_rgba(0,0,0,0.55),0_0_14px_rgba(224,109,83,0.34)] transition-shadow hover:shadow-[0_10px_28px_rgba(224,109,83,0.52)]">
              <span className="flex h-full w-full items-center justify-center rounded-[16.5px] rounded-br-[5.5px] bg-[#14161D]/95 backdrop-blur-md">
                <LumiMascot className="h-[36px] w-[36px]" mood="idle" showWave />
              </span>
            </span>
          </button>
        </div>
      )}

      {/* Lumi Chat Sheet (z-[60], pb-28 clearance above bottom bar) */}
      {isOpen && (
        <div
          data-testid="lumi-chat-sheet"
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-end sm:justify-end sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={copy.lumi.name}
          onClick={onClose}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="lr-sheet-up flex max-h-[82dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border border-[#262934] bg-[#171920] shadow-2xl sm:mb-20 sm:rounded-[28px]"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[#262934] px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl rounded-br-md bg-gradient-to-br from-[#F28B74] via-[#E06D53] to-[#B84B34] p-[1.5px] shadow-[0_4px_14px_rgba(224,109,83,0.3)]">
                  <span className="flex h-full w-full items-center justify-center rounded-[14px] rounded-br-[4px] bg-[#0D0E12]">
                    <LumiMascot
                      className="h-9 w-9"
                      mood={isLoading ? 'thinking' : 'idle'}
                    />
                  </span>
                </span>
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-[#F5F5F7] leading-tight">
                    {copy.lumi.name}
                  </h2>
                  <p className="text-xs font-medium text-[#9CA3AF] leading-snug">
                    {ownerAdvisorActive
                      ? `${copy.lumi.subtitle} · ${lang === 'es' ? 'Asesor del Dueño' : 'Owner Advisor'}`
                      : copy.lumi.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-testid="lumi-reset-pos-btn"
                  title={copy.lumi.resetPosition}
                  onClick={resetPosition}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[#262934] bg-[#0D0E12] text-[#9CA3AF] transition hover:border-[#E06D53]/50 hover:text-[#F5F5F7] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={copy.lumi.close}
                  onClick={onClose}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[#262934] bg-[#0D0E12] text-[#9CA3AF] transition hover:text-[#F5F5F7] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[88%] whitespace-pre-line rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-gradient-to-r from-[#E06D53] to-[#D97757] text-[#F5F5F7]'
                        : msg.isError
                        ? 'border border-red-500/40 bg-red-950/30 text-red-200'
                        : 'border border-[#262934] bg-[#0D0E12] text-[#F5F5F7]'
                    }`}
                  >
                    {msg.content}
                  </div>

                  {msg.isError && msg.retryPrompt && (
                    <button
                      type="button"
                      onClick={() => void sendMessage(msg.retryPrompt)}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-[#E06D53]/40 bg-[#E06D53]/12 px-3 py-1.5 text-xs font-semibold text-[#F5F5F7] transition hover:bg-[#E06D53]/20 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-[#E06D53]" />
                      <span>{lang === 'es' ? 'Reintentar' : 'Retry'}</span>
                    </button>
                  )}

                  {msg.suggestedTopics && msg.suggestedTopics.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 max-w-[92%]">
                      {msg.suggestedTopics.map((topic, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            onSelectTopic?.(topic);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E06D53]/40 bg-[#E06D53]/12 px-3 py-2 text-start text-xs font-semibold text-[#F5F5F7] transition hover:bg-[#E06D53]/20 cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#E06D53]" />
                          <span>{topic}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {msg.actions && msg.actions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {msg.actions.map((act, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            if (act.type === 'fix_story_mode') {
                              onFixStoryMode?.();
                            } else if (act.type === 'reset_stuck_render') {
                              onResetRender?.();
                            } else if (onRunAction) {
                              onRunAction(act);
                            } else {
                              onFixSilentSkit?.();
                            }
                            onClose();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#262934] bg-[#1E212B] px-3 py-2 text-xs font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/50 cursor-pointer"
                        >
                          {act.type === 'fix_story_mode' ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#E06D53]" />
                          ) : (
                            <Wrench className="h-3.5 w-3.5 text-[#E06D53]" />
                          )}
                          <span>{act.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {isLoading && (
                <div className="inline-flex items-center gap-2 rounded-2xl border border-[#262934] bg-[#0D0E12] px-3.5 py-2 text-sm text-[#9CA3AF]">
                  <LumiMascot className="h-6 w-6 shrink-0" mood="thinking" />
                  <span>{copy.lumi.name}…</span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* 3 Translated Starter Chips */}
            <div className="flex flex-wrap gap-2 border-t border-[#262934]/70 px-4 pt-3">
              {starterChips.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  data-testid={`lumi-chip-${idx}`}
                  onClick={() => void sendMessage(chip)}
                  className="rounded-full border border-[#262934] bg-[#0D0E12] px-3.5 py-2 text-xs font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/60 cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Input Form with pb-28 clearance on mobile so bottom bar never overlaps */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage();
              }}
              className="flex items-center gap-2 px-4 pt-3 pb-28 sm:pb-4"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  ownerAdvisorActive
                    ? lang === 'es'
                      ? 'Pregunta a Lumi sobre tráfico, caídas o historias...'
                      : 'Ask Lumi about traffic, drop-offs, feedback, or stories...'
                    : copy.lumi.placeholder
                }
                className="min-h-[48px] flex-1 rounded-2xl border border-[#262934] bg-[#0D0E12] px-4 text-base text-[#F5F5F7] outline-none placeholder:text-[#9CA3AF]/60 focus:border-[#E06D53]"
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                aria-label={lang === 'es' ? 'Enviar' : 'Send'}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] text-[#F5F5F7] transition hover:brightness-105 disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-5 w-5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
