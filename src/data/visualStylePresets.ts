import style8kCinemaImg from '../assets/images/style_8k_cinema_1798179768286.jpg';
import styleDarkHistoryImg from '../assets/images/fresh_style_dark_fantasy_1798469956430.jpg';
import styleCyberAnimeImg from '../assets/images/fresh_style_anime_1798469955602.jpg';
import style3dCartoonImg from '../assets/images/style_3d_cartoon_1798179768721.jpg';
import styleBlockWorldImg from '../assets/images/fresh_style_toy_blocks_1798469956437.jpg';
import styleMythologyImg from '../assets/images/style_mythology_1798179768900.jpg';
import styleStorybookNatureImg from '../assets/images/fresh_style_storybook_1798469956800.jpg';
import styleHorrorThrillerImg from '../assets/images/fresh_style_suspense_1798469952518.jpg';
import {
  applyVisualStylePrompt,
  DARK_CINEMATIC_HISTORY_SUFFIX,
  DEFAULT_VISUAL_STYLE_PRESET,
  getVisualStyleSuffix,
  VISUAL_STYLE_PRESETS_META,
  type VisualStylePresetMeta,
} from './visualStylePresetsCore.ts';

export interface VisualStylePreset extends VisualStylePresetMeta {
  imageUrl: string;
}

const PRESET_IMAGES_BY_ID: Record<string, string> = {
  'Modern Cartoon': style3dCartoonImg,
  'Hyper-Realistic 8K Cinema': style8kCinemaImg,
  'Dark Cinematic History': styleDarkHistoryImg,
  'Dark Cyberpunk Anime': styleCyberAnimeImg,
  '3D Animated Feature': style3dCartoonImg,
  'Toy Block World': styleBlockWorldImg,
  Mythology: styleMythologyImg,
  'Storybook Nature': styleStorybookNatureImg,
  'Horror Thriller': styleHorrorThrillerImg,
};

export const VISUAL_STYLE_PRESETS: VisualStylePreset[] = VISUAL_STYLE_PRESETS_META.map((meta) => ({
  ...meta,
  imageUrl: PRESET_IMAGES_BY_ID[meta.id] || style3dCartoonImg,
}));

export {
  applyVisualStylePrompt,
  DARK_CINEMATIC_HISTORY_SUFFIX,
  DEFAULT_VISUAL_STYLE_PRESET,
  getVisualStyleSuffix,
};
