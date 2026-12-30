import fs from 'fs';
import path from 'path';
import {
  buildCaptionWordsFromScript,
  generateGeminiTts,
  generateSceneImage,
  generateViralStory,
} from '../lib/geminiClient';
import { renderRealMp4Job, saveMediaBufferToRenders } from '../lib/realVideoRenderer';
import { RenderJob, RenderScene } from '../src/types/renderManifest';

async function main() {
  console.log('--- Generating Client Promo & Guide Video for LoopReel AI ---');
  const promoTopic =
    "Tired of spending hours editing short videos? Meet LoopReel AI. The ultimate hands-free automation studio that writes emotional stories, generates cinematic 9:16 vertical motion visuals, adds professional voiceovers, and auto-publishes to TikTok and YouTube Shorts every single day. Stop editing and start scaling. Click the link in our bio to subscribe to Creator Daily for just $59 a month and put your channel on autopilot right now!";

  console.log('1. Generating viral promo story manifest with Gemini...');
  const storyResult = await generateViralStory({
    topic: promoTopic,
    length: '60s',
    visualStyle: 'Hyper-Realistic 8K Cinema',
  });

  const { job, script } = storyResult;
  console.log(`Promo Title: "${job.title}" (${job.title.length} chars)`);
  console.log(`Scene Count: ${job.scenes.length}`);
  console.log(`Script length: ${script.split(/\s+/).length} words`);

  console.log('2. Synthesizing spoken voiceover via Gemini TTS (voice: Kore)...');
  const ttsResult = await generateGeminiTts({
    script,
    voice: 'Kore',
    style: 'High-energy, persuasive, exciting SaaS founder and marketer voice with crystal clear pacing',
  });

  const savedVo = saveMediaBufferToRenders(
    ttsResult.wavBuffer,
    `vo_loopreel_promo_60s`,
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

  console.log('3. Generating 9:16 vertical promo images for all scenes...');
  for (let i = 0; i < updatedScenes.length; i++) {
    const sc = updatedScenes[i];
    try {
      const imgRes = await generateSceneImage(sc.promptNotes, 'Hyper-Realistic 8K Cinema');
      sc.mediaType = 'image';
      sc.mediaUrl = imgRes.imageUrl;
      console.log(`  -> Promo Scene ${i + 1} generated successfully`);
    } catch {
      const safePrompt = `9:16 vertical cinematography, futuristic AI video dashboard screen, glowing neon lights, sleek mobile app mockup, hyper-realistic 8K cinema photography, no text, no watermarks.`;
      const retryRes = await generateSceneImage(safePrompt, 'Hyper-Realistic 8K Cinema');
      sc.mediaType = 'image';
      sc.mediaUrl = retryRes.imageUrl;
      console.log(`  -> Promo Scene ${i + 1} fallback generated successfully`);
    }
  }

  const syncedWords = buildCaptionWordsFromScript(script, targetTotalSec);

  const fullJob: RenderJob = {
    ...job,
    title: 'Automate Your Shorts with LoopReel AI',
    description: 'Stop spending hours editing! Launch your hands-free automated viral channel in 1 click.',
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

  console.log('4. Compiling real 1080x1920 60-second promo MP4 with FFmpeg...');
  let lastProgress = 0;
  const compiled = await renderRealMp4Job(fullJob, (p) => {
    if (Math.abs(p.progress - lastProgress) >= 10 || p.progress === 100) {
      console.log(`  FFmpeg Progress: ${p.progress}% (${p.stage})`);
      lastProgress = p.progress;
    }
  });

  const finalVideoUrl = compiled.videoUrl || '';
  const finalCoverUrl = compiled.coverUrl || '';
  console.log(`Promo Video rendered: ${finalVideoUrl} (${compiled.fileSizeMb} MB, ${compiled.durationSec}s)`);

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

  console.log('5. Updated data/latest-showcase.json with promotional guide video!');
  console.log('--- PROMO VIDEO CREATED SUCCESSFULLY ---');
}

main().catch((err) => {
  console.error('Fatal error generating promo video:', err);
  process.exit(1);
});
