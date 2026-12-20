/**
 * Speech Synthesis & In-Memory WAV Audio Generator
 * Solves the 0:37 / 0:00 HTML5 audio duration bug and provides reliable
 * browser voiceover speech synthesis matching Remotion and timeline playback.
 */

// Helper to write string bytes to DataView
function writeString(view: DataView, offset: number, string: string): void {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

/**
 * Creates a valid, audible in-memory 16-bit 44.1kHz PCM WAV Blob URL.
 * Generates an ambient carrier bed so HTML <audio> has a real, stable duration
 * and scrubber without any cross-origin CORS failures.
 */
export function createWavAudioBlob(durationSec: number): string {
  const safeDuration = Math.max(1, Math.min(120, durationSec));
  const sampleRate = 44100;
  const numChannels = 1;
  const totalSamples = Math.ceil(safeDuration * sampleRate);
  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);

  // RIFF Chunk Descriptor
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeString(view, 8, 'WAVE');

  // "fmt " sub-chunk
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // SubChunk1Size (16 for PCM)
  view.setUint16(20, 1, true); // AudioFormat (1 = PCM)
  view.setUint16(22, numChannels, true); // NumChannels
  view.setUint32(24, sampleRate, true); // SampleRate
  view.setUint32(28, sampleRate * numChannels * 2, true); // ByteRate
  view.setUint16(32, numChannels * 2, true); // BlockAlign
  view.setUint16(34, 16, true); // BitsPerSample

  // "data" sub-chunk
  writeString(view, 36, 'data');
  view.setUint32(40, totalSamples * 2, true);

  // Generate gentle ambient acoustic presence (subtle warm room tone so it plays genuinely)
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    // Low-level subtle presence sine waves (imperceptible warm carrier ~0.003 amp)
    const sample = Math.sin(2 * Math.PI * 180 * t) * 0.002 + Math.sin(2 * Math.PI * 360 * t) * 0.001;
    view.setInt16(44 + i * 2, Math.floor(sample * 32767), true);
  }

  const blob = new Blob([view], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

/**
 * Calculates estimated speech duration in seconds from script text.
 */
export function estimateScriptDuration(
  script: string,
  wordCount?: number,
  playbackSpeed: number = 1.0
): number {
  const count = wordCount || (script ? script.trim().split(/\s+/).length : 20);
  const safeSpeed = Math.max(0.5, Math.min(2.0, playbackSpeed));
  // Average English speech rate is ~2.5 - 2.8 words per second (~0.38 - 0.42s per word)
  const seconds = (count * 0.42) / safeSpeed;
  return Math.max(3, Math.round(seconds * 10) / 10);
}

/**
 * Safely stops all active speech utterances.
 */
export function stopSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch (e) {
      console.warn('speechSynthesis cancel error:', e);
    }
  }
}

/**
 * Speaks narration script with explicit cancellation of prior utterances,
 * rate control, and best-matching natural voice.
 */
export function speakNarration(
  script: string,
  playbackSpeed: number = 1.0,
  onStart?: () => void,
  onEnd?: () => void,
  onError?: (err: any) => void
): SpeechSynthesisUtterance | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }

  try {
    // 1. ALWAYS cancel any prior speech first
    window.speechSynthesis.cancel();

    const cleanText = script.trim();
    if (!cleanText) return null;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = Math.max(0.7, Math.min(1.8, playbackSpeed));
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    // Pick natural English voice
    const voices = window.speechSynthesis.getVoices();
    const naturalVoice =
      voices.find(
        (v) =>
          v.lang.startsWith('en') &&
          (v.name.includes('Natural') ||
            v.name.includes('Google') ||
            v.name.includes('Samantha') ||
            v.name.includes('Daniel') ||
            v.name.includes('Karen') ||
            v.name.includes('Alex'))
      ) || voices.find((v) => v.lang.startsWith('en')) || voices[0];

    if (naturalVoice) {
      utterance.voice = naturalVoice;
    }

    utterance.onstart = () => {
      onStart?.();
    };

    utterance.onend = () => {
      onEnd?.();
    };

    utterance.onerror = (e) => {
      // SpeechSynthesis cancellation emits 'canceled' or 'interrupted' which is normal
      if (e.error !== 'canceled' && e.error !== 'interrupted') {
        onError?.(e);
      }
      onEnd?.();
    };

    window.speechSynthesis.speak(utterance);
    return utterance;
  } catch (err) {
    console.warn('Failed to speak narration:', err);
    return null;
  }
}
