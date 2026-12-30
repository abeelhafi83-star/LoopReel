import fs from 'fs';
import path from 'path';
import {
  buildCaptionWordsFromScript,
  generateGeminiTts,
  generateSceneVideo,
  generateViralStory,
} from '../lib/geminiClient';
import { renderRealMp4Job, saveMediaBufferToRenders } from '../lib/realVideoRenderer';
import { RenderJob, RenderScene } from '../src/types/renderManifest';

async function main() {
  console.log('--- Generating Professional AI Presenter Animated Promo Video ---');
  const promoTopic =
    "A professional tech founder speaking directly to the camera in a modern sleek glass office, gesturing confidently and explaining how LoopReel AI puts social media growth on 100% autopilot. Close up on hand tapping a phone screen to launch daily viral videos. High quality 3D animated cinematic character, engaging speaker, studio lighting.";

  console.log('1. Generating professional promo story manifest with Gemini...');
  const storyResult = await generateViralStory({
    topic: promoTopic,
    length: '60s',
    visualStyle: '3D Animated Feature',
  });

  const { job, script } = storyResult;
  console.log(`Promo Title: "${job.title}" (${job.title.length} chars)`);
  console.log(`Scene Count: ${job.scenes.length}`);

  console.log('2. Synthesizing professional voiceover via Gemini TTS (voice: Charon)...');
  const ttsResult = await generateGeminiTts({
    script,
    voice: 'Charon',
    style: 'Authoritative, charismatic, friendly tech entrepreneur and founder presenting with smooth professional cadence',
  });

  const savedVo = saveMediaBufferToRenders(
    ttsResult.wavBuffer,
    `vo_pro_presenter_60s`,
    'wav'
  );
  console.log(`Voiceover saved: ${savedVo.publicPath} (${ttsResult.durationSec}s)`);

  const targetTotalSec = Math.max(58.0, Math.min(65.0, ttsResult.durationSec || 60.0));
  const rawScenesDuration = job.scenes.reduce((sum, sc) => sum + sc.durationSec, 0);
  const scale = targetTotalSec / Math.max(1, rawScenesDuration);

  const updatedScenes: RenderScene[] = job.scenes.map((sc) => ({
    ...sc,
    durationSec: parseFloat((sc.durationSec * scale).toFixed(1)),
  }));

  console.log('3. Generating real animated 9:16 video clips via Gemini Omni Flash for all scenes...');
  for (let i = 0; i < updatedScenes.length; i++) {
    const sc = updatedScenes[i];
    console.log(`Animating Scene ${i + 1}/${updatedScenes.length}: "${sc.promptNotes.slice(0, 70)}..."`);
    try {
      const vidRes = await generateSceneVideo({
        prompt: `3D animated cinematic vertical 9:16 video, professional charismatic presenter speaking to camera, animated gestures, modern office background, smooth motion: ${sc.promptNotes}`,
        durationSec: Math.max(6, Math.min(10, Math.round(sc.durationSec || 8))),
        sceneId: `pro_s${i + 1}`,
        visualStylePreset: '3D Animated Feature',
      });
      sc.mediaType = 'video';
      sc.mediaUrl = vidRes.videoUrl;
      console.log(`  -> Scene ${i + 1} video clip generated successfully (${vidRes.provider})`);
    } catch (err: any) {
      console.warn(`  -> Video animation retry for scene ${i + 1}: ${err.message}`);
      try {
        const fallbackVid = await generateSceneVideo({
          prompt: `3D animated vertical 9:16 video clip, confident speaker explaining business automation, studio lighting, smooth continuous motion.`,
          durationSec: 8,
          sceneId: `pro_fb_${i + 1}`,
          visualStylePreset: '3D Animated Feature',
        });
        sc.mediaType = 'video';
        sc.mediaUrl = fallbackVid.videoUrl;
        console.log(`  -> Scene ${i + 1} fallback video clip generated successfully!`);
      } catch (err2: any) {
        console.error(`  -> Failed video fallback for scene ${i + 1}: ${err2.message}`);
      }
    }
  }

  const syncedWords = buildCaptionWordsFromScript(script, targetTotalSec);

  const fullJob: RenderJob = {
    ...job,
    title: 'Automate Your Shorts with LoopReel AI',
    description: 'Professional guide on how to launch your hands-free automated viral channel in 1 click.',
    scenes: updatedScenes,
    audio: {
      voiceoverUrl: savedVo.publicPath,
      backgroundMusicUrl: 'https://cdn.freesound.org/previews/612/612610_5674468-lq.mp3',
      musicVolume: 0.12,
    },
    captions: {
      enabled: true,
      style: 'hormozi-bold',
      position: 'bottom',
      fontSize: 62,
      highlightColor: '#FACC15',
      words: syncedWords,
    },
  };

  console.log('4. Compiling real 1080x1920 60-second animated presenter MP4 with FFmpeg...');
  let lastProgress = 0;
  const compiled = await renderRealMp4Job(fullJob, (p) => {
    if (Math.abs(p.progress - lastProgress) >= 10 || p.progress === 100) {
      console.log(`  FFmpeg Progress: ${p.progress}% (${p.stage})`);
      lastProgress = p.progress;
    }
  });

  const finalVideoUrl = compiled.videoUrl || '';
  const finalCoverUrl = compiled.coverUrl || '';
  console.log(`Animated Presenter Video rendered: ${finalVideoUrl} (${compiled.fileSizeMb} MB, ${compiled.durationSec}s)`);

  // Save to latest-showcase.json
  const showcasePath = path.join(process.cwd(), 'data', 'latest-showcase.json');
  fs.mkdirSync(path.dirname(showcasePath), { recursive: true });
  fs.writeFileSync(
    showcasePath,
    JSON.stringify(
      {
        success: true,
        showcase: {
          title: fullJob.title,
          topic: promoTopic,
          durationSec: compiled.durationSec,
          fileSizeMb: compiled.fileSizeMb,
          videoUrl: finalVideoUrl,
          coverUrl: finalCoverUrl,
          voiceoverUrl: savedVo.publicPath,
          job: fullJob,
        },
      },
      null,
      2
    )
  );

  console.log('5. Updated data/latest-showcase.json with professional animated presenter video!');
  console.log('--- PROFESSIONAL ANIMATED VIDEO CREATED SUCCESSFULLY ---');
}

main().catch((err) => {
  console.error('Fatal error generating animated presenter video:', err);
  process.exit(1);
});
