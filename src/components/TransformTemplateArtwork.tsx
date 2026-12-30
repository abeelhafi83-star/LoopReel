import React from 'react';
import type { TransformTemplate } from '../data/transformTemplates';
import { CinematicTransformCardVisual } from './CinematicCardArtwork';

interface TransformTemplateArtworkProps {
  template: TransformTemplate;
  className?: string;
}

/**
 * Unified dark cinematic artwork for all 21 Transform templates (no childish SVGs,
 * no clipart overlays, no external stock URLs). Reuses verified local assets where
 * realistic photography exists and renders dark rim-lit photographic-style code
 * compositions for wildlife & stylized cinema templates.
 */
export const TransformTemplateArtwork: React.FC<TransformTemplateArtworkProps> = ({
  template,
  className = '',
}) => {
  return (
    <CinematicTransformCardVisual
      id={template.id}
      alt={template.imageAlt}
      className={className}
    />
  );
};
