import type { RenderJob } from '../src/types/renderManifest.ts';
import {
  END_CARD_DURATION_SEC,
  END_CARD_LINE_1,
  END_CARD_LINE_2,
  outputDurationSec,
  shouldAppendEndCard,
} from './videoLayout.ts';

export interface FFmpegPreviewResult {
  command: string;
  bashScript: string;
  assSubtitles: string;
  n8nNodeJson: string;
  summary: {
    videoResolution: string;
    audioConfig: string;
  };
  scenesCount: number;
  totalDurationSec: number;
}

export function buildFFmpegScript(job: RenderJob): FFmpegPreviewResult {
  const fps = job.fps || 30;
  const width = job.width || 1080;
  const height = job.height || 1920;
  const sceneDurationSec = job.scenes.reduce((s, sc) => s + (Number(sc.durationSec) || 3), 0);
  const appendEndCard = shouldAppendEndCard(job.branding);
  const totalDurationSec = outputDurationSec(sceneDurationSec, job.branding);

  const inputs: string[] = [];
  const filterParts: string[] = [];

  job.scenes.forEach((scene, idx) => {
    const dur = Math.max(1, Number(scene.durationSec) || 3);
    const frames = Math.round(dur * fps);
    const label = scene.mediaType === 'video' ? `scene_${idx + 1}.mp4` : `scene_${idx + 1}.png`;
    inputs.push(`-loop 1 -t ${dur.toFixed(2)} -i "${label}"`);

    let zoomExpr = `z='min(zoom+0.0012,1.16)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;
    if (scene.cameraMotion === 'slow-zoom-out') {
      zoomExpr = `z='max(1.16-0.0012*on,1.0)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;
    } else if (scene.cameraMotion === 'pan-left') {
      zoomExpr = `z='1.12':x='max(0,(iw-iw/zoom)*(1-on/${Math.max(1, frames)}))':y='ih/2-(ih/zoom/2)'`;
    } else if (scene.cameraMotion === 'pan-right') {
      zoomExpr = `z='1.12':x='min(iw-iw/zoom,(iw-iw/zoom)*(on/${Math.max(1, frames)}))':y='ih/2-(ih/zoom/2)'`;
    } else if (scene.cameraMotion === 'none') {
      zoomExpr = `z='1.0':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;
    }

    filterParts.push(
      `[${idx}:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},zoompan=${zoomExpr}:d=${frames}:s=${width}x${height}:fps=${fps},setsar=1[v${idx}]`
    );
  });

  const concatInputs = job.scenes.map((_, i) => `[v${i}]`).join('');
  if (appendEndCard) {
    filterParts.push(
      `color=c=0x020617:s=${width}x${height}:r=${fps}:d=${END_CARD_DURATION_SEC},format=yuv420p,setsar=1[vendcard]`
    );
    filterParts.push(
      `${concatInputs}[vendcard]concat=n=${job.scenes.length + 1}:v=1:a=0[vconcat]`
    );
  } else {
    filterParts.push(`${concatInputs}concat=n=${job.scenes.length}:v=1:a=0[vconcat]`);
  }

  if ((job.captions?.enabled && job.captions.words.length > 0) || appendEndCard) {
    filterParts.push(`[vconcat]ass=captions.ass[vout]`);
  } else {
    filterParts.push(`[vconcat]copy[vout]`);
  }

  const rawBgmUrl = (job.audio?.backgroundMusicUrl || '').trim();
  const bgmVol = Math.max(0, Math.min(0.4, Number(job.audio?.musicVolume ?? 0.2)));
  const useBgm = Boolean(rawBgmUrl && bgmVol > 0);
  const audioInputs = useBgm
    ? [`-i "voiceover.wav"`, `-stream_loop -1 -i "bgm.mp3"`]
    : [`-i "voiceover.wav"`];
  const voIdx = job.scenes.length;
  const bgmIdx = job.scenes.length + 1;
  const audioEndSec = appendEndCard ? sceneDurationSec : totalDurationSec;
  const fadeStart = Math.max(0, audioEndSec - 1.5).toFixed(2);
  if (useBgm) {
    filterParts.push(
      `[${bgmIdx}:a]volume=${Math.min(0.55, bgmVol * 1.9).toFixed(2)},atrim=0:${audioEndSec.toFixed(2)},afade=t=out:st=${fadeStart}:d=1.5,apad=whole_dur=${totalDurationSec.toFixed(2)}[bgm]`,
      `[${voIdx}:a][bgm]amix=inputs=2:duration=first:dropout_transition=2[aout]`
    );
  } else {
    filterParts.push(`[${voIdx}:a]anull[aout]`);
  }

  const filterComplex = filterParts.join(';\n  ');
  const command = [
    'ffmpeg -y',
    ...inputs,
    ...audioInputs,
    `-filter_complex "${filterComplex}"`,
    `-map "[vout]" -map "[aout]"`,
    `-t ${totalDurationSec.toFixed(2)}`,
    `-c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -r ${fps}`,
    `-c:a aac -b:a 192k -movflags +faststart`,
    `"${job.jobId}.mp4"`,
  ].join(' \\\n  ');

  const bashScript = `#!/usr/bin/env bash
set -euo pipefail

# LoopReel Studio — 9:16 Vertical Render Pipeline (${width}x${height} @ ${fps}fps)
# Job: ${job.title} (${job.jobId})
# Total Duration: ${totalDurationSec.toFixed(1)}s (${sceneDurationSec.toFixed(1)}s clean scenes${appendEndCard ? ` + ${END_CARD_DURATION_SEC}s end card: ${END_CARD_LINE_1} / ${END_CARD_LINE_2}` : ', no end card'})

${command}

# Extract 1.0s cover frame for Reels/TikTok/Shorts thumbnail
ffmpeg -y -ss 1.0 -i "${job.jobId}.mp4" -vframes 1 -q:v 2 "${job.jobId}_cover.jpg"
`;

  const assSubtitles = `[Script Info]\nTitle: ${job.title}\nPlayResX: ${width}\nPlayResY: ${height}\n`;
  const n8nNodeJson = JSON.stringify(
    {
      name: 'LoopReel Auto-Post Webhook',
      type: 'n8n-nodes-base.webhook',
      parameters: { httpMethod: 'POST', path: `loopreel-${job.jobId}` },
    },
    null,
    2
  );
  const summary = {
    videoResolution: `${width}x${height} @ ${fps}fps (9:16 H.264)`,
    audioConfig: `AAC 192kbps • BGM ducked ${(bgmVol * 100).toFixed(0)}% • 1.5s fade-out`,
  };

  return {
    command,
    bashScript,
    assSubtitles,
    n8nNodeJson,
    summary,
    scenesCount: job.scenes.length,
    totalDurationSec: parseFloat(totalDurationSec.toFixed(2)),
  };
}
