import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { renderRealMp4Job } from '../lib/realVideoRenderer';
import { buildCaptionWordsFromScript } from '../lib/geminiClient';
import { RenderJob } from '../src/types/renderManifest';

const SCRIPT =
  "It only took one second for our entire world to change. My two-year-old daughter was laughing and jumping on the couch. I was doing dishes at the sink, yelling for her to stop. She did not listen. Right beside her on a low glass table were two red-hot glowing charcoal cubes. In a heartbeat, her foot slipped and she fell toward the burning coals. I sprinted across the living room in total panic. We rushed through the emergency room doors with sirens flashing. The doctors and nurses worked tirelessly to treat her burns and protect her. Thank God she recovered and is safe back in my arms. To every parent listening: please never leave hot coals or dangerous items near children. One single second can change your family forever.";

async function main() {
  console.log('--- Compiling Child Safety Cautionary Story 60s Video ---');

  // 1. Generate Voiceover using flite with textfile
  const scriptTxtPath = '/tmp/safety_script.txt';
  fs.writeFileSync(scriptTxtPath, SCRIPT, 'utf8');
  const voPath = '/tmp/loopreel-renders/vo_child_safety_story.wav';
  console.log('1. Synthesizing voiceover audio...');
  const res = spawnSync('ffmpeg', [
    '-y',
    '-f',
    'lavfi',
    '-i',
    `flite=textfile=${scriptTxtPath}:voice=rms`,
    '-ar',
    '24000',
    '-ac',
    '1',
    voPath,
  ]);
  if (res.status !== 0) {
    console.error('Flite error:', res.stderr.toString());
    process.exit(1);
  }

  // Get voiceover duration
  const probe = spawnSync('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    voPath,
  ]);
  const voDuration = parseFloat(probe.stdout.toString().trim()) || 59.5;
  console.log(`Voiceover generated: ${voPath} (${voDuration.toFixed(1)}s)`);

  const totalSec = Math.max(58.0, Math.min(64.0, voDuration));
  const scenes = [
    {
      id: 'sc-safety-1',
      durationSec: 8.5,
      transition: 'cut' as const,
      mediaType: 'image' as const,
      mediaUrl: '/api/renders/story_scene_1.jpg',
      cameraMotion: 'slow-zoom-in' as const,
      overlay: 'dust' as const,
      promptNotes: 'Two-year-old girl jumping joyfully on living room couch',
    },
    {
      id: 'sc-safety-2',
      durationSec: 8.5,
      transition: 'crossfade' as const,
      mediaType: 'image' as const,
      mediaUrl: '/api/renders/story_scene_2.jpg',
      cameraMotion: 'slow-zoom-out' as const,
      overlay: 'dust' as const,
      promptNotes: 'Father washing dishes at sink shouting warning',
    },
    {
      id: 'sc-safety-3',
      durationSec: 8.5,
      transition: 'crossfade' as const,
      mediaType: 'image' as const,
      mediaUrl: '/api/renders/story_scene_3.jpg',
      cameraMotion: 'slow-zoom-in' as const,
      overlay: 'dust' as const,
      promptNotes: 'Glowing red charcoal cubes on low glass coffee table',
    },
    {
      id: 'sc-safety-4',
      durationSec: 8.5,
      transition: 'crossfade' as const,
      mediaType: 'image' as const,
      mediaUrl: '/api/renders/story_scene_4.jpg',
      cameraMotion: 'slow-zoom-out' as const,
      overlay: 'dust' as const,
      promptNotes: 'Father sprinting desperately across living room to catch toddler',
    },
    {
      id: 'sc-safety-5',
      durationSec: 8.5,
      transition: 'crossfade' as const,
      mediaType: 'image' as const,
      mediaUrl: '/api/renders/story_scene_5.jpg',
      cameraMotion: 'slow-zoom-in' as const,
      overlay: 'dust' as const,
      promptNotes: 'Father frantically carrying child through emergency room doors',
    },
    {
      id: 'sc-safety-6',
      durationSec: 9.0,
      transition: 'crossfade' as const,
      mediaType: 'image' as const,
      mediaUrl: '/api/renders/story_scene_6.jpg',
      cameraMotion: 'slow-zoom-out' as const,
      overlay: 'dust' as const,
      promptNotes: 'Pediatric doctor and nurse gently caring for child with father watching',
    },
    {
      id: 'sc-safety-7',
      durationSec: 9.0,
      transition: 'crossfade' as const,
      mediaType: 'image' as const,
      mediaUrl: '/api/renders/story_scene_7.jpg',
      cameraMotion: 'slow-zoom-in' as const,
      overlay: 'dust' as const,
      promptNotes: 'Emotional father hugging healthy child safely at home',
    },
  ];

  // Scale scene durations to match totalSec
  const currentTotal = scenes.reduce((s, sc) => s + sc.durationSec, 0);
  const scale = totalSec / currentTotal;
  scenes.forEach((sc) => {
    sc.durationSec = parseFloat((sc.durationSec * scale).toFixed(1));
  });

  const captionWords = buildCaptionWordsFromScript(SCRIPT, totalSec);

  const job: RenderJob = {
    jobId: 'lr_child_safety',
    title: 'ONE SECOND CHANGED EVERYTHING',
    description: SCRIPT.slice(0, 160),
    hashtags: ['#ParentingAdvice', '#ChildSafety', '#LifeLessons', '#FamilyFirst', '#TrueStory', '#shorts'],
    visualStylePreset: 'Hyper-Realistic 8K Cinema',
    width: 1080,
    height: 1920,
    fps: 30,
    scenes,
    audio: {
      voiceoverUrl: '/api/renders/vo_child_safety_story.wav',
      backgroundMusicUrl: 'https://cdn.freesound.org/previews/612/612610_5674468-lq.mp3',
      musicVolume: 0.12,
    },
    captions: {
      enabled: true,
      style: 'hormozi-bold',
      position: 'bottom',
      fontSize: 60,
      highlightColor: '#FACC15',
      words: captionWords,
    },
  };

  console.log('2. Compiling 1080x1920 MP4 with FFmpeg...');
  const compiled = await renderRealMp4Job(job, (p) => {
    console.log(`  Progress: ${p.progress}% (${p.stage})`);
  });

  console.log(`Child Safety Video rendered: ${compiled.videoUrl} (${compiled.fileSizeMb} MB, ${compiled.durationSec}s)`);

  // Write video showcase data file
  const safetyShowcasePath = path.join(process.cwd(), 'data', 'child-safety-showcase.json');
  fs.writeFileSync(
    safetyShowcasePath,
    JSON.stringify(
      {
        success: true,
        showcase: {
          id: 'child-safety',
          title: job.title,
          topic: "A 2-year-old girl jumping on couch while dad does dishes, falls toward hookah table with hot coals, emergency hospital rush, and home safety message.",
          durationSec: compiled.durationSec,
          fileSizeMb: compiled.fileSizeMb,
          videoUrl: compiled.videoUrl,
          coverUrl: compiled.coverUrl || '/api/renders/story_cover.jpg',
          voiceoverUrl: '/api/renders/vo_child_safety_story.wav',
          job,
        },
      },
      null,
      2
    )
  );

  console.log('Saved to data/child-safety-showcase.json');
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
