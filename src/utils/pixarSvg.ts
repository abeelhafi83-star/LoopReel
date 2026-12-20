export function generatePixarSvgDataUrl(prompt: string, index: number = 0): string {
  const p = prompt.toLowerCase();
  let accentColor = '#f59e0b';
  let titleText = `Scene ${index + 1}`;
  let subText = '3D Pixar Cinematic 9:16';

  if (p.includes('streetlamp') || p.includes('avenue') || p.includes('city') || p.includes('last')) {
    accentColor = '#fbbf24';
    titleText = 'The Last Streetlamp';
    subText = 'Pixar 3D Cyberpunk 9:16';
  } else if (p.includes('engineer') || p.includes('visor') || p.includes('clipboard')) {
    accentColor = '#38bdf8';
    titleText = 'Engineers at Work';
    subText = 'Holographic Analysis 9:16';
  } else if (p.includes('electrician') || p.includes('ladder') || p.includes('raincoat')) {
    accentColor = '#facc15';
    titleText = 'The Electrician';
    subText = 'Rainy Ladder Ascent 9:16';
  } else if (p.includes('firefly') || p.includes('glass') || p.includes('bulb')) {
    accentColor = '#fef08a';
    titleText = 'The Tiny Firefly';
    subText = 'Macro Antique Glass 9:16';
  } else if (p.includes('blackout') || p.includes('aerial') || p.includes('corner')) {
    accentColor = '#f59e0b';
    titleText = 'City Blackout';
    subText = 'One Golden Corner 9:16';
  } else {
    titleText = `Visual ${index + 1}`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#090d16" />
        <stop offset="50%" stop-color="#111827" />
        <stop offset="100%" stop-color="#1e1b4b" />
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="40%" r="60%">
        <stop offset="0%" stop-color="${accentColor}" stop-opacity="0.4" />
        <stop offset="100%" stop-color="#000000" stop-opacity="0" />
      </radialGradient>
    </defs>
    <rect width="1080" height="1920" fill="url(#bg)" />
    <circle cx="540" cy="760" r="420" fill="url(#glow)" />
    <rect x="60" y="60" width="960" height="1800" rx="32" fill="none" stroke="${accentColor}" stroke-width="4" stroke-opacity="0.3" />
    <circle cx="540" cy="760" r="160" fill="none" stroke="${accentColor}" stroke-width="8" stroke-opacity="0.8" />
    <circle cx="540" cy="760" r="120" fill="${accentColor}" fill-opacity="0.2" />
    <circle cx="540" cy="760" r="35" fill="${accentColor}" />
    <text x="540" y="1120" font-family="system-ui, -apple-system, sans-serif" font-size="56" font-weight="900" fill="#ffffff" text-anchor="middle" letter-spacing="2">${titleText}</text>
    <text x="540" y="1200" font-family="system-ui, -apple-system, sans-serif" font-size="28" font-weight="700" fill="${accentColor}" text-anchor="middle" letter-spacing="4">${subText.toUpperCase()}</text>
    <foreignObject x="120" y="1280" width="840" height="320">
      <div xmlns="http://www.w3.org/1999/xhtml" style="color: #94a3b8; font-family: system-ui, sans-serif; font-size: 26px; text-align: center; line-height: 1.5; font-weight: 500;">
        ${prompt}
      </div>
    </foreignObject>
  </svg>`;

  return `data:image/svg+xml;base64,${btoa(svg)}`;
}
