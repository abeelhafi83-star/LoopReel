import type { CaptionWord } from '../src/types/renderManifest.ts';
import {
  estimateCaptionWords,
  tokenizeScript,
  warpCaptionWords,
} from './captionTiming.ts';

/**
 * Forced-alignment-lite for Gemini TTS, which returns audio with NO word
 * timestamps: detect actual speech onset/offset and sentence-pause
 * silences in the WAV, then warp the syllable-weighted estimate onto
 * those real anchors. Captions then land on the voice instead of
 * drifting evenly across the file.
 */

interface WavPcm {
  samples: Float32Array;
  sampleRate: number;
  durationSec: number;
}

export function parseWavPcm(buffer: Buffer): WavPcm | null {
  try {
    if (buffer.length < 44) return null;
    if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
      return null;
    }
    let offset = 12;
    let channels = 1;
    let sampleRate = 24000;
    let bitsPerSample = 16;
    let dataStart = -1;
    let dataSize = 0;
    while (offset + 8 <= buffer.length) {
      const chunkId = buffer.toString('ascii', offset, offset + 4);
      const chunkSize = buffer.readUInt32LE(offset + 4);
      if (chunkId === 'fmt ') {
        channels = Math.max(1, buffer.readUInt16LE(offset + 10));
        sampleRate = buffer.readUInt32LE(offset + 12) || sampleRate;
        bitsPerSample = buffer.readUInt16LE(offset + 22) || 16;
      } else if (chunkId === 'data') {
        dataStart = offset + 8;
        dataSize = Math.min(chunkSize, buffer.length - dataStart);
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }
    if (dataStart < 0 || bitsPerSample !== 16) return null;
    const frameCount = Math.floor(dataSize / (2 * channels));
    const samples = new Float32Array(frameCount);
    for (let i = 0; i < frameCount; i++) {
      let sum = 0;
      for (let c = 0; c < channels; c++) {
        sum += buffer.readInt16LE(dataStart + (i * channels + c) * 2) / 32768;
      }
      samples[i] = sum / channels;
    }
    return { samples, sampleRate, durationSec: frameCount / sampleRate };
  } catch {
    return null;
  }
}

export interface SpeechAnchors {
  speechStartSec: number;
  speechEndSec: number;
  /** Midpoints of silence gaps >= minGapSec inside the speech span. */
  pauseMidpointsSec: number[];
}

export function detectSpeechAnchors(
  pcm: WavPcm,
  opts: { windowSec?: number; minGapSec?: number } = {}
): SpeechAnchors | null {
  const windowSec = opts.windowSec ?? 0.02;
  const minGapSec = opts.minGapSec ?? 0.16;
  const win = Math.max(1, Math.round(pcm.sampleRate * windowSec));
  const windowCount = Math.floor(pcm.samples.length / win);
  if (windowCount < 10) return null;

  const rms = new Float32Array(windowCount);
  let maxRms = 0;
  for (let w = 0; w < windowCount; w++) {
    let sum = 0;
    const base = w * win;
    for (let i = 0; i < win; i++) sum += pcm.samples[base + i] * pcm.samples[base + i];
    rms[w] = Math.sqrt(sum / win);
    if (rms[w] > maxRms) maxRms = rms[w];
  }
  if (maxRms <= 0.001) return null;
  // Adaptive threshold: well above noise floor, well below speech peaks.
  const sorted = [...rms].sort((a, b) => a - b);
  // 2nd percentile: speech can fill >90% of a TTS file, so a higher
  // percentile lands inside speech and breaks the threshold.
  const noiseFloor = sorted[Math.floor(sorted.length * 0.02)] || 0;
  const threshold = Math.min(maxRms * 0.25, Math.max(noiseFloor * 3, maxRms * 0.06));

  const isSpeech = Array.from(rms, (v) => v > threshold);
  const firstSpeech = isSpeech.indexOf(true);
  const lastSpeech = isSpeech.lastIndexOf(true);
  if (firstSpeech < 0 || lastSpeech <= firstSpeech) return null;

  const pauseMidpointsSec: number[] = [];
  const minGapWindows = Math.max(2, Math.round(minGapSec / windowSec));
  let gapStart = -1;
  for (let w = firstSpeech; w <= lastSpeech; w++) {
    if (!isSpeech[w]) {
      if (gapStart < 0) gapStart = w;
    } else {
      if (gapStart >= 0 && w - gapStart >= minGapWindows) {
        pauseMidpointsSec.push(((gapStart + w) / 2) * windowSec);
      }
      gapStart = -1;
    }
  }

  return {
    speechStartSec: firstSpeech * windowSec,
    speechEndSec: (lastSpeech + 1) * windowSec,
    pauseMidpointsSec,
  };
}

/**
 * Timed caption words for a TTS WAV: syllable-weighted estimate warped
 * onto detected speech onset/offset + sentence pauses. Falls back to the
 * plain estimate when the audio can't be analyzed.
 */
export function alignCaptionWordsToWav(
  script: string,
  wavBuffer: Buffer,
  durationSec: number
): CaptionWord[] {
  const estimate = estimateCaptionWords(script, durationSec);
  const pcm = parseWavPcm(wavBuffer);
  if (!pcm || estimate.length === 0) return estimate;
  const anchors = detectSpeechAnchors(pcm);
  if (!anchors) return estimate;

  const tokens = tokenizeScript(script);
  const warpAnchors: Array<{ estimatedSec: number; actualSec: number }> = [
    { estimatedSec: estimate[0].startSec, actualSec: anchors.speechStartSec },
  ];

  // Sentence-end words should end right before a real pause. Match each
  // estimated sentence boundary to the nearest unused detected pause.
  const usedPauses = new Set<number>();
  for (let i = 0; i < tokens.length - 1; i++) {
    if (!/[.!?…]["'”’)]?$/.test(tokens[i])) continue;
    const estBoundary = (estimate[i].endSec + estimate[i + 1].startSec) / 2;
    let bestIdx = -1;
    let bestDist = Infinity;
    anchors.pauseMidpointsSec.forEach((pause, idx) => {
      if (usedPauses.has(idx)) return;
      const dist = Math.abs(pause - estBoundary);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    // Only trust a pause reasonably near the estimate (within 1.2s).
    if (bestIdx >= 0 && bestDist <= 1.2) {
      usedPauses.add(bestIdx);
      warpAnchors.push({
        estimatedSec: estBoundary,
        actualSec: anchors.pauseMidpointsSec[bestIdx],
      });
    }
  }

  warpAnchors.push({
    estimatedSec: estimate[estimate.length - 1].endSec,
    actualSec: anchors.speechEndSec,
  });

  // Keep anchors monotonic in actual time.
  warpAnchors.sort((a, b) => a.estimatedSec - b.estimatedSec);
  for (let i = 1; i < warpAnchors.length; i++) {
    warpAnchors[i].actualSec = Math.max(
      warpAnchors[i].actualSec,
      warpAnchors[i - 1].actualSec + 0.05
    );
  }
  return warpCaptionWords(estimate, warpAnchors);
}

/** Actual MP3 duration from frame headers (no ffprobe dependency). */
export function parseMp3DurationSec(buffer: Buffer): number | null {
  const bitratesV1L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
  const bitratesV2L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
  const sampleRates: Record<number, number[]> = {
    3: [44100, 48000, 32000], // MPEG1
    2: [22050, 24000, 16000], // MPEG2
    0: [11025, 12000, 8000], // MPEG2.5
  };
  let offset = 0;
  if (buffer.length > 10 && buffer.toString('ascii', 0, 3) === 'ID3') {
    const size =
      ((buffer[6] & 0x7f) << 21) | ((buffer[7] & 0x7f) << 14) |
      ((buffer[8] & 0x7f) << 7) | (buffer[9] & 0x7f);
    offset = 10 + size;
  }
  let duration = 0;
  let frames = 0;
  while (offset + 4 <= buffer.length) {
    if (buffer[offset] !== 0xff || (buffer[offset + 1] & 0xe0) !== 0xe0) {
      offset++;
      continue;
    }
    const versionBits = (buffer[offset + 1] >> 3) & 0x03;
    const layerBits = (buffer[offset + 1] >> 1) & 0x03;
    if (versionBits === 1 || layerBits !== 1) { offset++; continue; } // Layer III only
    const bitrateIdx = (buffer[offset + 2] >> 4) & 0x0f;
    const sampleRateIdx = (buffer[offset + 2] >> 2) & 0x03;
    const padding = (buffer[offset + 2] >> 1) & 0x01;
    if (bitrateIdx === 0 || bitrateIdx === 15 || sampleRateIdx === 3) { offset++; continue; }
    const bitrateKbps = (versionBits === 3 ? bitratesV1L3 : bitratesV2L3)[bitrateIdx];
    const sampleRate = sampleRates[versionBits][sampleRateIdx];
    if (!bitrateKbps || !sampleRate) { offset++; continue; }
    const samplesPerFrame = versionBits === 3 ? 1152 : 576;
    const frameSize = Math.floor((samplesPerFrame / 8) * (bitrateKbps * 1000) / sampleRate) + padding;
    if (frameSize < 4) { offset++; continue; }
    duration += samplesPerFrame / sampleRate;
    frames++;
    offset += frameSize;
  }
  return frames > 0 ? parseFloat(duration.toFixed(2)) : null;
}
