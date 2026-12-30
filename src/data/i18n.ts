import { useCallback, useEffect, useState } from 'react';

export type AppLangCode = 'en' | 'es' | 'ar' | 'fr' | 'pt' | 'de' | 'hi' | 'tr' | 'id' | 'ja';

export interface AppLanguageOption {
  code: AppLangCode;
  name: string;
  nativeName: string;
  shortCode: string;
  dir: 'ltr' | 'rtl';
  speechLocale: string;
}

export const APP_LANGUAGES: readonly AppLanguageOption[] = [
  { code: 'en', name: 'English', nativeName: 'English', shortCode: 'EN', dir: 'ltr', speechLocale: 'en-US' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', shortCode: 'ES', dir: 'ltr', speechLocale: 'es-ES' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', shortCode: 'AR', dir: 'rtl', speechLocale: 'ar-SA' },
  { code: 'fr', name: 'French', nativeName: 'Français', shortCode: 'FR', dir: 'ltr', speechLocale: 'fr-FR' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', shortCode: 'PT', dir: 'ltr', speechLocale: 'pt-BR' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', shortCode: 'DE', dir: 'ltr', speechLocale: 'de-DE' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', shortCode: 'HI', dir: 'ltr', speechLocale: 'hi-IN' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', shortCode: 'TR', dir: 'ltr', speechLocale: 'tr-TR' },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', shortCode: 'ID', dir: 'ltr', speechLocale: 'id-ID' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', shortCode: 'JA', dir: 'ltr', speechLocale: 'ja-JP' },
] as const;

export interface AppCopy {
  splashTagline: string;
  header: {
    freeVideoPill: string;
    signIn: string;
    account: string;
    language: string;
    languageSub: string;
    ownerUnlimited: string;
    crLeft: (left: number, used: number) => string;
    freePassReadyToast: string;
    backToStudio: string;
  };
  tabs: {
    home: string;
    inspire: string;
    create: string;
    videos: string;
    more: string;
  };
  home: {
    heroLiveBadge: string;
    useThisStory: string;
    headline: string;
    headlineAccent: string;
    subtitle: string;
    tabStory: string;
    tabTools: string;
    toolTransformTitle: string;
    toolTransformSub: string;
    toolTrueAiTitle: string;
    toolTrueAiSub: string;
    toolVoiceTitle: string;
    toolVoiceSub: string;
    styleHeading: string;
    stylePixar: string;
    styleSuspense: string;
    stylePet: string;
    promptLabel: string;
    surpriseStory: string;
    clear: string;
    createCta: string;
    createSubcopy: string;
    progressStep1: string;
    progressStep2: string;
    progressStep3: string;
    previewReady: string;
    previewReadyGuest: string;
    playPreview: string;
    pausePreview: string;
    sceneLabel: string;
    voiceLabel: string;
    captionsLabel: string;
    downloadMp4: string;
    downloadMp4Hint: string;
    uploadPost: string;
    exportFullVideo: string;
    openVideo: string;
    copyViralCaption: string;
    copyPinnedComment: string;
    remix: string;
    copiedToast: string;
    pinnedCopiedToast: string;
    watermarkOverlay: string;
    privacyBlurTitle: string;
    privacyBlurSub: string;
    quickStartHeading: string;
    quickStartHint: string;
    remixThisStory: string;
    placeholderExamples: [string, string, string];
  };
  inspire: {
    title: string;
    subtitle: string;
    useThisStory: string;
    emptyTitle: string;
  };
  videos: {
    title: string;
    subtitle: string;
    emptyTitle: string;
    emptyBody: string;
    createFirstCta: string;
    downloadMp4: string;
    openVideo: string;
    copyViralCaption: string;
    copyPinnedComment: string;
    remix: string;
    copiedToast: string;
    pinnedCopiedToast: string;
    signInToDownloadToast: string;
    fullLibrary: string;
  };
  more: {
    title: string;
    proCreditsTitle: string;
    proCreditsSub: string;
    transformTitle: string;
    transformSub: string;
    trueAiTitle: string;
    trueAiSub: string;
    inviteTitle: string;
    inviteSub: string;
    autopilotTitle: string;
    autopilotSub: string;
    askLumiTitle: string;
    askLumiSub: string;
    resetLumiPos: string;
    classicEditorTitle: string;
    classicEditorSub: string;
    settingsTitle: string;
    settingsSub: string;
    sendFeedbackTitle: string;
    sendFeedbackSub: string;
    replayIntroTitle: string;
    replayIntroSub: string;
  };
  lumi: {
    name: string;
    subtitle: string;
    welcome: string;
    chip1: string;
    chip2: string;
    chip3: string;
    placeholder: string;
    resetPosition: string;
    resetToast: string;
    close: string;
  };
  auth: {
    signInTitle: string;
    signInSubtitle: string;
    continueGoogle: string;
    unlockTitle: string;
    unlockMicrocopy: string;
    unlockCta: string;
    useEmail: string;
    createAccount: string;
    signIn: string;
    freePassTitle: string;
    freePassBody: string;
  };
}

const TRANSLATIONS: Record<AppLangCode, AppCopy> = {
  en: {
    splashTagline: 'Stories that loop. Reels in 60s.',
    header: {
      freeVideoPill: '1 Free Video',
      signIn: 'Sign In',
      account: 'Account',
      language: 'Language',
      languageSub: 'Translates the app & sets default voiceover/captions',
      ownerUnlimited: '∞ Owner',
      crLeft: (left, used) => `${left} cr left (${used} used)`,
      freePassReadyToast: '1 Free Studio Video pass ready · no card required',
      backToStudio: 'Back to Studio',
    },
    tabs: {
      home: 'Home',
      inspire: 'Inspire',
      create: 'Create',
      videos: 'My Videos',
      more: 'More',
    },
    home: {
      heroLiveBadge: 'Free Story Reel preview',
      useThisStory: 'Use This Story',
      headline: 'Create a 60s Story Reel',
      headlineAccent: 'FOR FREE',
      subtitle: 'Type one idea. Watch your moving vertical story free in 60 seconds.',
      tabStory: 'Story Studio',
      tabTools: 'Quick Tools',
      toolTransformTitle: 'Image Transform',
      toolTransformSub: '25 cr · Separate from 1 Free Video',
      toolTrueAiTitle: 'True AI Video',
      toolTrueAiSub: '25 cr/scene · Full motion scenes',
      toolVoiceTitle: 'Voiceover & Captions',
      toolVoiceSub: 'Customize narrator voice & live captions',
      styleHeading: 'Choose a visual look',
      stylePixar: '3D Pixar',
      styleSuspense: 'Suspense',
      stylePet: 'Pet Skit',
      promptLabel: 'Your story idea',
      surpriseStory: 'Surprise Story',
      clear: 'Clear',
      createCta: 'Create My Free Video',
      createSubcopy: 'Images + voice + captions included. No card.',
      progressStep1: '1. Writing viral hook',
      progressStep2: '2. Designing scenes',
      progressStep3: '3. Building moving preview',
      previewReady: 'Free Story Reel preview',
      previewReadyGuest: 'Free Story Reel preview · Sign in only to download',
      playPreview: 'Play Story Preview',
      pausePreview: 'Pause Preview',
      sceneLabel: 'Scene',
      voiceLabel: 'Voice',
      captionsLabel: 'Captions',
      downloadMp4: 'Download MP4',
      downloadMp4Hint: 'Sign in free (no card required) to download your MP4',
      uploadPost: 'Upload / Post',
      exportFullVideo: 'Export Full Video',
      openVideo: 'Open Video',
      copyViralCaption: 'Copy Viral Caption',
      copyPinnedComment: 'Copy Pinned Comment',
      remix: 'Remix',
      copiedToast: 'Copied ✓',
      pinnedCopiedToast: 'Pinned copied ✓',
      watermarkOverlay: 'PREVIEW • SIGN IN FREE TO DOWNLOAD',
      privacyBlurTitle: 'Preview Protected',
      privacyBlurSub: 'Return to this window or sign in free to download clean 1080p MP4.',
      quickStartHeading: 'Quick Start',
      quickStartHint: 'Swipe · tap Remix',
      remixThisStory: 'Remix This Story',
      placeholderExamples: [
        'A stray dog who walked 100 miles through winter to find his owner...',
        'The quiet janitor who kept every lost glove for 20 winters...',
        'A cheeky cat steals the birthday cake, then leaves one slice behind...',
      ],
    },
    inspire: {
      title: 'Inspire',
      subtitle: 'Real vertical stories ready to remix into your studio in one tap.',
      useThisStory: 'Use This Story',
      emptyTitle: 'Loading featured stories…',
    },
    videos: {
      title: 'My Videos',
      subtitle: 'Your post-ready kit: download, copy viral captions, pinned comment, or remix.',
      emptyTitle: 'No videos yet',
      emptyBody: 'Create your first 60-second story reel — your moving preview builds in seconds.',
      createFirstCta: 'Create My Free Video',
      downloadMp4: 'Download MP4',
      openVideo: 'Open Video',
      copyViralCaption: 'Copy Viral Caption',
      copyPinnedComment: 'Copy Pinned Comment',
      remix: 'Remix',
      copiedToast: 'Copied ✓',
      pinnedCopiedToast: 'Pinned copied ✓',
      signInToDownloadToast: 'Sign in free with Google to unlock MP4 download.',
      fullLibrary: 'Open Full Library',
    },
    more: {
      title: 'More',
      proCreditsTitle: 'Pro & Credits',
      proCreditsSub: 'Founding 50% off Mo 1 ($14.49) · Starter $14.99 · Daily $28.99 · Pro $58.99 · Pass $9.99',
      transformTitle: 'Image Transform',
      transformSub: '25 cr — separate from 1 Free Video',
      trueAiTitle: 'True AI Video',
      trueAiSub: '25 cr/scene — full animated motion',
      inviteTitle: 'Invite & Earn',
      inviteSub: '+50 Credits for every creator who joins',
      autopilotTitle: 'Autopilot & Owner Dashboard',
      autopilotSub: 'Daily 9:00 AM ET queue & revenue ledger',
      askLumiTitle: 'Ask Lumi',
      askLumiSub: 'AI Story Co-Pilot for hooks & pacing',
      resetLumiPos: 'Reset Lumi Position',
      classicEditorTitle: 'Classic Editor',
      classicEditorSub: 'Optional 6-step timeline & audio mixer',
      settingsTitle: 'Settings & Legal',
      settingsSub: 'Account, language, privacy & terms',
      sendFeedbackTitle: 'Send Feedback',
      sendFeedbackSub: 'Quick 5-second question — help us improve',
      replayIntroTitle: 'Replay Intro',
      replayIntroSub: 'Watch the LoopReel opening animation again',
    },
    lumi: {
      name: 'Lumi',
      subtitle: 'AI Story Co-Pilot',
      welcome: 'Hi, I am Lumi. Need a stronger 3-second hook, more emotion, or help with your free video?',
      chip1: 'Write a 60s viral hook',
      chip2: 'Make my story more emotional',
      chip3: 'How does my 1 Free Video work?',
      placeholder: 'Ask Lumi about your story or hook…',
      resetPosition: 'Reset Position',
      resetToast: 'Lumi position reset ✓',
      close: 'Close',
    },
    auth: {
      signInTitle: 'Unlock Your Free Video',
      signInSubtitle: 'Your story preview stays saved. 1 free 1080p MP4 — no credit card required.',
      continueGoogle: 'Continue with Google',
      unlockTitle: 'Sign in free to download 1080p MP4',
      unlockMicrocopy: '✓ 1 Free Story Reel  •  ✓ No Card Required  •  ✓ Images + Voice + Captions',
      unlockCta: 'Continue with Google — Unlock Free Video',
      useEmail: 'Use email & password instead',
      createAccount: 'Create free account',
      signIn: 'Sign in',
      freePassTitle: 'Your 1 Free Studio Video Pass',
      freePassBody: 'Sign in with Google to export 1 full 1080p vertical story video free. Transform and True AI credits stay completely separate.',
    },
  },
  es: {
    splashTagline: 'Historias en bucle. Reels en 60s.',
    header: {
      freeVideoPill: '1 Video Gratis',
      signIn: 'Entrar',
      account: 'Cuenta',
      language: 'Idioma',
      languageSub: 'Traduce la app y ajusta voz y subtítulos por defecto',
      ownerUnlimited: '∞ Propietario',
      crLeft: (left, used) => `${left} cr libres (${used} usados)`,
      freePassReadyToast: 'Pase de 1 Video Gratis listo · sin tarjeta',
      backToStudio: 'Volver al Estudio',
    },
    tabs: {
      home: 'Inicio',
      inspire: 'Inspirar',
      create: 'Crear',
      videos: 'Mis Videos',
      more: 'Más',
    },
    home: {
      heroLiveBadge: 'Vista previa en bucle',
      useThisStory: 'Usar esta historia',
      headline: 'Crea un Reel de 60s',
      headlineAccent: 'GRATIS',
      subtitle: 'Escribe una idea. Mira tu historia vertical animada gratis en 60 segundos.',
      tabStory: 'Estudio',
      tabTools: 'Herramientas',
      toolTransformTitle: 'Transformar Imagen',
      toolTransformSub: '25 cr · Separado de tu 1 Video Gratis',
      toolTrueAiTitle: 'Video IA Real',
      toolTrueAiSub: '25 cr/escena · Escenas en movimiento',
      toolVoiceTitle: 'Voz y Subtítulos',
      toolVoiceSub: 'Personaliza el narrador y subtítulos vivos',
      styleHeading: 'Elige un estilo visual',
      stylePixar: '3D Pixar',
      styleSuspense: 'Suspenso',
      stylePet: 'Mascotas',
      promptLabel: 'Tu idea de historia',
      surpriseStory: 'Sorpréndeme',
      clear: 'Borrar',
      createCta: 'Crear Mi Reel Gratis de 60s',
      createSubcopy: 'Imágenes + voz + subtítulos incluidos. Sin tarjeta.',
      progressStep1: '1. Escribiendo gancho viral',
      progressStep2: '2. Diseñando escenas',
      progressStep3: '3. Creando vista previa animada',
      previewReady: 'Vista previa lista · Exporta cuando quieras',
      previewReadyGuest: 'Vista previa gratis · Entra solo para descargar',
      playPreview: 'Reproducir vista previa',
      pausePreview: 'Pausar',
      sceneLabel: 'Escena',
      voiceLabel: 'Voz',
      captionsLabel: 'Subtítulos',
      downloadMp4: 'Descargar MP4',
      downloadMp4Hint: 'Inicia sesión gratis (sin tarjeta) para renderizar y descargar en 1080p',
      uploadPost: 'Subir / Publicar',
      exportFullVideo: 'Exportar video completo',
      openVideo: 'Abrir video',
      copyViralCaption: 'Copiar descripción viral',
      copyPinnedComment: 'Copiar comentario fijado',
      remix: 'Remix',
      copiedToast: 'Copiado ✓',
      pinnedCopiedToast: 'Fijado copiado ✓',
      watermarkOverlay: 'VISTA PREVIA • ENTRA GRATIS PARA DESCARGAR',
      privacyBlurTitle: 'Vista previa protegida',
      privacyBlurSub: 'Vuelve a esta pantalla o entra gratis para descargar tu MP4 en 1080p.',
      quickStartHeading: 'Inicio rápido',
      quickStartHint: 'Desliza · toca Remix',
      remixThisStory: 'Hacer Remix',
      placeholderExamples: [
        'Un perro callejero que caminó 100 millas en invierno para volver a casa...',
        'El conserje silencioso que guardó cada guante perdido durante 20 inviernos...',
        'Un gato travieso roba el pastel, pero deja la última rebanada...',
      ],
    },
    inspire: {
      title: 'Inspirar',
      subtitle: 'Historias verticales reales listas para remixear en tu estudio.',
      useThisStory: 'Usar esta historia',
      emptyTitle: 'Cargando historias destacadas…',
    },
    videos: {
      title: 'Mis Videos',
      subtitle: 'Tu kit listo para publicar: descarga, descripción viral, comentario fijado y remix.',
      emptyTitle: 'Aún no hay videos',
      emptyBody: 'Crea tu primer reel de 60 segundos en segundos.',
      createFirstCta: 'Crear mi video gratis',
      downloadMp4: 'Descargar MP4',
      openVideo: 'Abrir video',
      copyViralCaption: 'Copiar descripción viral',
      copyPinnedComment: 'Copiar comentario fijado',
      remix: 'Remix',
      copiedToast: 'Copiado ✓',
      pinnedCopiedToast: 'Fijado copiado ✓',
      signInToDownloadToast: 'Inicia sesión gratis con Google para descargar el MP4.',
      fullLibrary: 'Abrir biblioteca',
    },
    more: {
      title: 'Más',
      proCreditsTitle: 'Pro y Créditos',
      proCreditsSub: 'Founding 50% dto Mes 1 ($14.49) · Starter $14.99 · Daily $28.99 · Pro $58.99 · Pase $9.99',
      transformTitle: 'Transformar Imagen',
      transformSub: '25 cr — separado de 1 Video Gratis',
      trueAiTitle: 'Video IA Real',
      trueAiSub: '25 cr/escena — movimiento cinematográfico',
      inviteTitle: 'Invita y Gana',
      inviteSub: '+50 Créditos por cada creador invitado',
      autopilotTitle: 'Autopilot y Panel del Propietario',
      autopilotSub: 'Cola diaria 9:00 AM ET e ingresos',
      askLumiTitle: 'Preguntar a Lumi',
      askLumiSub: 'Copiloto IA de historias y ganchos',
      resetLumiPos: 'Restablecer posición de Lumi',
      classicEditorTitle: 'Editor Clásico',
      classicEditorSub: 'Editor opcional de 6 pasos y audio',
      settingsTitle: 'Ajustes y Privacidad',
      settingsSub: 'Cuenta, idioma, privacidad y términos',
      sendFeedbackTitle: 'Enviar comentarios',
      sendFeedbackSub: 'Pregunta rápida de 5 segundos',
      replayIntroTitle: 'Ver Intro de nuevo',
      replayIntroSub: 'Reproduce la animación inicial de LoopReel',
    },
    lumi: {
      name: 'Lumi',
      subtitle: 'Copiloto IA de Historias',
      welcome: 'Hola, soy Lumi. ¿Quieres un gancho viral de 3 segundos, más emoción o ayuda con tu video gratis?',
      chip1: 'Escribe un gancho viral de 60s',
      chip2: 'Haz mi historia más emotiva',
      chip3: '¿Cómo funciona mi 1 Video Gratis?',
      placeholder: 'Pregunta a Lumi sobre tu historia…',
      resetPosition: 'Restablecer posición',
      resetToast: 'Posición de Lumi restablecida ✓',
      close: 'Cerrar',
    },
    auth: {
      signInTitle: 'Desbloquea tu Video Gratis',
      signInSubtitle: 'Tu vista previa sigue guardada. 1 MP4 en 1080p gratis — sin tarjeta.',
      continueGoogle: 'Continuar con Google',
      unlockTitle: 'Inicia sesión gratis para descargar en 1080p',
      unlockMicrocopy: '✓ 1 Video Gratis  •  ✓ Sin Tarjeta  •  ✓ MP4 Limpio en 1080p',
      unlockCta: 'Continuar con Google — Desbloquear Video Gratis',
      useEmail: 'Usar correo y contraseña',
      createAccount: 'Crear cuenta gratis',
      signIn: 'Iniciar sesión',
      freePassTitle: 'Tu Pase de 1 Video Gratis',
      freePassBody: 'Inicia sesión con Google para exportar 1 video vertical completo gratis. Los créditos de Transform y Video IA se mantienen aparte.',
    },
  },
  ar: {
    splashTagline: 'قصص لا تنتهي. ريلز في 60 ثانية.',
    header: {
      freeVideoPill: 'فيديو مجاني',
      signIn: 'دخول',
      account: 'حسابي',
      language: 'اللغة',
      languageSub: 'يترجم التطبيق ويضبط لغة الصوت والترجمة تلقائياً',
      ownerUnlimited: '∞ المالك',
      crLeft: (left, used) => `متبقي ${left} رصيد (استُخدم ${used})`,
      freePassReadyToast: 'تذكرة الفيديو المجاني جاهزة · بدون بطاقة',
      backToStudio: 'العودة للاستوديو',
    },
    tabs: {
      home: 'الرئيسية',
      inspire: 'إلهام',
      create: 'إنشاء',
      videos: 'فيديوهاتي',
      more: 'المزيد',
    },
    home: {
      heroLiveBadge: 'معاينة قصة متكررة',
      useThisStory: 'استخدم هذه القصة',
      headline: 'اصنع ريل قصة في 60 ثانية',
      headlineAccent: 'مجاناً',
      subtitle: 'اكتب فكرة واحدة. شاهد قصتك العمودية المتحركة مجاناً خلال 60 ثانية.',
      tabStory: 'استوديو القصة',
      tabTools: 'أدوات سريعة',
      toolTransformTitle: 'تحويل الصورة',
      toolTransformSub: '25 رصيد · منفصل عن الفيديو المجاني',
      toolTrueAiTitle: 'فيديو ذكاء اصطناعي',
      toolTrueAiSub: '25 رصيد/مشهد · حركة سينمائية كاملة',
      toolVoiceTitle: 'التعليق الصوتي والترجمة',
      toolVoiceSub: 'خصّص صوت الراوي والنص المتزامن',
      styleHeading: 'اختر الطابع البصري',
      stylePixar: '3D بيكسار',
      styleSuspense: 'تشويق',
      stylePet: 'مواقف حيوانات',
      promptLabel: 'فكرة قصتك',
      surpriseStory: 'قصة مفاجئة',
      clear: 'مسح',
      createCta: 'أنشئ الفيديو المجاني',
      createSubcopy: 'فيديو مجاني · بدون بطاقة · معاينة قبل التسجيل',
      progressStep1: '1. كتابة افتتاحية جذابة',
      progressStep2: '2. تصميم المشاهد',
      progressStep3: '3. تجهيز المعاينة المتحركة',
      previewReady: 'المعاينة المتحركة جاهزة · صدّر في أي وقت',
      previewReadyGuest: 'معاينة مجانية · سجّل الدخول للتحميل فقط',
      playPreview: 'تشغيل المعاينة',
      pausePreview: 'إيقاف مؤقت',
      sceneLabel: 'مشهد',
      voiceLabel: 'الصوت',
      captionsLabel: 'الترجمة',
      downloadMp4: 'تحميل MP4',
      downloadMp4Hint: 'سجّل الدخول مجاناً (بدون بطاقة) لتحميل ملف MP4',
      uploadPost: 'نشر / رفع',
      exportFullVideo: 'تصدير الفيديو الكامل',
      openVideo: 'فتح الفيديو',
      copyViralCaption: 'نسخ الوصف الفيروسي',
      copyPinnedComment: 'نسخ التعليق المثبت',
      remix: 'ريمكس',
      copiedToast: 'تم النسخ ✓',
      pinnedCopiedToast: 'تم نسخ التعليق المثبت ✓',
      watermarkOverlay: 'معاينة • سجّل مجاناً للتحميل',
      privacyBlurTitle: 'المعاينة محمية',
      privacyBlurSub: 'عد إلى هذه الشاشة أو سجّل مجاناً لتحميل MP4 بدقة 1080p.',
      quickStartHeading: 'بداية سريعة',
      quickStartHint: 'اسحب · اضغط ريمكس',
      remixThisStory: 'أعد صنع القصة',
      placeholderExamples: [
        'كلب ضال سار 100 ميل وسط الثلج ليعود إلى صاحبه...',
        'الحارس الهادئ الذي احتفظ بكل قفاز ضائع لعشرين شتاءً...',
        'قطة ذكية تسرق كعكة العيد ثم تترك قطعة واحدة...',
      ],
    },
    inspire: {
      title: 'إلهام',
      subtitle: 'قصص عمودية حقيقية جاهزة لإعادة الصنع بنقرة واحدة.',
      useThisStory: 'استخدم هذه القصة',
      emptyTitle: 'جارٍ تحميل القصص…',
    },
    videos: {
      title: 'فيديوهاتي',
      subtitle: 'حزمة جاهزة للنشر: تحميل، وصف فيروسي، تعليق مثبت، وريمكس.',
      emptyTitle: 'لا توجد فيديوهات بعد',
      emptyBody: 'أنشئ أول قصة ريل في 60 ثانية خلال لحظات.',
      createFirstCta: 'أنشئ الفيديو المجاني',
      downloadMp4: 'تحميل MP4',
      openVideo: 'فتح الفيديو',
      copyViralCaption: 'نسخ الوصف الفيروسي',
      copyPinnedComment: 'نسخ التعليق المثبت',
      remix: 'ريمكس',
      copiedToast: 'تم النسخ ✓',
      pinnedCopiedToast: 'تم نسخ التعليق المثبت ✓',
      signInToDownloadToast: 'سجّل الدخول مجاناً عبر Google لفتح تحميل MP4.',
      fullLibrary: 'فتح المكتبة الكاملة',
    },
    more: {
      title: 'المزيد',
      proCreditsTitle: 'الباقات والرصيد',
      proCreditsSub: 'Founding خصم 50% للشهر الأول ($14.49) · Starter $14.99 · Daily $28.99 · Pro $58.99 · Pass $9.99',
      transformTitle: 'تحويل الصورة',
      transformSub: '25 رصيد — منفصل عن الفيديو المجاني',
      trueAiTitle: 'فيديو ذكاء اصطناعي',
      trueAiSub: '25 رصيد/مشهد — حركة كاملة',
      inviteTitle: 'ادعُ واربح',
      inviteSub: '+50 رصيد لكل مبدع ينضم',
      autopilotTitle: 'الطيار الآلي ولوحة المالك',
      autopilotSub: 'جدولة 9 صباحاً وسجل الإيرادات',
      askLumiTitle: 'اسأل لومي',
      askLumiSub: 'مساعد القصص والافتتاحيات الذكي',
      resetLumiPos: 'إعادة ضبط موضع لومي',
      classicEditorTitle: 'المحرر الكلاسيكي',
      classicEditorSub: 'محرر الخط الزمني والصوت الاختياري',
      settingsTitle: 'الإعدادات والخصوصية',
      settingsSub: 'الحساب واللغة والشروط',
      sendFeedbackTitle: 'إرسال ملاحظات',
      sendFeedbackSub: 'سؤال سريع في 5 ثوانٍ لتحسين التطبيق',
      replayIntroTitle: 'إعادة عرض المقدمة',
      replayIntroSub: 'شاهد شعار LoopReel المتحرك مرة أخرى',
    },
    lumi: {
      name: 'لومي',
      subtitle: 'مساعد القصص الذكي',
      welcome: 'أهلاً، أنا لومي. هل تريد افتتاحية قوية في 3 ثوانٍ أو مشاعر أعمق لقصتك؟',
      chip1: 'اكتب افتتاحية فيروسية لـ 60 ثانية',
      chip2: 'اجعل قصتي أكثر تأثيراً',
      chip3: 'كيف يعمل الفيديو المجاني؟',
      placeholder: 'اسأل لومي عن قصتك أو الافتتاحية…',
      resetPosition: 'إعادة ضبط الموضع',
      resetToast: 'تمت إعادة ضبط موضع لومي ✓',
      close: 'إغلاق',
    },
    auth: {
      signInTitle: 'افتح فيديوك المجاني',
      signInSubtitle: 'معاينتك محفوظة. فيديو 1080p مجاني بالكامل — بدون بطاقة.',
      continueGoogle: 'المتابعة عبر Google',
      unlockTitle: 'سجّل مجاناً لتحميل MP4 بدقة 1080p',
      unlockMicrocopy: '✓ فيديو مجاني  •  ✓ بدون بطاقة  •  ✓ تحميل فوري بجودة 1080p',
      unlockCta: 'المتابعة عبر Google — افتح الفيديو المجاني',
      useEmail: 'استخدم البريد وكلمة المرور',
      createAccount: 'إنشاء حساب مجاني',
      signIn: 'تسجيل الدخول',
      freePassTitle: 'تذكرة الفيديو المجاني',
      freePassBody: 'سجّل عبر Google لتصدير فيديو عمودي كامل مجاناً. رصيد التحويل وفيديو الذكاء الاصطناعي منفصلان تماماً.',
    },
  },
  fr: {
    splashTagline: 'Histoires en boucle. Reels en 60s.',
    header: {
      freeVideoPill: '1 Vidéo Gratuite',
      signIn: 'Connexion',
      account: 'Compte',
      language: 'Langue',
      languageSub: 'Traduit l’app et règle la voix/sous-titres par défaut',
      ownerUnlimited: '∞ Propriétaire',
      crLeft: (left, used) => `${left} cr restants (${used} utilisés)`,
      freePassReadyToast: 'Pass 1 Vidéo Gratuite prêt · sans carte',
      backToStudio: 'Retour au Studio',
    },
    tabs: {
      home: 'Accueil',
      inspire: 'Inspirer',
      create: 'Créer',
      videos: 'Mes Vidéos',
      more: 'Plus',
    },
    home: {
      heroLiveBadge: 'Aperçu en boucle',
      useThisStory: 'Utiliser cette histoire',
      headline: 'Créez un Reel de 60s',
      headlineAccent: 'GRATUITEMENT',
      subtitle: 'Écrivez une idée. Regardez votre story verticale animée gratuitement en 60 secondes.',
      tabStory: 'Studio',
      tabTools: 'Outils rapides',
      toolTransformTitle: 'Transformation Image',
      toolTransformSub: '25 cr · Séparé de 1 Vidéo Gratuite',
      toolTrueAiTitle: 'Vraie Vidéo IA',
      toolTrueAiSub: '25 cr/scène · Scènes animées',
      toolVoiceTitle: 'Voix & Sous-titres',
      toolVoiceSub: 'Personnalisez le narrateur et les sous-titres',
      styleHeading: 'Choisissez un style visuel',
      stylePixar: '3D Pixar',
      styleSuspense: 'Suspense',
      stylePet: 'Animaux',
      promptLabel: 'Votre idée d’histoire',
      surpriseStory: 'Histoire surprise',
      clear: 'Effacer',
      createCta: 'Créer ma vidéo gratuite',
      createSubcopy: '1 vidéo gratuite · Sans carte · Aperçu sans inscription',
      progressStep1: '1. Écriture de l’accroche virale',
      progressStep2: '2. Création des scènes',
      progressStep3: '3. Montage de l’aperçu animé',
      previewReady: 'Aperçu prêt · Exportez quand vous voulez',
      previewReadyGuest: 'Aperçu gratuit · Connectez-vous pour télécharger',
      playPreview: 'Lire l’aperçu',
      pausePreview: 'Pause',
      sceneLabel: 'Scène',
      voiceLabel: 'Voix',
      captionsLabel: 'Sous-titres',
      downloadMp4: 'Télécharger MP4',
      downloadMp4Hint: 'Connectez-vous gratuitement (sans carte) pour télécharger votre MP4',
      uploadPost: 'Publier',
      exportFullVideo: 'Exporter la vidéo',
      openVideo: 'Ouvrir',
      copyViralCaption: 'Copier la légende virale',
      copyPinnedComment: 'Copier le commentaire épinglé',
      remix: 'Remix',
      copiedToast: 'Copié ✓',
      pinnedCopiedToast: 'Épinglé copié ✓',
      watermarkOverlay: 'APERÇU • CONNEXION GRATUITE POUR TÉLÉCHARGER',
      privacyBlurTitle: 'Aperçu protégé',
      privacyBlurSub: 'Revenez ici ou connectez-vous gratuitement pour télécharger le MP4 1080p.',
      quickStartHeading: 'Démarrage rapide',
      quickStartHint: 'Glissez · touchez Remix',
      remixThisStory: 'Remixer cette histoire',
      placeholderExamples: [
        'Un chien errant a marché 160 km en hiver pour retrouver son maître...',
        'Le concierge discret qui a gardé chaque gant perdu pendant 20 hivers...',
        'Un chat malin vole le gâteau d’anniversaire puis partage la dernière part...',
      ],
    },
    inspire: {
      title: 'Inspirer',
      subtitle: 'De vraies histoires verticales prêtes à être remixées en un geste.',
      useThisStory: 'Utiliser cette histoire',
      emptyTitle: 'Chargement des histoires…',
    },
    videos: {
      title: 'Mes Vidéos',
      subtitle: 'Kit prêt à publier : téléchargement, légende virale, commentaire épinglé et remix.',
      emptyTitle: 'Aucune vidéo pour l’instant',
      emptyBody: 'Créez votre premier Reel de 60 secondes en un clin d’œil.',
      createFirstCta: 'Créer ma vidéo gratuite',
      downloadMp4: 'Télécharger MP4',
      openVideo: 'Ouvrir',
      copyViralCaption: 'Copier la légende virale',
      copyPinnedComment: 'Copier le commentaire épinglé',
      remix: 'Remix',
      copiedToast: 'Copié ✓',
      pinnedCopiedToast: 'Épinglé copié ✓',
      signInToDownloadToast: 'Connectez-vous gratuitement avec Google pour télécharger le MP4.',
      fullLibrary: 'Ouvrir la bibliothèque',
    },
    more: {
      title: 'Plus',
      proCreditsTitle: 'Pro & Crédits',
      proCreditsSub: 'Founding $14.49 · Starter $14.99 · Daily $28.99 · Pro $58.99 · Pass $9.99',
      transformTitle: 'Transformation Image',
      transformSub: '25 cr — séparé de 1 Vidéo Gratuite',
      trueAiTitle: 'Vraie Vidéo IA',
      trueAiSub: '25 cr/scène — mouvement complet',
      inviteTitle: 'Inviter & Gagner',
      inviteSub: '+50 Crédits par créateur invité',
      autopilotTitle: 'Autopilot & Tableau Propriétaire',
      autopilotSub: 'File quotidienne 9h ET & revenus',
      askLumiTitle: 'Demander à Lumi',
      askLumiSub: 'Copilote IA d’histoires et accroches',
      resetLumiPos: 'Réinitialiser la position de Lumi',
      classicEditorTitle: 'Éditeur Classique',
      classicEditorSub: 'Éditeur 6 étapes et mixeur audio optionnel',
      settingsTitle: 'Paramètres & Légal',
      settingsSub: 'Compte, langue, confidentialité',
      sendFeedbackTitle: 'Envoyer un avis',
      sendFeedbackSub: 'Question rapide en 5 secondes',
      replayIntroTitle: 'Revoir l’Intro',
      replayIntroSub: 'Rejouer l’animation d’ouverture LoopReel',
    },
    lumi: {
      name: 'Lumi',
      subtitle: 'Copilote IA d’histoires',
      welcome: 'Bonjour, je suis Lumi. Besoin d’une accroche percutante en 3 secondes ou plus d’émotion ?',
      chip1: 'Écris une accroche virale de 60s',
      chip2: 'Rends mon histoire plus émouvante',
      chip3: 'Comment fonctionne ma Vidéo Gratuite ?',
      placeholder: 'Demandez à Lumi pour votre histoire…',
      resetPosition: 'Réinitialiser',
      resetToast: 'Position de Lumi réinitialisée ✓',
      close: 'Fermer',
    },
    auth: {
      signInTitle: 'Débloquez votre Vidéo Gratuite',
      signInSubtitle: 'Votre aperçu reste sauvegardé. 1 MP4 1080p gratuit — sans carte.',
      continueGoogle: 'Continuer avec Google',
      unlockTitle: 'Connexion gratuite pour télécharger en 1080p',
      unlockMicrocopy: '✓ 1 Vidéo Gratuite  •  ✓ Sans Carte  •  ✓ MP4 1080p Sans Filigrane',
      unlockCta: 'Continuer avec Google — Débloquer gratuitement',
      useEmail: 'Utiliser e-mail et mot de passe',
      createAccount: 'Créer un compte gratuit',
      signIn: 'Se connecter',
      freePassTitle: 'Votre Pass 1 Vidéo Gratuite',
      freePassBody: 'Connectez-vous avec Google pour exporter 1 vidéo verticale 1080p gratuitement. Les crédits Transform et Vidéo IA restent séparés.',
    },
  },
  pt: {
    splashTagline: 'Histórias em loop. Reels em 60s.',
    header: {
      freeVideoPill: '1 Vídeo Grátis',
      signIn: 'Entrar',
      account: 'Conta',
      language: 'Idioma',
      languageSub: 'Traduz o app e define voz/legendas padrão',
      ownerUnlimited: '∞ Dono',
      crLeft: (left, used) => `${left} cr restantes (${used} usados)`,
      freePassReadyToast: 'Passe de 1 Vídeo Grátis pronto · sem cartão',
      backToStudio: 'Voltar ao Estúdio',
    },
    tabs: {
      home: 'Início',
      inspire: 'Inspirar',
      create: 'Criar',
      videos: 'Meus Vídeos',
      more: 'Mais',
    },
    home: {
      heroLiveBadge: 'Prévia em loop',
      useThisStory: 'Usar esta história',
      headline: 'Crie um Reel de 60s',
      headlineAccent: 'GRÁTIS',
      subtitle: 'Digite uma ideia. Veja sua história vertical animada grátis em 60 segundos.',
      tabStory: 'Estúdio',
      tabTools: 'Ferramentas',
      toolTransformTitle: 'Transformar Imagem',
      toolTransformSub: '25 cr · Separado do 1 Vídeo Grátis',
      toolTrueAiTitle: 'Vídeo IA Real',
      toolTrueAiSub: '25 cr/cena · Cenas em movimento',
      toolVoiceTitle: 'Narração e Legendas',
      toolVoiceSub: 'Personalize a voz e legendas ao vivo',
      styleHeading: 'Escolha o estilo visual',
      stylePixar: '3D Pixar',
      styleSuspense: 'Suspense',
      stylePet: 'Pets',
      promptLabel: 'Sua ideia de história',
      surpriseStory: 'História surpresa',
      clear: 'Limpar',
      createCta: 'Criar meu vídeo grátis',
      createSubcopy: '1 vídeo grátis · Sem cartão · Prévia antes do cadastro',
      progressStep1: '1. Criando gancho viral',
      progressStep2: '2. Desenhando cenas',
      progressStep3: '3. Montando prévia animada',
      previewReady: 'Prévia pronta · Exporte quando quiser',
      previewReadyGuest: 'Prévia grátis · Entre só para baixar',
      playPreview: 'Reproduzir prévia',
      pausePreview: 'Pausar',
      sceneLabel: 'Cena',
      voiceLabel: 'Voz',
      captionsLabel: 'Legendas',
      downloadMp4: 'Baixar MP4',
      downloadMp4Hint: 'Entre grátis (sem cartão) para baixar seu MP4',
      uploadPost: 'Postar',
      exportFullVideo: 'Exportar vídeo completo',
      openVideo: 'Abrir vídeo',
      copyViralCaption: 'Copiar legenda viral',
      copyPinnedComment: 'Copiar comentário fixado',
      remix: 'Remix',
      copiedToast: 'Copiado ✓',
      pinnedCopiedToast: 'Fixado copiado ✓',
      watermarkOverlay: 'PRÉVIA • ENTRE GRÁTIS PARA BAIXAR',
      privacyBlurTitle: 'Prévia protegida',
      privacyBlurSub: 'Volte a esta tela ou entre grátis para baixar o MP4 em 1080p.',
      quickStartHeading: 'Início rápido',
      quickStartHint: 'Deslize · toque em Remix',
      remixThisStory: 'Remixar história',
      placeholderExamples: [
        'Um cão de rua caminhou 160 km no inverno para reencontrar seu dono...',
        'O zelador silencioso que guardou cada luva perdida por 20 invernos...',
        'Um gato esperto rouba o bolo e deixa uma fatia escondida...',
      ],
    },
    inspire: {
      title: 'Inspirar',
      subtitle: 'Histórias verticais reais prontas para remixar no seu estúdio.',
      useThisStory: 'Usar esta história',
      emptyTitle: 'Carregando histórias…',
    },
    videos: {
      title: 'Meus Vídeos',
      subtitle: 'Kit pronto para postar: download, legenda viral, comentário fixado e remix.',
      emptyTitle: 'Nenhum vídeo ainda',
      emptyBody: 'Crie seu primeiro reel de 60 segundos agora.',
      createFirstCta: 'Criar meu vídeo grátis',
      downloadMp4: 'Baixar MP4',
      openVideo: 'Abrir vídeo',
      copyViralCaption: 'Copiar legenda viral',
      copyPinnedComment: 'Copiar comentário fixado',
      remix: 'Remix',
      copiedToast: 'Copiado ✓',
      pinnedCopiedToast: 'Fixado copiado ✓',
      signInToDownloadToast: 'Entre grátis com o Google para liberar o download do MP4.',
      fullLibrary: 'Abrir biblioteca',
    },
    more: {
      title: 'Mais',
      proCreditsTitle: 'Pro e Créditos',
      proCreditsSub: 'Founding $14.49 · Starter $14.99 · Daily $28.99 · Pro $58.99 · Passe $9.99',
      transformTitle: 'Transformar Imagem',
      transformSub: '25 cr — separado de 1 Vídeo Grátis',
      trueAiTitle: 'Vídeo IA Real',
      trueAiSub: '25 cr/cena — movimento real',
      inviteTitle: 'Convide e Ganhe',
      inviteSub: '+50 Créditos por criador convidado',
      autopilotTitle: 'Autopilot e Painel do Dono',
      autopilotSub: 'Fila diária 9h ET e receitas',
      askLumiTitle: 'Perguntar à Lumi',
      askLumiSub: 'Copiloto IA de histórias e ganchos',
      resetLumiPos: 'Redefinir posição da Lumi',
      classicEditorTitle: 'Editor Clássico',
      classicEditorSub: 'Editor opcional de 6 etapas e áudio',
      settingsTitle: 'Ajustes e Legal',
      settingsSub: 'Conta, idioma e privacidade',
      sendFeedbackTitle: 'Enviar feedback',
      sendFeedbackSub: 'Pergunta rápida de 5 segundos',
      replayIntroTitle: 'Rever Intro',
      replayIntroSub: 'Assista novamente à animação inicial LoopReel',
    },
    lumi: {
      name: 'Lumi',
      subtitle: 'Copiloto IA de Histórias',
      welcome: 'Oi, eu sou a Lumi. Quer um gancho viral de 3 segundos, mais emoção ou ajuda com seu vídeo grátis?',
      chip1: 'Escreva um gancho viral de 60s',
      chip2: 'Deixe minha história mais emocionante',
      chip3: 'Como funciona meu 1 Vídeo Grátis?',
      placeholder: 'Pergunte à Lumi sobre sua história…',
      resetPosition: 'Redefinir posição',
      resetToast: 'Posição da Lumi redefinida ✓',
      close: 'Fechar',
    },
    auth: {
      signInTitle: 'Desbloqueie seu Vídeo Grátis',
      signInSubtitle: 'Sua prévia fica salva. 1 MP4 1080p grátis — sem cartão.',
      continueGoogle: 'Continuar com Google',
      unlockTitle: 'Entre grátis para baixar em 1080p',
      unlockMicrocopy: '✓ 1 Vídeo Grátis  •  ✓ Sem Cartão  •  ✓ MP4 Limpo 1080p',
      unlockCta: 'Continuar com Google — Desbloquear Vídeo Grátis',
      useEmail: 'Usar e-mail e senha',
      createAccount: 'Criar conta grátis',
      signIn: 'Entrar',
      freePassTitle: 'Seu Passe de 1 Vídeo Grátis',
      freePassBody: 'Entre com o Google para exportar 1 vídeo vertical completo grátis. Créditos de Transform e Vídeo IA ficam separados.',
    },
  },
  de: {
    splashTagline: 'Stories im Loop. Reels in 60s.',
    header: {
      freeVideoPill: '1 Gratis-Video',
      signIn: 'Anmelden',
      account: 'Konto',
      language: 'Sprache',
      languageSub: 'Übersetzt die App & setzt Voiceover/Untertitel',
      ownerUnlimited: '∞ Inhaber',
      crLeft: (left, used) => `${left} cr frei (${used} genutzt)`,
      freePassReadyToast: '1 Gratis-Video-Pass bereit · keine Karte nötig',
      backToStudio: 'Zurück zum Studio',
    },
    tabs: {
      home: 'Start',
      inspire: 'Entdecken',
      create: 'Erstellen',
      videos: 'Meine Videos',
      more: 'Mehr',
    },
    home: {
      heroLiveBadge: 'Loop-Vorschau',
      useThisStory: 'Story nutzen',
      headline: 'Erstelle ein 60s Story-Reel',
      headlineAccent: 'KOSTENLOS',
      subtitle: 'Eine Idee eingeben. Deine bewegte Vertical-Story gratis in 60 Sekunden ansehen.',
      tabStory: 'Story-Studio',
      tabTools: 'Schnell-Tools',
      toolTransformTitle: 'Bild-Transform',
      toolTransformSub: '25 cr · Getrennt vom 1 Gratis-Video',
      toolTrueAiTitle: 'Echtes KI-Video',
      toolTrueAiSub: '25 cr/Szene · Bewegte Szenen',
      toolVoiceTitle: 'Stimme & Untertitel',
      toolVoiceSub: 'Erzähler & Live-Untertitel anpassen',
      styleHeading: 'Wähle einen Look',
      stylePixar: '3D Pixar',
      styleSuspense: 'Spannung',
      stylePet: 'Tier-Skit',
      promptLabel: 'Deine Story-Idee',
      surpriseStory: 'Zufallsidee',
      clear: 'Leeren',
      createCta: 'Gratis-Video erstellen',
      createSubcopy: '1 Gratis-Video · Keine Karte · Vorschau ohne Login',
      progressStep1: '1. Viral-Hook schreiben',
      progressStep2: '2. Szenen entwerfen',
      progressStep3: '3. Bewegte Vorschau bauen',
      previewReady: 'Vorschau bereit · Jederzeit exportieren',
      previewReadyGuest: 'Gratis-Vorschau · Login erst zum Download',
      playPreview: 'Vorschau abspielen',
      pausePreview: 'Pause',
      sceneLabel: 'Szene',
      voiceLabel: 'Stimme',
      captionsLabel: 'Untertitel',
      downloadMp4: 'MP4 laden',
      downloadMp4Hint: 'Kostenlos anmelden (ohne Karte), um dein MP4 herunterzuladen',
      uploadPost: 'Hochladen',
      exportFullVideo: 'Vollbild exportieren',
      openVideo: 'Öffnen',
      copyViralCaption: 'Viral-Caption kopieren',
      copyPinnedComment: 'Fixierten Kommentar kopieren',
      remix: 'Remix',
      copiedToast: 'Kopiert ✓',
      pinnedCopiedToast: 'Kommentar kopiert ✓',
      watermarkOverlay: 'VORSCHAU • GRATIS ANMELDEN ZUM DOWNLOAD',
      privacyBlurTitle: 'Vorschau geschützt',
      privacyBlurSub: 'Kehre zurück oder melde dich kostenlos für 1080p MP4 an.',
      quickStartHeading: 'Schnellstart',
      quickStartHint: 'Wischen · Remix tippen',
      remixThisStory: 'Story remixen',
      placeholderExamples: [
        'Ein streunender Hund lief 160 km im Winter zurück zu seinem Besitzer...',
        'Der stille Hausmeister, der 20 Winter lang jeden Handschuh aufhob...',
        'Eine freche Katze stiehlt die Torte und teilt das letzte Stück...',
      ],
    },
    inspire: {
      title: 'Entdecken',
      subtitle: 'Echte Hochformat-Storys — mit einem Tipp im Studio remixen.',
      useThisStory: 'Story nutzen',
      emptyTitle: 'Storys werden geladen…',
    },
    videos: {
      title: 'Meine Videos',
      subtitle: 'Komplettpaket zum Posten: Download, Viral-Caption, Top-Kommentar & Remix.',
      emptyTitle: 'Noch keine Videos',
      emptyBody: 'Erstelle dein erstes 60-Sekunden-Reel in wenigen Augenblicken.',
      createFirstCta: 'Gratis-Video erstellen',
      downloadMp4: 'MP4 laden',
      openVideo: 'Öffnen',
      copyViralCaption: 'Viral-Caption kopieren',
      copyPinnedComment: 'Fixierten Kommentar kopieren',
      remix: 'Remix',
      copiedToast: 'Kopiert ✓',
      pinnedCopiedToast: 'Kommentar kopiert ✓',
      signInToDownloadToast: 'Kostenlos mit Google anmelden, um das MP4 zu laden.',
      fullLibrary: 'Bibliothek öffnen',
    },
    more: {
      title: 'Mehr',
      proCreditsTitle: 'Pro & Credits',
      proCreditsSub: 'Founding $14.49 · Starter $14.99 · Daily $28.99 · Pro $58.99 · Pass $9.99',
      transformTitle: 'Bild-Transform',
      transformSub: '25 cr — getrennt vom 1 Gratis-Video',
      trueAiTitle: 'Echtes KI-Video',
      trueAiSub: '25 cr/Szene — echte Bewegung',
      inviteTitle: 'Einladen & Verdienen',
      inviteSub: '+50 Credits pro eingeladenem Creator',
      autopilotTitle: 'Autopilot & Owner-Dashboard',
      autopilotSub: 'Tägliche 9:00 ET Queue & Umsatz',
      askLumiTitle: 'Lumi fragen',
      askLumiSub: 'KI-Story-Co-Pilot für Hooks & Tempo',
      resetLumiPos: 'Lumi-Position zurücksetzen',
      classicEditorTitle: 'Klassischer Editor',
      classicEditorSub: 'Optionaler 6-Schritte-Editor & Audio',
      settingsTitle: 'Einstellungen & Rechtliches',
      settingsSub: 'Konto, Sprache & Datenschutz',
      sendFeedbackTitle: 'Feedback senden',
      sendFeedbackSub: 'Kurze 5-Sekunden-Frage',
      replayIntroTitle: 'Intro wiederholen',
      replayIntroSub: 'LoopReel-Startanimation erneut abspielen',
    },
    lumi: {
      name: 'Lumi',
      subtitle: 'KI-Story-Co-Pilot',
      welcome: 'Hi, ich bin Lumi. Brauchst du einen starken 3-Sekunden-Hook oder mehr Emotion?',
      chip1: 'Schreibe einen 60s Viral-Hook',
      chip2: 'Mache meine Story emotionaler',
      chip3: 'Wie funktioniert mein 1 Gratis-Video?',
      placeholder: 'Frage Lumi nach deiner Story…',
      resetPosition: 'Position zurücksetzen',
      resetToast: 'Lumi-Position zurückgesetzt ✓',
      close: 'Schließen',
    },
    auth: {
      signInTitle: 'Gratis-Video freischalten',
      signInSubtitle: 'Deine Vorschau bleibt gespeichert. 1 Gratis-MP4 in 1080p — ohne Karte.',
      continueGoogle: 'Mit Google fortfahren',
      unlockTitle: 'Gratis anmelden für 1080p MP4',
      unlockMicrocopy: '✓ 1 Gratis-Video  •  ✓ Keine Karte  •  ✓ Sauberes 1080p MP4',
      unlockCta: 'Mit Google fortfahren — Gratis freischalten',
      useEmail: 'E-Mail & Passwort nutzen',
      createAccount: 'Gratis-Konto erstellen',
      signIn: 'Anmelden',
      freePassTitle: 'Dein 1 Gratis-Video-Pass',
      freePassBody: 'Melde dich mit Google an, um 1 volles 1080p-Story-Video gratis zu exportieren. Transform- & KI-Credits bleiben getrennt.',
    },
  },
  hi: {
    splashTagline: 'लूप होने वाली कहानियाँ। 60 सेकंड में रील्स।',
    header: {
      freeVideoPill: '1 मुफ़्त वीडियो',
      signIn: 'साइन इन',
      account: 'खाता',
      language: 'भाषा',
      languageSub: 'पूरा ऐप अनुवाद करें और वॉइस/कैप्शन भाषा चुनें',
      ownerUnlimited: '∞ ओनर',
      crLeft: (left, used) => `${left} cr बचे (${used} उपयोग)`,
      freePassReadyToast: '1 मुफ़्त स्टूडियो वीडियो पास तैयार · कार्ड नहीं चाहिए',
      backToStudio: 'स्टूडियो पर लौटें',
    },
    tabs: {
      home: 'होम',
      inspire: 'प्रेरणा',
      create: 'बनाएं',
      videos: 'मेरे वीडियो',
      more: 'अधिक',
    },
    home: {
      heroLiveBadge: 'लाइव लूप प्रिव्यू',
      useThisStory: 'यह कहानी चुनें',
      headline: '60 सेकंड की स्टोरी रील बनाएं',
      headlineAccent: 'बिल्कुल मुफ़्त',
      subtitle: 'एक आइडिया लिखें। 60 सेकंड में अपनी चलती हुई वर्टिकल कहानी मुफ़्त देखें।',
      tabStory: 'स्टोरी स्टूडियो',
      tabTools: 'त्वरित टूल्स',
      toolTransformTitle: 'इमेज ट्रांसफ़ॉर्म',
      toolTransformSub: '25 cr · 1 मुफ़्त वीडियो से अलग',
      toolTrueAiTitle: 'ट्रू AI वीडियो',
      toolTrueAiSub: '25 cr/सीन · फुल मोशन दृश्य',
      toolVoiceTitle: 'वॉइसओवर और कैप्शन',
      toolVoiceSub: 'आवाज़ और लाइव कैप्शन बदलें',
      styleHeading: 'विज़ुअल स्टाइल चुनें',
      stylePixar: '3D पिक्सार',
      styleSuspense: 'सस्पेंस',
      stylePet: 'पेट स्किट',
      promptLabel: 'आपकी कहानी का आइडिया',
      surpriseStory: 'सरप्राइज़ कहानी',
      clear: 'साफ़ करें',
      createCta: 'मेरा मुफ़्त वीडियो बनाएं',
      createSubcopy: '1 मुफ़्त वीडियो · कोई कार्ड नहीं · बिना साइनअप प्रिव्यू',
      progressStep1: '1. वायरल हुक लिखा जा रहा है',
      progressStep2: '2. सीन तैयार हो रहे हैं',
      progressStep3: '3. मूविंग प्रिव्यू बन रहा है',
      previewReady: 'प्रिव्यू तैयार है · कभी भी एक्सपोर्ट करें',
      previewReadyGuest: 'मुफ़्त प्रिव्यू · डाउनलोड के लिए साइन इन करें',
      playPreview: 'प्रिव्यू चलाएं',
      pausePreview: 'रोकें',
      sceneLabel: 'सीन',
      voiceLabel: 'आवाज़',
      captionsLabel: 'कैप्शन',
      downloadMp4: 'MP4 डाउनलोड',
      downloadMp4Hint: 'अपना MP4 डाउनलोड करने के लिए मुफ़्त साइन इन करें (कार्ड की ज़रूरत नहीं)',
      uploadPost: 'अपलोड / पोस्ट',
      exportFullVideo: 'पूरा वीडियो एक्सपोर्ट करें',
      openVideo: 'वीडियो खोलें',
      copyViralCaption: 'वायरल कैप्शन कॉपी करें',
      copyPinnedComment: 'पिन कमेंट कॉपी करें',
      remix: 'रीमिक्स',
      copiedToast: 'कॉपी हो गया ✓',
      pinnedCopiedToast: 'पिन कमेंट कॉपी ✓',
      watermarkOverlay: 'प्रिव्यू • मुफ़्त डाउनलोड के लिए साइन इन करें',
      privacyBlurTitle: 'प्रिव्यू सुरक्षित है',
      privacyBlurSub: 'इस स्क्रीन पर लौटें या 1080p MP4 के लिए मुफ़्त साइन इन करें।',
      quickStartHeading: 'त्वरित शुरुआत',
      quickStartHint: 'स्वाइप करें · रीमिक्स दबाएं',
      remixThisStory: 'कहानी रीमिक्स करें',
      placeholderExamples: [
        'एक आवारा कुत्ता जो अपने मालिक को खोजने 100 मील चला...',
        'शांत चौकीदार जिसने 20 सर्दियों तक हर खोया दस्ताना संभाला...',
        'शरारती बिल्ली ने केक चुराया, फिर आखिरी टुकड़ा छोड़ दिया...',
      ],
    },
    inspire: {
      title: 'प्रेरणा',
      subtitle: 'असली वर्टिकल कहानियाँ — एक टैप में स्टूडियो में रीमिक्स करें।',
      useThisStory: 'यह कहानी चुनें',
      emptyTitle: 'कहानियाँ लोड हो रही हैं…',
    },
    videos: {
      title: 'मेरे वीडियो',
      subtitle: 'पोस्ट-रेडी किट: डाउनलोड, वायरल कैप्शन, पिन कमेंट और रीमिक्स।',
      emptyTitle: 'अभी कोई वीडियो नहीं',
      emptyBody: 'अपनी पहली 60-सेकंड की कहानी रील बनाएं।',
      createFirstCta: 'मेरा मुफ़्त वीडियो बनाएं',
      downloadMp4: 'MP4 डाउनलोड',
      openVideo: 'वीडियो खोलें',
      copyViralCaption: 'वायरल कैप्शन कॉपी करें',
      copyPinnedComment: 'पिन कमेंट कॉपी करें',
      remix: 'रीमिक्स',
      copiedToast: 'कॉपी हो गया ✓',
      pinnedCopiedToast: 'पिन कमेंट कॉपी ✓',
      signInToDownloadToast: 'MP4 डाउनलोड अनलॉक करने के लिए Google से मुफ़्त साइन इन करें।',
      fullLibrary: 'पूरी लाइब्रेरी खोलें',
    },
    more: {
      title: 'अधिक',
      proCreditsTitle: 'प्रो और क्रेडिट्स',
      proCreditsSub: 'Founding $14.49 · Starter $14.99 · Daily $28.99 · Pro $58.99 · Pass $9.99',
      transformTitle: 'इमेज ट्रांसफ़ॉर्म',
      transformSub: '25 cr — 1 मुफ़्त वीडियो से अलग',
      trueAiTitle: 'ट्रू AI वीडियो',
      trueAiSub: '25 cr/सीन — पूरा एनिमेशन',
      inviteTitle: 'आमंत्रित करें और कमाएं',
      inviteSub: 'हर नए क्रिएटर पर +50 क्रेडिट्स',
      autopilotTitle: 'ऑटोपायलट और ओनर डैशबोर्ड',
      autopilotSub: 'दैनिक 9 AM ET क्यू और रेवेन्यू',
      askLumiTitle: 'लूमी से पूछें',
      askLumiSub: 'AI स्टोरी को-पायलट',
      resetLumiPos: 'लूमी की स्थिति रीसेट करें',
      classicEditorTitle: 'क्लासिक एडिटर',
      classicEditorSub: 'वैकल्पिक 6-स्टेप एडिटर और ऑडियो',
      settingsTitle: 'सेटिंग्स और लीगल',
      settingsSub: 'खाता, भाषा और गोपनीयता',
      sendFeedbackTitle: 'फ़ीडबैक भेजें',
      sendFeedbackSub: '5 सेकंड का त्वरित सवाल',
      replayIntroTitle: 'इंट्रो फिर से देखें',
      replayIntroSub: 'LoopReel ओपनिंग एनिमेशन चलाएं',
    },
    lumi: {
      name: 'लूमी',
      subtitle: 'AI स्टोरी को-पायलट',
      welcome: 'नमस्ते, मैं लूमी हूँ। क्या आपको दमदार 3-सेकंड हुक या और इमोशन चाहिए?',
      chip1: '60s वायरल हुक लिखें',
      chip2: 'मेरी कहानी को और भावुक बनाएं',
      chip3: 'मेरा 1 मुफ़्त वीडियो कैसे काम करता है?',
      placeholder: 'लूमी से अपनी कहानी के बारे में पूछें…',
      resetPosition: 'स्थिति रीसेट करें',
      resetToast: 'लूमी की स्थिति रीसेट हो गई ✓',
      close: 'बंद करें',
    },
    auth: {
      signInTitle: 'अपना मुफ़्त वीडियो अनलॉक करें',
      signInSubtitle: 'आपका प्रिव्यू सुरक्षित है। 1 मुफ़्त 1080p MP4 — कोई कार्ड नहीं।',
      continueGoogle: 'Google से जारी रखें',
      unlockTitle: '1080p MP4 डाउनलोड करने के लिए मुफ़्त साइन इन करें',
      unlockMicrocopy: '✓ 1 मुफ़्त वीडियो  •  ✓ कोई कार्ड नहीं  •  ✓ साफ़ 1080p MP4',
      unlockCta: 'Google से जारी रखें — मुफ़्त वीडियो अनलॉक करें',
      useEmail: 'ईमेल और पासवर्ड का उपयोग करें',
      createAccount: 'मुफ़्त खाता बनाएं',
      signIn: 'साइन इन',
      freePassTitle: 'आपका 1 मुफ़्त स्टूडियो वीडियो पास',
      freePassBody: '1 पूरा 1080p वर्टिकल वीडियो मुफ़्त एक्सपोर्ट करने के लिए Google से साइन इन करें।',
    },
  },
  tr: {
    splashTagline: 'Döngüye giren hikâyeler. 60sn’de Reels.',
    header: {
      freeVideoPill: '1 Ücretsiz Video',
      signIn: 'Giriş Yap',
      account: 'Hesap',
      language: 'Dil',
      languageSub: 'Uygulamayı çevirir ve varsayılan ses/altyazıyı ayarlar',
      ownerUnlimited: '∞ Sahip',
      crLeft: (left, used) => `${left} cr kaldı (${used} kullanıldı)`,
      freePassReadyToast: '1 Ücretsiz Stüdyo Videosu hazır · kart gerekmez',
      backToStudio: 'Stüdyoya Dön',
    },
    tabs: {
      home: 'Ana Sayfa',
      inspire: 'Keşfet',
      create: 'Oluştur',
      videos: 'Videolarım',
      more: 'Daha Fazla',
    },
    home: {
      heroLiveBadge: 'Döngülü Önizleme',
      useThisStory: 'Bu Hikâyeyi Kullan',
      headline: '60sn Hikâye Reel’i Oluştur',
      headlineAccent: 'ÜCRETSİZ',
      subtitle: 'Bir fikir yaz. Hareketli dikey hikâyeni 60 saniyede ücretsiz izle.',
      tabStory: 'Hikâye Stüdyosu',
      tabTools: 'Hızlı Araçlar',
      toolTransformTitle: 'Görsel Dönüştür',
      toolTransformSub: '25 cr · 1 Ücretsiz Videodan ayrı',
      toolTrueAiTitle: 'Gerçek AI Video',
      toolTrueAiSub: '25 cr/sahne · Tam hareketli sahneler',
      toolVoiceTitle: 'Seslendirme ve Altyazı',
      toolVoiceSub: 'Anlatıcı sesini ve canlı altyazıyı özelleştir',
      styleHeading: 'Görsel stil seç',
      stylePixar: '3D Pixar',
      styleSuspense: 'Gerilim',
      stylePet: 'Evcil Skit',
      promptLabel: 'Hikâye fikrin',
      surpriseStory: 'Sürpriz Hikâye',
      clear: 'Temizle',
      createCta: 'Ücretsiz Videomu Oluştur',
      createSubcopy: '1 ücretsiz video · Kart yok · Kayıtsız önizleme',
      progressStep1: '1. Viral giriş yazılıyor',
      progressStep2: '2. Sahneler tasarlanıyor',
      progressStep3: '3. Hareketli önizleme kuruluyor',
      previewReady: 'Önizleme hazır · İstediğin zaman dışa aktar',
      previewReadyGuest: 'Ücretsiz önizleme · İndirmek için giriş yap',
      playPreview: 'Önizlemeyi Oynat',
      pausePreview: 'Duraklat',
      sceneLabel: 'Sahne',
      voiceLabel: 'Ses',
      captionsLabel: 'Altyazı',
      downloadMp4: 'MP4 İndir',
      downloadMp4Hint: 'MP4 dosyanı indirmek için ücretsiz giriş yap (kart gerekmez)',
      uploadPost: 'Yükle / Paylaş',
      exportFullVideo: 'Tam Videoyu Dışa Aktar',
      openVideo: 'Videoyu Aç',
      copyViralCaption: 'Viral Açıklamayı Kopyala',
      copyPinnedComment: 'Sabit Yorumu Kopyala',
      remix: 'Remix',
      copiedToast: 'Kopyalandı ✓',
      pinnedCopiedToast: 'Sabit yorum kopyalandı ✓',
      watermarkOverlay: 'ÖNİZLEME • ÜCRETSİZ İNDİRMEK İÇİN GİRİŞ YAP',
      privacyBlurTitle: 'Önizleme Korumalı',
      privacyBlurSub: 'Bu ekrana dön veya temiz 1080p MP4 için ücretsiz giriş yap.',
      quickStartHeading: 'Hızlı Başlangıç',
      quickStartHint: 'Kaydır · Remix’e dokun',
      remixThisStory: 'Hikâyeyi Remixle',
      placeholderExamples: [
        'Sahibini bulmak için kışın 160 km yürüyen sokak köpeği...',
        '20 kış boyunca her kayıp eldiveni saklayan sessiz hademe...',
        'Doğum günü pastasını çalıp son dilimi bırakan kedi...',
      ],
    },
    inspire: {
      title: 'Keşfet',
      subtitle: 'Tek dokunuşla stüdyonda remixleyebileceğin gerçek dikey hikâyeler.',
      useThisStory: 'Bu Hikâyeyi Kullan',
      emptyTitle: 'Hikâyeler yükleniyor…',
    },
    videos: {
      title: 'Videolarım',
      subtitle: 'Paylaşıma hazır paket: indir, viral açıklama, sabit yorum ve remix.',
      emptyTitle: 'Henüz video yok',
      emptyBody: 'İlk 60 saniyelik hikâye reel’ini saniyeler içinde oluştur.',
      createFirstCta: 'Ücretsiz Videomu Oluştur',
      downloadMp4: 'MP4 İndir',
      openVideo: 'Videoyu Aç',
      copyViralCaption: 'Viral Açıklamayı Kopyala',
      copyPinnedComment: 'Sabit Yorumu Kopyala',
      remix: 'Remix',
      copiedToast: 'Kopyalandı ✓',
      pinnedCopiedToast: 'Sabit yorum kopyalandı ✓',
      signInToDownloadToast: 'MP4 indirmeyi açmak için Google ile ücretsiz giriş yap.',
      fullLibrary: 'Tüm Kitaplığı Aç',
    },
    more: {
      title: 'Daha Fazla',
      proCreditsTitle: 'Pro ve Krediler',
      proCreditsSub: 'Founding $14.49 · Starter $14.99 · Daily $28.99 · Pro $58.99 · Pass $9.99',
      transformTitle: 'Görsel Dönüştür',
      transformSub: '25 cr — 1 Ücretsiz Videodan ayrı',
      trueAiTitle: 'Gerçek AI Video',
      trueAiSub: '25 cr/sahne — tam hareketli sahne',
      inviteTitle: 'Davet Et & Kazan',
      inviteSub: 'Katılan her üretici için +50 Kredi',
      autopilotTitle: 'Autopilot & Sahip Paneli',
      autopilotSub: 'Günlük 09:00 ET sırası ve gelir',
      askLumiTitle: 'Lumi’ye Sor',
      askLumiSub: 'AI Hikâye Yardımcı Pilotu',
      resetLumiPos: 'Lumi Konumunu Sıfırla',
      classicEditorTitle: 'Klasik Düzenleyici',
      classicEditorSub: 'İsteğe bağlı 6 adımlı zaman çizelgesi',
      settingsTitle: 'Ayarlar ve Yasal',
      settingsSub: 'Hesap, dil ve gizlilik',
      sendFeedbackTitle: 'Geri Bildirim Gönder',
      sendFeedbackSub: '5 saniyelik hızlı soru',
      replayIntroTitle: 'Girişi Tekrar İzle',
      replayIntroSub: 'LoopReel açılış animasyonunu yeniden oynat',
    },
    lumi: {
      name: 'Lumi',
      subtitle: 'AI Hikâye Yardımcı Pilotu',
      welcome: 'Merhaba, ben Lumi. Güçlü bir 3 saniyelik giriş veya daha fazla duygu ister misin?',
      chip1: '60sn viral bir giriş yaz',
      chip2: 'Hikâyemi daha duygusal yap',
      chip3: '1 Ücretsiz Videom nasıl çalışır?',
      placeholder: 'Lumi’ye hikâyeni sor…',
      resetPosition: 'Konumu Sıfırla',
      resetToast: 'Lumi konumu sıfırlandı ✓',
      close: 'Kapat',
    },
    auth: {
      signInTitle: 'Ücretsiz Videonu Aç',
      signInSubtitle: 'Önizlemen kaydedildi. 1 ücretsiz 1080p MP4 — kredi kartı gerekmez.',
      continueGoogle: 'Google ile Devam Et',
      unlockTitle: '1080p MP4 indirmek için ücretsiz giriş yap',
      unlockMicrocopy: '✓ 1 Ücretsiz Video  •  ✓ Kart Gerekmez  •  ✓ Temiz 1080p MP4',
      unlockCta: 'Google ile Devam Et — Ücretsiz Aç',
      useEmail: 'E-posta ve şifre kullan',
      createAccount: 'Ücretsiz hesap oluştur',
      signIn: 'Giriş yap',
      freePassTitle: '1 Ücretsiz Stüdyo Videosu Hakkın',
      freePassBody: '1 tam 1080p dikey hikâye videosunu ücretsiz dışa aktarmak için Google ile giriş yap.',
    },
  },
  id: {
    splashTagline: 'Cerita yang berputar. Reels dalam 60d.',
    header: {
      freeVideoPill: '1 Video Gratis',
      signIn: 'Masuk',
      account: 'Akun',
      language: 'Bahasa',
      languageSub: 'Terjemahkan aplikasi & atur suara/subtitle bawaan',
      ownerUnlimited: '∞ Pemilik',
      crLeft: (left, used) => `${left} cr tersisa (${used} terpakai)`,
      freePassReadyToast: '1 Video Studio Gratis siap · tanpa kartu',
      backToStudio: 'Kembali ke Studio',
    },
    tabs: {
      home: 'Beranda',
      inspire: 'Inspirasi',
      create: 'Buat',
      videos: 'Videoku',
      more: 'Lainnya',
    },
    home: {
      heroLiveBadge: 'Pratinjau Berulang',
      useThisStory: 'Pakai Cerita Ini',
      headline: 'Buat Reel Cerita 60 Detik',
      headlineAccent: 'GRATIS',
      subtitle: 'Ketik satu ide. Tonton cerita vertikal bergerakmu gratis dalam 60 detik.',
      tabStory: 'Studio Cerita',
      tabTools: 'Alat Cepat',
      toolTransformTitle: 'Transformasi Gambar',
      toolTransformSub: '25 cr · Terpisah dari 1 Video Gratis',
      toolTrueAiTitle: 'Video AI Asli',
      toolTrueAiSub: '25 cr/adegan · Adegan penuh gerak',
      toolVoiceTitle: 'Suara & Subtitle',
      toolVoiceSub: 'Atur narator dan subtitle langsung',
      styleHeading: 'Pilih gaya visual',
      stylePixar: '3D Pixar',
      styleSuspense: 'Tegangan',
      stylePet: 'Hewan Lucu',
      promptLabel: 'Ide ceritamu',
      surpriseStory: 'Cerita Kejutan',
      clear: 'Hapus',
      createCta: 'Buat Video Gratis Saya',
      createSubcopy: '1 video gratis · Tanpa kartu · Pratinjau tanpa daftar',
      progressStep1: '1. Menulis hook viral',
      progressStep2: '2. Merancang adegan',
      progressStep3: '3. Membangun pratinjau bergerak',
      previewReady: 'Pratinjau siap · Ekspor kapan saja',
      previewReadyGuest: 'Pratinjau gratis · Masuk hanya untuk mengunduh',
      playPreview: 'Putar Pratinjau',
      pausePreview: 'Jeda',
      sceneLabel: 'Adegan',
      voiceLabel: 'Suara',
      captionsLabel: 'Subtitle',
      downloadMp4: 'Unduh MP4',
      downloadMp4Hint: 'Masuk gratis (tanpa kartu) untuk mengunduh MP4 kamu',
      uploadPost: 'Unggah / Posting',
      exportFullVideo: 'Ekspor Video Penuh',
      openVideo: 'Buka Video',
      copyViralCaption: 'Salin Caption Viral',
      copyPinnedComment: 'Salin Komentar Sematan',
      remix: 'Remix',
      copiedToast: 'Tersalin ✓',
      pinnedCopiedToast: 'Sematan tersalin ✓',
      watermarkOverlay: 'PRATINJAU • MASUK GRATIS UNTUK UNDUH',
      privacyBlurTitle: 'Pratinjau Dilindungi',
      privacyBlurSub: 'Kembali ke layar ini atau masuk gratis untuk unduh MP4 1080p.',
      quickStartHeading: 'Mulai Cepat',
      quickStartHint: 'Geser · ketuk Remix',
      remixThisStory: 'Remix Cerita Ini',
      placeholderExamples: [
        'Seekor anjing liar berjalan 160 km di musim dingin mencari pemiliknya...',
        'Penjaga sekolah yang menyimpan setiap sarung tangan hilang selama 20 tahun...',
        'Seekor kucing nakal mencuri kue ulang tahun lalu menyisakan sepotong...',
      ],
    },
    inspire: {
      title: 'Inspirasi',
      subtitle: 'Cerita vertikal nyata siap di-remix ke studiomu dalam satu ketukan.',
      useThisStory: 'Pakai Cerita Ini',
      emptyTitle: 'Memuat cerita unggulan…',
    },
    videos: {
      title: 'Videoku',
      subtitle: 'Paket siap posting: unduh, caption viral, komentar sematan, dan remix.',
      emptyTitle: 'Belum ada video',
      emptyBody: 'Buat reel cerita 60 detik pertamamu sekarang.',
      createFirstCta: 'Buat Video Gratis Saya',
      downloadMp4: 'Unduh MP4',
      openVideo: 'Buka Video',
      copyViralCaption: 'Salin Caption Viral',
      copyPinnedComment: 'Salin Komentar Sematan',
      remix: 'Remix',
      copiedToast: 'Tersalin ✓',
      pinnedCopiedToast: 'Sematan tersalin ✓',
      signInToDownloadToast: 'Masuk gratis dengan Google untuk membuka unduhan MP4.',
      fullLibrary: 'Buka Pustaka',
    },
    more: {
      title: 'Lainnya',
      proCreditsTitle: 'Pro & Kredit',
      proCreditsSub: 'Founding $14.49 · Starter $14.99 · Daily $28.99 · Pro $58.99 · Pass $9.99',
      transformTitle: 'Transformasi Gambar',
      transformSub: '25 cr — terpisah dari 1 Video Gratis',
      trueAiTitle: 'Video AI Asli',
      trueAiSub: '25 cr/adegan — animasi penuh',
      inviteTitle: 'Undang & Dapatkan',
      inviteSub: '+50 Kredit setiap kreator bergabung',
      autopilotTitle: 'Autopilot & Dasbor Pemilik',
      autopilotSub: 'Antrean harian 9 AM ET & pendapatan',
      askLumiTitle: 'Tanya Lumi',
      askLumiSub: 'Co-Pilot Cerita AI',
      resetLumiPos: 'Reset Posisi Lumi',
      classicEditorTitle: 'Editor Klasik',
      classicEditorSub: 'Editor 6 langkah & mixer audio opsional',
      settingsTitle: 'Pengaturan & Legal',
      settingsSub: 'Akun, bahasa & privasi',
      sendFeedbackTitle: 'Kirim Masukan',
      sendFeedbackSub: 'Pertanyaan cepat 5 detik',
      replayIntroTitle: 'Putar Ulang Intro',
      replayIntroSub: 'Tonton lagi animasi pembuka LoopReel',
    },
    lumi: {
      name: 'Lumi',
      subtitle: 'Co-Pilot Cerita AI',
      welcome: 'Hai, saya Lumi. Butuh hook 3 detik yang kuat atau cerita lebih emosional?',
      chip1: 'Tulis hook viral 60 detik',
      chip2: 'Buat ceritaku lebih emosional',
      chip3: 'Bagaimana cara kerja 1 Video Gratis?',
      placeholder: 'Tanya Lumi tentang ceritamu…',
      resetPosition: 'Reset Posisi',
      resetToast: 'Posisi Lumi direset ✓',
      close: 'Tutup',
    },
    auth: {
      signInTitle: 'Buka Video Gratismu',
      signInSubtitle: 'Pratinjau tetap tersimpan. 1 MP4 1080p gratis — tanpa kartu kredit.',
      continueGoogle: 'Lanjutkan dengan Google',
      unlockTitle: 'Masuk gratis untuk unduh MP4 1080p',
      unlockMicrocopy: '✓ 1 Video Gratis  •  ✓ Tanpa Kartu  •  ✓ MP4 1080p Bersih',
      unlockCta: 'Lanjutkan dengan Google — Buka Video Gratis',
      useEmail: 'Gunakan email & kata sandi',
      createAccount: 'Buat akun gratis',
      signIn: 'Masuk',
      freePassTitle: 'Tiket 1 Video Studio Gratismu',
      freePassBody: 'Masuk dengan Google untuk mengekspor 1 video cerita 1080p gratis. Kredit Transform dan AI tetap terpisah.',
    },
  },
  ja: {
    splashTagline: 'ループする物語。60秒でリールに。',
    header: {
      freeVideoPill: '無料動画 1本',
      signIn: 'ログイン',
      account: 'アカウント',
      language: '言語',
      languageSub: 'UI全体を翻訳し、音声・字幕の既定言語を設定',
      ownerUnlimited: '∞ オーナー',
      crLeft: (left, used) => `残り ${left} cr (${used} 使用済)`,
      freePassReadyToast: '無料スタジオ動画 1本パス準備完了 · カード不要',
      backToStudio: 'スタジオに戻る',
    },
    tabs: {
      home: 'ホーム',
      inspire: '見つける',
      create: '作成',
      videos: 'マイ動画',
      more: 'その他',
    },
    home: {
      heroLiveBadge: 'ループプレビュー',
      useThisStory: 'この物語を使う',
      headline: '60秒のストーリーリールを作成',
      headlineAccent: '無料で',
      subtitle: 'アイデアを1行入力。動く縦型ストーリーを60秒で無料視聴。',
      tabStory: 'スタジオ',
      tabTools: 'クイックツール',
      toolTransformTitle: '画像トランスフォーム',
      toolTransformSub: '25 cr · 無料動画1本とは別枠',
      toolTrueAiTitle: 'リアルAI動画',
      toolTrueAiSub: '25 cr/シーン · 動きのあるシーン',
      toolVoiceTitle: 'ナレーションと字幕',
      toolVoiceSub: '声とライブ字幕をカスタマイズ',
      styleHeading: 'ビジュアルスタイルを選ぶ',
      stylePixar: '3Dピクサー',
      styleSuspense: 'サスペンス',
      stylePet: 'ペットコント',
      promptLabel: '物語のアイデア',
      surpriseStory: 'おまかせ物語',
      clear: 'クリア',
      createCta: '無料ビデオを作成',
      createSubcopy: '1本無料 · カード不要 · 登録なしでプレビュー',
      progressStep1: '1. バイラル冒頭を作成中',
      progressStep2: '2. シーンをデザイン中',
      progressStep3: '3. 動くプレビューを構築中',
      previewReady: 'プレビュー完成 · いつでも書き出し可能',
      previewReadyGuest: '無料プレビュー · ダウンロード時のみログイン',
      playPreview: 'プレビュー再生',
      pausePreview: '一時停止',
      sceneLabel: 'シーン',
      voiceLabel: '音声',
      captionsLabel: '字幕',
      downloadMp4: 'MP4を保存',
      downloadMp4Hint: '無料でログイン（カード不要）してMP4をダウンロード',
      uploadPost: '投稿 / アップロード',
      exportFullVideo: 'フル動画を書き出す',
      openVideo: '動画を開く',
      copyViralCaption: 'キャプションをコピー',
      copyPinnedComment: '固定コメントをコピー',
      remix: 'リミックス',
      copiedToast: 'コピーしました ✓',
      pinnedCopiedToast: '固定コメントをコピー ✓',
      watermarkOverlay: 'プレビュー • 無料ログインで保存',
      privacyBlurTitle: 'プレビュー保護中',
      privacyBlurSub: 'この画面に戻るか、無料ログインで1080p MP4を保存してください。',
      quickStartHeading: 'クイックスタート',
      quickStartHint: 'スワイプ · リミックスをタップ',
      remixThisStory: 'この物語をリミックス',
      placeholderExamples: [
        '冬の雪道を160km歩いて飼い主を探し当てた迷い犬...',
        '20年間、落とし物の手袋をすべて保管し続けた用務員...',
        '誕生日ケーキをこっそり奪い、最後の1切れを残した猫...',
      ],
    },
    inspire: {
      title: '見つける',
      subtitle: 'ワンタップでスタジオに読み込める縦型ストーリー集。',
      useThisStory: 'この物語を使う',
      emptyTitle: '注目ストーリーを読み込み中…',
    },
    videos: {
      title: 'マイ動画',
      subtitle: '投稿キット完備：保存、キャプション、固定コメント、リミックス。',
      emptyTitle: 'まだ動画がありません',
      emptyBody: '最初の60秒ストーリーリールを今すぐ作ってみましょう。',
      createFirstCta: '無料ビデオを作成',
      downloadMp4: 'MP4を保存',
      openVideo: '動画を開く',
      copyViralCaption: 'キャプションをコピー',
      copyPinnedComment: '固定コメントをコピー',
      remix: 'リミックス',
      copiedToast: 'コピーしました ✓',
      pinnedCopiedToast: '固定コメントをコピー ✓',
      signInToDownloadToast: 'Googleで無料ログインするとMP4を保存できます。',
      fullLibrary: 'ライブラリを開く',
    },
    more: {
      title: 'その他',
      proCreditsTitle: 'プロ & クレジット',
      proCreditsSub: 'Founding $14.49 · Starter $14.99 · Daily $28.99 · Pro $58.99 · Pass $9.99',
      transformTitle: '画像トランスフォーム',
      transformSub: '25 cr — 無料動画1本とは別枠',
      trueAiTitle: 'リアルAI動画',
      trueAiSub: '25 cr/シーン — フルモーション',
      inviteTitle: '招待して獲得',
      inviteSub: '招待1名につき +50クレジット',
      autopilotTitle: 'オートパイロット & オーナー管理',
      autopilotSub: '毎日9:00 ET配信キュー & 収益',
      askLumiTitle: 'Lumiに相談',
      askLumiSub: 'AIストーリー共同制作アシスタント',
      resetLumiPos: 'Lumiの位置をリセット',
      classicEditorTitle: 'クラシックエディター',
      classicEditorSub: '6ステップ編集・音声ミキサー',
      settingsTitle: '設定と法的情報',
      settingsSub: 'アカウント・言語・プライバシー',
      sendFeedbackTitle: 'フィードバックを送る',
      sendFeedbackSub: '5秒で回答できる簡単な質問',
      replayIntroTitle: 'イントロを再生',
      replayIntroSub: 'LoopReelオープニングアニメーションを再表示',
    },
    lumi: {
      name: 'Lumi',
      subtitle: 'AIストーリー共同制作',
      welcome: 'こんにちは、Lumiです。最初の3秒のフック改善や感動的な演出をお手伝いします。',
      chip1: '60秒のバイラル冒頭を作って',
      chip2: '物語をもっと感動的にして',
      chip3: '無料動画1本の仕組みは？',
      placeholder: 'Lumiに物語やフックを相談…',
      resetPosition: '位置をリセット',
      resetToast: 'Lumiの位置をリセットしました ✓',
      close: '閉じる',
    },
    auth: {
      signInTitle: '無料動画をアンロック',
      signInSubtitle: 'プレビューは保存されています。1080p MP4を1本無料・カード不要。',
      continueGoogle: 'Googleで続ける',
      unlockTitle: '無料ログインして1080p MP4を保存',
      unlockMicrocopy: '✓ 無料動画1本  •  ✓ カード不要  •  ✓ 透かしなし1080p MP4',
      unlockCta: 'Googleで続ける — 無料動画を解除',
      useEmail: 'メールとパスワードを使う',
      createAccount: '無料アカウント作成',
      signIn: 'ログイン',
      freePassTitle: '無料スタジオ動画 1本パス',
      freePassBody: 'Googleでログインすると1080p縦型動画を1本無料で書き出せます。画像変換やAI動画クレジットとは別枠です。',
    },
  },
};

export function normalizeLangCode(raw: string | null | undefined): AppLangCode {
  const code = String(raw || 'en').toLowerCase().slice(0, 2) as AppLangCode;
  return code in TRANSLATIONS ? code : 'en';
}

export function getLanguageOption(code: AppLangCode): AppLanguageOption {
  return APP_LANGUAGES.find((l) => l.code === code) || APP_LANGUAGES[0];
}

export interface ExtraUiCopy {
  orTapIdea: string;
  looksSwipeMobile: string;
  looksDesktop: string;
  soundLabel: string;
  soundOnLabel: string;
  heroSubtitleShort: string;
  perksLabel: string;
  stickySeriesLabel: string;
  tileStoryTitle: string;
  tileStorySub: string;
  tilePhotoTitle: string;
  tilePhotoSub: string;
  tileSeriesTitle: string;
  tileSeriesSub: string;
  tileToolsTitle: string;
  tileToolsSub: string;
  writeIdeaPlaceholder: string;
  tryFreeShort: string;
  toolsPopular: string;
  toolsVideo: string;
  toolsPhoto: string;
  toolsAudio: string;
  chipLynx: string;
  chipMonitor: string;
  chipCat: string;
  styles: {
    cinema: string;
    anime: string;
    dark_history: string;
    storybook: string;
    mythology: string;
    blocks: string;
    pixel: string;
  };
  stylePresetLabels: {
    pixar: string;
    suspense: string;
    pet: string;
    cinema: string;
    anime: string;
    dark_history: string;
    storybook: string;
    mythology: string;
    blocks: string;
    pixel: string;
  };
  featuredTitle: string;
  featuredSub: string;
  searchPlaceholder: string;
  useBtn: string;
  categories: Record<string, string>;
  emptySavedTitle: string;
  emptySearchTitle: string;
  emptySavedSub: string;
  emptySearchSub: string;
  browseTrendingBtn: string;
  captionShort: string;
  commentShort: string;
  feedbackPrompt: string;
  feedbackSub: string;
  feedbackChips: {
    browsing: string;
    unsure_story: string;
    thought_paid: string;
    confusing: string;
  };
  feedbackReplyPaid: string;
  feedbackReplyUnsure: string;
  feedbackReplyDefault: string;
  feedbackCtaPaid: string;
  feedbackCtaUnsure: string;
  previewBannerTitle: string;
  previewBannerSub: string;
  previewBannerCta: string;
  galleryUsePhoto: string;
  galleryMakeFree: string;
  galleryFreeNote: string;
  galleryCustomizeFirst: string;
  unlockHeadline: string;
  unlockDesc: string;
  unlockEmailPlaceholder: string;
  unlockPasswordPlaceholder: string;
  unlockBusyLabel: string;
  unlockForgotPassword: string;
  unlockInvalidEmail: string;
  unlockShortPassword: string;
  unlockResetHint: string;
  unlockResetSent: string;
  signInClosedRetry: string;
  draftBadgeSuffix: string;
  draftSubcopy: string;
  draftExportSignedIn: string;
  draftExportGuest: string;
  draftOpenEdit: string;
  footerPrivacy: string;
  footerTerms: string;
  footerHooks: string;
  footerPlans: string;
}

const EXTRA_UI_EN: ExtraUiCopy = {
  orTapIdea: 'Or tap an idea below',
  looksSwipeMobile: '10 looks · swipe →',
  looksDesktop: '10 studio looks',
  soundLabel: 'Sound',
  soundOnLabel: 'On',
  heroSubtitleShort: 'Free 60s Story Reel: images, camera motion, voice & captions.',
  perksLabel: 'Perks',
  stickySeriesLabel: 'Series',
  tileStoryTitle: '60s Story',
  tileStorySub: '1st Reel Free',
  tilePhotoTitle: 'Photo Video',
  tilePhotoSub: 'Pranks & Pets',
  tileSeriesTitle: 'Auto Series',
  tileSeriesSub: 'Daily Episodes',
  tileToolsTitle: 'Toolbox',
  tileToolsSub: 'Hooks & Effects',
  writeIdeaPlaceholder: 'Write your own story idea…',
  tryFreeShort: 'Try Free',
  toolsPopular: 'Popular',
  toolsVideo: 'Video',
  toolsPhoto: 'Photo',
  toolsAudio: 'Audio',
  chipLynx: 'Lynx & Kitten · Pixar',
  chipMonitor: '3:12 AM Monitor · Suspense',
  chipCat: 'Cat Cake Heist · Pet Skit',
  styles: {
    cinema: 'Realism 8K',
    anime: 'Anime',
    dark_history: 'Dark Fantasy',
    storybook: 'Storybook',
    mythology: 'Mythology',
    blocks: 'Toy Blocks',
    pixel: 'Pixel Art',
  },
  stylePresetLabels: {
    pixar: '3D Animated Feature',
    suspense: 'Horror Thriller',
    pet: 'Viral Pets',
    cinema: 'Hyper-Realistic 8K Cinema',
    anime: 'Dark Cyberpunk Anime',
    dark_history: 'Dark Cinematic History',
    storybook: 'Storybook Nature',
    mythology: 'Mythology',
    blocks: 'Toy Block World',
    pixel: 'Pixel Art',
  },
  featuredTitle: 'Featured',
  featuredSub: 'Real LoopReel MP4s · tap to watch',
  searchPlaceholder: 'Search pranks, pets, news, anime, 3D Pixar…',
  useBtn: 'Use',
  categories: {
    all: 'Trending',
    funny: 'Funny & Pranks',
    photo_video: 'Photo Video',
    business: 'Business & Promos',
    storytime: 'Storytime',
    saved: 'Saved',
    pranks: 'Pranks',
    pet_skits: 'Pet Skits',
    news: 'Breaking News',
    reddit: 'Reddit Story',
    pixar: '3D Pixar',
    animals: 'Animal Heroes',
    suspense: 'Suspense',
    pets: 'Pets',
    cinema: 'Motivation & 8K',
    history: 'Dark History',
    anime: 'Anime',
    mythology: 'Mythology',
  },
  emptySavedTitle: 'No saved templates yet',
  emptySearchTitle: 'No templates matched your search',
  emptySavedSub: 'Tap the star icon on any prank or story card to save it here for quick access.',
  emptySearchSub: 'Try searching for "prank", "cat", "news", "dog", or clear your filter.',
  browseTrendingBtn: 'Browse Trending Templates',
  captionShort: 'Caption',
  commentShort: 'Comment',
  feedbackPrompt: 'Not trying a video yet?',
  feedbackSub: 'Tap once to tell us why:',
  feedbackChips: {
    browsing: 'Just browsing',
    unsure_story: 'Not sure what to make',
    thought_paid: 'Thought it cost $',
    confusing: 'Looks confusing',
  },
  feedbackReplyPaid: 'Your 1st full 60s story video is 100% free — no card required.',
  feedbackReplyUnsure: 'Try our #1 viral story in 1 tap — ready to watch in seconds.',
  feedbackReplyDefault: 'Thanks for telling us! Your tap helps make LoopReel better.',
  feedbackCtaPaid: 'Make My Free Video',
  feedbackCtaUnsure: 'Try Lynx Story Free',
  previewBannerTitle: 'Free Story Reel preview · Ready to render',
  previewBannerSub: 'Sign in free (no card) for images + camera motion + voice + captions in 1080p MP4.',
  previewBannerCta: 'Render Free Story Reel',
  galleryUsePhoto: 'Use Template With Your Photo',
  galleryMakeFree: 'Make This Free 60s Video',
  galleryFreeNote: '1st 60s Story Reel is free · Images + voice + captions · No card',
  galleryCustomizeFirst: 'Customize Idea First',
  unlockHeadline: 'Render your free 60s Story Reel in 1080p',
  unlockDesc: 'Sign in free (no card) to render images with camera motion, voiceover, synced captions, and a clean 1080×1920 MP4.',
  unlockEmailPlaceholder: 'Email',
  unlockPasswordPlaceholder: 'Password',
  unlockBusyLabel: 'Unlocking…',
  unlockForgotPassword: 'Forgot password?',
  unlockInvalidEmail: 'Enter a valid email address.',
  unlockShortPassword: 'Choose a password with at least 6 characters.',
  unlockResetHint: 'Enter your email first, then tap Forgot password.',
  unlockResetSent: 'Password reset email sent. Your video choices stay saved here.',
  signInClosedRetry: 'Sign-in window closed. Tap above to try again — your video choices stay saved.',
  draftBadgeSuffix: 'Preview Draft',
  draftSubcopy: 'Storyboard ready — render to save your full 1080×1920 MP4 export.',
  draftExportSignedIn: 'Export Free 60s MP4',
  draftExportGuest: 'Sign In & Export Free 60s MP4',
  draftOpenEdit: 'Open & Edit Preview',
  footerPrivacy: 'Privacy Policy',
  footerTerms: 'Terms of Service',
  footerHooks: 'Free Hook Generator',
  footerPlans: 'Plans & Passes',
};

const EXTRA_UI_ES: ExtraUiCopy = {
  orTapIdea: 'O toca una idea abajo',
  looksSwipeMobile: '10 estilos · desliza →',
  looksDesktop: '10 estilos de estudio',
  soundLabel: 'Audio',
  soundOnLabel: 'Activo',
  heroSubtitleShort: 'Toca un video abajo — o crea tu propio reel gratis de 60s.',
  perksLabel: 'Premios',
  stickySeriesLabel: 'Series',
  tileStoryTitle: 'Historia 60s',
  tileStorySub: '1er Reel Gratis',
  tilePhotoTitle: 'Foto a Video',
  tilePhotoSub: 'Bromas y Mascotas',
  tileSeriesTitle: 'Serie Auto',
  tileSeriesSub: 'Episodios Diarios',
  tileToolsTitle: 'Herramientas',
  tileToolsSub: 'Ganchos y Efectos',
  writeIdeaPlaceholder: 'Escribe tu propia idea de historia…',
  tryFreeShort: 'Probar Gratis',
  toolsPopular: 'Popular',
  toolsVideo: 'Video',
  toolsPhoto: 'Foto',
  toolsAudio: 'Audio',
  chipLynx: 'Lince y Gatito · Pixar',
  chipMonitor: 'Monitor 3:12 AM · Suspenso',
  chipCat: 'Gato y Pastel · Mascotas',
  styles: {
    cinema: 'Realismo 8K',
    anime: 'Anime',
    dark_history: 'Fantasía Oscura',
    storybook: 'Cuento',
    mythology: 'Mitología',
    blocks: 'Bloques',
    pixel: 'Arte Pixel',
  },
  stylePresetLabels: {
    pixar: 'Función Animada en 3D',
    suspense: 'Suspenso / Terror',
    pet: 'Mascotas Virales',
    cinema: 'Cine Hiperrealista 8K',
    anime: 'Anime Cyberpunk',
    dark_history: 'Historia Oscura',
    storybook: 'Cuento Natural',
    mythology: 'Mitología',
    blocks: 'Mundo de Bloques',
    pixel: 'Arte Pixel',
  },
  featuredTitle: 'Destacados',
  featuredSub: 'MP4 reales de LoopReel · toca para ver',
  searchPlaceholder: 'Busca bromas, mascotas, noticias, anime, 3D Pixar…',
  useBtn: 'Usar',
  categories: {
    all: 'Tendencias',
    funny: 'Humor y Bromas',
    photo_video: 'Foto a Video',
    business: 'Negocios y Promos',
    storytime: 'Historias',
    saved: 'Guardados',
    pranks: 'Bromas',
    pet_skits: 'Mascotas',
    news: 'Noticias',
    reddit: 'Historias Reddit',
    pixar: '3D Pixar',
    animals: 'Héroes Animales',
    suspense: 'Suspenso',
    pets: 'Mascotas Virales',
    cinema: 'Motivación 8K',
    history: 'Historia Oscura',
    anime: 'Anime',
    mythology: 'Mitología',
  },
  emptySavedTitle: 'Aún no tienes plantillas guardadas',
  emptySearchTitle: 'Ninguna plantilla coincide con tu búsqueda',
  emptySavedSub: 'Toca la estrella en cualquier tarjeta para guardarla aquí y usarla rápido.',
  emptySearchSub: 'Prueba buscando "broma", "gato", "noticias", "perro" o borra el filtro.',
  browseTrendingBtn: 'Ver Tendencias',
  captionShort: 'Subtítulo',
  commentShort: 'Comentario',
  feedbackPrompt: '¿Aún no pruebas un video?',
  feedbackSub: 'Toca una opción para contarnos:',
  feedbackChips: {
    browsing: 'Solo mirando',
    unsure_story: 'No sé qué crear',
    thought_paid: 'Pensé que costaba $',
    confusing: 'Parece confuso',
  },
  feedbackReplyPaid: 'Tu 1er Reel completo de 60s es 100% gratis — sin tarjeta.',
  feedbackReplyUnsure: 'Prueba nuestra historia #1 viral en 1 toque — lista en segundos.',
  feedbackReplyDefault: '¡Gracias por contarnos! Tu respuesta ayuda a mejorar LoopReel.',
  feedbackCtaPaid: 'Crear Mi Video Gratis',
  feedbackCtaUnsure: 'Probar Historia del Lince',
  previewBannerTitle: 'Vista previa gratis · Listo para renderizar',
  previewBannerSub: 'Entra gratis (sin tarjeta) para imágenes + cámara en movimiento + voz + subtítulos en MP4 1080p.',
  previewBannerCta: 'Renderizar Reel Gratis',
  galleryUsePhoto: 'Usar Plantilla Con Tu Foto',
  galleryMakeFree: 'Crear Este Video Gratis 60s',
  galleryFreeNote: 'Tu 1er Reel de 60s es gratis · Imágenes + voz + subtítulos · Sin tarjeta',
  galleryCustomizeFirst: 'Personalizar Idea Primero',
  unlockHeadline: 'Renderiza tu Reel gratis de 60s en 1080p',
  unlockDesc: 'Inicia sesión gratis (sin tarjeta) para renderizar imágenes con cámara en movimiento, voz, subtítulos sincronizados y un MP4 limpio 1080×1920.',
  unlockEmailPlaceholder: 'Correo electrónico',
  unlockPasswordPlaceholder: 'Contraseña',
  unlockBusyLabel: 'Desbloqueando…',
  unlockForgotPassword: '¿Olvidaste tu contraseña?',
  unlockInvalidEmail: 'Ingresa un correo electrónico válido.',
  unlockShortPassword: 'Elige una contraseña de al menos 6 caracteres.',
  unlockResetHint: 'Ingresa tu correo primero y luego toca ¿Olvidaste tu contraseña?.',
  unlockResetSent: 'Te enviamos un correo para restablecerla. Tu video sigue guardado aquí.',
  signInClosedRetry: 'Se cerró la ventana de acceso. Toca arriba para reintentar — tu video sigue guardado.',
  draftBadgeSuffix: 'Borrador',
  draftSubcopy: 'Guion listo — renderiza para guardar tu video MP4 completo en 1080×1920.',
  draftExportSignedIn: 'Exportar MP4 Gratis 60s',
  draftExportGuest: 'Entrar y Exportar MP4 Gratis 60s',
  draftOpenEdit: 'Abrir y Editar Vista Previa',
  footerPrivacy: 'Privacidad',
  footerTerms: 'Términos',
  footerHooks: 'Generador de Ganchos',
  footerPlans: 'Planes y Pases',
};

const EXTRA_UI_AR: ExtraUiCopy = {
  orTapIdea: 'أو اختر فكرة جاهزة بالأسفل',
  looksSwipeMobile: '10 أنماط · اسحب ←',
  looksDesktop: '10 أنماط سينمائية',
  soundLabel: 'الصوت',
  soundOnLabel: 'مفعّل',
  heroSubtitleShort: 'اضغط على أي فيديو بالأسفل — أو اصنع ريل 60 ثانية مجاناً.',
  perksLabel: 'مكافآت',
  stickySeriesLabel: 'سلسلة',
  tileStoryTitle: 'قصة 60 ثانية',
  tileStorySub: 'أول ريل مجاني',
  tilePhotoTitle: 'صورة إلى فيديو',
  tilePhotoSub: 'مقالب وحيوانات',
  tileSeriesTitle: 'سلسلة تلقائية',
  tileSeriesSub: 'حلقات يومية',
  tileToolsTitle: 'الأدوات',
  tileToolsSub: 'افتتاحيات ومؤثرات',
  writeIdeaPlaceholder: 'اكتب فكرة قصتك هنا…',
  tryFreeShort: 'جرّب مجاناً',
  toolsPopular: 'الأكثر طلباً',
  toolsVideo: 'فيديو',
  toolsPhoto: 'صورة',
  toolsAudio: 'صوت',
  chipLynx: 'الوشق والقطة · بيكسار',
  chipMonitor: 'جهاز المراقبة 3:12 ص · تشويق',
  chipCat: 'سرقة الكعكة · حيوانات',
  styles: {
    cinema: 'واقعية 8K',
    anime: 'أنمي',
    dark_history: 'خيال مظلم',
    storybook: 'قصة مصورة',
    mythology: 'أساطير',
    blocks: 'مكعبات',
    pixel: 'فن بكسل',
  },
  stylePresetLabels: {
    pixar: 'رسوم متحركة ثلاثية الأبعاد',
    suspense: 'تشويق ورعب',
    pet: 'حيوانات فيروسية',
    cinema: 'سينما واقعية 8K',
    anime: 'أنمي سايبربانك',
    dark_history: 'تاريخ سينمائي مظلم',
    storybook: 'طبيعة قصصية',
    mythology: 'أساطير',
    blocks: 'عالم المكعبات',
    pixel: 'فن بكسل',
  },
  featuredTitle: 'مختارات مميزة',
  featuredSub: 'فيديوهات MP4 حقيقية · اضغط للمشاهدة',
  searchPlaceholder: 'ابحث عن مقالب، حيوانات، أخبار، أنمي، 3D بيكسار…',
  useBtn: 'استخدم',
  categories: {
    all: 'الرائج',
    funny: 'مقالب وكوميديا',
    photo_video: 'فيديو من صورة',
    business: 'أعمال وإعلانات',
    storytime: 'قصص واقعية',
    saved: 'المحفوظات',
    pranks: 'مقالب',
    pet_skits: 'حيوانات',
    news: 'أخبار عاجلة',
    reddit: 'قصص ريديت',
    pixar: '3D بيكسار',
    animals: 'أبطال الحيوانات',
    suspense: 'تشويق',
    pets: 'حيوانات أليفة',
    cinema: 'تحفيز و8K',
    history: 'تاريخ مظلم',
    anime: 'أنمي',
    mythology: 'أساطير',
  },
  emptySavedTitle: 'لا توجد قوالب محفوظة بعد',
  emptySearchTitle: 'لا توجد قوالب مطابقة لبحثك',
  emptySavedSub: 'اضغط على أيقونة النجمة في أي بطاقة لحفظها هنا والعودة إليها بسرعة.',
  emptySearchSub: 'جرّب البحث عن "مقلب" أو "قطة" أو "كلب" أو امسح عامل التصفية.',
  browseTrendingBtn: 'تصفح الرائج',
  captionShort: 'الوصف',
  commentShort: 'التعليق',
  feedbackPrompt: 'لم تجرّب الفيديو بعد؟',
  feedbackSub: 'اضغط مرة واحدة وأخبرنا بالسبب:',
  feedbackChips: {
    browsing: 'أتصفح فقط',
    unsure_story: 'لا أعرف ماذا أصنع',
    thought_paid: 'ظننت أنه مدفوع',
    confusing: 'يبدو معقداً',
  },
  feedbackReplyPaid: 'أول فيديو قصة كامل (60 ثانية) مجاني تماماً — بدون بطاقة.',
  feedbackReplyUnsure: 'جرّب قصتنا الفيروسية الأولى بنقرة واحدة — جاهزة خلال ثوانٍ.',
  feedbackReplyDefault: 'شكراً لمشاركتك! رأيك يساعدنا في تحسين LoopReel.',
  feedbackCtaPaid: 'اصنع فيديوي المجاني',
  feedbackCtaUnsure: 'جرّب قصة الوشق مجاناً',
  previewBannerTitle: 'مسودة سريعة · جاهزة لفيديو ذكاء اصطناعي حقيقي 60 ثانية',
  previewBannerSub: 'سجّل مجاناً (10 ثوانٍ، بدون بطاقة) لإنشاء مشاهد حقيقية وصوت استوديو وMP4 بدقة 1080p.',
  previewBannerCta: 'أنشئ MP4 مجاني 60ث',
  galleryUsePhoto: 'استخدم القالب مع صورتك',
  galleryMakeFree: 'اصنع هذا الفيديو المجاني 60ث',
  galleryFreeNote: 'أول ريل 60 ثانية مجاني 100% · بدون بطاقة ائتمان',
  galleryCustomizeFirst: 'عدّل الفكرة أولاً',
  unlockHeadline: 'أنشئ فيديو الذكاء الاصطناعي الحقيقي بدقة 1080p مجاناً',
  unlockDesc: 'معاينتك مسودة سريعة. سجّل مجاناً (10 ثوانٍ، بدون بطاقة) لإنشاء مشاهد حقيقية وصوت استوديو وترجمة متزامنة وملف MP4 نظيف.',
  unlockEmailPlaceholder: 'البريد الإلكتروني',
  unlockPasswordPlaceholder: 'كلمة المرور',
  unlockBusyLabel: 'جارٍ التفعيل…',
  unlockForgotPassword: 'نسيت كلمة المرور؟',
  unlockInvalidEmail: 'أدخل بريداً إلكترونياً صحيحاً.',
  unlockShortPassword: 'اختر كلمة مرور من 6 أحرف على الأقل.',
  unlockResetHint: 'أدخل بريدك أولاً ثم اضغط نسيت كلمة المرور.',
  unlockResetSent: 'تم إرسال رابط إعادة تعيين كلمة المرور. اختياراتك محفوظة.',
  signInClosedRetry: 'تم إغلاق نافذة الدخول. اضغط أعلاه للمحاولة مجدداً — اختياراتك محفوظة.',
  draftBadgeSuffix: 'مسودة معاينة',
  draftSubcopy: 'القصة جاهزة — أنشئ الفيديو لحفظ ملف MP4 الكامل بدقة 1080×1920.',
  draftExportSignedIn: 'تصدير MP4 مجاني 60ث',
  draftExportGuest: 'سجّل وصدّر MP4 مجاني 60ث',
  draftOpenEdit: 'فتح وتعديل المعاينة',
  footerPrivacy: 'سياسة الخصوصية',
  footerTerms: 'شروط الاستخدام',
  footerHooks: 'مولّد الافتتاحيات المجاني',
  footerPlans: 'الباقات والخطط',
};

export function getExtraUiCopy(code: AppLangCode): ExtraUiCopy {
  if (code === 'es') return EXTRA_UI_ES;
  if (code === 'ar') return EXTRA_UI_AR;
  return EXTRA_UI_EN;
}

const STYLE_PRESET_ES_MAP: Record<string, string> = {
  '3d animated feature': 'Función Animada en 3D',
  '3d animated movie': 'Película Animada en 3D',
  '3d pixar': 'Pixar 3D',
  'horror thriller': 'Suspenso / Terror',
  'viral pets': 'Mascotas Virales',
  'hyper-realistic 8k cinema': 'Cine Hiperrealista 8K',
  'cinematic realism': 'Realismo Cinematográfico',
  'dark cyberpunk anime': 'Anime Cyberpunk',
  'dark anime noir': 'Anime Noir Oscuro',
  'dark cinematic history': 'Historia Oscura',
  'storybook nature': 'Cuento Natural',
  mythology: 'Mitología',
  'toy block world': 'Mundo de Bloques',
  'pixel art': 'Arte Pixel',
};

const STYLE_PRESET_AR_MAP: Record<string, string> = {
  '3d animated feature': 'فيلم رسوم متحركة 3D',
  '3d animated movie': 'فيلم رسوم متحركة 3D',
  '3d pixar': 'بيكسار ثلاثي الأبعاد',
  'horror thriller': 'رعب وتشويق',
  'viral pets': 'حيوانات أليفة طريفة',
  'hyper-realistic 8k cinema': 'سينما واقعية 8K',
  'cinematic realism': 'واقعية سينمائية',
  'dark cyberpunk anime': 'أنمي سايبر بانك داكن',
  'dark anime noir': 'أنمي نوار داكن',
  'dark cinematic history': 'تاريخ سينمائي مظلم',
  'storybook nature': 'طبيعة قصصية',
  mythology: 'أساطير ملحمية',
  'toy block world': 'عالم المكعبات',
  'block world': 'عالم المكعبات',
  'pixel art': 'فن البكسل',
  'retro pixel art': 'فن البكسل الكلاسيكي',
};

export function localizeStylePresetLabel(
  preset: string | undefined | null,
  code: AppLangCode
): string {
  const raw = (preset || '').trim();
  if (!raw) return raw;
  if (code === 'es') return STYLE_PRESET_ES_MAP[raw.toLowerCase()] || raw;
  if (code === 'ar') return STYLE_PRESET_AR_MAP[raw.toLowerCase()] || raw;
  return raw;
}

export function getAppCopy(code: AppLangCode): AppCopy {
  return TRANSLATIONS[code] || TRANSLATIONS.en;
}

export function readStoredLangCode(): AppLangCode {
  if (typeof window === 'undefined') return 'en';
  try {
    return normalizeLangCode(localStorage.getItem('loopreel_lang'));
  } catch {
    return 'en';
  }
}

export function setAppLanguage(code: AppLangCode): AppLanguageOption {
  const opt = getLanguageOption(code);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem('loopreel_lang', opt.code);
      localStorage.setItem('loopreel_generation_language', opt.name);
    } catch {
      // ignore storage quota errors
    }
    document.documentElement.dir = opt.dir;
    document.documentElement.lang = opt.code;
    window.dispatchEvent(new CustomEvent<AppLangCode>('loopreel:lang', { detail: opt.code }));
  }
  return opt;
}

export function useAppLanguage() {
  const [lang, setLang] = useState<AppLangCode>(() => readStoredLangCode());

  useEffect(() => {
    const opt = getLanguageOption(lang);
    document.documentElement.dir = opt.dir;
    document.documentElement.lang = opt.code;
  }, [lang]);

  useEffect(() => {
    const onLang = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setLang(normalizeLangCode(detail || readStoredLangCode()));
    };
    window.addEventListener('loopreel:lang', onLang);
    return () => window.removeEventListener('loopreel:lang', onLang);
  }, []);

  const changeLanguage = useCallback((next: AppLangCode) => {
    const opt = setAppLanguage(next);
    setLang(opt.code);
    return opt;
  }, []);

  const option = getLanguageOption(lang);
  const copy = getAppCopy(lang);
  const ui = getExtraUiCopy(lang);

  return { lang, option, copy, ui, changeLanguage };
}
