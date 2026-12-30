import type { ViralSkitSceneTemplate, ViralSkitTemplate } from './viralSkitPresets.ts';

/**
 * Lane A (True Animal Heroes) Autopilot Schedule, Spend Cap & Approval Policy.
 *
 * Schedule (America/New_York by default):
 * - Tuesday & Friday: 1 True AI Animation story reel (~$6.01 target, 40s max video,
 *   strict single-attempt cap — ZERO automatic retries) using our
 *   High-Stakes Unlikely Animal Bond (3D Pixar True Story) blueprint.
 * - Monday, Wednesday, Thursday, Saturday, Sunday: 1 standard 3D Pixar AI Images +
 *   Smooth Camera Motion story reel (~$0.16 target, 0 True AI / Veo clips).
 *
 * Guardrails:
 * - Zero Auto-Posting: Every generated autopilot video is saved to the Owner
 *   Dashboard Ready Queue as "Pending Owner Approval" until an explicit owner click.
 * - Hard Daily Automated Spend Cap: MAX_DAILY_CRON_GEMINI_USD = $7.00 blocks any
 *   background/cron generation once automated daily Gemini spend reaches $7.00.
 * - Caption CTA: "Made with LoopReel — try 1 video free at tryloopreel.com"
 */

export const MAX_DAILY_CRON_GEMINI_USD = 7.0;
export const LANE_A_TRUE_ANIMATION_TARGET_USD = 6.01;
export const LANE_A_IMAGE_MOTION_TARGET_USD = 0.16;
export const MAX_LANE_A_TRUE_ANIMATION_VIDEO_SECONDS = 40; // 5 x 8s = 40s x $0.15/s = $6.00 + ~$0.01 TTS/script = ~$6.01

export const AUTOPILOT_CAPTION_CTA =
  'Made with LoopReel — try 1 video free at tryloopreel.com';

export const PENDING_OWNER_APPROVAL_STATUS = 'pending_owner_approval' as const;
export const PENDING_OWNER_APPROVAL_LABEL = 'Pending Owner Approval' as const;

export const HIGH_STAKES_UNLIKELY_ANIMAL_BOND_BLUEPRINT_ID =
  'high-stakes-unlikely-animal-bond-3d-pixar' as const;
export const HIGH_STAKES_UNLIKELY_ANIMAL_BOND_BLUEPRINT_LABEL =
  'High-Stakes Unlikely Animal Bond (3D Pixar True Story)' as const;

export type ShortWeekday = 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';

export const LANE_A_TRUE_ANIMATION_WEEKDAYS: readonly ShortWeekday[] = ['Tue', 'Fri'];
export const LANE_A_IMAGE_MOTION_WEEKDAYS: readonly ShortWeekday[] = [
  'Mon',
  'Wed',
  'Thu',
  'Sat',
  'Sun',
];

export type LaneADailyMode = 'true_animation' | 'image_motion';

export interface LaneADailyPlan {
  weekday: ShortWeekday;
  timezone: string;
  mode: LaneADailyMode;
  fullAnimatedVideo: boolean;
  veoClipsAllowed: number;
  maxTrueAnimationVideoSeconds: number;
  targetCostUsd: number;
  maxAttemptsPerDay: 1;
  allowAutoRetry: false;
  blueprintId: string;
  blueprintLabel: string;
  visualStyle: '3D Pixar';
  approvalStatus: typeof PENDING_OWNER_APPROVAL_STATUS;
  approvalLabel: typeof PENDING_OWNER_APPROVAL_LABEL;
  autoPostAllowed: false;
}

const VALID_WEEKDAYS = new Set<ShortWeekday>([
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
]);

export function getShortWeekdayInTimezone(
  timezone = 'America/New_York',
  date = new Date()
): ShortWeekday {
  try {
    const raw = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone || 'America/New_York',
      weekday: 'short',
    }).format(date);
    const short = raw.slice(0, 3) as ShortWeekday;
    if (VALID_WEEKDAYS.has(short)) return short;
  } catch {
    // Fall back to America/New_York or UTC
  }
  const utcMap: ShortWeekday[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return utcMap[date.getUTCDay()] || 'Mon';
}

/**
 * Resolves today's Lane A schedule in the configured timezone (default America/New_York):
 * - Tue & Fri -> 1 True AI Animation (~$6.01, 40s max video, single attempt, NO auto-retry)
 *   using High-Stakes Unlikely Animal Bond (3D Pixar True Story).
 * - Mon/Wed/Thu/Sat/Sun -> 1 standard 3D Pixar AI Images + Smooth Camera Motion
 *   (~$0.16, 0 True AI / Veo clips).
 */
export function resolveLaneADailyPlan(options?: {
  date?: Date;
  timezone?: string;
}): LaneADailyPlan {
  const timezone = options?.timezone?.trim() || 'America/New_York';
  const weekday = getShortWeekdayInTimezone(timezone, options?.date || new Date());
  const isTrueAnimationDay = LANE_A_TRUE_ANIMATION_WEEKDAYS.includes(weekday);

  if (isTrueAnimationDay) {
    return {
      weekday,
      timezone,
      mode: 'true_animation',
      fullAnimatedVideo: true,
      veoClipsAllowed: 5,
      maxTrueAnimationVideoSeconds: MAX_LANE_A_TRUE_ANIMATION_VIDEO_SECONDS,
      targetCostUsd: LANE_A_TRUE_ANIMATION_TARGET_USD,
      maxAttemptsPerDay: 1,
      allowAutoRetry: false,
      blueprintId: HIGH_STAKES_UNLIKELY_ANIMAL_BOND_BLUEPRINT_ID,
      blueprintLabel: HIGH_STAKES_UNLIKELY_ANIMAL_BOND_BLUEPRINT_LABEL,
      visualStyle: '3D Pixar',
      approvalStatus: PENDING_OWNER_APPROVAL_STATUS,
      approvalLabel: PENDING_OWNER_APPROVAL_LABEL,
      autoPostAllowed: false,
    };
  }

  return {
    weekday,
    timezone,
    mode: 'image_motion',
    fullAnimatedVideo: false,
    veoClipsAllowed: 0,
    maxTrueAnimationVideoSeconds: 0,
    targetCostUsd: LANE_A_IMAGE_MOTION_TARGET_USD,
    maxAttemptsPerDay: 1,
    allowAutoRetry: false,
    blueprintId: 'animal-heroes-3d-pixar-image-motion',
    blueprintLabel: '3D Pixar AI Images + Smooth Camera Motion',
    visualStyle: '3D Pixar',
    approvalStatus: PENDING_OWNER_APPROVAL_STATUS,
    approvalLabel: PENDING_OWNER_APPROVAL_LABEL,
    autoPostAllowed: false,
  };
}

export interface DailyCronSpendCapResult {
  allowed: boolean;
  capUsd: number;
  spentTodayUsd: number;
  projectedRunUsd: number;
  projectedTotalUsd: number;
  remainingUsd: number;
  reason?: string;
}

export function resolveDailyCronGeminiCapUsd(env: Record<string, string | undefined> = process.env): number {
  const raw = env.MAX_DAILY_CRON_GEMINI_USD;
  if (raw !== undefined && String(raw).trim() !== '') {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) {
      // Never allow an env typo to exceed the hard $7.00 guardrail
      return Math.min(MAX_DAILY_CRON_GEMINI_USD, Number(parsed.toFixed(2)));
    }
  }
  return MAX_DAILY_CRON_GEMINI_USD;
}

/**
 * Evaluates the hard $7.00/day automated Gemini spend guardrail before any
 * background/cron generation starts or requests another paid clip.
 */
export function evaluateDailyCronSpendCap(params: {
  spentTodayUsd: number;
  projectedRunUsd?: number;
  capUsd?: number;
}): DailyCronSpendCapResult {
  const capUsd = Number(
    (
      typeof params.capUsd === 'number' && Number.isFinite(params.capUsd) && params.capUsd > 0
        ? Math.min(MAX_DAILY_CRON_GEMINI_USD, params.capUsd)
        : resolveDailyCronGeminiCapUsd()
    ).toFixed(2)
  );
  const spentTodayUsd = Math.max(0, Number(Number(params.spentTodayUsd || 0).toFixed(4)));
  const projectedRunUsd = Math.max(0, Number(Number(params.projectedRunUsd || 0).toFixed(4)));
  const projectedTotalUsd = Number((spentTodayUsd + projectedRunUsd).toFixed(4));
  const remainingUsd = Math.max(0, Number((capUsd - spentTodayUsd).toFixed(4)));

  if (spentTodayUsd >= capUsd) {
    return {
      allowed: false,
      capUsd,
      spentTodayUsd,
      projectedRunUsd,
      projectedTotalUsd,
      remainingUsd: 0,
      reason: `Automated daily Gemini spend cap reached ($${spentTodayUsd.toFixed(
        2
      )} / $${capUsd.toFixed(2)} MAX_DAILY_CRON_GEMINI_USD). Background generation blocked until tomorrow.`,
    };
  }

  if (projectedRunUsd > 0 && projectedTotalUsd > capUsd) {
    return {
      allowed: false,
      capUsd,
      spentTodayUsd,
      projectedRunUsd,
      projectedTotalUsd,
      remainingUsd,
      reason: `Automated daily Gemini spend cap would be exceeded ($${spentTodayUsd.toFixed(
        2
      )} spent + ~$${projectedRunUsd.toFixed(2)} run = $${projectedTotalUsd.toFixed(
        2
      )} > $${capUsd.toFixed(2)} MAX_DAILY_CRON_GEMINI_USD). Background generation blocked.`,
    };
  }

  return {
    allowed: true,
    capUsd,
    spentTodayUsd,
    projectedRunUsd,
    projectedTotalUsd,
    remainingUsd,
  };
}

export class DailyCronSpendCapError extends Error {
  readonly code = 'DAILY_CRON_GEMINI_SPEND_CAP_REACHED';
  readonly check: DailyCronSpendCapResult;

  constructor(check: DailyCronSpendCapResult) {
    super(
      check.reason ||
        `Automated daily Gemini spend cap reached ($${check.spentTodayUsd.toFixed(
          2
        )} / $${check.capUsd.toFixed(2)}).`
    );
    this.name = 'DailyCronSpendCapError';
    this.check = check;
  }
}

/**
 * Strips any legacy VIP CTA link and guarantees our updated LoopReel CTA appears cleanly.
 */
export function applyAutopilotCaptionCta(rawText: string): string {
  const cleaned = String(rawText || '')
    .replace(
      /\n*🎬\s*Created with LoopReel Studio\s*\n*👉\s*Create your own or join VIP:\s*https?:\/\/tryloopreel\.com\/?/gi,
      ''
    )
    .replace(/Create your own or join VIP:\s*https?:\/\/tryloopreel\.com\/?/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (cleaned.toLowerCase().includes(AUTOPILOT_CAPTION_CTA.toLowerCase())) {
    return cleaned;
  }
  return cleaned ? `${cleaned}\n\n${AUTOPILOT_CAPTION_CTA}` : AUTOPILOT_CAPTION_CTA;
}

export function buildAutopilotShareCaption(input: {
  title: string;
  hookLine?: string;
  hashtags?: string | string[];
}): string {
  const title = String(input.title || '').trim();
  const hook = String(input.hookLine || '').trim();
  const tagLine = Array.isArray(input.hashtags)
    ? input.hashtags.filter(Boolean).join(' ')
    : String(input.hashtags || '').trim();
  const head = hook && hook.toLowerCase() !== title.toLowerCase() ? `${title} — ${hook}` : title;
  const body = [head, tagLine].filter(Boolean).join(' ').trim();
  return applyAutopilotCaptionCta(body);
}

// ---------------------------------------------------------------------------
// High-Stakes Unlikely Animal Bond (3D Pixar True Story) Blueprint Presets
// 5 scenes x 8s = 40s True AI Animation (~$6.00 video + ~$0.01 TTS/script = ~$6.01)
// ---------------------------------------------------------------------------
function buildHighStakesBondScenes(
  prefix: string,
  characterAnchor: string,
  beats: Array<{
    action: string;
    motion?: ViralSkitSceneTemplate['cameraMotion'];
    overlay?: ViralSkitSceneTemplate['overlay'];
    sfx: string;
  }>
): ViralSkitSceneTemplate[] {
  return beats.slice(0, 5).map((beat, idx) => ({
    id: `${prefix}-${idx + 1}`,
    durationSec: 8,
    transition: idx === 0 ? 'cut' : 'crossfade',
    mediaType: 'video',
    isTrueAiVideo: true,
    cameraMotion:
      beat.motion ||
      (idx % 3 === 0 ? 'slow-zoom-in' : idx % 3 === 1 ? 'pan-right' : 'slow-zoom-out'),
    overlay: beat.overlay || 'none',
    promptNotes: `CHARACTERS: ${characterAnchor}. SCENE: ${beat.action}. Glossy 3D Pixar feature-film animation, high-stakes emotional cinematography, warm volumetric rim light, rich fur/skin detail, continuous expressive animal movement, vertical 9:16, no text, no captions, no watermarks.`,
    sfxPrompt: beat.sfx,
  }));
}

export const HIGH_STAKES_UNLIKELY_ANIMAL_BOND_PRESETS: ViralSkitTemplate[] = [
  {
    id: 'bond-owen-and-mzee',
    title: 'Owen & Mzee: Tsunami Survivors',
    shortLabel: 'Owen & Mzee',
    category: 'animal-hero',
    eraTag: '2004 · Kenya Sanctuary',
    artStyleId: '3d-pixar',
    characterAnchor:
      'chubby wide-eyed baby pygmy hippo with glossy slate-gray skin and tiny pink ears alongside a wise 130-year-old giant Aldabra tortoise with a weathered mossy dome shell and gentle amber eyes',
    hookLine:
      'Did you know a tsunami-orphaned baby hippo was saved from a coral reef—and immediately adopted a 130-year-old giant tortoise as his mother?',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: true,
    creditsPerScene: 0,
    musicVolume: 0.14,
    sfxPromptSummary: 'Crashing ocean surf, gentle rain, soft hippo grunt, warm emotional strings',
    narrationScript:
      'Did you know a tsunami-orphaned baby hippo was rescued from a coral reef—and immediately adopted a 130-year-old giant tortoise as his mother? In December 2004, massive waves swept little Owen far from his herd until rescuers pulled him exhausted from the sea. Terrified and trembling inside a Kenyan wildlife sanctuary, he broke free and ran straight behind Mzee, a grumpy century-old tortoise. Everyone held their breath—until Mzee gently lowered his head and let the shivering baby curl beside his shell. From that stormy morning on, they swam together, ate leaves side by side, and guarded each other through every dark night. Because when the whole world washes away, love still finds the unlikeliest shelter.',
    scenes: buildHighStakesBondScenes(
      'owen-mzee',
      'chubby wide-eyed baby pygmy hippo with glossy slate-gray skin and tiny pink ears alongside a wise 130-year-old giant Aldabra tortoise with a weathered mossy dome shell and gentle amber eyes',
      [
        {
          action:
            'tiny baby hippo clinging desperately to a jagged coral reef as dramatic turquoise tsunami waves crash under stormy twilight clouds while rescuers wade closer',
          overlay: 'rain',
          sfx: 'Crashing ocean surf, rising dramatic wind.',
        },
        {
          action:
            'shivering baby hippo stepping nervously onto sunlit sanctuary grass and dashing urgently toward the giant 130-year-old tortoise resting under a glowing acacia tree',
          sfx: 'Soft hurried footsteps on wet grass, gentle gasp.',
        },
        {
          action:
            'giant tortoise slowly turning his wrinkled head, blinking warmly, and letting the trembling baby hippo tuck his chin tightly against the mossy shell',
          sfx: 'Quiet relieved sigh, tender piano chord.',
        },
        {
          action:
            'baby hippo and giant tortoise wading peacefully side by side in a shimmering emerald pond as golden sunbeams filter through palm fronds',
          sfx: 'Gentle water ripples, cheerful birdsong.',
        },
        {
          action:
            'baby hippo sleeping safely curled around the giant tortoise under a warm starry Kenyan sunset sky, echoing the rescue with pure peace',
          sfx: 'Warm swelling orchestral strings finale.',
        },
      ]
    ),
  },
  {
    id: 'bond-tarra-and-bella',
    title: 'Tarra & Bella: The 3-Week Vigil',
    shortLabel: 'Tarra & Bella',
    category: 'animal-hero',
    eraTag: '2009 · Tennessee Sanctuary',
    artStyleId: '3d-pixar',
    characterAnchor:
      'gentle retired Asian elephant with warm expressive brown eyes and soft gray wrinkled trunk alongside a scruffy caramel-and-white stray terrier mix wearing a bright red bandana',
    hookLine:
      'Did you know an 8,700-pound elephant stood frozen outside a clinic for three straight weeks when her tiny stray dog best friend was injured?',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: true,
    creditsPerScene: 0,
    musicVolume: 0.14,
    sfxPromptSummary: 'Gentle autumn rain, soft elephant rumble, happy tail thump, warm acoustic swell',
    narrationScript:
      'Did you know an 8,700-pound elephant stood frozen outside a clinic for three straight weeks when her tiny stray dog best friend was injured? At a Tennessee sanctuary, Tarra ignored every other elephant and chose Bella, a scruffy stray mutt who wandered through the fence. They walked miles together every sunrise—until a severe spinal injury left Bella unable to walk inside the sanctuary clinic. That very night, Tarra marched up to the wooden gate and refused to leave. Through cold rain and foggy mornings for twenty-one days, the giant waited silently just to be near her friend. The moment caregivers carried Bella onto the porch, Tarra reached gently across the railing and stroked her tiny belly with her trunk. True loyalty never measures size—it simply refuses to walk away.',
    scenes: buildHighStakesBondScenes(
      'tarra-bella',
      'gentle retired Asian elephant with warm expressive brown eyes and soft gray wrinkled trunk alongside a scruffy caramel-and-white stray terrier mix wearing a bright red bandana',
      [
        {
          action:
            'massive gentle elephant standing motionless in pouring twilight rain beside a wooden sanctuary clinic fence, gazing worriedly toward a warm glowing porch window',
          overlay: 'rain',
          sfx: 'Steady rainfall, deep low worried elephant rumble.',
        },
        {
          action:
            'flashback in golden sunrise meadow where the towering elephant walks slowly so her tiny scruffy terrier best friend can trot happily right beside her front foot',
          sfx: 'Morning meadow birds, cheerful light footsteps.',
        },
        {
          action:
            'tiny injured dog resting on a cozy blanket inside the wooden clinic lifting her ears as the elephant waits faithfully outside in drifting morning mist',
          sfx: 'Soft whimper, gentle creaking wood, tender strings.',
        },
        {
          action:
            'caregiver gently carrying the recovering terrier onto the sunlit wooden porch as the giant elephant rushes joyfully to the railing and tenderly touches the dog with her trunk',
          sfx: 'Joyful soft trumpet, happy tail wag.',
        },
        {
          action:
            'elephant and tiny dog nuzzling peacefully together on a sunlit hillside overlooking golden autumn trees at sunset',
          sfx: 'Heartwarming swelling piano and cello finale.',
        },
      ]
    ),
  },
  {
    id: 'bond-kasi-and-mtani',
    title: 'Kasi & Mtani: Cheetah & Puppy',
    shortLabel: 'Kasi & Mtani',
    category: 'animal-hero',
    eraTag: '2011 · Florida Rescue',
    artStyleId: '3d-pixar',
    characterAnchor:
      'slender golden-spotted cheetah cub with big tear-marked amber eyes alongside a bouncy cream-yellow Labrador puppy with floppy ears and a sky-blue collar',
    hookLine:
      'Did you know a frightened orphaned cheetah cub refused to eat—until rescuers introduced a fearless yellow Labrador puppy to teach him how to be brave?',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: true,
    creditsPerScene: 0,
    musicVolume: 0.14,
    sfxPromptSummary: 'Soft frightened purr, playful puppy bark, fast grass sprints, uplifting strings',
    narrationScript:
      'Did you know a frightened orphaned cheetah cub refused to eat—until rescuers introduced a fearless yellow Labrador puppy to teach him how to be brave? Left alone after his mother abandoned him, little Kasi trembled at every shadow and wouldn’t survive without a companion. So wildlife caregivers took a bold chance and brought in Mtani, a sunny shelter puppy with zero fear. At first Kasi backed into the corner, eyes wide with panic. Then Mtani wagged her tail, bowed low, and gently nudged his nose. Within minutes, the fastest predator on Earth was chasing a clumsy puppy across the sunlit grass. Whenever crowds or thunder scared Kasi, he looked to Mtani’s calm wagging tail and instantly relaxed. Sometimes the bravest hero is the friend who shows you there’s nothing left to fear.',
    scenes: buildHighStakesBondScenes(
      'kasi-mtani',
      'slender golden-spotted cheetah cub with big tear-marked amber eyes alongside a bouncy cream-yellow Labrador puppy with floppy ears and a sky-blue collar',
      [
        {
          action:
            'tiny orphaned cheetah cub huddled nervously in a shadowy wooden den during a sudden afternoon rainstorm as thunder rumbles outside',
          overlay: 'rain',
          sfx: 'Distant thunder, soft anxious cub chirp.',
        },
        {
          action:
            'cheerful yellow Labrador puppy trotting bravely into a warm sunlit grass enclosure and bowing playfully in front of the hesitant spotted cheetah cub',
          sfx: 'Playful puppy yip, rustling sunlit grass.',
        },
        {
          action:
            'cheetah cub stepping forward cautiously to touch noses with the smiling Labrador puppy as warm golden sunbeams break through the clouds',
          sfx: 'Gentle sniff, warm magical chime.',
        },
        {
          action:
            'cheetah cub and yellow Labrador puppy sprinting joyfully side by side across a vibrant emerald meadow kicking up sparkling morning dew',
          sfx: 'Fast playful pawbeats, uplifting acoustic rhythm.',
        },
        {
          action:
            'grown sleek cheetah resting his head affectionately atop his loyal Labrador sister under a glowing golden-hour sunset sky',
          sfx: 'Tender triumphant orchestral swell.',
        },
      ]
    ),
  },
  {
    id: 'bond-blt-trio',
    title: 'Baloo, Leo & Shere Khan',
    shortLabel: 'The BLT Trio',
    category: 'animal-hero',
    eraTag: '2001 · Georgia Sanctuary',
    artStyleId: '3d-pixar',
    characterAnchor:
      'sturdy black bear cub with warm chestnut snout, young golden African lion cub with fuzzy tuft mane, and bright orange Bengal tiger cub with bold dark stripes huddled inseparably together',
    hookLine:
      'Did you know a bear, a lion, and a tiger were rescued together from a dark basement—and refused to ever be separated for the rest of their lives?',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: true,
    creditsPerScene: 0,
    musicVolume: 0.14,
    sfxPromptSummary: 'Creaking cellar door, gentle bear hum, warm forest breeze, soaring strings',
    narrationScript:
      'Did you know a bear, a lion, and a tiger were rescued together from a dark basement—and refused to ever be separated for the rest of their lives? In 2001, police raided a locked Atlanta cellar and discovered three terrified, malnourished cubs clinging to one another in the dark: Baloo the bear, Leo the lion, and Shere Khan the tiger. Rescuers rushed them to a Georgia sanctuary, assuming three apex predators would eventually have to live apart. The only time they were separated—for Baloo’s emergency surgery—Leo and Shere Khan paced and cried until their brother returned. From that day on, the trio ate, wrestled, and slept piled together on a sunlit wooden porch for fifteen peaceful years. They proved that surviving the storm together builds a brotherhood stronger than nature itself.',
    scenes: buildHighStakesBondScenes(
      'blt-trio',
      'sturdy black bear cub with warm chestnut snout, young golden African lion cub with fuzzy tuft mane, and bright orange Bengal tiger cub with bold dark stripes huddled inseparably together',
      [
        {
          action:
            'three tiny frightened cubs—a black bear, golden lion, and striped tiger—huddled tightly together in a dim dusty basement as a bright rescue flashlight beam opens the door',
          overlay: 'dust',
          sfx: 'Heavy cellar door opening, quiet trembling whimpers.',
        },
        {
          action:
            'the three rescued cubs stepping cautiously out of transport crates onto lush green sunlit sanctuary grass for the very first time in awe',
          sfx: 'Warm wind in trees, gentle hopeful piano.',
        },
        {
          action:
            'lion cub and tiger cub waiting anxiously by a wooden sanctuary gate until the recovering black bear cub trots back to rub heads affectionately with both brothers',
          sfx: 'Happy soft chuffs and gentle rumble.',
        },
        {
          action:
            'full-grown bear, lion, and tiger playfully tumbling and splashing together in a sparkling sunlit forest stream surrounded by floating golden leaves',
          sfx: 'Playful water splashes, upbeat warm strings.',
        },
        {
          action:
            'all three majestic brothers curled closely asleep together on a wide wooden porch bathed in glowing amber sunset light',
          sfx: 'Peaceful soaring cinematic finale chord.',
        },
      ]
    ),
  },
  {
    id: 'bond-suryia-and-roscoe',
    title: 'Suryia & Roscoe: The Stray Rescue',
    shortLabel: 'Suryia & Roscoe',
    category: 'animal-hero',
    eraTag: '2007 · South Carolina',
    artStyleId: '3d-pixar',
    characterAnchor:
      'expressive shaggy burnt-orange orangutan with soulful dark eyes alongside a thin speckled blue-tick hound dog with floppy velvety ears',
    hookLine:
      'Did you know a grieving orangutan refused to play for months—until a starving stray hound followed him home and refused to leave his side?',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: true,
    creditsPerScene: 0,
    musicVolume: 0.14,
    sfxPromptSummary: 'Soft river splash, gentle dog sigh, playful giggles, warm acoustic guitar',
    narrationScript:
      'Did you know a grieving orangutan refused to play for months—until a starving stray hound followed him home and refused to leave his side? After losing his parents, young Suryia sat quietly alone at a South Carolina preserve, ignoring toys and treats alike. One humid afternoon, a thin stray hound limped out of the woods near the river gate, trembling and hungry. Before staff could even grab a bowl, Suryia walked straight over, wrapped his long orange arms around the stray, and shared his favorite snack. No owner ever claimed the dog, whom they named Roscoe—because Roscoe had already chosen his brother. Soon Suryia was walking Roscoe on a leash, swimming together in the pond, and smiling again for the first time in months. Sometimes two broken hearts only need one hand to reach across.',
    scenes: buildHighStakesBondScenes(
      'suryia-roscoe',
      'expressive shaggy burnt-orange orangutan with soulful dark eyes alongside a thin speckled blue-tick hound dog with floppy velvety ears',
      [
        {
          action:
            'lonely young orange orangutan sitting quietly on a mossy river log in soft misty twilight watching a thin stray hound emerge hesitantly from the tall grass',
          overlay: 'dust',
          sfx: 'Quiet evening crickets, soft rustling grass.',
        },
        {
          action:
            'orangutan stepping gently down from the log to offer a bright red apple slice to the trembling stray hound with tender eyes',
          sfx: 'Gentle sniff, soft relieved exhale.',
        },
        {
          action:
            'orangutan wrapping both long shaggy arms lovingly around the grateful hound dog as golden sunlight breaks through Spanish moss trees',
          sfx: 'Warm tender guitar arpeggio.',
        },
        {
          action:
            'orangutan grinning joyfully while splashing playfully with the happy hound dog in a sparkling sunlit sanctuary river',
          sfx: 'Happy water splashes, upbeat rhythmic strings.',
        },
        {
          action:
            'orangutan and hound sitting side by side on a wooden dock watching fireflies glow over the calm golden sunset pond',
          sfx: 'Warm heartfelt orchestral resolution.',
        },
      ]
    ),
  },
  {
    id: 'bond-anjana-tiger-cubs',
    title: 'Anjana & the Hurricane Tiger Cubs',
    shortLabel: 'Anjana & Cubs',
    category: 'animal-hero',
    eraTag: '2008 · Hurricane Hanna Rescue',
    artStyleId: '3d-pixar',
    characterAnchor:
      'wise gentle dark-furred chimpanzee with warm expressive hazel eyes alongside two tiny fluffy snow-white tiger cubs with ice-blue eyes and delicate charcoal stripes',
    hookLine:
      'Did you know when a hurricane flooded a tiger sanctuary, a chimpanzee stepped in to bottle-feed and raise two terrified white tiger cubs?',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: true,
    creditsPerScene: 0,
    musicVolume: 0.14,
    sfxPromptSummary: 'Howling hurricane rain, gentle baby bottle clink, soft cub purr, glowing strings',
    narrationScript:
      'Did you know when a hurricane flooded a tiger sanctuary, a chimpanzee stepped in to bottle-feed and raise two terrified white tiger cubs? When Hurricane Hanna tore through South Carolina in 2008, rising floodwaters forced rescuers to separate two newborn white tiger cubs from their panicked mother for safety. The tiny cubs shivered nonstop inside the warm nursery—until Anjana, a remarkable chimpanzee who had watched caretakers for years, softly climbed beside their blanket. Without anyone asking, Anjana picked up a warm milk bottle, cradled a cub in her lap, and fed him with astonishing patience. For weeks she cleaned their fur, stood guard while they napped, and played gently in the grass. Even in the middle of a fierce storm, a mother’s heart knows no species.',
    scenes: buildHighStakesBondScenes(
      'anjana-cubs',
      'wise gentle dark-furred chimpanzee with warm expressive hazel eyes alongside two tiny fluffy snow-white tiger cubs with ice-blue eyes and delicate charcoal stripes',
      [
        {
          action:
            'ferocious hurricane rain lashing dark palm trees outside a glowing wildlife sanctuary window while two tiny snow-white tiger cubs shiver huddled in a dry fleece basket',
          overlay: 'rain',
          sfx: 'Howling storm wind, steady rain on glass, tiny cub mews.',
        },
        {
          action:
            'gentle chimpanzee stepping quietly over to the cozy nursery blanket and softly stroking the tiny frightened white tiger cubs with calm eyes',
          sfx: 'Soft soothing hoot, calming piano notes.',
        },
        {
          action:
            'chimpanzee cradling a snow-white tiger cub securely in her lap and carefully holding a warm milk bottle while the second cub snuggles against her shoulder',
          sfx: 'Gentle cozy purring, warm acoustic melody.',
        },
        {
          action:
            'chimpanzee walking proudly across a sunlit post-storm emerald lawn as both playful white tiger cubs pounce cheerfully around her feet',
          sfx: 'Bright birdsong, playful tumbling in grass.',
        },
        {
          action:
            'chimpanzee curled protectively around both sleeping white tiger cubs bathed in warm golden afternoon sunbeams',
          sfx: 'Uplifting emotional orchestral finale.',
        },
      ]
    ),
  },
];

function normalizeTitle(title: string): string {
  return String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function pickNextHighStakesAnimalBondPreset(usedTitles: string[]): {
  preset: ViralSkitTemplate | null;
  vaultExhausted: boolean;
  allExcludedTitles: string[];
} {
  const usedNorm = new Set(usedTitles.map(normalizeTitle).filter(Boolean));
  const unused = HIGH_STAKES_UNLIKELY_ANIMAL_BOND_PRESETS.find(
    (p) => !usedNorm.has(normalizeTitle(p.title))
  );
  const allExcludedTitles = Array.from(
    new Set([
      ...usedTitles,
      ...HIGH_STAKES_UNLIKELY_ANIMAL_BOND_PRESETS.map((p) => p.title),
    ])
  );
  return {
    preset: unused || null,
    vaultExhausted: !unused,
    allExcludedTitles,
  };
}

export function buildHighStakesAnimalBondTemplateFromIdea(idea: {
  id: string;
  title: string;
  eraTag?: string;
  characterAnchor: string;
  hookLine: string;
  sfxPromptSummary: string;
  narrationPrompt?: string;
  scene1Prompt: string;
  scene1Sfx: string;
  scene2Prompt: string;
  scene2Sfx: string;
}): ViralSkitTemplate {
  return {
    id: idea.id,
    title: idea.title,
    shortLabel: idea.title.slice(0, 18),
    category: 'animal-hero',
    eraTag: idea.eraTag || 'True Story · Unlikely Bond',
    artStyleId: '3d-pixar',
    characterAnchor: idea.characterAnchor,
    hookLine: idea.hookLine,
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: true,
    creditsPerScene: 0,
    musicVolume: 0.14,
    sfxPromptSummary: idea.sfxPromptSummary,
    narrationScript: `${idea.hookLine} ${idea.narrationPrompt || ''}`.trim(),
    scenes: buildHighStakesBondScenes(idea.id, idea.characterAnchor, [
      {
        action: `${idea.scene1Prompt} — dramatic high-stakes opening moment of danger or isolation`,
        overlay: 'rain',
        sfx: idea.scene1Sfx,
      },
      {
        action: `tense turning point where the two unlikely animals first cross paths against all odds`,
        sfx: 'Soft footsteps, rising emotional tension.',
      },
      {
        action: `${idea.scene2Prompt} — life-changing moment of trust and rescue between the unlikely pair`,
        sfx: idea.scene2Sfx,
      },
      {
        action: `heartwarming sunlit montage of the inseparable pair protecting and playing beside each other`,
        sfx: 'Warm acoustic swell and cheerful nature ambience.',
      },
      {
        action: `peaceful golden-hour sunset finale showing their enduring unbreakable bond`,
        sfx: 'Tender emotional orchestral chord.',
      },
    ]),
  };
}

/**
 * Ensures an Image-Motion template (Mon/Wed/Thu/Sat/Sun) has strictly 0 True AI / Veo clips.
 */
export function enforceZeroVeoImageMotionTemplate(tpl: ViralSkitTemplate): ViralSkitTemplate {
  return {
    ...tpl,
    isTrueAiVideo: false,
    scenes: tpl.scenes.map((sc) => ({
      ...sc,
      mediaType: 'image',
      isTrueAiVideo: false,
    })),
  };
}
