import { UserSettings } from '../types/renderManifest';

const SETTINGS_KEY = 'loopreel_user_settings_v1';

export const DEFAULT_STRIPE_LINKS = {
  starter: 'https://buy.stripe.com/fZufZhct90zk0Fxbx3eUU00',
  creator_daily: 'https://buy.stripe.com/8x25kDct9a9UgEvasZeUU01',
  agency_pro: 'https://buy.stripe.com/7sY8wPeBhbdY2NF30xeUU02',
  founding_creator:
    'https://buy.stripe.com/fZu6oHal1dm62NF9oVeUU03?prefilled_promo_code=FOUNDING1449',
  single_ai_video: 'https://buy.stripe.com/aFacMXcJX2VL8MncKR4ko04',
} as const;

const LEGACY_SUBSCRIPTION_STRIPE_URLS = new Set<string>([
  'https://buy.stripe.com/8x2bITcJX0ND0fRfX34ko00',
  'https://buy.stripe.com/00wcMXfW967XaUveSZ4ko01',
  'https://buy.stripe.com/14AfZ94dr9k96EfbGN4ko02',
  'https://buy.stripe.com/eVq00b11ffIx4w7cKR4ko03',
]);

function migrateStripeSubscriptionUrl(value: unknown, fallbackUrl: string): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed || LEGACY_SUBSCRIPTION_STRIPE_URLS.has(trimmed)) {
    return fallbackUrl;
  }
  return trimmed;
}

function migratePlanName(value: unknown): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed || /vip\s+storyteller\s+club/i.test(trimmed)) {
    return 'LoopReel Pro';
  }
  return trimmed;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  webhookUrl: '',
  makeWebhookUrl: '',
  elevenLabsApiKey: '',
  elevenLabsVoiceId: '21m00Tcm4TlvDq8ikWAM',
  imageGenProvider: 'gemini',
  imageGenApiKey: '',
  defaultCaptionStyle: 'purple-pill-karaoke',
  defaultVisualStylePreset: '3D Animated Feature',
  youtubeMinSpacingHours: 8,
  youtubeMaxPerDay: 2,
  stripeCheckoutUrl: DEFAULT_STRIPE_LINKS.creator_daily,
  stripeStarterUrl: DEFAULT_STRIPE_LINKS.starter,
  stripeCreatorDailyUrl: DEFAULT_STRIPE_LINKS.creator_daily,
  stripeAgencyProUrl: DEFAULT_STRIPE_LINKS.agency_pro,
  stripeSingleAiVideoUrl: DEFAULT_STRIPE_LINKS.single_ai_video,
  stripePlanName: 'LoopReel Pro',
  stripePriceLabel: 'From $14.99/mo',
  publicAppUrl: 'https://tryloopreel.com',
  bioDestinationType: 'app-landing',
  linkInBioDisplayMode: 'profile-button',
};

export function loadUserSettings(): UserSettings {
  if (typeof localStorage === 'undefined') return DEFAULT_USER_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_USER_SETTINGS;
    const parsed = JSON.parse(raw);
    const migratedPublicAppUrl =
      !parsed.publicAppUrl ||
      parsed.publicAppUrl === 'https://bit.ly/49s45Gx' ||
      parsed.publicAppUrl === 'https://bit.ly/LoopReel' ||
      String(parsed.publicAppUrl).includes('viralloop-studio-video-rendering-pipeline.ai.studio')
        ? DEFAULT_USER_SETTINGS.publicAppUrl
        : parsed.publicAppUrl;
    return {
      ...DEFAULT_USER_SETTINGS,
      ...parsed,
      stripeCheckoutUrl: migrateStripeSubscriptionUrl(
        parsed.stripeCheckoutUrl,
        DEFAULT_USER_SETTINGS.stripeCheckoutUrl || DEFAULT_STRIPE_LINKS.creator_daily
      ),
      stripeStarterUrl: migrateStripeSubscriptionUrl(
        parsed.stripeStarterUrl,
        DEFAULT_USER_SETTINGS.stripeStarterUrl || DEFAULT_STRIPE_LINKS.starter
      ),
      stripeCreatorDailyUrl: migrateStripeSubscriptionUrl(
        parsed.stripeCreatorDailyUrl,
        DEFAULT_USER_SETTINGS.stripeCreatorDailyUrl || DEFAULT_STRIPE_LINKS.creator_daily
      ),
      stripeAgencyProUrl: migrateStripeSubscriptionUrl(
        parsed.stripeAgencyProUrl,
        DEFAULT_USER_SETTINGS.stripeAgencyProUrl || DEFAULT_STRIPE_LINKS.agency_pro
      ),
      stripeSingleAiVideoUrl:
        parsed.stripeSingleAiVideoUrl || DEFAULT_USER_SETTINGS.stripeSingleAiVideoUrl,
      // Align the old shipped default with the cartoon story default; a
      // deliberately chosen non-default style is preserved.
      defaultVisualStylePreset:
        !parsed.defaultVisualStylePreset ||
        parsed.defaultVisualStylePreset === 'Dark Cinematic History' ||
        parsed.defaultVisualStylePreset === 'Modern Cartoon'
          ? DEFAULT_USER_SETTINGS.defaultVisualStylePreset
          : parsed.defaultVisualStylePreset,
      stripePlanName: migratePlanName(parsed.stripePlanName),
      stripePriceLabel: parsed.stripePriceLabel || DEFAULT_USER_SETTINGS.stripePriceLabel,
      publicAppUrl: migratedPublicAppUrl,
      bioDestinationType: parsed.bioDestinationType || DEFAULT_USER_SETTINGS.bioDestinationType,
    };
  } catch {
    return DEFAULT_USER_SETTINGS;
  }
}

export function saveUserSettings(settings: UserSettings): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}
