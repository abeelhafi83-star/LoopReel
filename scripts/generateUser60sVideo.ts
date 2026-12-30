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
  console.log('--- Starting 60-Second Video Generation for User Story ---');
  const userTopic =
    "A 2-year-old girl with beautiful light-brown hair jumping on a couch while her dad is doing dishes and warning her to stop. She didn't listen. A glass hookah table with two freshly lit glowing charcoal cubes sits nearby. She falls, burning her neck on the hot coals. Frantic rush to the emergency hospital, doctors treating her, and a powerful home safety lesson.";

  console.log('1. Generating 60s viral story manifest with Gemini...');
  const storyResult = await generateViralStory({
    topic: userTopic,
    length: '60s',
    visualStyle: 'Hyper-Realistic 8K Cinema',
  });

  const { job, script } = storyResult;
  console.log(`Story Title: "${job.title}" (${job.title.length} chars)`);
  console.log(`Scene Count: ${job.scenes.length}`);
  console.log(`Script length: ${script.split(/\s+/).length} words`);
  console.log(`Script:\n${script}\n`);

  console.log('2. Synthesizing spoken voiceover via Gemini TTS (voice: Kore)...');
  const ttsResult = await generateGeminiTts({
    script,
    voice: 'Kore',
    style: 'Deeply emotional, urgent, heartfelt parental storytelling with vivid pause and suspense',
  });

  const savedVo = saveMediaBufferToRenders(
    ttsResult.wavBuffer,
    `vo_child_safety_60s`,
    'wav'
  );
  console.log(`Voiceover saved: ${savedVo.publicPath} (${ttsResult.durationSec}s)`);

  // Normalize scene durations to match voiceover or 60.0s target
  const targetTotalSec = Math.max(58.0, Math.min(65.0, ttsResult.durationSec || 60.0));
  const rawScenesDuration = job.scenes.reduce((sum, sc) => sum + sc.durationSec, 0);
  const scale = targetTotalSec / Math.max(1, rawScenesDuration);

  const updatedScenes: RenderScene[] = job.scenes.map((sc, idx) => ({
    ...sc,
    durationSec: parseFloat((sc.durationSec * scale).toFixed(1)),
  }));

  console.log('3. Generating 9:16 vertical images for all scenes...');
  for (let i = 0; i < updatedScenes.length; i++) {
    const sc = updatedScenes[i];
    console.log(`Generating Scene ${i + 1}/${updatedScenes.length}: "${sc.promptNotes.slice(0, 70)}..."`);
    try {
      const imgRes = await generateSceneImage(sc.promptNotes, 'Hyper-Realistic 8K Cinema');
      sc.mediaType = 'image';
      sc.mediaUrl = imgRes.imageUrl;
      console.log(`  -> Scene ${i + 1} image generated successfully (${imgRes.provider})`);
    } catch (err: any) {
      console.warn(`  -> Retrying scene ${i + 1} with safe atmospheric prompt...`);
      try {
        const safePrompt = `9:16 vertical cinematography, living room interior during golden hour, cinematic focus on a modern coffee table with soft ambient light and wooden floors, emotional depth, hyper-realistic 8K cinema photography, shallow depth of field, dramatic chiaroscuro lighting, no text, no watermarks.`;
        const retryRes = await generateSceneImage(safePrompt, 'Hyper-Realistic 8K Cinema');
        sc.mediaType = 'image';
        sc.mediaUrl = retryRes.imageUrl;
        console.log(`  -> Scene ${i + 1} fallback image generated successfully!`);
      } catch (err2: any) {
        console.error(`  -> Failed image fallback for scene ${i + 1}: ${err2.message}`);
      }
    }
  }

  // Update captions with exact timestamps
  const syncedWords = buildCaptionWordsFromScript(script, targetTotalSec);

  const fullJob: RenderJob = {
    ...job,
    scenes: updatedScenes,
    audio: {
      voiceoverUrl: savedVo.publicPath,
      backgroundMusicUrl: 'https://cdn.freesound.org/previews/612/612610_5674468-lq.mp3',
      musicVolume: 0.10,
    },
    captions: {
      enabled: true,
      style: 'hormozi-bold',
      position: 'bottom',
      fontSize: 60,
      highlightColor: '#FACC15',
      words: syncedWords,
    },
  };

  console.log('4. Compiling real 1080x1920 60-second MP4 with FFmpeg...');
  let lastProgress = 0;
  const compiled = await renderRealMp4Job(fullJob, (p) => {
    if (Math.abs(p.progress - lastProgress) >= 10 || p.progress === 100) {
      console.log(`  FFmpeg Progress: ${p.progress}% (${p.stage})`);
      lastProgress = p.progress;
    }
  });

  const finalVideoUrl = compiled.videoUrl || '';
  const finalCoverUrl = compiled.coverUrl || '';
  console.log(`Video rendered: ${finalVideoUrl} (${compiled.fileSizeMb} MB, ${compiled.durationSec}s)`);
  console.log(`Cover image: ${finalCoverUrl}`);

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
          topic: userTopic,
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

  console.log('5. Updated data/latest-showcase.json with new 60-second video!');
  console.log('--- ALL DONE SUCCESSFULLY ---');
}

main().catch((err) => {
  console.error('Fatal error generating 60s video:', err);
  process.exit(1);
});
