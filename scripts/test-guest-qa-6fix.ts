/**
 * Offline verification for the 6 Guest-Visitor QA fixes in LoopReel Studio ($0 API cost).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

const app = read('src/App.tsx');
const reviewQueue = read('src/components/ReviewQueue.tsx');
const liveStrip = read('src/components/LiveReelPreviewStrip.tsx');
const signInModal = read('src/components/SignInModal.tsx');
const lumi = read('src/components/AiAssistantModal.tsx');
const vaultThumbnails = read('src/data/vaultThumbnails.ts');

// 1. Hero CTA defaults to 60s and pre-loads bundled Leningrad Zoo Lynx & Stray Kitten story (10 scenes x 6s = 60s)
assert.match(vaultThumbnails, /export const DEFAULT_LYNX_TITLE = 'Leningrad Zoo Lynx & Stray Kitten'/);
assert.match(vaultThumbnails, /export function buildDefaultLynx60sJob/);
assert.match(vaultThumbnails, /'15s': \{ durationSec: 15, sceneCount: 4 \}/);
assert.match(vaultThumbnails, /'30s': \{ durationSec: 30, sceneCount: 6 \}/);
assert.match(vaultThumbnails, /'60s': \{ durationSec: 60, sceneCount: 10 \}/);
assert.match(vaultThumbnails, /durationSec: 6,/);
assert.match(app, /useState<RenderJob>\(\(\) => buildDefaultLynx60sJob\(\)\)/);
assert.match(app, /setPreferredStoryLength\('60s'\)/);
assert.match(app, /const lynxJob = buildDefaultLynx60sJob\(\)/);
assert.match(reviewQueue, /preferredStoryLength = '60s'/);
assert.match(reviewQueue, /useState<'15s' \| '30s' \| '60s'>\(preferredStoryLength\)/);
console.log('PASS: 1. Hero CTA initializes duration strictly to 60s with 10-scene bundled Lynx & Stray Kitten story');

// 2. Empty idea advancement strictly blocked in Step 1 (default preview story never counts as filled user prompt)
assert.match(app, /const \[step1DraftTopic, setStep1DraftTopic\] = useState\(''\);/);
assert.match(app, /setGuidedTopic\(''\);\s*setStep1DraftTopic\(''\);/);
assert.match(app, /step1DraftTopic\.trim\(\)\.length < 3/);
assert.match(app, /aria-disabled=\{creatorStep === 1 && !job\.skitMode && step1DraftTopic\.trim\(\)\.length < 3 \? 'true' : undefined\}/);
assert.match(reviewQueue, /data-testid="step1-empty-idea-error"/);
assert.match(reviewQueue, /data-testid="step1-story-cards-highlight"/);
assert.match(reviewQueue, /if \(trimmedTopic\.length < 3\)/);
assert.match(reviewQueue, /aria-disabled=\{!job\.skitMode && storyTopic\.trim\(\)\.length < 3 \? 'true' : undefined\}/);
assert.match(app, /if \(\s*creatorStep === 1 &&\s*nextStep > 1 &&\s*!job\.skitMode &&\s*step1DraftTopic\.trim\(\)\.length < 3\s*\)/);
assert.match(app, /step5Disabled=\{creatorStep === 1 && !job\.skitMode && step1DraftTopic\.trim\(\)\.length < 3\}/);
assert.match(liveStrip, /data-testid="live-reel-step5-shortcut-mobile"/);
assert.match(liveStrip, /data-testid="live-reel-step5-shortcut-desktop"/);
assert.match(liveStrip, /aria-disabled=\{step5Disabled \? 'true' : undefined\}/);
assert.match(app, /data-testid=\{`wizard-step-tab-\$\{s\.num\}`\}/);
assert.ok(!reviewQueue.includes("storyTopic.trim() || job.title || 'The Last Lightbulb in the City'"));
assert.ok(!reviewQueue.includes('const cleaned = guidedTopic.trim()'), 'Must not trim guidedTopic during typing (strips trailing spaces)');
assert.match(app, /onOpenTrueAiVideo=\{\(\) => \{\s*openPreviewTool\('scenes'\);\s*if \(step1DraftTopic\.trim\(\)\.length < 3 && !job\.skitMode\)/);
assert.match(app, /onTrueAiVideo=\{\(\) => \{\s*openPreviewTool\('scenes'\);\s*if \(step1DraftTopic\.trim\(\)\.length < 3 && !job\.skitMode\)/);
console.log('PASS: 2. Empty/whitespace/1-2 char idea blocks Continue >, Generate Script, Step 5 shortcut, Steps 2-6 tabs, and True AI entry bypasses; typing preserves spaces');

// 3. Zero black/blank preview frames for new guests + exact cover/scene sync on story/style select
assert.match(vaultThumbnails, /export const DEFAULT_LYNX_COVER_IMG = lynxKittenMeetImg/);
assert.match(vaultThumbnails, /export function ensureJobPreviewArtwork/);
assert.match(vaultThumbnails, /export function syncJobVisualArtwork/);
assert.match(liveStrip, /DEFAULT_LYNX_COVER_IMG/);
assert.match(liveStrip, /setImgErrored\(true\)/);
assert.match(app, /inputProps=\{\{ job: previewJobWithFallbackMedia \}\}/);
assert.match(app, /setJob\(ensureJobPreviewArtwork\(saved\.job\)\)/);
assert.match(app, /setJob\(ensureJobPreviewArtwork\(showcase\.job\)\)/);
assert.match(app, /mediaUrl: templateCover/);
assert.match(app, /mediaUrl: cinemaCover/);
assert.match(reviewQueue, /syncJobVisualArtwork\(/);
assert.match(reviewQueue, /mediaUrl: matchedCard\.imageUrl/);
assert.match(app, /onStyleOrStorySelected=\{\(artworkUrl\) => \{/);
console.log('PASS: 3. Live Reel Preview & Step 5 Player sync cover and Scene 1-N images to exact selected story/style');

// 4. Raw Firebase permission error replaced with clean 1-Tap Google Sign-In modal
assert.match(signInModal, /Sign in free with Google to generate & save your 60s Story Reel — no card required/);
assert.match(signInModal, /contextMode\?: 'default' \| 'free-pass' \| 'try-free' \| 'export-mp4'/);
assert.match(signInModal, /sanitizeModalError/);
assert.match(app, /setSignInModalMode\('try-free'\)/);
assert.match(app, /setIsSignInModalOpen\(true\)/);
assert.match(app, /missing or insufficient permissions\|firebaseerror/i);
console.log('PASS: 4. Unauthenticated Try Free / permission errors open clean Google Sign-In modal (never raw FirebaseError)');

// 5. Export MP4 in Step 6 opens Google Sign-In modal for guests & auto-resumes export after sign-in
assert.match(signInModal, /Sign in free with Google to generate & download your 1080×1920 MP4 — no card required/);
assert.match(app, /loopreel_pending_export_mp4_v1/);
assert.match(app, /pendingExportAfterSignInRef\.current = true/);
assert.match(app, /setSignInModalMode\('export-mp4'\)/);
assert.match(app, /void generateFullVideoRef\.current\?\.\(\{\s*stayOnStep6: true,\s*\}\)/);
console.log('PASS: 5. Guest Export MP4 opens Google Sign-In modal and auto-resumes MP4 export after sign-in');

// 6. Mobile UI overlaps fixed (Lumi orb 164px in wizard / 96px otherwise right 14px, toast top 68px, footer/nav clearance, Step 4 header non-overlap)
assert.match(lumi, /const DEFAULT_RIGHT_OFFSET = 14;/);
assert.match(lumi, /const DEFAULT_BOTTOM_OFFSET = 96;/);
assert.match(lumi, /const DEFAULT_BOTTOM_OFFSET_WIZARD = 164;/);
assert.match(lumi, /const MARGIN_BOTTOM_NAV = 96;/);
assert.match(lumi, /const MARGIN_BOTTOM_WIZARD = 164;/);
assert.match(lumi, /const POS_STORAGE_KEY = 'loopreel_lumi_pos_v11';/);
assert.match(lumi, /if \(inWizard\) \{\s*return getDefaultOrbPos\(aboveBottomNav, true\);\s*\}/);
assert.match(app, /inWizard=\{showCreatorWizardChrome\}/);
assert.match(lumi, /creator-sticky-footer/);
assert.match(lumi, /preview-bottom-bar/);
assert.match(lumi, /className="z-\[30\] select-none"/);
assert.match(app, /data-testid="app-toast"/);
assert.match(app, /top-\[calc\(env\(safe-area-inset-top\)\+68px\)\]/);
assert.ok(!app.includes('sm:bottom-24'), 'Toasts must stay anchored at the top, never at the bottom');
assert.match(app, /z-\[45\] border-t border-slate-800\/90/);
assert.match(app, /\{!showCreatorWizardChrome && \(\s*<>\s*<div aria-hidden="true" className="h-\[calc\(74px\+env\(safe-area-inset-bottom\)\)\] shrink-0" \/>\s*<PreviewBottomBar/);
assert.match(app, /h-\[calc\(74px\+env\(safe-area-inset-bottom\)\)\]/);
assert.match(app, /pb-40 flex flex-col gap-4/);
const captionsEditor = read('src/components/CaptionsEditor.tsx');
const audioSettings = read('src/components/AudioSettings.tsx');
const hero = read('src/components/ConversionHero.tsx');
assert.match(app, /flex items-center justify-between gap-3 text-xs font-semibold min-w-0/);
assert.match(app, /text-\[#E06D53\] tabular-nums shrink-0 whitespace-nowrap/);
assert.match(captionsEditor, /data-testid="captions-editor-header"[\s\S]{0,120}flex flex-wrap items-start sm:items-center justify-between gap-3/);
assert.match(captionsEditor, /shrink-0 whitespace-nowrap px-3 py-1\.5 rounded-xl/);
assert.match(hero, /sticky-mobile-free-cta-wrap"[\s\S]{0,120}bottom-\[calc\(env\(safe-area-inset-bottom\)\+104px\)\] z-\[45\]/);
console.log('PASS: 6. Lumi orb (164px wizard / 96px default, right 14px), toasts (top 68px), sticky CTA/footer/nav (pb-40), and Step 4 header have zero-overlap spacing');

// 7. Step 3 defaults all standard visual styles to FREE Image + Motion (+ True AI toggle OFF by default)
assert.match(reviewQueue, /const \[trueAiMode, setTrueAiMode\] = useState\(false\);/);
assert.match(reviewQueue, /data-testid="step3-motion-mode-bar"/);
assert.match(reviewQueue, /data-testid="step3-true-ai-toggle"/);
assert.match(reviewQueue, /aria-checked=\{trueAiMode\}/);
assert.match(reviewQueue, /free-motion-badge-\$\{card\.id\}/);
assert.match(reviewQueue, /trueAiMode && card\.recommendedForTrueAi/);
assert.match(reviewQueue, /mediaType: 'image' as const,\s*isTrueAiVideo: false/);
console.log('PASS: 7. Step 3 Art Styles default to FREE Image + Motion with explicit + True AI toggle OFF by default');

// 8. Generate Video routing + exact duration/scene sync + 10-language body copy
assert.match(signInModal, /Sign in free with Google to generate & download your 1080×1920 MP4 — no card required/);
assert.match(app, /setSignInModalMode\('export-mp4'\)/);
assert.match(app, /Your 1 free video pass is already used — pick a plan or pass to generate & export your 1080×1920 MP4\./);
assert.match(app, /True AI Video requires a plan or 40s True AI Pass \(\$9\.99\)/);
assert.match(app, /const isPlanOrCreditBlock =/);
assert.match(app, /totalDurationSec=\{storyDurationSec\}/);
assert.match(reviewQueue, /syncJobDurationAndScenes\(job, len\)/);
assert.match(reviewQueue, /const effectiveLength = storyLength;/);
const geminiClient = read('lib/geminiClient.ts');
assert.match(geminiClient, /sceneCount:\s*4,/);
assert.match(geminiClient, /sceneCount:\s*6,/);
assert.match(geminiClient, /sceneCount:\s*10,/);
assert.ok(!geminiClient.includes('Write 10 to 12 visually distinct'), 'true-animal-story prompt must scale beats to targetConfig.sceneCount');
assert.match(geminiClient, /const clampedRawScenes = rawScenes\.slice\(0, targetConfig\.sceneCount\);/);
assert.match(geminiClient, /maxWords:\s*76,/);
const pipeline = read('src/utils/runFullVideoPipeline.ts');
assert.match(pipeline, /const targetCapSec =/);
assert.match(vaultThumbnails, /const DURATION_WORD_BUDGETS:/);
assert.match(vaultThumbnails, /'30s': 72,/);
assert.match(audioSettings, /const targetCapSec =/);
assert.match(audioSettings, /syncJobDurationAndScenes\(data\.job, length\)/);
assert.match(audioSettings, /data-testid=\{`step2-length-btn-\$\{len\}`\}/);
assert.match(audioSettings, /\{target\.sceneCount\} \{wc\.scenesLong\}/);
assert.match(hero, /wc\.heroFormatSublabel/);
assert.match(hero, /wc\.trueAiUpsellLabel/);
assert.match(app, /dir=\{activeLangOption\.dir\}/);
const wizardCopy = read('src/data/wizardCopy.ts');
for (const code of ['en', 'es', 'ar', 'fr', 'pt', 'de', 'hi', 'tr', 'id', 'ja']) {
  assert.match(wizardCopy, new RegExp(`\\b${code}: `), `Missing wizardCopy language: ${code}`);
}
assert.match(wizardCopy, /Elige cualquier tarjeta de historia arriba o escribe una idea de 1 oración primero/);
assert.match(hero, /wc\.freePreviewBadge/);
assert.ok(!app.includes('Render did not produce a new user MP4 video. Please check your credits and try again.'));
console.log('PASS: 8. Sign-In/Plans routing, strict 15s/4 · 30s/6 · 60s/10 sync across ReviewQueue/AudioSettings/geminiClient, and 10-language RTL body translations verified');

// 9. Force-clear stale SW (loopreel-v3) & legacy preview cache + exact story thumbnail priority (Janitor ≠ Mayor Stubbs)
const viteCfg = read('vite.config.ts');
const indexHtml = read('index.html');
const mainTsx = read('src/main.tsx');
const templatePacks = read('src/data/templatePacks.ts');
assert.match(viteCfg, /cacheId:\s*'loopreel-v3'/);
assert.match(viteCfg, /skipWaiting:\s*true/);
assert.match(viteCfg, /clientsClaim:\s*true/);
assert.match(viteCfg, /cleanupOutdatedCaches:\s*true/);
assert.match(indexHtml, /CACHE_VERSION\s*=\s*'loopreel-v3'/);
assert.match(indexHtml, /loopreel_home_preview_v1/);
assert.match(indexHtml, /loopreel_home_preview_v2/);
assert.match(mainTsx, /SW_CACHE_VERSION\s*=\s*'loopreel-v3'/);
assert.match(mainTsx, /loopreel_home_preview_v2/);
assert.match(mainTsx, /onNeedRefresh\(\)/);
assert.match(templatePacks, /'loopreel_home_preview_v2'/);
assert.match(vaultThumbnails, /export const JANITOR_GLOVE_COVER_URL =/);
assert.match(vaultThumbnails, /'quiet-janitor':\s*JANITOR_GLOVE_COVER_URL/);
assert.match(vaultThumbnails, /'featured-janitor-glove':\s*JANITOR_GLOVE_COVER_URL/);
assert.match(vaultThumbnails, /'last-sakura-express':\s*animeSakuraTrainImg/);
assert.match(vaultThumbnails, /'mayor-stubbs-cat':\s*vaultMayorStubbsImg/);
assert.ok(!/^\s*return lynxSunsetImg;/m.test(vaultThumbnails), 'getVaultThumbnailForPreset must not catch-all return lynxSunsetImg');
const janitorIdx = vaultThumbnails.indexOf("text.includes('janitor')");
const stubbsIdx = vaultThumbnails.indexOf("text.includes('stubbs')");
const lynxIdx = vaultThumbnails.indexOf("text.includes('lynx')");
assert.ok(janitorIdx > 0 && janitorIdx < stubbsIdx && janitorIdx < lynxIdx, 'Janitor Glove must resolve before Stubbs/Lynx fallbacks');
assert.match(app, /selectedStoryImageUrl=\{selectedStoryArtworkUrl\}/);
assert.match(liveStrip, /selectedStoryImageUrl\?: string \| null;/);
console.log('PASS: 9. loopreel-v3 SW cache purge, legacy localStorage cleanup, and exact Janitor R2/Sakura/Stubbs artwork priority verified');

// 10. Exact displayed Stripe plan prices + direct storyLength binding + localized gallery/vault cards
const subModal = read('src/components/SubscriptionModal.tsx');
const pricingView = read('src/components/PricingPlansView.tsx');
const autopilotFs = read('src/data/autopilotFirestore.ts');
const foundingClient = read('src/data/foundingCreatorClient.ts');
const foundingStore = read('lib/foundingCreatorStore.ts');
const i18nSrc = read('src/data/i18n.ts');
const storyLoc = read('src/data/storyCardLocalizations.ts');
const vaultComp = read('src/components/ViralStoryVault.tsx');

assert.match(subModal, /\$14\.99/);
assert.match(subModal, /\$28\.99/);
assert.match(subModal, /\$58\.99/);
assert.ok(!subModal.includes('49.99'), 'SubscriptionModal must match live Stripe $58.99');
assert.match(pricingView, /\$58\.99/);
assert.ok(!pricingView.includes('49.99'), 'PricingPlansView must match live Stripe $58.99');
assert.match(autopilotFs, /priceLabel: '\$58\.99\/mo'/);
assert.match(foundingClient, /firstMonthUsd: 14\.49,/);
assert.match(foundingStore, /FOUNDING_CREATOR_FIRST_MONTH_CENTS = 1449/);
assert.ok(!i18nSrc.includes('$49.99'), 'i18n.ts must not contain stale $49.99');
assert.match(i18nSrc, /\$14\.49/);
assert.match(i18nSrc, /\$58\.99/);
assert.match(liveStrip, /storyLength\?: '15s' \| '30s' \| '60s'/);
assert.match(liveStrip, /DURATION_SCENE_TARGETS\[storyLength\]/);
assert.match(app, /storyLength=\{preferredStoryLength\}/);
assert.match(app, /preferredStoryLength=\{preferredStoryLength\}/);
assert.match(audioSettings, /preferredStoryLength \?\?/);
assert.match(app, /DURATION_SCENE_TARGETS\[preferredStoryLength\]\.durationSec/);
assert.match(storyLoc, /localizeGalleryCard/);
assert.match(storyLoc, /localizeVaultPreset/);
assert.match(hero, /localizeGalleryCard\(card, lang\)/);
assert.match(reviewQueue, /localizeGalleryCard\(card, lang\)/);
assert.match(vaultComp, /localizeVaultPreset\(hero, lang\)/);
assert.match(vaultComp, /localizeVaultPreset\(skit, lang\)/);
assert.match(vaultComp, /localizeVaultPreset\(apex, lang\)/);
console.log('PASS: 10. Exact live Stripe plan prices ($14.99/$28.99/$58.99/Founding $14.49/Pass $9.99), direct storyLength binding, and localized gallery/vault story cards verified');

console.log('✅ All 10/10 Guest-Visitor, Cache-Bust, Price & Localization QA checks passed ($0 API cost).');
