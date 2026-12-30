import { getViralArtStyleById } from '../../lib/viralSkitPresets.ts';

export interface VisualStylePresetMeta {
  id: string;
  label: string;
  shortLabel: string;
  promptSuffix: string;
  imageFilterClass: string;
  scrimClass: string;
}

export const DARK_CINEMATIC_HISTORY_SUFFIX =
  'dark cinematic realism, moody chiaroscuro lighting, 19th-century historical oil painting aesthetic, no text, no watermarks, no logos, no cartoon or 3D Pixar style.';

export const MODERN_CARTOON_SUFFIX =
  'modern animated feature cartoon illustration, highly expressive cartoon faces, warm family-friendly lighting, crisp cel shading, vivid studio palette, stylized animated characters only, no real-looking people, no photorealistic faces, no text, no watermarks, no logos.';

export const VISUAL_STYLE_PRESETS_META: VisualStylePresetMeta[] = [
  {
    id: '3D Animated Feature',
    label: '3D Animated Feature',
    shortLabel: '3D Pixar/Disney',
    promptSuffix:
      'polished 3D Pixar/Disney-like animated feature film frame, soft rounded stylized characters with large expressive eyes, smooth subsurface skin and fur, detailed hair, warm cinematic lighting with gentle rim light, rich depth of field, premium family-animation quality, stylized animated characters only, no real-looking people, no photorealistic faces, vertical 9:16, no text, no watermarks, no logos.',
    imageFilterClass: 'contrast-[1.02] saturate-[1.08]',
    scrimClass: 'from-black/35 via-transparent to-transparent',
  },
  {
    id: 'Modern Cartoon',
    label: 'Modern Cartoon',
    shortLabel: 'Modern Cartoon',
    promptSuffix: MODERN_CARTOON_SUFFIX,
    imageFilterClass: 'contrast-[1.02] saturate-[1.08]',
    scrimClass: 'from-black/35 via-transparent to-transparent',
  },
  {
    id: 'Preserve Uploaded Style',
    label: 'Preserve Uploaded Style',
    shortLabel: 'Original Style',
    promptSuffix:
      'preserve the exact uploaded art style, character design, colours and lighting with no restyling, no text, no watermarks, no logos.',
    imageFilterClass: 'contrast-[1.02] saturate-[1.04]',
    scrimClass: 'from-black/35 via-transparent to-transparent',
  },
  {
    id: 'Hyper-Realistic 8K Cinema',
    label: 'Hyper-Realistic 8K Cinema',
    shortLabel: '8K Cinema',
    promptSuffix:
      'hyper-realistic 8K IMAX cinema photography, dramatic golden-teal volumetric lighting, ultra-detailed realism, shallow depth of field, no text, no watermarks, no logos.',
    imageFilterClass: 'contrast-[1.04] saturate-[1.06]',
    scrimClass: 'from-black/50 via-transparent to-transparent',
  },
  {
    id: 'Dark Cinematic History',
    label: 'Dark Cinematic History',
    shortLabel: 'Dark History',
    promptSuffix: DARK_CINEMATIC_HISTORY_SUFFIX,
    imageFilterClass: 'contrast-[1.04] saturate-[1.05]',
    scrimClass: 'from-black/50 via-transparent to-transparent',
  },
  {
    id: 'Dark Cyberpunk Anime',
    label: 'Dark Cyberpunk Anime',
    shortLabel: 'Cyber Anime',
    promptSuffix:
      'vibrant high-detail cyberpunk anime film frame, neon rain reflections, glowing magenta and cyan sky, studio cel shading, no text, no watermarks, no logos.',
    imageFilterClass: 'contrast-[1.04] saturate-[1.08]',
    scrimClass: 'from-black/45 via-transparent to-transparent',
  },
  {
    id: 'Toy Block World',
    label: 'Toy Block World',
    shortLabel: 'Block World',
    promptSuffix:
      'vibrant macro studio photography of a colorful miniature interlocking toy-brick world, shallow depth of field, crisp studio rim lighting, no brand logos, no text, no watermarks.',
    imageFilterClass: 'contrast-[1.03] saturate-[1.06]',
    scrimClass: 'from-black/35 via-transparent to-transparent',
  },
  {
    id: 'Mythology',
    label: 'Epic Mythology',
    shortLabel: 'Mythology',
    promptSuffix:
      'epic vibrant cinematic mythology art, towering sunlit marble temples, gleaming bronze accents, swirling golden embers, dramatic storm clouds, no text, no watermarks, no logos.',
    imageFilterClass: 'contrast-[1.04] saturate-[1.06]',
    scrimClass: 'from-black/45 via-transparent to-transparent',
  },
  {
    id: 'Storybook Nature',
    label: 'Hand-Painted Nature',
    shortLabel: 'Dreamy Nature',
    promptSuffix:
      'lush hand-painted animated nature landscape, sunlit emerald meadow, towering golden cumulus clouds, shimmering turquoise stream, magical daylight atmosphere, no text, no watermarks, no logos.',
    imageFilterClass: 'contrast-[1.02] saturate-[1.06]',
    scrimClass: 'from-black/35 via-transparent to-transparent',
  },
  {
    id: 'Horror Thriller',
    label: 'Horror Thriller',
    shortLabel: 'Horror Thriller',
    promptSuffix:
      'dramatic cinematic horror thriller still, rain-slicked reflections, eerie crimson and emerald moonlight contrast, swirling fog, suspenseful composition, no gore, no text, no watermarks.',
    imageFilterClass: 'contrast-[1.06] saturate-[1.06]',
    scrimClass: 'from-black/45 via-transparent to-transparent',
  },
];

export const POLISHED_3D_SUFFIX =
  'polished 3D Pixar/Disney-like animated feature film frame, soft rounded stylized characters with large expressive eyes, smooth subsurface skin and fur, detailed hair, warm cinematic lighting with gentle rim light, rich depth of field, premium family-animation quality, stylized animated characters only, no real-looking people, no photorealistic faces, vertical 9:16, no text, no watermarks, no logos.';

export const DEFAULT_VISUAL_STYLE_PRESET = '3D Animated Feature';

export function getVisualStyleSuffix(presetName?: string): string {
  const viralMatch = getViralArtStyleById(presetName);
  if (viralMatch) return viralMatch.promptSuffix;
  const match = VISUAL_STYLE_PRESETS_META.find(
    (p) => p.id === presetName || p.label === presetName
  );
  return match ? match.promptSuffix : POLISHED_3D_SUFFIX;
}

/**
 * Appends the locked visual style suffix to any image generation prompt without duplicating it.
 */
export function applyVisualStylePrompt(rawPrompt: string, presetName?: string): string {
  const cleanPrompt = (rawPrompt || '').trim();
  const suffix = getVisualStyleSuffix(presetName || DEFAULT_VISUAL_STYLE_PRESET);
  if (!cleanPrompt) return suffix;
  if (cleanPrompt.toLowerCase().includes(suffix.slice(0, 36).toLowerCase())) {
    return cleanPrompt;
  }
  const sep = /[.!?]$/.test(cleanPrompt) ? ' ' : ', ';
  return `${cleanPrompt}${sep}${suffix}`;
}
