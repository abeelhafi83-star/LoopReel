/**
 * Meta Pixel (Facebook Pixel) Helper for LoopReel Studio
 * Pixel ID: 1880772969741249
 *
 * Safe wrapper around window.fbq with TypeScript declarations.
 * Never sends PII (names, emails, addresses, etc.) in any event parameters.
 */

import type { VerifiedPurchaseConfirmation } from '../data/purchaseFunnelClient';

declare global {
  interface Window {
    fbq?: {
      (
        action: 'track',
        eventName: string,
        params?: Record<string, any>,
        options?: { eventID?: string }
      ): void;
      (action: 'trackCustom', eventName: string, params?: Record<string, any>): void;
      (action: string, ...args: any[]): void;
      loaded?: boolean;
      version?: string;
      queue?: any[];
    };
    _fbq?: any;
  }
}

export const META_PIXEL_ID = '1880772969741249';

const PURCHASE_STORAGE_PREFIX = 'loopreel_fb_purchase_';

/**
 * Safely invoke window.fbq for standard events ('track')
 */
export function fbqTrack(eventName: string, params?: Record<string, any>): void {
  try {
    if (typeof window !== 'undefined' && typeof window.fbq === 'function') {
      if (params) {
        window.fbq('track', eventName, params);
      } else {
        window.fbq('track', eventName);
      }
    }
  } catch (err) {
    // Fail silently so tracking never disrupts core app UX
  }
}

/**
 * Safely invoke window.fbq for custom events ('trackCustom')
 */
export function fbqTrackCustom(eventName: string, params?: Record<string, any>): void {
  try {
    if (typeof window !== 'undefined' && typeof window.fbq === 'function') {
      if (params) {
        window.fbq('trackCustom', eventName, params);
      } else {
        window.fbq('trackCustom', eventName);
      }
    }
  } catch (err) {
    // Fail silently so tracking never disrupts core app UX
  }
}

/**
 * 1. GenerateStory (custom event, trackCustom)
 * Fired only after a story/script is successfully generated.
 * Parameters: duration_seconds (15, 30 or 60), style_preset
 */
export function trackGenerateStory(params: {
  duration_seconds: 15 | 30 | 60 | number;
  style_preset: string;
}): void {
  const duration =
    params.duration_seconds === 15 || params.duration_seconds === 60 ? params.duration_seconds : 30;
  fbqTrackCustom('GenerateStory', {
    duration_seconds: duration,
    style_preset: params.style_preset || 'Cinematic Realism',
  });
}

/**
 * 2. ExportVideo (custom event, trackCustom)
 * Fired only after an MP4 export completes successfully.
 * Parameters: duration_seconds, resolution "1080x1920"
 */
export function trackExportVideo(params: {
  duration_seconds: number;
  resolution?: string;
}): void {
  fbqTrackCustom('ExportVideo', {
    duration_seconds: Math.max(1, Math.round(params.duration_seconds)),
    resolution: params.resolution || '1080x1920',
  });
}

/**
 * 3. InstallPromptShown (custom event, trackCustom)
 * Fired when the iOS or Android install dialog is displayed.
 * Parameter: platform ("ios" or "android")
 */
export function trackInstallPromptShown(platform: 'ios' | 'android'): void {
  fbqTrackCustom('InstallPromptShown', {
    platform,
  });
}

/**
 * 4. InstallPromptClicked (custom event, trackCustom)
 * Fired when the user taps the install button in that dialog.
 * Parameter: platform ("ios" or "android")
 */
export function trackInstallPromptClicked(platform: 'ios' | 'android'): void {
  fbqTrackCustom('InstallPromptClicked', {
    platform,
  });
}

/**
 * 5. InitiateCheckout (standard event, track)
 * Fired when a user opens checkout for a paid plan.
 * Parameters: value (plan price), currency "USD", content_name (plan name)
 */
export function trackInitiateCheckout(params: {
  value: number;
  currency?: string;
  content_name: string;
}): void {
  fbqTrack('InitiateCheckout', {
    value: Number(params.value.toFixed(2)),
    currency: params.currency || 'USD',
    content_name: params.content_name,
  });
}

/**
 * 6. Purchase (standard event, track)
 *
 * Fired only from a server-verified Stripe confirmation. The value, plan,
 * eventID, and owner/test exclusion all come from the server response; URL
 * parameters such as amount/plan/payment=success are never trusted.
 * Dedupe is stored in both sessionStorage and localStorage and the same
 * eventID is passed to Meta for browser/server deduplication.
 */
export function trackVerifiedPurchase(
  purchase: VerifiedPurchaseConfirmation | null | undefined,
  options: { isOwner?: boolean } = {}
): boolean {
  if (!purchase?.eventId || !purchase.shouldTrackPixel) return false;
  if (purchase.isOwner || purchase.isTest || options.isOwner) return false;
  if (purchase.currency !== 'USD' || !Number.isFinite(purchase.value) || purchase.value <= 0) {
    return false;
  }

  const key = `${PURCHASE_STORAGE_PREFIX}${purchase.eventId}`;
  try {
    if (typeof window !== 'undefined') {
      const alreadyTracked =
        window.sessionStorage?.getItem(key) === '1' ||
        window.localStorage?.getItem(key) === '1';
      if (alreadyTracked) return false;
      window.sessionStorage?.setItem(key, '1');
      window.localStorage?.setItem(key, '1');
    }
  } catch {
    // Storage can be restricted; Meta eventID dedupe still applies.
  }

  try {
    if (typeof window !== 'undefined' && typeof window.fbq === 'function') {
      window.fbq(
        'track',
        'Purchase',
        {
          value: Number(purchase.value.toFixed(2)),
          currency: 'USD',
          content_name: purchase.planName,
        },
        { eventID: purchase.eventId }
      );
      return true;
    }
  } catch {
    // Tracking must never disrupt checkout confirmation UX.
  }
  return false;
}
