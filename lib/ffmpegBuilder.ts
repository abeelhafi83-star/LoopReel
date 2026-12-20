import { RenderJob, RenderScene } from '../src/types/renderManifest';

export interface FFmpegOutput {
  command: string;
  bashScript: string;
  assSubtitles: string;
  n8nNodeJson: string;
  summary: {
    totalDurationSec: number;
    sceneCount: number;
    videoResolution: string;
    fps: number;
    audioConfig: string;
  };
}

/**
 * Generates an Advanced SubStation Alpha (.ass) subtitle file content
 * formatted for 9:16 vertical video with kinetic yellow highlights and safe margins.
 */
export function generateAssSubtitles(job: RenderJob): string {
  const { captions, height, width } = job;
  // MarginV=520 positions the text right inside the safe zone (above 480px bottom UI)
  const marginV = Math.round(height * 0.28);

  const header = `[Script Info]
Title: ${job.title || 'ViralLoop Kinetic Subtitles'}
ScriptType: v4.00+
WrapStyle: 0
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.601
PlayResX: ${width}
PlayResY: ${height}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: BoldPop,Impact,56,&H00FFFFFF,&H0000FFFF,&H00000000,&HCC000000,-1,0,0,0,100,100,2,0,1,4.5,3.0,2,80,80,${marginV},1
Style: Minimal,Arial,44,&H00F0F0F0,&H0000FFFF,&H00000000,&H80000000,1,0,0,0,100,100,1,0,1,2.0,1.5,2,80,80,${marginV},1
Style: ActiveWord,Impact,64,&H0000D7FF,&H00FFFFFF,&H00000000,&HCC000000,-1,0,0,0,108,108,2,0,1,5.5,4.0,2,80,80,${marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  if (!captions.words || captions.words.length === 0) {
    return header;
  }

  // Format seconds to ASS timestamp (H:MM:SS.cs)
  const formatTime = (sec: number): string => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const cs = Math.floor((sec % 1) * 100);
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  };

  // Group into 3-word chunks
  const chunkSize = 3;
  const events: string[] = [];

  for (let i = 0; i < captions.words.length; i += chunkSize) {
    const chunk = captions.words.slice(i, i + chunkSize);
    // For each word in the chunk, emit a line highlighting that specific word
    chunk.forEach((activeWord) => {
      const lineText = chunk
        .map((w) => {
          if (w.word === activeWord.word && w.startSec === activeWord.startSec) {
            // Highlight active word in bright amber/yellow (&H0000D7FF in BGR format)
            return `{\\c&H0024BFFB&\\fscx114\\fscy114}${w.word}{\\r}`;
          }
          return `{\\c&H00FFFFFF&}${w.word}`;
        })
        .join(' ');

      const start = formatTime(activeWord.startSec);
      const end = formatTime(activeWord.endSec);
      events.push(`Dialogue: 0,${start},${end},BoldPop,,0,0,0,,${lineText}`);
    });
  }

  return header + events.join('\n');
}

/**
 * Builds the complete runnable FFmpeg command and bash fallback script
 */
export function buildFFmpegScript(job: RenderJob): FFmpegOutput {
  const { scenes, audio, fps, width, height } = job;
  const totalDurationSec = scenes.reduce((sum, s) => sum + s.durationSec, 0);
  const musicVolume = audio.musicVolume ?? 0.12;

  // Build zoompan filter for each scene
  const buildZoompan = (scene: RenderScene, index: number): string => {
    const dFrames = Math.round(scene.durationSec * fps);
    switch (scene.cameraMotion) {
      case 'slow-zoom-in':
        return `[${index}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,zoompan=z='min(zoom+0.0016,1.16)':d=${dFrames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=${fps},setsar=1[v${index}]`;
      case 'slow-zoom-out':
        return `[${index}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,zoompan=z='if(lte(zoom,1.0),1.16,max(1.001,zoom-0.0016))':d=${dFrames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=${fps},setsar=1[v${index}]`;
      case 'pan-left':
        return `[${index}:v]scale=1200:1920:force_original_aspect_ratio=increase,crop=1200:1920,zoompan=z=1.12:x='if(lte(on,1),(iw-iw/zoom)*0.7,max(0,x-1.2))':y='(ih-ih/zoom)/2':d=${dFrames}:s=1080x1920:fps=${fps},setsar=1[v${index}]`;
      case 'pan-right':
        return `[${index}:v]scale=1200:1920:force_original_aspect_ratio=increase,crop=1200:1920,zoompan=z=1.12:x='if(lte(on,1),0,min(iw-iw/zoom,x+1.2))':y='(ih-ih/zoom)/2':d=${dFrames}:s=1080x1920:fps=${fps},setsar=1[v${index}]`;
      case 'handheld':
        return `[${index}:v]scale=1140:1960:force_original_aspect_ratio=increase,crop=1140:1960,zoompan=z=1.06:x='iw/2-(iw/zoom/2)+sin(on*0.13)*10':y='ih/2-(ih/zoom/2)+cos(on*0.11)*8':d=${dFrames}:s=1080x1920:fps=${fps},setsar=1[v${index}]`;
      case 'none':
      default:
        return `[${index}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,zoompan=z=1.0:d=${dFrames}:s=1080x1920:fps=${fps},setsar=1[v${index}]`;
    }
  };

  // Video filter chains
  const filterParts: string[] = [];

  // 1. Process each visual input with zoompan
  scenes.forEach((scene, i) => {
    filterParts.push(buildZoompan(scene, i));
  });

  // 2. Concatenate or xfade scenes
  const hasTransitions = scenes.some((s) => s.transition === 'crossfade');
  let currentVideoRef = 'vconcat';

  if (!hasTransitions || scenes.length === 1) {
    const sceneInputs = scenes.map((_, i) => `[v${i}]`).join('');
    filterParts.push(`${sceneInputs}concat=n=${scenes.length}:v=1:a=0[${currentVideoRef}]`);
  } else {
    // Chain xfade transitions
    let lastRef = 'v0';
    let currentOffset = scenes[0].durationSec - 0.4;
    for (let i = 1; i < scenes.length; i++) {
      const nextRef = `vx${i}`;
      const transType = scenes[i - 1].transition === 'crossfade' ? 'fade' : 'wipeleft';
      filterParts.push(
        `[${lastRef}][v${i}]xfade=transition=${transType}:duration=0.4:offset=${Math.max(0, currentOffset).toFixed(2)}[${nextRef}]`
      );
      lastRef = nextRef;
      currentOffset += scenes[i].durationSec - 0.4;
    }
    currentVideoRef = lastRef;
  }

  // 3. Subtitles Burn-in filter
  filterParts.push(`[${currentVideoRef}]subtitles=subtitles.ass[vfinal]`);

  // Audio filter chains:
  // Input indices: scenes are 0..(N-1), voiceover is N, bgm is N+1
  const voIndex = scenes.length;
  const bgmIndex = scenes.length + 1;
  const fadeStartSec = Math.max(0, totalDurationSec - 1.5).toFixed(2);

  filterParts.push(
    `[${bgmIndex}:a]aloop=loop=-1:size=2e+09,volume=${musicVolume},afade=t=out:st=${fadeStartSec}:d=1.5[abgm]`
  );
  filterParts.push(
    `[${voIndex}:a]volume=1.0[avo]`,
    `[avo][abgm]amix=inputs=2:duration=first:dropout_transition=2[afinal]`
  );

  const fullFilter = filterParts.join(';\n  ');

  // Input flags
  const inputFlags = scenes
    .map((s) => `-loop 1 -t ${s.durationSec} -i "${s.mediaUrl}"`)
    .join(' \\\n  ');

  const audioFlags = `-i "${audio.voiceoverUrl}" \\\n  -i "${audio.backgroundMusicUrl}"`;

  const singleLineCommand = `ffmpeg -y ${scenes
    .map((s) => `-loop 1 -t ${s.durationSec} -i "${s.mediaUrl}"`)
    .join(' ')} -i "${audio.voiceoverUrl}" -i "${audio.backgroundMusicUrl}" -filter_complex "${filterParts.join(';')}" -map "[vfinal]" -map "[afinal]" -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -r 30 -c:a aac -b:a 192k -ar 44100 -t ${totalDurationSec.toFixed(2)} output_9x16.mp4`;

  // Full multi-line executable Bash script
  const assContent = generateAssSubtitles(job);
  const bashScript = `#!/usr/bin/env bash
# ==============================================================================
# ViralLoop Studio - Automated 9:16 FFmpeg Fallback Renderer
# Job ID: ${job.jobId}
# Title: "${job.title || 'Vertical Short-Form Video'}"
# Duration: ${totalDurationSec.toFixed(1)}s | Resolution: 1080x1920 (9:16) @ 30 FPS
# ==============================================================================

set -euo pipefail
WORK_DIR=$(mktemp -d /tmp/viralloop_render_XXXXXX)
cd "$WORK_DIR"
echo "[1/4] Created render workspace: $WORK_DIR"

# Write kinetic ASS subtitles file
cat << 'EOF' > subtitles.ass
${assContent}
EOF
echo "[2/4] Generated kinetic safe-zone subtitles (subtitles.ass)"

echo "[3/4] Running FFmpeg vertical composition (H.264 + AAC)..."
ffmpeg -y \\
  ${inputFlags} \\
  ${audioFlags} \\
  -filter_complex "
  ${fullFilter}
  " \\
  -map "[vfinal]" \\
  -map "[afinal]" \\
  -c:v libx264 \\
  -preset fast \\
  -profile:v high \\
  -level 4.2 \\
  -crf 20 \\
  -pix_fmt yuv420p \\
  -r ${fps} \\
  -c:a aac \\
  -b:a 192k \\
  -ar 44100 \\
  -t ${totalDurationSec.toFixed(2)} \\
  output_9x16.mp4

# Extract cover frame at 1.0s
ffmpeg -y -ss 00:00:01.000 -i output_9x16.mp4 -vframes 1 -q:v 2 cover_frame.jpg

echo "[4/4] Render complete! Video saved: $WORK_DIR/output_9x16.mp4"
echo "Cover extracted: $WORK_DIR/cover_frame.jpg"
`;

  // n8n Execute Command node representation
  const n8nNodeJson = JSON.stringify(
    {
      parameters: {
        command: singleLineCommand,
      },
      name: 'Render Vertical 9:16 MP4 (FFmpeg)',
      type: 'n8n-nodes-base.executeCommand',
      typeVersion: 1,
      position: [460, 300],
    },
    null,
    2
  );

  return {
    command: singleLineCommand,
    bashScript,
    assSubtitles: assContent,
    n8nNodeJson,
    summary: {
      totalDurationSec,
      sceneCount: scenes.length,
      videoResolution: `${width}x${height} (9:16 Vertical)`,
      fps,
      audioConfig: `Voiceover: 1.0x, Ducked BGM: ${(musicVolume * 100).toFixed(0)}% (fade: 1.5s)`,
    },
  };
}
