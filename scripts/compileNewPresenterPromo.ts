import fs from 'fs';
import path from 'path';
import { renderRealMp4Job } from '../lib/realVideoRenderer';
import { buildCaptionWordsFromScript } from '../lib/geminiClient';
import { RenderJob } from '../src/types/renderManifest';

const SCRIPT =
  "Hey creators! Stop spending hours stuck editing short videos. With our studio, creating viral content is 100 percent automated. All you do is pick your story topic, and with one single tap, our AI writes an emotional hook, generates stunning cinematic visuals, adds studio voiceovers, and syncs bold kinetic subtitles. Best of all, it auto-publishes directly to TikTok, Instagram, and YouTube Shorts every single day. Stop grinding and put your channel on autopilot. Click the link right down in our bio at the 1 storyteller 4 you to subscribe and start creating right now!";

async function main() {
  console.log('--- Compiling New Animated Presenter Promo Video ---');

  const voUrl = '/api/renders/vo_presenter_new.wav';
  const totalSec = 37.85;

  const scenes = [
    {
      id: 'sc-pres-1',
      durationSec: 6.35,
      transition: 'cut' as const,
      mediaType: 'image' as const,
      mediaUrl: '/api/renders/presenter_scene_1.jpg',
      cameraMotion: 'slow-zoom-in' as const,
      overlay: 'light-leaks' as const,
      promptNotes: 'Charismatic 3D animated presenter welcoming viewers and introducing automation studio',
    },
    {
      id: 'sc-pres-2',
      durationSec: 6.3,
      transition: 'crossfade' as const,
      mediaType: 'image' as const,
      mediaUrl: '/api/renders/presenter_scene_2.jpg',
      cameraMotion: 'slow-zoom-out' as const,
      overlay: 'light-leaks' as const,
      promptNotes: 'Presenter pointing enthusiastically at floating holographic smartphone with 1-click create button',
    },
    {
      id: 'sc-pres-3',
      durationSec: 6.3,
      transition: 'crossfade' as const,
      mediaType: 'image' as const,
      mediaUrl: '/api/renders/presenter_scene_3.jpg',
      cameraMotion: 'slow-zoom-in' as const,
      overlay: 'dust' as const,
      promptNotes: 'Presenter demonstrating as floating video scenes and audio waveforms dance in mid-air',
    },
    {
      id: 'sc-pres-4',
      durationSec: 6.3,
      transition: 'crossfade' as const,
      mediaType: 'image' as const,
      mediaUrl: '/api/renders/presenter_scene_4.jpg',
      cameraMotion: 'slow-zoom-out' as const,
      overlay: 'light-leaks' as const,
      promptNotes: 'Presenter holding phone with glowing TikTok, YouTube, and Instagram auto-post icons',
    },
    {
      id: 'sc-pres-5',
      durationSec: 6.3,
      transition: 'crossfade' as const,
      mediaType: 'image' as const,
      mediaUrl: '/api/renders/presenter_scene_5.jpg',
      cameraMotion: 'slow-zoom-in' as const,
      overlay: 'light-leaks' as const,
      promptNotes: 'Presenter smiling warmly and pointing downward directly at the link in bio',
    },
    {
      id: 'sc-pres-6',
      durationSec: 6.3,
      transition: 'crossfade' as const,
      mediaType: 'image' as const,
      mediaUrl: '/api/renders/presenter_scene_6.jpg',
      cameraMotion: 'slow-zoom-out' as const,
      overlay: 'light-leaks' as const,
      promptNotes: 'Presenter giving confident thumbs up beside glowing START NOW badge',
    },
  ];

  const captionWords = buildCaptionWordsFromScript(SCRIPT, totalSec);

  const job: RenderJob = {
    jobId: 'lr_animated_presenter',
    title: 'HOW TO AUTOMATE YOUR SHORTS',
    description: SCRIPT.slice(0, 160),
    hashtags: ['#CreatorTips', '#VideoAutomation', '#YouTubeShorts', '#TikTokGrowth', '#the1storyteller4you', '#shorts'],
    visualStylePreset: '3D Animated Feature',
    width: 1080,
    height: 1920,
    fps: 30,
    scenes,
    audio: {
      voiceoverUrl: voUrl,
      backgroundMusicUrl: 'https://cdn.freesound.org/previews/612/612610_5674468-lq.mp3',
      musicVolume: 0.08,
    },
    captions: {
      enabled: true,
      style: 'hormozi-bold',
      position: 'bottom',
      fontSize: 62,
      highlightColor: '#FACC15',
      words: captionWords,
    },
  };

  console.log('Compiling 1080x1920 MP4 with FFmpeg...');
  const compiled = await renderRealMp4Job(job, (p) => {
    console.log(`  Progress: ${p.progress}% (${p.stage})`);
  });

  console.log(`Animated Presenter Promo Video rendered: ${compiled.videoUrl} (${compiled.fileSizeMb} MB, ${compiled.durationSec}s)`);

  // Write video showcase data file
  const promoShowcasePath = path.join(process.cwd(), 'data', 'promo-showcase.json');
  fs.writeFileSync(
    promoShowcasePath,
    JSON.stringify(
      {
        success: true,
        showcase: {
          id: 'promo',
          title: job.title,
          topic: "Animated presenter explaining how LoopReel AI puts video creation on autopilot, guiding clients to subscribe via link in bio at @the1storyteller4you.",
          durationSec: compiled.durationSec,
          fileSizeMb: compiled.fileSizeMb,
          videoUrl: compiled.videoUrl,
          coverUrl: compiled.coverUrl || '/api/renders/presenter_cover.jpg',
          voiceoverUrl: voUrl,
          job,
        },
      },
      null,
      2
    )
  );

  console.log('Saved to data/promo-showcase.json');
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
