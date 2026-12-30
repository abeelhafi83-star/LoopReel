import styleViralPetsImg from '../assets/images/style_viral_pets_1798180999019.jpg';
import style8kCinemaImg from '../assets/images/style_8k_cinema_1798179768286.jpg';
import style3dCartoonImg from '../assets/images/style_3d_cartoon_1798179768721.jpg';
import styleCyberAnimeImg from '../assets/images/fresh_style_anime_1798469955602.jpg';
import styleDarkHistoryImg from '../assets/images/fresh_style_dark_fantasy_1798469956430.jpg';
import styleBlockWorldImg from '../assets/images/fresh_style_toy_blocks_1798469956437.jpg';
import styleStorybookNatureImg from '../assets/images/fresh_style_storybook_1798469956800.jpg';
import styleHorrorThrillerImg from '../assets/images/fresh_style_suspense_1798469952518.jpg';
import styleMythologyImg from '../assets/images/style_mythology_1798179768900.jpg';
import stylePixelArtImg from '../assets/images/fresh_style_pixel_art_1798469958128.jpg';
import {
  VIRAL_ART_STYLES,
  type ViralArtStyle,
  type ViralArtStyleId,
} from '../../lib/viralSkitPresets';

export interface ViralArtStyleCard extends ViralArtStyle {
  imageUrl: string;
}

export const VIRAL_ART_STYLE_IMAGES: Record<ViralArtStyleId, string> = {
  'modern-cartoon': style3dCartoonImg,
  'viral-pets': styleViralPetsImg,
  realism: style8kCinemaImg,
  '3d-pixar': style3dCartoonImg,
  anime: styleCyberAnimeImg,
  'dark-fantasy': styleDarkHistoryImg,
  lego: styleBlockWorldImg,
  ghibli: styleStorybookNatureImg,
  'creepy-comic': styleHorrorThrillerImg,
  mythology: styleMythologyImg,
  'pixel-art': stylePixelArtImg,
};

export const VIRAL_ART_STYLE_CARDS: ViralArtStyleCard[] = VIRAL_ART_STYLES.map((style) => ({
  ...style,
  imageUrl: VIRAL_ART_STYLE_IMAGES[style.id],
}));
