export function estimateScriptDuration(
  script: string,
  wordsPerSec = 2.45,
  playbackSpeed = 1.0
): number {
  const words = (script || '').trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return 0;
  const speed = Math.max(0.5, Math.min(2.0, playbackSpeed || 1.0));
  return parseFloat(Math.max(1.5, words / (wordsPerSec * speed)).toFixed(1));
}

/**
 * Builds a valid, seekable 8-bit unsigned 8kHz mono RIFF/WAVE PCM byte array whose cadence
 * follows the script words & punctuation over exact `durationSec`. Zero network or API cost.
 */
export function buildPreviewVoiceoverWavBytes(
  script: string,
  durationSec: number,
  pitch = 1.0
): Uint8Array {
  const safeDuration = Math.max(1.5, Math.min(180, Number.isFinite(durationSec) ? durationSec : 8));
  const sampleRate = 8000;
  const totalSamples = Math.max(sampleRate, Math.round(safeDuration * sampleRate));
  const bytes = new Uint8Array(44 + totalSamples);
  const view = new DataView(bytes.buffer);

  // RIFF Header
  bytes[0] = 0x52; bytes[1] = 0x49; bytes[2] = 0x46; bytes[3] = 0x46; // 'RIFF'
  view.setUint32(4, 36 + totalSamples, true);
  bytes[8] = 0x57; bytes[9] = 0x41; bytes[10] = 0x56; bytes[11] = 0x45; // 'WAVE'
  // fmt chunk
  bytes[12] = 0x66; bytes[13] = 0x6d; bytes[14] = 0x74; bytes[15] = 0x20; // 'fmt '
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // byteRate (8000 * 1 * 1)
  view.setUint16(32, 1, true); // blockAlign
  view.setUint16(34, 8, true); // 8-bit unsigned PCM
  // data chunk
  bytes[36] = 0x64; bytes[37] = 0x61; bytes[38] = 0x74; bytes[39] = 0x61; // 'data'
  view.setUint32(40, totalSamples, true);

  const tokens = (script || 'LoopReel voiceover preview track.').trim().split(/\s+/).filter(Boolean);
  const wordCount = Math.max(1, tokens.length);
  const baseHz = Math.max(130, Math.min(290, 175 * (pitch || 1)));
  const twoPiOverSr = (Math.PI * 2) / sampleRate;

  let phase1 = 0;
  let phase2 = 0;
  const wordWindow = totalSamples / wordCount;

  for (let i = 0; i < totalSamples; i++) {
    const wordIdx = Math.min(wordCount - 1, Math.floor(i / wordWindow));
    const localProgress = (i - wordIdx * wordWindow) / wordWindow;
    const token = tokens[wordIdx] || 'a';
    const hasEndPause = /[.!?…—]$/.test(token);
    const activePortion = hasEndPause ? 0.68 : 0.84;

    if (localProgress > activePortion) {
      bytes[44 + i] = 128;
      continue;
    }

    const attack = Math.min(1, localProgress / 0.08);
    const release = Math.min(1, (activePortion - localProgress) / 0.12);
    const env = Math.max(0, Math.min(1, attack * release));
    const intonation = 1 + 0.12 * Math.sin(wordIdx * 1.37) + (token.includes('?') ? 0.16 * localProgress : -0.05 * localProgress);
    const freq = baseHz * intonation;

    phase1 += twoPiOverSr * freq;
    phase2 += twoPiOverSr * freq * 1.5;
    if (phase1 > Math.PI * 2) phase1 -= Math.PI * 2;
    if (phase2 > Math.PI * 2) phase2 -= Math.PI * 2;

    const wave = 0.72 * Math.sin(phase1) + 0.28 * Math.sin(phase2);
    const sample = Math.round(128 + wave * env * 22);
    bytes[44 + i] = sample < 0 ? 0 : sample > 255 ? 255 : sample;
  }

  return bytes;
}

export function createPreviewVoiceoverWavBlobUrl(
  script: string,
  durationSec: number,
  pitch = 1.0
): string {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return '';
  }
  const bytes = buildPreviewVoiceoverWavBytes(script, durationSec, pitch);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

let activeUtteranceRef: SpeechSynthesisUtterance | null = null;
let pendingSpeakTimer: number | null = null;
let stallCheckTimer: number | null = null;
let fallbackEndTimer: number | null = null;
let activeSpeakSession = 0;
let voicesWarmed = false;
let sharedAudioCtx: AudioContext | null = null;

function getOrUnlockAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function unlockPreviewAudioContext(): AudioContext | null {
  return getOrUnlockAudioContext();
}

function warmSpeechVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    const synth = window.speechSynthesis;
    if (!voicesWarmed && typeof synth.addEventListener === 'function') {
      voicesWarmed = true;
      synth.addEventListener('voiceschanged', () => {
        try {
          synth.getVoices();
        } catch {
          // ignore
        }
      });
    }
    return synth.getVoices();
  } catch {
    return [];
  }
}

/**
 * Audible warm studio vocal-cadence chime fallback when headless/muted OS SpeechSynthesis
 * lacks voices or silently blocks utterances. Unlocked synchronously inside user gesture.
 */
function playFallbackVoiceCadence(rate: number, pitch: number, onEnd?: () => void): boolean {
  const ctx = getOrUnlockAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (fallbackEndTimer !== null) {
      window.clearTimeout(fallbackEndTimer);
      fallbackEndTimer = null;
    }
    const baseHz = Math.max(150, Math.min(360, 220 * (pitch || 1)));
    const stepDur = Math.max(0.12, 0.17 / Math.max(0.75, rate || 1));
    const notes = [baseHz, baseHz * 1.16, baseHz * 1.08, baseHz * 1.25, baseHz * 1.12];
    const now = ctx.currentTime + 0.01;
    notes.forEach((freq, i) => {
      const startAt = now + i * stepDur;
      const stopAt = startAt + stepDur * 1.05;

      const osc = ctx.createOscillator();
      const subOsc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startAt);

      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(freq * 1.5, startAt);

      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.14, startAt + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);

      osc.connect(gain);
      subOsc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startAt);
      subOsc.start(startAt);
      osc.stop(stopAt + 0.015);
      subOsc.stop(stopAt + 0.015);
    });
    const sessionAtStart = activeSpeakSession;
    fallbackEndTimer = window.setTimeout(() => {
      fallbackEndTimer = null;
      if (sessionAtStart === activeSpeakSession) {
        onEnd?.();
      }
    }, Math.round(notes.length * stepDur * 1000) + 80);
    return true;
  } catch {
    return false;
  }
}

let musicFallbackEndTimer: number | null = null;
let musicFallbackSession = 0;

export function stopMusicFallback(): void {
  musicFallbackSession += 1;
  if (musicFallbackEndTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(musicFallbackEndTimer);
    musicFallbackEndTimer = null;
  }
}

export function playMusicFallbackCadence(presetKey = '', onEnd?: () => void): boolean {
  const ctx = getOrUnlockAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    stopMusicFallback();
    const sessionAtStart = musicFallbackSession;
    const isPulse = /pulse|tech|upbeat|trap/i.test(presetKey);
    const isLofi = /lofi|chill/i.test(presetKey);
    const isViolin = /symphony|violin|emotional/i.test(presetKey);
    const isSadPiano = /sad[-_ ]?piano/i.test(presetKey);
    const isHopeful = /hopeful/i.test(presetKey);
    const isAcoustic = /acoustic|gentle/i.test(presetKey);
    const notes = isViolin
      ? [293.66, 349.23, 329.63, 293.66, 261.63, 293.66, 349.23, 392.0]
      : isSadPiano
        ? [220, 261.63, 329.63, 293.66, 261.63, 246.94, 220]
        : isHopeful
          ? [293.66, 369.99, 392.0, 440.0, 493.88, 587.33]
          : isAcoustic
            ? [261.63, 329.63, 392.0, 329.63, 293.66, 329.63, 392.0]
            : isPulse
              ? [220, 261.63, 329.63, 392, 329.63, 261.63, 220, 293.66]
              : isLofi
                ? [261.63, 329.63, 392, 493.88, 392, 329.63]
                : [196, 246.94, 293.66, 392, 329.63, 246.94];
    const stepDur = isPulse ? 0.24 : isViolin || isSadPiano ? 0.44 : 0.36;
    const now = ctx.currentTime + 0.015;
    notes.forEach((freq, idx) => {
      const startAt = now + idx * stepDur;
      const stopAt = startAt + stepDur * 1.15;
      const osc = ctx.createOscillator();
      const pad = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isPulse ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, startAt);
      pad.type = 'sine';
      pad.frequency.setValueAtTime(freq * 0.5, startAt);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.1, startAt + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
      osc.connect(gain);
      pad.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      pad.start(startAt);
      osc.stop(stopAt + 0.02);
      pad.stop(stopAt + 0.02);
    });
    musicFallbackEndTimer = window.setTimeout(() => {
      musicFallbackEndTimer = null;
      if (sessionAtStart === musicFallbackSession) {
        onEnd?.();
      }
    }, Math.round(notes.length * stepDur * 1000) + 120);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeech(): void {
  activeSpeakSession += 1;
  if (pendingSpeakTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }
  if (stallCheckTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(stallCheckTimer);
    stallCheckTimer = null;
  }
  if (fallbackEndTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(fallbackEndTimer);
    fallbackEndTimer = null;
  }
  activeUtteranceRef = null;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function speakNarration(
  script: string,
  rate = 1.0,
  onStart?: () => void,
  onEnd?: () => void,
  onError?: () => void,
  pitch = 1.0
): void {
  const clean = (script || '').trim();
  if (!clean) {
    onEnd?.();
    return;
  }

  // Unlock AudioContext synchronously during user gesture click before any async speech callback
  getOrUnlockAudioContext();

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    stopSpeech();
    const played = playFallbackVoiceCadence(rate, pitch, onEnd);
    if (played) {
      onStart?.();
    } else {
      onError?.();
    }
    return;
  }

  stopSpeech();
  const sessionId = activeSpeakSession;
  const synth = window.speechSynthesis;

  const issueSpeak = () => {
    if (sessionId !== activeSpeakSession) return;
    try {
      if (synth.paused) {
        synth.resume();
      }
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.rate = Math.max(0.7, Math.min(1.5, rate || 1.0));
      utterance.pitch = Math.max(0.6, Math.min(1.4, pitch || 1.0));
      utterance.volume = 1.0;

      const voices = warmSpeechVoices();
      const looksSpanish = /[áéíóúñ¿¡]|\b(hola|historia|esta es|así sonará|gatito|lince)\b/i.test(clean);
      const preferred = looksSpanish
        ? voices.find((v) => /^es/i.test(v.lang) && /Google|Natural|Monica|Paulina/i.test(v.name)) ||
          voices.find((v) => /^es/i.test(v.lang)) ||
          voices[0]
        : voices.find(
            (v) => /en[-_]US/i.test(v.lang) && /Google|Natural|Samantha|Aria/i.test(v.name)
          ) ||
          voices.find((v) => /en/i.test(v.lang)) ||
          voices[0];
      if (preferred) {
        utterance.voice = preferred;
        utterance.lang = preferred.lang;
      }

      let started = false;
      let settled = false;

      utterance.onstart = () => {
        if (sessionId !== activeSpeakSession || settled) return;
        started = true;
        if (stallCheckTimer !== null) {
          window.clearTimeout(stallCheckTimer);
          stallCheckTimer = null;
        }
        onStart?.();
      };
      utterance.onend = () => {
        if (stallCheckTimer !== null) {
          window.clearTimeout(stallCheckTimer);
          stallCheckTimer = null;
        }
        if (activeUtteranceRef === utterance) {
          activeUtteranceRef = null;
        }
        if (sessionId !== activeSpeakSession || settled) return;
        settled = true;
        onEnd?.();
      };
      utterance.onerror = () => {
        if (stallCheckTimer !== null) {
          window.clearTimeout(stallCheckTimer);
          stallCheckTimer = null;
        }
        if (activeUtteranceRef === utterance) {
          activeUtteranceRef = null;
        }
        if (sessionId !== activeSpeakSession || settled) return;
        settled = true;
        // Fall back to audible studio chime cadence so preview is never dead silent
        if (playFallbackVoiceCadence(rate, pitch, onEnd)) {
          onStart?.();
        } else {
          onError?.();
        }
      };

      activeUtteranceRef = utterance;
      synth.speak(utterance);
      if (synth.paused) {
        synth.resume();
      }

      // Guard against silent Chromium/Safari drops where utterance stalls pending or never fires onstart
      stallCheckTimer = window.setTimeout(() => {
        stallCheckTimer = null;
        if (sessionId !== activeSpeakSession || started || settled) return;
        settled = true;
        activeUtteranceRef = null;
        try {
          synth.cancel();
        } catch {
          // ignore
        }
        if (playFallbackVoiceCadence(rate, pitch, onEnd)) {
          onStart?.();
        } else {
          onError?.();
        }
      }, 360);
    } catch {
      if (playFallbackVoiceCadence(rate, pitch, onEnd)) {
        onStart?.();
      } else {
        onError?.();
      }
    }
  };

  // Chromium silently drops utterances queued synchronously after cancel() if speaking/pending.
  const wasBusy = synth.speaking || synth.pending;
  if (wasBusy) {
    pendingSpeakTimer = window.setTimeout(() => {
      pendingSpeakTimer = null;
      issueSpeak();
    }, 55);
  } else {
    issueSpeak();
  }
}
