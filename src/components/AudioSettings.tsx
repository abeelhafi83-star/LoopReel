import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BRILLIANT_SYMPHONY_PATH } from '../../lib/brilliantSymphony';
import { CaptionWord, RenderAudio, RenderJob, UserSettings } from '../types/renderManifest';
import {
  createPreviewVoiceoverWavBlobUrl,
  estimateScriptDuration,
  playMusicFallbackCadence,
  speakNarration,
  stopMusicFallback,
  stopSpeech,
  unlockPreviewAudioContext,
} from '../utils/speechAudio';
import { trackGenerateStory } from '../utils/metaPixel';
import { getOptionalAuthHeaders, recordAiUsageEvent } from '../data/aiUsageTracker';
import { useAppLanguage } from '../data/i18n';
import { getWizardCopy } from '../data/wizardCopy';
import { DURATION_SCENE_TARGETS, syncJobDurationAndScenes } from '../data/vaultThumbnails';
import {
  AlertCircle,
  Check,
  Clock,
  Download,
  FastForward,
  Headphones,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';

interface AudioSettingsProps {
  job: RenderJob;
  onChange: (updatedJob: RenderJob) => void;
  userSettings?: UserSettings;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
  preferredStoryLength?: '15s' | '30s' | '60s';
  onPreferredStoryLengthChange?: (length: '15s' | '30s' | '60s') => void;
}

export const DEFAULT_EMOTIONAL_MUSIC_URL = BRILLIANT_SYMPHONY_PATH;
export const DEFAULT_SYMPHONY_VOLUME = 0.2;
const MAX_UPLOAD_AUDIO_BYTES = 10 * 1024 * 1024; // 10MB

export interface StockMusicTrack {
  id: string;
  name: string;
  nameEs: string;
  nameAr: string;
  url: string;
  genre: string;
  genreEs: string;
  genreAr: string;
  isNone?: boolean;
  isDefaultEmotional?: boolean;
  defaultVolume?: number;
}

export const STOCK_MUSIC: StockMusicTrack[] = [
  {
    id: 'brilliant-symphony-strings',
    name: 'Brilliant Symphony Strings (Heart Touching)',
    nameEs: 'Sinfonía de Cuerdas Brillante (Conmovedora)',
    nameAr: 'سيمفونية وتريات مؤثرة (تلامس القلب)',
    url: BRILLIANT_SYMPHONY_PATH,
    genre: 'Symphony / Strings',
    genreEs: 'Sinfonía / Cuerdas',
    genreAr: 'سيمفونية / وتريات',
    isDefaultEmotional: true,
    defaultVolume: 0.2,
  },
  {
    id: 'sad-piano-strings',
    name: 'Sad Piano & Strings',
    nameEs: 'Piano Triste y Cuerdas',
    nameAr: 'بيانو حزين ووتريات',
    url: '/assets/music/sad-piano-strings.mp3',
    genre: 'Sad / Piano',
    genreEs: 'Triste / Piano',
    genreAr: 'حزين / بيانو',
  },
  {
    id: 'hopeful-strings-rise',
    name: 'Hopeful Strings Rise',
    nameEs: 'Cuerdas de Esperanza en Ascenso',
    nameAr: 'وتريات الأمل الصاعدة',
    url: '/assets/music/hopeful-strings-rise.mp3',
    genre: 'Hopeful / Uplifting',
    genreEs: 'Esperanzador / Inspirador',
    genreAr: 'ملهم / صاعد',
  },
  {
    id: 'gentle-acoustic-heart',
    name: 'Gentle Acoustic Heart',
    nameEs: 'Guitarra Acústica Suave',
    nameAr: 'غيتار أكوستيك دافئ',
    url: '/assets/music/gentle-acoustic-heart.mp3',
    genre: 'Acoustic / Heartfelt',
    genreEs: 'Acústica / Cálida',
    genreAr: 'أكوستيك / دافئ',
  },
  {
    id: 'cinematic-ambient',
    name: 'Cinematic Ambient (Viral Mystery)',
    nameEs: 'Ambiente Cinematográfico (Misterio)',
    nameAr: 'أجواء سينمائية (غموض)',
    url: '/assets/music/cinematic-ambient.mp3',
    genre: 'Cinematic / Mystery',
    genreEs: 'Cinematográfico / Misterio',
    genreAr: 'سينمائي / غموض',
  },
  {
    id: 'minimal-tech-pulse',
    name: 'Deep Minimal Tech Pulse',
    nameEs: 'Pulso Tech Minimalista',
    nameAr: 'نبض تقني هادئ',
    url: '/assets/music/minimal-tech-pulse.mp3',
    genre: 'Electronic / Tech',
    genreEs: 'Electrónica / Tech',
    genreAr: 'إلكتروني / تقني',
  },
  {
    id: 'chill-lofi-beat',
    name: 'Chill Lo-Fi Motivation Beat',
    nameEs: 'Ritmo Lo-Fi Motivacional',
    nameAr: 'إيقاع لو-فاي تحفيزي',
    url: '/assets/music/chill-lofi-beat.mp3',
    genre: 'Lo-Fi / Focus',
    genreEs: 'Lo-Fi / Enfoque',
    genreAr: 'لو-فاي / تركيز',
  },
  {
    id: 'none',
    name: 'None / No Music',
    nameEs: 'Ninguna / Sin Música',
    nameAr: 'بدون موسيقى',
    url: '',
    genre: 'Voiceover only',
    genreEs: 'Solo voz',
    genreAr: 'صوت الراوي فقط',
    isNone: true,
  },
];

const GEMINI_VOICES = [
  {
    id: 'Kore',
    label: 'Kore — Crisp Narrator',
    labelEs: 'Kore — Narradora Nítida',
    labelAr: 'كوري — راوية واضحة',
    role: 'Crisp Narrator',
    roleEs: 'Narradora Nítida',
    roleAr: 'راوية واضحة',
    accent: 'from-sky-500/25 to-indigo-500/20 border-sky-400/40 text-sky-200',
    rate: 1.0,
    pitch: 1.05,
  },
  {
    id: 'Charon',
    label: 'Charon — Deep Cinematic',
    labelEs: 'Charon — Profunda y Cinematográfica',
    labelAr: 'شارون — عميق وسينمائي',
    role: 'Deep Cinematic',
    roleEs: 'Profunda y Cine',
    roleAr: 'عميق وسينمائي',
    accent: 'from-amber-500/25 to-orange-500/20 border-amber-400/40 text-amber-200',
    rate: 0.94,
    pitch: 0.82,
  },
  {
    id: 'Puck',
    label: 'Puck — Energetic Storyteller',
    labelEs: 'Puck — Narrador Enérgico',
    labelAr: 'باك — راوٍ حيوي',
    role: 'Energetic Storyteller',
    roleEs: 'Narrador Enérgico',
    roleAr: 'راوٍ حيوي',
    accent: 'from-emerald-500/25 to-teal-500/20 border-emerald-400/40 text-emerald-200',
    rate: 1.08,
    pitch: 1.12,
  },
  {
    id: 'Fenrir',
    label: 'Fenrir — Bold & Dramatic',
    labelEs: 'Fenrir — Intensa y Dramática',
    labelAr: 'فنرير — جريء ودرامي',
    role: 'Bold & Dramatic',
    roleEs: 'Intensa y Dramática',
    roleAr: 'جريء ودرامي',
    accent: 'from-rose-500/25 to-purple-500/20 border-rose-400/40 text-rose-200',
    rate: 0.98,
    pitch: 0.88,
  },
  {
    id: 'Zephyr',
    label: 'Zephyr — Energetic Warm Narrator (Riley style)',
    labelEs: 'Zephyr — Narrador Enérgico y Cálido',
    labelAr: 'زيفير — راوٍ دافئ وحيوي',
    role: 'Energetic Warm (Default)',
    roleEs: 'Enérgica y Cálida',
    roleAr: 'دافئ وحيوي',
    accent: 'from-purple-500/25 to-fuchsia-500/20 border-purple-400/40 text-purple-200',
    rate: 1.04,
    pitch: 1.03,
  },
];

const VOICE_STYLES = [
  {
    value: 'Engaging, cinematic short-form storyteller with crisp pacing',
    labelEs: 'Narrador cinematográfico ágil y envolvente para videos cortos',
  },
  {
    value: 'Dramatic, mysterious documentary narrator with subtle pauses',
    labelEs: 'Narrador documental dramático y misterioso con pausas sutiles',
  },
  {
    value: 'High-energy viral hook delivery with punchy emphasis',
    labelEs: 'Locución viral con alta energía y énfasis impactante',
  },
  {
    value: 'Calm, warm, reassuring bedtime-story cadence',
    labelEs: 'Cadencia tranquila, cálida y reconfortante tipo relato',
  },
];

function buildLocalCaptionWords(script: string, totalDurationSec: number): CaptionWord[] {
  const tokens = script.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const startOffset = 0.15;
  const available = Math.max(1, totalDurationSec - 0.3);
  const weights = tokens.map((w) => {
    const base = Math.max(2, w.replace(/[^a-zA-Z0-9]/g, '').length);
    const pause = /[.!?…—]$/.test(w) ? 3.5 : /[,;:]$/.test(w) ? 1.8 : 0;
    return base + pause;
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  let cursor = startOffset;
  return tokens.map((w, idx) => {
    const slice = (weights[idx] / totalWeight) * available;
    const startSec = parseFloat(cursor.toFixed(2));
    const endSec = parseFloat((cursor + slice * 0.92).toFixed(2));
    cursor += slice;
    return {
      word: w.toUpperCase(),
      startSec,
      endSec: Math.max(startSec + 0.08, endSec),
    };
  });
}

export const AudioSettings: React.FC<AudioSettingsProps> = ({
  job,
  onChange,
  userSettings,
  onShowToast,
  preferredStoryLength,
  onPreferredStoryLengthChange,
}) => {
  const { audio, captions, scenes } = job;
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  const isAr = lang === 'ar';
  const wc = useMemo(() => getWizardCopy(lang), [lang]);

  const derivedScript = useMemo(() => {
    if (captions.words && captions.words.length > 0) {
      return captions.words.map((w) => w.word).join(' ');
    }
    return job.description || job.title || '';
  }, [captions.words, job.description, job.title]);

  const [narrationScript, setNarrationScript] = useState(derivedScript);
  const [geminiVoice, setGeminiVoice] = useState(audio.voiceName || 'Kore');
  const [voiceStyle, setVoiceStyle] = useState(VOICE_STYLES[0].value);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [isGeneratingVoice, setIsGeneratingVoice] = useState(false);
  const [isGeneratingLength, setIsGeneratingLength] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isSpeakingBrowser, setIsSpeakingBrowser] = useState(false);
  const [samplingVoiceId, setSamplingVoiceId] = useState<string | null>(null);

  // Audio Player state
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioSrcFailed, setAudioSrcFailed] = useState(false);
  const [previewWavUrl, setPreviewWavUrl] = useState<string>('');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const musicPreviewRef = useRef<HTMLAudioElement | null>(null);
  const musicFadeTimerRef = useRef<number | null>(null);
  const customAudioInputRef = useRef<HTMLInputElement | null>(null);
  const speechTickerRef = useRef<number | null>(null);
  const prevJobIdRef = useRef<string>(job.jobId);
  const isSeekingRef = useRef<boolean>(false);
  const pendingSeekRef = useRef<number | null>(null);
  const pendingAutoPlayFallbackRef = useRef<boolean>(false);
  const [previewingMusicUrl, setPreviewingMusicUrl] = useState<string | null>(null);
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [audioUploadError, setAudioUploadError] = useState<string | null>(null);
  const [uploadedTrackMeta, setUploadedTrackMeta] = useState<{
    name: string;
    url: string;
    sizeBytes: number;
  } | null>(() => {
    const existingUrl = (job.audio?.backgroundMusicUrl || '').trim();
    if (
      existingUrl &&
      !STOCK_MUSIC.some((t) => t.url === existingUrl) &&
      (existingUrl.startsWith('/api/renders/bgm_upload_') ||
        existingUrl.startsWith('data:audio/') ||
        existingUrl.startsWith('blob:'))
    ) {
      const cleanName = existingUrl.startsWith('/api/renders/')
        ? existingUrl.split('/').pop() || 'Uploaded Track'
        : 'Uploaded Audio Track';
      return { name: cleanName, url: existingUrl, sizeBytes: 0 };
    }
    return null;
  });

  const clearMusicFadeTimer = () => {
    if (musicFadeTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearInterval(musicFadeTimerRef.current);
      musicFadeTimerRef.current = null;
    }
  };

  const stopSpeechTicker = () => {
    if (speechTickerRef.current !== null && typeof window !== 'undefined') {
      window.clearInterval(speechTickerRef.current);
      speechTickerRef.current = null;
    }
  };

  // Reset source error & verify /api/renders URLs so stale expired renders fall back cleanly
  useEffect(() => {
    setAudioSrcFailed(false);
    pendingSeekRef.current = null;
    const url = (audio.voiceoverUrl || '').trim();
    if (!url || !url.startsWith('/api/renders/')) return;
    let cancelled = false;
    fetch(url, { method: 'HEAD' })
      .then((res) => {
        if (!cancelled && !res.ok) {
          setAudioSrcFailed(true);
        }
      })
      .catch(() => {
        // Ignore transient offline error; <audio onError> handles actual load failures
      });
    return () => {
      cancelled = true;
    };
  }, [audio.voiceoverUrl]);

  // Keep voice selection synced when guest preview or project specifies a voice
  useEffect(() => {
    if (audio.voiceName && GEMINI_VOICES.some((v) => v.id === audio.voiceName)) {
      setGeminiVoice(audio.voiceName);
    }
  }, [audio.voiceName]);

  // Sync script textarea cleanly; reset playback timeline ONLY when switching jobs (not when captions sync on same job)
  useEffect(() => {
    setNarrationScript(derivedScript);
    if (!audio.voiceoverUrl) {
      setDuration(0);
    }
    if (prevJobIdRef.current !== job.jobId) {
      prevJobIdRef.current = job.jobId;
      setCurrentTime(0);
      setDuration(0);
      setIsPlayingVoice(false);
      setIsSpeakingBrowser(false);
      pendingSeekRef.current = null;
      stopSpeechTicker();
      stopSpeech();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    }
  }, [job.jobId, derivedScript, audio.voiceoverUrl]);

  // Stop speech & music preview on unmount
  useEffect(() => {
    return () => {
      stopSpeechTicker();
      stopSpeech();
      stopMusicFallback();
      clearMusicFadeTimer();
      if (musicPreviewRef.current) {
        musicPreviewRef.current.pause();
        musicPreviewRef.current.currentTime = 0;
      }
    };
  }, []);

  const stopMusicPreviewWithFade = (immediate = false) => {
    const player = musicPreviewRef.current;
    stopMusicFallback();
    clearMusicFadeTimer();
    if (!player) {
      setPreviewingMusicUrl(null);
      return;
    }
    if (immediate || player.paused || player.volume <= 0.01) {
      player.pause();
      player.currentTime = 0;
      setPreviewingMusicUrl(null);
      return;
    }
    // Smooth 1.5s fade-out curve matching final MP4 export behavior
    const startVol = player.volume;
    const steps = 15;
    const stepMs = 100;
    let tick = 0;
    musicFadeTimerRef.current = window.setInterval(() => {
      tick += 1;
      const ratio = Math.max(0, 1 - tick / steps);
      player.volume = startVol * ratio;
      if (tick >= steps) {
        clearMusicFadeTimer();
        player.pause();
        player.currentTime = 0;
        setPreviewingMusicUrl(null);
      }
    }, stepMs);
  };

  const handleToggleMusicPreview = (trackUrl: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!trackUrl) {
      stopMusicPreviewWithFade(true);
      return;
    }
    const player = musicPreviewRef.current;
    unlockPreviewAudioContext();
    stopMusicFallback();
    clearMusicFadeTimer();

    if (previewingMusicUrl === trackUrl) {
      stopMusicPreviewWithFade(false);
      return;
    }

    if (audioRef.current) audioRef.current.pause();
    stopSpeechTicker();
    stopSpeech();
    setIsPlayingVoice(false);
    setIsSpeakingBrowser(false);

    const triggerFallback = () => {
      const ok = playMusicFallbackCadence(trackUrl, () => setPreviewingMusicUrl(null));
      if (ok) {
        setPreviewingMusicUrl(trackUrl);
      } else {
        setPreviewingMusicUrl(null);
        onShowToast?.(
          isEs
            ? 'Pista musical seleccionada — se mezcla automáticamente al exportar.'
            : 'Music track selected — mixes automatically on export.',
          'info'
        );
      }
    };

    if (!player || !trackUrl) {
      triggerFallback();
      return;
    }

    const previewBaseVol =
      audio.musicVolume <= 0
        ? 0.48
        : Math.max(0.22, Math.min(0.75, audio.musicVolume * 2.5));
    player.src = trackUrl;
    player.loop = true;
    player.volume = previewBaseVol;
    player.currentTime = 0;
    setPreviewingMusicUrl(trackUrl);
    player
      .play()
      .then(() => setPreviewingMusicUrl(trackUrl))
      .catch(() => triggerFallback());
  };

  const handleSelectMusicTrack = (track: StockMusicTrack) => {
    if (track.isNone || !track.url) {
      stopMusicPreviewWithFade(true);
      updateAudio({
        backgroundMusicUrl: '',
        musicVolume: 0,
      });
      return;
    }
    const nextVol =
      track.defaultVolume !== undefined &&
      (audio.musicVolume <= 0 || audio.backgroundMusicUrl !== track.url)
        ? track.defaultVolume
        : audio.musicVolume > 0
        ? audio.musicVolume
        : DEFAULT_SYMPHONY_VOLUME;
    updateAudio({
      backgroundMusicUrl: track.url,
      musicVolume: nextVol,
    });
  };

  const handleCustomAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAudioUploadError(null);

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const allowedExts = ['mp3', 'wav', 'm4a'];
    const allowedMime = /audio\/(mpeg|mp3|wav|x-wav|mp4|x-m4a|aac)/i.test(file.type);
    if (!allowedExts.includes(ext) && !allowedMime) {
      setAudioUploadError(
        isAr
          ? 'صيغة غير مدعومة. يرجى رفع ملف MP3 أو WAV أو M4A.'
          : isEs
          ? 'Formato no compatible. Sube un archivo MP3, WAV o M4A.'
          : 'Unsupported format. Please upload an MP3, WAV, or M4A file.'
      );
      return;
    }
    if (file.size > MAX_UPLOAD_AUDIO_BYTES) {
      setAudioUploadError(
        isAr
          ? 'حجم الملف يتجاوز 10 ميجابايت. اختر ملفاً أصغر.'
          : isEs
          ? 'El archivo supera los 10MB. Elige un archivo más pequeño.'
          : 'File exceeds the 10MB limit. Please choose a smaller audio file.'
      );
      return;
    }

    setIsUploadingAudio(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read audio file.'));
        reader.readAsDataURL(file);
      });

      let resolvedUrl = '';
      try {
        const headers = await getOptionalAuthHeaders();
        const res = await fetch('/api/audio/upload', {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename: file.name,
            dataUrl,
          }),
        });
        const payload = await res.json().catch(() => ({}));
        if (res.ok && payload.success && payload.audioUrl) {
          resolvedUrl = String(payload.audioUrl);
        }
      } catch {
        // Fallback to local data URL for offline preview
      }

      if (!resolvedUrl) {
        resolvedUrl = dataUrl;
      }

      setUploadedTrackMeta({
        name: file.name,
        url: resolvedUrl,
        sizeBytes: file.size,
      });
      updateAudio({
        backgroundMusicUrl: resolvedUrl,
        musicVolume: DEFAULT_SYMPHONY_VOLUME,
      });
      onShowToast?.(
        isAr
          ? `تم رفع "${file.name}" وتفعيله بمستوى 20%.`
          : isEs
          ? `"${file.name}" subido y activo al 20%.`
          : `Uploaded "${file.name}" — active at 20% volume under narration.`,
        'success'
      );
    } catch (err: any) {
      setAudioUploadError(err?.message || 'Could not upload audio file.');
    } finally {
      setIsUploadingAudio(false);
    }
  };

  const trimmedVoiceoverUrl = (audio.voiceoverUrl || '').trim();
  const hasRealAudioTrack = Boolean(
    !audioSrcFailed &&
      trimmedVoiceoverUrl &&
      (trimmedVoiceoverUrl.startsWith('/api/renders/') ||
        trimmedVoiceoverUrl.startsWith('data:audio/') ||
        trimmedVoiceoverUrl.startsWith('blob:') ||
        trimmedVoiceoverUrl.startsWith('/assets/') ||
        /^https:\/\//i.test(trimmedVoiceoverUrl))
  );

  const totalSceneDuration = useMemo(
    () => scenes.reduce((sum, s) => sum + s.durationSec, 0),
    [scenes]
  );

  // Base 1.0x script duration (independent of playbackSpeed so audio.playbackRate accelerates naturally)
  const baseEstimatedDuration = useMemo(
    () => estimateScriptDuration(narrationScript, undefined, 1.0),
    [narrationScript]
  );

  const activeVoicePreset = useMemo(
    () => GEMINI_VOICES.find((v) => v.id === geminiVoice) || GEMINI_VOICES[0],
    [geminiVoice]
  );

  // Synthesize a real seekable RIFF/WAVE preview Blob when no real server WAV exists yet or the remote URL failed
  useEffect(() => {
    if (hasRealAudioTrack || !narrationScript.trim()) {
      setPreviewWavUrl('');
      return;
    }
    const targetSec = Math.max(
      1.5,
      baseEstimatedDuration || totalSceneDuration || 8
    );
    const url = createPreviewVoiceoverWavBlobUrl(
      narrationScript,
      targetSec,
      activeVoicePreset.pitch
    );
    setPreviewWavUrl(url);
    return () => {
      if (url && url.startsWith('blob:') && typeof URL !== 'undefined') {
        URL.revokeObjectURL(url);
      }
    };
  }, [hasRealAudioTrack, narrationScript, baseEstimatedDuration, totalSceneDuration, activeVoicePreset.pitch]);

  const activeAudioSrc = hasRealAudioTrack ? trimmedVoiceoverUrl : previewWavUrl;
  const effectiveDuration = duration > 0 ? duration : baseEstimatedDuration;

  // Ensure phone Chrome immediately loads metadata whenever activeAudioSrc changes & handles auto-fallback play
  useEffect(() => {
    const player = audioRef.current;
    if (!player || !activeAudioSrc) return;
    player.playbackRate = playbackSpeed;
    player.load();
    if (pendingAutoPlayFallbackRef.current) {
      pendingAutoPlayFallbackRef.current = false;
      if (pendingSeekRef.current !== null && Number.isFinite(pendingSeekRef.current)) {
        try {
          player.currentTime = pendingSeekRef.current;
        } catch {
          // Applied in onLoadedMetadata once HAVE_METADATA
        }
      }
      player
        .play()
        .then(() => setIsPlayingVoice(true))
        .catch(() => {
          setIsPlayingVoice(false);
        });
    }
  }, [activeAudioSrc]);

  // Smooth 100ms progress polling synced to actual <audio>.currentTime for phone Chrome seekbar precision
  useEffect(() => {
    if (!isPlayingVoice || isSpeakingBrowser) return;
    const id = window.setInterval(() => {
      const player = audioRef.current;
      if (!player || isSeekingRef.current) return;
      if (Number.isFinite(player.currentTime)) {
        setCurrentTime(player.currentTime);
      }
      if (Number.isFinite(player.duration) && player.duration > 0) {
        setDuration(player.duration);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [isPlayingVoice, isSpeakingBrowser]);

  const updateAudio = (updates: Partial<RenderAudio>) => {
    onChange({
      ...job,
      audio: {
        ...audio,
        ...updates,
      },
    });
  };

  // Sync manual script edits into kinetic captions timeline
  const handleSyncScriptToCaptions = () => {
    const clean = narrationScript.trim();
    if (!clean) return;
    const targetDur = duration > 0 ? duration : totalSceneDuration;
    const syncedWords = buildLocalCaptionWords(clean, targetDur);
    onChange({
      ...job,
      captions: {
        ...captions,
        words: syncedWords,
      },
    });
    onShowToast?.(
      isEs
        ? `${syncedWords.length} palabras sincronizadas con subtítulos (${targetDur.toFixed(1)}s).`
        : `Synced ${syncedWords.length} words to kinetic captions (${targetDur.toFixed(1)}s timeline).`,
      'success'
    );
  };

  // Generate AI story for target video length (15s / 30s / 60s) via Gemini on server
  const handleSelectVideoLength = async (length: '15s' | '30s' | '60s') => {
    onPreferredStoryLengthChange?.(length);
    setIsGeneratingLength(length);
    setVoiceError(null);
    onShowToast?.(
      isAr
        ? `جارٍ كتابة سيناريو ${length} وخطة المشاهد بالذكاء الاصطناعي...`
        : isEs
        ? `Escribiendo guion de ${length} y plan de escenas con Gemini IA...`
        : `Writing ${length} narration script & scene plan with Gemini AI...`,
      'info'
    );

    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/generate/story', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          topic: job.title || 'A futuristic mystery story',
          length,
          storyFormat: job.storyFormat === 'true-animal-story' ? 'true-animal-story' : 'default',
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.job) {
        throw new Error(data.error || `Failed to generate ${length} script`);
      }

      if (data.aiUsage) {
        void recordAiUsageEvent(data.aiUsage, data.job.jobId);
      }

      const durSec = length === '15s' ? 15 : length === '60s' ? 60 : 30;
      trackGenerateStory({
        duration_seconds: durSec,
        style_preset: data.job.visualStylePreset || job.visualStylePreset || 'cinematic_realism',
      });

      const syncedJob = syncJobDurationAndScenes(data.job, length);
      setNarrationScript(data.script || '');
      onChange(syncedJob);
      onShowToast?.(
        `Generated ${length} script (${syncedJob.captions.words.length} words, ${syncedJob.scenes.length} scenes)!`,
        'success'
      );
    } catch (err: any) {
      onShowToast?.(`Script generation error: ${err.message}`, 'error');
    } finally {
      setIsGeneratingLength(null);
    }
  };

  const playBrowserSpeechWithTicker = (textLine: string, speedMultiplier: number) => {
    stopSpeechTicker();
    const rate = Math.max(0.7, Math.min(1.5, activeVoicePreset.rate * speedMultiplier));
    const maxSec = Math.max(1.5, effectiveDuration || baseEstimatedDuration || 6);
    setCurrentTime(0.1);
    setIsSpeakingBrowser(true);
    setIsPlayingVoice(true);

    const startedAt = Date.now();
    speechTickerRef.current = window.setInterval(() => {
      const elapsed = ((Date.now() - startedAt) / 1000) * speedMultiplier;
      setCurrentTime(Math.min(maxSec, Math.max(0.1, elapsed)));
    }, 200);

    speakNarration(
      textLine,
      rate,
      () => {
        setIsSpeakingBrowser(true);
        setIsPlayingVoice(true);
      },
      () => {
        stopSpeechTicker();
        setIsSpeakingBrowser(false);
        setIsPlayingVoice(false);
        setCurrentTime(0);
      },
      () => {
        stopSpeechTicker();
        setIsSpeakingBrowser(false);
        setIsPlayingVoice(false);
      },
      activeVoicePreset.pitch
    );
  };

  // Playback Speed Handler
  const handleSpeedChange = (speed: number) => {
    setPlaybackSpeed(speed);
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
    if (isSpeakingBrowser && !hasRealAudioTrack) {
      stopSpeech();
      playBrowserSpeechWithTicker(narrationScript, speed);
    }
    onShowToast?.(
      isEs ? `Velocidad de reproducción: ${speed}x` : `Playback speed set to ${speed}x`,
      'info'
    );
  };

  // Seek handler works smoothly for both touch/mouse drag & tap-to-seek before or during playback
  const handleSeekTrack = (rawVal: number) => {
    const maxDur = Math.max(0.5, effectiveDuration);
    const clamped = Math.max(0, Math.min(maxDur, Number.isFinite(rawVal) ? rawVal : 0));
    setCurrentTime(clamped);
    const player = audioRef.current;
    if (!player) {
      pendingSeekRef.current = clamped;
      return;
    }
    if (player.readyState >= 1) {
      pendingSeekRef.current = null;
      player.currentTime = clamped;
    } else {
      pendingSeekRef.current = clamped;
      player.load();
    }
  };

  // Play / Pause the real inline <audio> voiceover track (real WAV or synthesized local WAV track)
  const togglePlayVoice = () => {
    unlockPreviewAudioContext();
    const player = audioRef.current;

    if (isPlayingVoice || isSpeakingBrowser || (player && !player.paused)) {
      if (player) player.pause();
      stopSpeechTicker();
      stopSpeech();
      setIsPlayingVoice(false);
      setIsSpeakingBrowser(false);
      return;
    }

    stopSpeechTicker();
    stopSpeech();
    if (musicPreviewRef.current && !musicPreviewRef.current.paused) {
      musicPreviewRef.current.pause();
      setPreviewingMusicUrl(null);
    }

    const previewLine =
      narrationScript.trim() ||
      `Hi, I am ${geminiVoice}. This is how your story narration will sound.`;

    if (player && activeAudioSrc) {
      player.playbackRate = playbackSpeed;
      if (pendingSeekRef.current !== null && player.readyState >= 1) {
        player.currentTime = pendingSeekRef.current;
        pendingSeekRef.current = null;
      } else if (effectiveDuration > 0 && currentTime >= effectiveDuration - 0.15) {
        player.currentTime = 0;
        setCurrentTime(0);
      }
      player
        .play()
        .then(() => {
          setIsPlayingVoice(true);
        })
        .catch(() => {
          if (hasRealAudioTrack) {
            pendingAutoPlayFallbackRef.current = true;
            setAudioSrcFailed(true);
          } else {
            playBrowserSpeechWithTicker(previewLine, playbackSpeed);
          }
        });
    } else {
      playBrowserSpeechWithTicker(previewLine, playbackSpeed);
    }
  };

  // Generate Real Spoken Voiceover via Server-Side Gemini TTS (or optional ElevenLabs)
  const handleGenerateVoiceover = async () => {
    const cleanScript = narrationScript.trim();
    if (!cleanScript) return;

    setIsGeneratingVoice(true);
    setVoiceError(null);
    stopSpeech();
    if (audioRef.current) audioRef.current.pause();
    setIsPlayingVoice(false);
    setIsSpeakingBrowser(false);

    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/generate/voiceover', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          script: cleanScript,
          projectId: job.jobId,
          geminiVoice,
          voiceStyle,
          voiceId: userSettings?.elevenLabsVoiceId || '21m00Tcm4TlvDq8ikWAM',
          apiKey: userSettings?.elevenLabsApiKey || '',
          speed: playbackSpeed,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.audioUrl) {
        throw new Error(data.error || `Voiceover generation failed (HTTP ${res.status})`);
      }

      if (data.aiUsage) {
        void recordAiUsageEvent(data.aiUsage, job.jobId);
      }

      const nextDuration = Number(data.durationSec) || baseEstimatedDuration;
      const syncedWords: CaptionWord[] =
        Array.isArray(data.words) && data.words.length > 0
          ? data.words
          : buildLocalCaptionWords(cleanScript, nextDuration);

      // Keep total scene durations cleanly aligned without inflating 15s/30s/60s plans far past target (e.g. 30s -> 47s)
      let nextScenes = scenes;
      if (nextDuration > totalSceneDuration + 0.5 && scenes.length > 0) {
        const targetCapSec =
          scenes.length <= 4 ? 16 : scenes.length <= 6 ? 31 : 61;
        const cappedDuration = Math.min(nextDuration, Math.max(totalSceneDuration, targetCapSec));
        const scale = cappedDuration / Math.max(1, totalSceneDuration);
        nextScenes = scenes.map((s) => ({
          ...s,
          durationSec: parseFloat(Math.max(1.5, s.durationSec * scale).toFixed(1)),
        }));
      }

      onChange({
        ...job,
        scenes: nextScenes,
        audio: {
          ...audio,
          voiceoverUrl: data.audioUrl,
        },
        captions: {
          ...captions,
          words: syncedWords,
        },
      });

      setDuration(nextDuration);
      setCurrentTime(0);

      onShowToast?.(
        `Generated real spoken voiceover (${nextDuration.toFixed(1)}s via ${
          data.provider === 'elevenlabs' ? 'ElevenLabs' : `Gemini TTS — ${data.voice || geminiVoice}`
        }) and synced ${syncedWords.length} captions!`,
        'success'
      );
    } catch (err: any) {
      const msg = err?.message || 'Voiceover generation failed';
      setVoiceError(msg);
      onShowToast?.(`Voiceover failed: ${msg}`, 'error');
    } finally {
      setIsGeneratingVoice(false);
    }
  };

  // Free Browser SpeechSynthesis quick test button (also supports 1-tap per-voice card Listen)
  const handleListenVoiceSample = (voicePreset: (typeof GEMINI_VOICES)[number]) => {
    unlockPreviewAudioContext();
    if (isSpeakingBrowser && samplingVoiceId === voicePreset.id) {
      stopSpeechTicker();
      stopSpeech();
      setIsSpeakingBrowser(false);
      setIsPlayingVoice(false);
      setSamplingVoiceId(null);
      setCurrentTime(0);
      return;
    }

    if (audioRef.current) audioRef.current.pause();
    stopSpeechTicker();
    stopSpeech();
    setGeminiVoice(voicePreset.id);
    updateAudio({ voiceName: voicePreset.id });
    setSamplingVoiceId(voicePreset.id);

    const previewLine =
      (narrationScript.trim() || '').slice(0, 140) ||
      (isEs
        ? `Hola, soy ${voicePreset.id}. Así sonará la narración de tu historia.`
        : `Hi, I am ${voicePreset.id}. Here is a quick sample of your story narrator voice.`);
    const rate = Math.max(0.7, Math.min(1.5, voicePreset.rate * playbackSpeed));
    setIsSpeakingBrowser(true);
    setIsPlayingVoice(true);

    speakNarration(
      previewLine,
      rate,
      () => {
        setIsSpeakingBrowser(true);
        setIsPlayingVoice(true);
      },
      () => {
        stopSpeechTicker();
        setIsSpeakingBrowser(false);
        setIsPlayingVoice(false);
        setSamplingVoiceId(null);
        setCurrentTime(0);
      },
      () => {
        stopSpeechTicker();
        setIsSpeakingBrowser(false);
        setIsPlayingVoice(false);
        setSamplingVoiceId(null);
      },
      voicePreset.pitch
    );
  };

  const handleTestBrowserSpeech = () => {
    if (isSpeakingBrowser) {
      stopSpeechTicker();
      stopSpeech();
      setIsSpeakingBrowser(false);
      setIsPlayingVoice(false);
      setSamplingVoiceId(null);
      setCurrentTime(0);
      return;
    }

    if (audioRef.current) audioRef.current.pause();
    stopSpeech();
    setSamplingVoiceId(activeVoicePreset.id);
    const previewLine =
      narrationScript.trim() ||
      (isEs
        ? `Hola, soy ${geminiVoice}. Así sonará la narración de tu historia.`
        : `Hi, I am ${geminiVoice}. Here is a quick preview of your story narrator voice.`);
    playBrowserSpeechWithTicker(previewLine, playbackSpeed);
    onShowToast?.(
      isEs
        ? `Escuchando muestra de voz ${geminiVoice} (${playbackSpeed}x)...`
        : `Previewing ${geminiVoice} voice (${playbackSpeed}x)...`,
      'info'
    );
  };

  const formatSec = (sec: number) => {
    const safe = Math.max(0, Math.floor(sec));
    const m = Math.floor(safe / 60);
    const s = Math.floor(safe % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const wordCount = narrationScript.split(/\s+/).filter(Boolean).length;

  return (
    <div className="flex flex-col gap-5">
      {/* Silent Skit Mode Notice when voiceover is disabled */}
      {audio.voiceoverEnabled === false && (
        <div
          data-testid="audio-skit-mode-banner"
          className="px-4 py-3 rounded-2xl bg-purple-500/15 border border-purple-400/40 text-purple-200 text-xs font-semibold flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            {isEs
              ? 'Modo Sketch activo: narración y subtítulos desactivados automáticamente (se conservan efectos de sonido IA).'
              : 'Skit Mode Active: Voiceover & captions auto-disabled (AI sound effects kept).'}
          </span>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...job,
                audio: { ...audio, voiceoverEnabled: true },
              })
            }
            className="px-3 py-1.5 rounded-xl bg-purple-500 hover:bg-purple-400 text-white text-[11px] font-bold cursor-pointer active:scale-95 transition-transform"
          >
            {isEs ? 'Reactivar narración' : 'Re-enable Voiceover'}
          </button>
        </div>
      )}

      {/* 1. Voiceover Generation & Narration Script */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white flex flex-wrap items-center gap-2">
                {isEs ? 'Narración y Voz en Off' : 'Voiceover Narration Pipeline'}
                {userSettings?.elevenLabsApiKey ? (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    {isEs ? 'ElevenLabs activo' : 'ElevenLabs Active'}
                  </span>
                ) : (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    {isEs ? 'Voz IA Gemini (Audio WAV real)' : 'Gemini AI TTS (Real WAV Audio)'}
                  </span>
                )}
              </h4>
              <p className="text-xs text-slate-400">
                {isEs
                  ? 'Genera narración WAV descargable sincronizada con tus escenas y subtítulos dinámicos.'
                  : 'Generates real downloadable WAV narration locked to your scene timeline and kinetic captions.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="toggle-voiceover-enabled-btn"
            onClick={() =>
              onChange({
                ...job,
                audio: { ...audio, voiceoverEnabled: audio.voiceoverEnabled === false },
              })
            }
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all active:scale-95 cursor-pointer ${
              audio.voiceoverEnabled !== false
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            {audio.voiceoverEnabled !== false ? wc.step2VoiceOn : wc.step2VoiceOff}
          </button>
        </div>

        {/* Video Length Selector (AI-generated via Gemini, strictly synced to 15s/4 · 30s/6 · 60s/10) */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 p-2.5 rounded-xl border border-slate-800 mb-3">
          <span className="text-[11px] font-mono font-bold text-slate-300 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            {wc.step2DurationHeading}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['15s', '30s', '60s'] as const).map((len) => {
              const target = DURATION_SCENE_TARGETS[len];
              const activeLen: '15s' | '30s' | '60s' =
                preferredStoryLength ??
                (totalSceneDuration <= 20 ? '15s' : totalSceneDuration <= 42 ? '30s' : '60s');
              const isSelected = activeLen === len;
              return (
                <button
                  key={len}
                  type="button"
                  data-testid={`step2-length-btn-${len}`}
                  aria-pressed={isSelected}
                  disabled={isGeneratingLength !== null}
                  onClick={() => handleSelectVideoLength(len)}
                  className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer border disabled:opacity-40 flex items-center gap-1 tabular-nums ${
                    isSelected
                      ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm'
                      : 'bg-slate-900 text-slate-200 hover:bg-amber-500 hover:text-slate-950 border-slate-800'
                  }`}
                >
                  {isGeneratingLength === len && <Loader2 className="w-3 h-3 animate-spin" />}
                  {len} (~{len === '60s' ? 145 : len === '30s' ? 75 : 38}
                  {wc.wordsAbbr}, {target.sceneCount} {wc.scenesLong})
                </button>
              );
            })}
          </div>
        </div>

        {/* Gemini Voice Horizontal Swipeable Cards + Delivery Style */}
        {!userSettings?.elevenLabsApiKey && (
          <div className="space-y-3 mb-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[10px] font-mono font-bold text-slate-400 uppercase block">
                  {wc.step2VoiceHeading}
                </label>
                <button
                  type="button"
                  data-testid="audio-settings-preview-voice-btn"
                  onClick={handleTestBrowserSpeech}
                  className={`shrink-0 px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    isSpeakingBrowser
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-slate-950 text-amber-300 border-slate-700 hover:border-amber-400'
                  }`}
                >
                  <Volume2 className="w-3 h-3" />
                  <span>{isSpeakingBrowser ? wc.stop : wc.step2ListenActive}</span>
                </button>
              </div>

              <div
                data-testid="voice-cards-carousel"
                className="flex flex-row flex-nowrap overflow-x-auto gap-3 pb-1.5 snap-x snap-mandatory [-webkit-overflow-scrolling:touch] no-scrollbar"
              >
                {GEMINI_VOICES.map((v) => {
                  const isSelected = geminiVoice === v.id;
                  const isListeningThis = isSpeakingBrowser && samplingVoiceId === v.id;
                  return (
                    <div
                      key={v.id}
                      data-testid={`voice-card-${v.id}`}
                      onClick={() => {
                        setGeminiVoice(v.id);
                        updateAudio({ voiceName: v.id });
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setGeminiVoice(v.id);
                          updateAudio({ voiceName: v.id });
                        }
                      }}
                      className={`w-[160px] min-w-[156px] max-w-[168px] shrink-0 snap-start rounded-2xl border p-3 transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                        isSelected
                          ? 'bg-gradient-to-b from-slate-900 to-slate-950 border-[#E06D53] ring-2 ring-[#E06D53]/55 shadow-lg shadow-[#E06D53]/15'
                          : 'bg-slate-950/90 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className={`w-9 h-9 rounded-xl bg-gradient-to-br border flex items-center justify-center shrink-0 ${v.accent}`}
                        >
                          <Mic className="w-4 h-4" />
                        </div>
                        {isSelected && (
                          <span className="w-5 h-5 rounded-full bg-[#E06D53] text-white flex items-center justify-center shrink-0 shadow">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </div>

                      <div className="space-y-0.5 min-w-0">
                        <div className="text-xs font-extrabold text-white truncate">{v.id}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {isAr ? v.roleAr : isEs ? v.roleEs : v.role}
                        </div>
                      </div>

                      <button
                        type="button"
                        data-testid={`voice-listen-btn-${v.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleListenVoiceSample(v);
                        }}
                        className={`w-full min-h-[32px] px-2.5 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer ${
                          isListeningThis
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : 'bg-slate-900 hover:bg-slate-800 text-amber-300 border-slate-700 hover:border-amber-400/70'
                        }`}
                      >
                        {isListeningThis ? (
                          <>
                            <Square className="w-3 h-3 fill-current" />
                            <span>{wc.stop}</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3 h-3" />
                            <span>{wc.listen}</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="text-[10px] font-mono font-bold text-slate-400 uppercase block mb-1">
                {isAr ? 'أسلوب الإلقاء' : isEs ? 'ESTILO DE LOCUCIÓN' : 'DELIVERY STYLE'}
              </label>
              <select
                value={voiceStyle}
                onChange={(e) => setVoiceStyle(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-200"
              >
                {VOICE_STYLES.map((st) => (
                  <option key={st.value} value={st.value}>
                    {isEs ? st.labelEs : st.value}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Script Editor */}
        <div className="space-y-3 mb-4">
          <div className="text-[11px] font-mono font-bold text-slate-400 uppercase flex items-center justify-between">
            <span>{isAr ? 'نص السرد الصوتي' : isEs ? 'GUION DE NARRACIÓN HABLADA' : 'SPOKEN NARRATION SCRIPT'}</span>
            <div className="flex items-center gap-2">
              <span className="text-slate-400 font-mono text-[10px]">
                {wordCount} {isAr ? 'كلمات' : isEs ? 'palabras' : 'words'} • ~{Math.round(wordCount / 2.4)}s
              </span>
              <button
                type="button"
                onClick={handleSyncScriptToCaptions}
                className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-2.5 h-2.5" />
                {isAr ? 'مزامنة مع الترجمة' : isEs ? 'Sincronizar subtítulos' : 'Sync to Captions'}
              </button>
            </div>
          </div>
          <textarea
            rows={4}
            value={narrationScript}
            onChange={(e) => setNarrationScript(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl p-3 text-xs text-slate-100 font-sans leading-relaxed outline-none resize-y"
            placeholder={
              isAr
                ? 'اكتب نص السرد هنا...'
                : isEs
                ? 'Escribe aquí tu guion de narración...'
                : 'Type your narration script here...'
            }
          />

          {voiceError && (
            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{voiceError}</span>
            </div>
          )}

          {/* Action Triggers */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleGenerateVoiceover}
                disabled={isGeneratingVoice || !narrationScript.trim()}
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-bold text-xs rounded-xl shadow-md flex items-center gap-2 transition-all disabled:opacity-40 cursor-pointer"
              >
                {isGeneratingVoice ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-950" />
                    {isAr ? 'جارٍ إنشاء الصوت...' : isEs ? 'Sintetizando audio real...' : 'Synthesizing Real Audio...'}
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 fill-current" />
                    {isAr ? 'إنشاء التعليق الصوتي' : isEs ? 'Generar audio de voz' : 'Generate Voiceover Audio'}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleTestBrowserSpeech}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isSpeakingBrowser
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                }`}
              >
                {isSpeakingBrowser ? (
                  <>
                    <Square className="w-3 h-3 fill-current text-rose-400" />
                    {isAr ? 'إيقاف المعاينة' : isEs ? 'Detener muestra' : 'Stop Preview'}
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 fill-current text-amber-400" />
                    {isAr ? 'معاينة سريعة' : isEs ? 'Vista rápida del navegador' : 'Quick Browser Preview'}
                  </>
                )}
              </button>

              {hasRealAudioTrack && (
                <a
                  href={`${audio.voiceoverUrl}${audio.voiceoverUrl.includes('?') ? '&' : '?'}download=1`}
                  download={`${job.jobId}_voiceover.wav`}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3 h-3" />
                  {isAr ? 'تحميل WAV' : isEs ? 'Descargar WAV' : 'Download WAV'}
                </a>
              )}
            </div>
          </div>
        </div>

        {/* 2. Inline Audio Player with Playback Speed (0.9x to 1.25x) */}
        <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3">
          {Boolean(activeAudioSrc) && (
            <audio
              ref={audioRef}
              src={activeAudioSrc}
              preload="auto"
              playsInline
              onPlay={() => setIsPlayingVoice(true)}
              onPause={() => setIsPlayingVoice(false)}
              onTimeUpdate={() => {
                if (audioRef.current && !isSeekingRef.current) {
                  setCurrentTime(audioRef.current.currentTime);
                }
              }}
              onLoadedMetadata={() => {
                const player = audioRef.current;
                if (!player) return;
                if (Number.isFinite(player.duration) && player.duration > 0) {
                  setDuration(player.duration);
                }
                if (pendingSeekRef.current !== null) {
                  const target = Math.max(
                    0,
                    Math.min(player.duration || effectiveDuration, pendingSeekRef.current)
                  );
                  pendingSeekRef.current = null;
                  player.currentTime = target;
                  setCurrentTime(target);
                }
              }}
              onDurationChange={() => {
                if (
                  audioRef.current &&
                  Number.isFinite(audioRef.current.duration) &&
                  audioRef.current.duration > 0
                ) {
                  setDuration(audioRef.current.duration);
                }
              }}
              onError={() => {
                if (hasRealAudioTrack) {
                  setAudioSrcFailed(true);
                }
                setIsPlayingVoice(false);
              }}
              onEnded={() => {
                setIsPlayingVoice(false);
                setCurrentTime(0);
              }}
            />
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono font-bold text-slate-300 flex items-center gap-1.5">
              <Headphones className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              {hasRealAudioTrack
                ? isEs
                  ? 'PISTA DE VOZ GENERADA (LISTA PARA RENDER MP4)'
                  : 'GENERATED VOICEOVER TRACK (READY FOR MP4 RENDER)'
                : audioSrcFailed
                  ? isEs
                    ? 'PISTA DE VISTA PREVIA (AUDIO LOCAL — TOCA GENERAR PARA WAV NUEVO)'
                    : 'VOICEOVER PREVIEW TRACK (LOCAL AUDIO — CLICK GENERATE FOR FRESH WAV)'
                  : isEs
                    ? 'PISTA DE VISTA PREVIA (TOCA GENERAR PARA VOZ IA)'
                    : 'VOICEOVER PREVIEW TRACK (CLICK GENERATE FOR AI VOICE)'}
            </span>
            <span
              data-testid="voiceover-track-time"
              className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums"
            >
              {formatSec(Math.min(currentTime, effectiveDuration))} / {formatSec(effectiveDuration)}
            </span>
          </div>

          {/* Timeline Scrubber */}
          <div className="w-full flex items-center gap-3">
            <button
              type="button"
              data-testid="voiceover-track-play-btn"
              aria-label={
                isPlayingVoice || isSpeakingBrowser
                  ? isEs
                    ? 'Pausar pista de voz'
                    : 'Pause voiceover track'
                  : isEs
                  ? 'Reproducir pista de voz'
                  : 'Play voiceover track'
              }
              onClick={togglePlayVoice}
              disabled={!activeAudioSrc && !narrationScript.trim()}
              className="w-10 h-10 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black shadow flex items-center justify-center transition-all disabled:opacity-40 cursor-pointer shrink-0 active:scale-95"
            >
              {isPlayingVoice || isSpeakingBrowser ? (
                <Pause className="w-4 h-4 fill-current text-slate-950" />
              ) : (
                <Play className="w-4 h-4 fill-current text-slate-950 ml-0.5" />
              )}
            </button>

            <div className="flex-1 min-h-[36px] flex items-center">
              <input
                type="range"
                data-testid="voiceover-track-seek"
                aria-label={isEs ? 'Mover línea de tiempo de voz' : 'Seek voiceover timeline'}
                min="0"
                max={Math.max(1, effectiveDuration)}
                step="0.05"
                value={Math.min(currentTime, Math.max(1, effectiveDuration))}
                onPointerDown={() => {
                  isSeekingRef.current = true;
                }}
                onTouchStart={() => {
                  isSeekingRef.current = true;
                }}
                onPointerUp={() => {
                  isSeekingRef.current = false;
                }}
                onTouchEnd={() => {
                  isSeekingRef.current = false;
                }}
                onMouseUp={() => {
                  isSeekingRef.current = false;
                }}
                onInput={(e) => handleSeekTrack(parseFloat((e.target as HTMLInputElement).value))}
                onChange={(e) => {
                  handleSeekTrack(parseFloat(e.target.value));
                  isSeekingRef.current = false;
                }}
                className="w-full accent-amber-500 h-2 bg-slate-800 rounded-lg cursor-pointer touch-none"
              />
            </div>
          </div>

          {/* Playback Speed Controls (0.9x to 1.25x) */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[10px] font-mono text-slate-400 uppercase font-semibold flex items-center gap-1">
                <FastForward className="w-3 h-3 text-amber-400" />
                {isAr ? 'السرعة:' : isEs ? 'VELOCIDAD:' : 'PLAYBACK SPEED:'}
              </span>
              {[0.9, 1.0, 1.1, 1.25].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => handleSpeedChange(spd)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold transition-all cursor-pointer ${
                    playbackSpeed === spd
                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                      : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            {isPlayingVoice && (
              <div className="flex items-center gap-0.5 h-4">
                {[12, 18, 14, 22, 10, 16, 20, 14].map((h, i) => (
                  <span
                    key={i}
                    className="w-1 bg-amber-400 rounded-full animate-pulse"
                    style={{
                      height: `${h}px`,
                      animationDelay: `${i * 0.1}s`,
                      animationDuration: '0.6s',
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Background Music & Ducking */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              <Music className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">
                {isAr ? 'موسيقى الخلفية ومستوى الصوت' : isEs ? 'Música de fondo y atenuación' : 'Background Music Track & Ducking'}
              </h4>
              <p className="text-xs text-slate-400">
                {!audio.backgroundMusicUrl || audio.musicVolume <= 0
                  ? isAr
                    ? 'موسيقى الخلفية متوقفة (صوت الراوي فقط).'
                    : isEs
                    ? 'Música desactivada (solo narración).'
                    : 'No background music active (voiceover only).'
                  : isAr
                  ? `تتكرر أسفل التعليق الصوتي بمستوى ${(audio.musicVolume * 100).toFixed(0)}% مع تلاشي ناعم 1.5ث.`
                  : isEs
                  ? `En bucle bajo la narración, atenuada al ${(audio.musicVolume * 100).toFixed(0)}%, con cierre suave de 1.5s.`
                  : `Looped under narration, ducked to ${(audio.musicVolume * 100).toFixed(0)}%, with 1.5s fade-out.`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-xs">
            <span className="text-slate-400">{isAr ? 'المستوى:' : isEs ? 'Vol. atenuado:' : 'Ducked Vol:'}</span>
            <span
              data-testid="music-ducking-readout"
              className="text-amber-400 font-bold bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 tabular-nums"
            >
              {audio.musicVolume <= 0
                ? '0% (Off)'
                : `${(audio.musicVolume * 100).toFixed(0)}% (${audio.musicVolume.toFixed(2)})`}
            </span>
          </div>
        </div>

        {/* Music Ducking / Background Volume Slider (0% off – 30% max, default 20% for symphony/upload) */}
        <div className="mb-4 bg-slate-950 p-3 rounded-xl border border-slate-800/80">
          <div className="flex flex-wrap justify-between items-center gap-1 text-xs mb-2">
            <span className="text-slate-300 font-semibold flex items-center gap-1">
              <Volume2 className="w-3.5 h-3.5 text-amber-400" />
              {isAr
                ? 'مستوى خفض الموسيقى (0% – 30% · الافتراضي: 20%)'
                : isEs
                ? 'Volumen de fondo / atenuación (0% – 30% · Predet.: 20%)'
                : 'Music Ducking / Volume (0% – 30% · Default: 20%)'}
            </span>
            <span className="text-[11px] text-slate-400 font-mono">
              {isAr ? 'تلاشي تلقائي: 1.5ث' : isEs ? 'Cierre auto: 1.5s' : 'Auto-fade: 1.5s curve'}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
              {isAr ? '0% (إيقاف)' : isEs ? '0% (Silencio)' : '0% (Off)'}
            </span>
            <input
              type="range"
              data-testid="music-ducking-slider"
              aria-label={
                isAr
                  ? 'مستوى خفض موسيقى الخلفية'
                  : isEs
                  ? 'Nivel de atenuación de música de fondo'
                  : 'Background music ducking level'
              }
              min="0"
              max="0.30"
              step="0.01"
              value={Math.max(
                0,
                Math.min(0.3, Number.isFinite(audio.musicVolume) ? audio.musicVolume : DEFAULT_SYMPHONY_VOLUME)
              )}
              onChange={(e) => {
                const nextVol = parseFloat(e.target.value);
                if (musicPreviewRef.current && previewingMusicUrl) {
                  musicPreviewRef.current.volume =
                    nextVol <= 0 ? 0 : Math.max(0.12, Math.min(0.75, nextVol * 2.5));
                }
                updateAudio({
                  musicVolume: nextVol,
                  backgroundMusicUrl:
                    nextVol > 0 && !audio.backgroundMusicUrl
                      ? DEFAULT_EMOTIONAL_MUSIC_URL
                      : audio.backgroundMusicUrl,
                });
              }}
              className="flex-1 accent-amber-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
            />
            <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
              {isAr ? '30% (أقصى)' : isEs ? '30% (Máx.)' : '30% (0.30)'}
            </span>
          </div>
          <div className="flex justify-between items-center text-[10px] font-mono text-slate-500 mt-1 px-0.5">
            <span>{isAr ? 'صامت' : isEs ? 'Apagado' : 'Muted'}</span>
            <span className="text-amber-400/80">
              {isAr
                ? 'الافتراضي للسيمفونية والرفع: 20%'
                : isEs
                ? 'Predet. sinfonía / subida: 20%'
                : 'Default symphony / upload: 20%'}
            </span>
            <span>{isAr ? 'قوي' : isEs ? 'Fuerte' : 'Full'}</span>
          </div>
        </div>

        {/* Upload Custom Sound Files (MP3 / WAV / M4A up to 10MB) */}
        <div className="mb-4 flex flex-col gap-2 rounded-xl border border-dashed border-indigo-500/40 bg-indigo-950/15 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Upload className="w-4 h-4 text-indigo-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">
                  {isAr
                    ? 'رفع ملفات صوتية (MP3 / WAV / M4A · حد 10MB)'
                    : isEs
                    ? 'Subir archivos de sonido (MP3 / WAV / M4A · máx. 10MB)'
                    : 'Upload Sound Files (MP3 / WAV / M4A · max 10MB)'}
                </div>
                <div className="text-[11px] text-slate-400">
                  {isAr
                    ? 'استخدم موسيقاك الخاصة أسفل السرد بمستوى 20% مع تكرار وتلاشي 1.5ث.'
                    : isEs
                    ? 'Usa tu propia música al 20% en bucle con cierre suave de 1.5s.'
                    : 'Use your own background track looped under narration at 20% with 1.5s fade-out.'}
                </div>
              </div>
            </div>
            <input
              ref={customAudioInputRef}
              type="file"
              data-testid="upload-sound-file-input"
              accept=".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a,audio/aac"
              onChange={handleCustomAudioUpload}
              className="hidden"
            />
            <button
              type="button"
              data-testid="upload-sound-file-btn"
              disabled={isUploadingAudio}
              onClick={() => customAudioInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/50 text-indigo-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors shrink-0"
            >
              {isUploadingAudio ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{isAr ? 'جارٍ الرفع...' : isEs ? 'Subiendo...' : 'Uploading...'}</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isAr ? 'اختر ملفاً' : isEs ? 'Subir audio' : 'Upload Sound File'}</span>
                </>
              )}
            </button>
          </div>

          {audioUploadError && (
            <div className="text-[11px] text-rose-300 bg-rose-950/40 border border-rose-500/30 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{audioUploadError}</span>
            </div>
          )}

          {uploadedTrackMeta && (
            <div
              data-testid="uploaded-sound-track-card"
              onClick={() =>
                updateAudio({
                  backgroundMusicUrl: uploadedTrackMeta.url,
                  musicVolume: audio.musicVolume > 0 ? audio.musicVolume : DEFAULT_SYMPHONY_VOLUME,
                })
              }
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  updateAudio({
                    backgroundMusicUrl: uploadedTrackMeta.url,
                    musicVolume: audio.musicVolume > 0 ? audio.musicVolume : DEFAULT_SYMPHONY_VOLUME,
                  });
                }
              }}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition-colors ${
                audio.backgroundMusicUrl === uploadedTrackMeta.url
                  ? 'border-indigo-400 bg-indigo-900/40 text-white'
                  : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
              }`}
            >
              <div className="min-w-0 flex items-center gap-2">
                <Music className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold truncate max-w-[220px]">{uploadedTrackMeta.name}</div>
                  <div className="text-[10px] font-mono text-slate-400">
                    {isAr ? 'مرفوع' : isEs ? 'Subido' : 'Uploaded'}
                    {uploadedTrackMeta.sizeBytes > 0
                      ? ` · ${(uploadedTrackMeta.sizeBytes / (1024 * 1024)).toFixed(2)} MB`
                      : ''}
                    {audio.backgroundMusicUrl === uploadedTrackMeta.url
                      ? isAr
                        ? ' · نشط'
                        : isEs
                        ? ' · Activo'
                        : ' · Active'
                      : ''}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-testid="uploaded-music-preview-btn"
                  onClick={(e) => handleToggleMusicPreview(uploadedTrackMeta.url, e)}
                  className={`py-1 px-2.5 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                    previewingMusicUrl === uploadedTrackMeta.url
                      ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                      : 'bg-slate-950 hover:bg-slate-800 text-indigo-300 border border-slate-700'
                  }`}
                >
                  {previewingMusicUrl === uploadedTrackMeta.url ? (
                    <>
                      <Square className="w-2.5 h-2.5 fill-current" />
                      <span>{isAr ? 'إيقاف' : isEs ? 'Detener' : 'Stop'}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-2.5 h-2.5 fill-current" />
                      <span>{isAr ? 'استماع' : isEs ? 'Escuchar' : 'Preview Track'}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  aria-label="Remove uploaded sound file"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (previewingMusicUrl === uploadedTrackMeta.url) {
                      stopMusicPreviewWithFade(true);
                    }
                    const wasActive = audio.backgroundMusicUrl === uploadedTrackMeta.url;
                    setUploadedTrackMeta(null);
                    if (wasActive) {
                      updateAudio({
                        backgroundMusicUrl: DEFAULT_EMOTIONAL_MUSIC_URL,
                        musicVolume: DEFAULT_SYMPHONY_VOLUME,
                      });
                    }
                  }}
                  className="p-1.5 rounded-lg bg-slate-950 hover:bg-rose-950/60 text-slate-400 hover:text-rose-300 border border-slate-700 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Hidden Background Music Preview Player (loops seamlessly) */}
        <audio
          ref={musicPreviewRef}
          loop
          preload="none"
          onEnded={() => setPreviewingMusicUrl(null)}
          className="hidden"
        />

        {/* Curated Background Music Presets */}
        <div
          data-testid="music-cards-carousel"
          className="flex flex-row flex-nowrap overflow-x-auto gap-3 pb-1.5 snap-x snap-mandatory [-webkit-overflow-scrolling:touch] no-scrollbar"
        >
          {STOCK_MUSIC.map((track, i) => {
            const isSelected = track.isNone
              ? !audio.backgroundMusicUrl || audio.backgroundMusicUrl.trim() === ''
              : audio.backgroundMusicUrl === track.url;
            const isPreviewing = !track.isNone && previewingMusicUrl === track.url;
            const displayName = isAr ? track.nameAr : isEs ? track.nameEs : track.name;
            const displayGenre = isAr ? track.genreAr : isEs ? track.genreEs : track.genre;
            return (
              <div
                key={track.id}
                data-testid={`music-card-${track.id}`}
                onClick={() => handleSelectMusicTrack(track)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectMusicTrack(track);
                  }
                }}
                className={`w-[186px] min-w-[178px] max-w-[196px] shrink-0 snap-start p-2.5 rounded-xl text-left border transition-all text-xs flex flex-col justify-between gap-2 cursor-pointer ${
                  isSelected
                    ? track.isNone
                      ? 'border-slate-500 bg-slate-800/80 text-white'
                      : 'border-indigo-500 bg-indigo-950/35 text-white ring-1 ring-indigo-400/40'
                    : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="font-semibold leading-snug line-clamp-2 min-h-[2.25rem] mb-1">
                    {displayName}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono flex items-center justify-between gap-1">
                    <span className="truncate">{displayGenre}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      {track.isDefaultEmotional && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 border border-rose-500/30 font-sans font-bold">
                          {isAr ? 'افتراضي' : isEs ? 'Predet.' : 'Default'}
                        </span>
                      )}
                      {isSelected && <Check className="w-3 h-3 text-indigo-400 shrink-0" />}
                    </span>
                  </div>
                </div>
                {track.isNone ? (
                  <button
                    type="button"
                    data-testid={`music-preview-btn-${i}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectMusicTrack(track);
                    }}
                    className={`w-full py-1 px-2 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-700 text-white border border-slate-500'
                        : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700'
                    }`}
                  >
                    <span>
                      {isAr
                        ? isSelected
                          ? 'تم إيقاف الموسيقى'
                          : 'إيقاف الموسيقى'
                        : isEs
                        ? isSelected
                          ? 'Sin música activo'
                          : 'Usar sin música'
                        : isSelected
                        ? 'Music Off'
                        : 'Mute Music'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid={`music-preview-btn-${i}`}
                    onClick={(e) => handleToggleMusicPreview(track.url, e)}
                    className={`w-full py-1 px-2 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      isPreviewing
                        ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                        : 'bg-slate-900 hover:bg-slate-800 text-indigo-300 border border-slate-700'
                    }`}
                  >
                    {isPreviewing ? (
                      <>
                        <Square className="w-2.5 h-2.5 fill-current" />
                        <span>{isAr ? 'إيقاف المعاينة' : isEs ? 'Detener pista' : 'Stop Preview'}</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-2.5 h-2.5 fill-current" />
                        <span>{isAr ? 'استماع للمقطع' : isEs ? 'Escuchar pista' : 'Preview Track'}</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
