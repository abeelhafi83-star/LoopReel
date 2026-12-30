import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const heroSrc = fs.readFileSync(path.join(root, 'src/components/ConversionHero.tsx'), 'utf8');
const wizardCopySrc = fs.readFileSync(path.join(root, 'src/data/wizardCopy.ts'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
const i18nSrc = fs.readFileSync(path.join(root, 'src/data/i18n.ts'), 'utf8');
const signInSrc = fs.readFileSync(path.join(root, 'src/components/SignInModal.tsx'), 'utf8');
const guestUnlockSrc = fs.readFileSync(path.join(root, 'src/components/GuestUnlockCard.tsx'), 'utf8');
const feedbackCardSrc = fs.readFileSync(
  path.join(root, 'src/components/FreePreviewFeedbackCard.tsx'),
  'utf8'
);
const exitModalSrc = fs.readFileSync(
  path.join(root, 'src/components/GuestExitFeedbackModal.tsx'),
  'utf8'
);

const results: string[] = [];
const check = (name: string, fn: () => void) => {
  fn();
  results.push(`PASS: ${name}`);
};

const count = (text: string, needle: string): number => text.split(needle).length - 1;

// 1. Primary CTA right under headline + Sticky mobile CTA once scrolled past hero
check('Primary CTA sits right under headline and sticky mobile CTA stays pinned above bottom nav', () => {
  assert.equal(count(heroSrc, 'data-testid="sticky-mobile-free-cta"'), 1);
  assert.equal(count(heroSrc, 'data-testid="sticky-mobile-free-cta-wrap"'), 1);
  assert.match(heroSrc, /bottom-\[calc\(env\(safe-area-inset-bottom\)\+104px\)\]\s+z-\[45\].*sm:hidden/);
  assert.match(heroSrc, /data-testid="sticky-mobile-free-cta"[\s\S]{0,450}min-h-\[60px\]/);
  assert.match(heroSrc, /ctaLabel:\s*'Make My Free 60s Story Reel'/);
  assert.match(heroSrc, /ctaLabel:\s*'Crear Mi Reel Gratis de 60s'/);
  assert.match(heroSrc, /data-testid="sticky-mobile-free-cta"[\s\S]{0,900}HERO_CONVERSION_COPY\[lang\]/);
  assert.match(heroSrc, /data-testid="hero-primary-free-cta"[\s\S]{0,800}heroCopy\.ctaLabel/);
});

check('Primary CTA & sticky CTA fire TryFreeClick, open Create story wizard (step 1), and never show duplicate CTA buttons', () => {
  assert.match(
    heroSrc,
    /const handlePrimaryFreeReelCta = \(\) => \{\s*onPrimaryFreeClick\(\);\s*logTryFreeClickOnce\(\);[\s\S]{0,220}onOpenCreateWizard\(/
  );
  assert.match(appSrc, /onOpenCreateWizard=\{handleOpenCreateStoryWizard\}/);
  assert.match(
    appSrc,
    /const handleOpenCreateStoryWizard = useCallback[\s\S]{0,2400}setGuestShowAdvancedStudio\(true\);\s*setActiveTab\('scenes'\);\s*setCreatorStep\(1\);/
  );
  assert.match(
    heroSrc,
    /data-testid="sticky-mobile-free-cta"[\s\S]{0,200}onClick=\{handlePrimaryFreeReelCta\}/
  );
  assert.match(
    heroSrc,
    /setPrimaryCtaInView\(entry\.isIntersecting \|\| entry\.boundingClientRect\.top >= 0\)/
  );
  assert.match(
    heroSrc,
    /\{!primaryCtaInView && !isBuilding && !isSignInModalOpen && !gateModalOpen && !expandedQuickStory && !selectedGalleryCard && \(/
  );
  assert.match(heroSrc, /!primaryCtaInView && !isBuilding \? 'pb-48' : 'pb-28'/);
  assert.match(appSrc, /isSignInModalOpen=\{isSignInModalOpen\}/);
});

// 2. Single vertical 9:16 moving preview (220-240px x 360-400px, zero duplicate preview, CTA right under headline)
check('Single vertical 9:16 preview with bold captions sits cleanly above headline + CTA with zero duplicate preview', () => {
  assert.match(heroSrc, /data-testid="mobile-first-screen-hero"/);
  assert.equal(count(heroSrc, 'data-testid="hero-live-story-card"'), 1);
  assert.equal(count(heroSrc, 'data-testid="animated-storyboard-stage"'), 1);
  assert.match(heroSrc, /data-testid="hero-live-story-card"[\s\S]{0,220}h-\[380px\] w-\[232px\]/);
  assert.ok(!heroSrc.includes('sm:aspect-auto sm:h-[264px]'), 'must not render top wide horizontal duplicate');
  const stageIdx = heroSrc.indexOf('data-testid="animated-storyboard-stage"');
  const heroCtaIdx = heroSrc.indexOf('data-testid="hero-primary-free-cta"');
  const previewCardIdx = heroSrc.indexOf('data-testid="instant-preview-card"');
  const downloadBtnIdx = heroSrc.indexOf('data-testid="preview-download-mp4-btn"');
  assert.ok(stageIdx > 0 && stageIdx < heroCtaIdx, 'single vertical preview must appear above CTA');
  assert.ok(heroCtaIdx < previewCardIdx && previewCardIdx < downloadBtnIdx, 'Scene 1-4 + Download MP4 controls must sit neatly below CTA');
  assert.match(heroSrc, /headlineLead:\s*'Type one idea\. Get a'/);
  assert.match(heroSrc, /headlineAccent:\s*'60s Story Reel\.'/);
  assert.match(heroSrc, /subtitle:\s*'Images, voice, captions\. Free, no card\.'/);
  assert.match(heroSrc, /headlineLead:\s*'Escribe una idea\. Obtén un'/);
  assert.match(heroSrc, /subtitle:\s*'Imágenes, voz, subtítulos\. Gratis, sin tarjeta\.'/);
  assert.match(heroSrc, /data-testid="home-hero-headline"/);
  assert.match(heroSrc, /data-testid="home-hero-subtitle"/);
  assert.match(appSrc, /data-testid="header-free-video-pill"[\s\S]{0,160}hidden sm:inline-flex/);
});

check('CTA renders directly under headline on mobile & desktop; secondary drawers stay cleanly below fold', () => {
  assert.match(
    heroSrc,
    /\{!isBuilding && \(\s*<div className="w-full">[\s\S]{0,400}data-testid="hero-primary-free-cta"/
  );
  assert.equal(count(heroSrc, 'data-testid="preview-top-unlock-btn"'), 0);
  assert.match(heroSrc, /\{!preview && \(\s*<div data-testid="bottom-idea-input-bar"/);
  assert.match(heroSrc, /\) : customComposerOpen && !preview \?/);
  assert.match(heroSrc, /data-testid="hero-format-sublabel"[\s\S]{0,320}(Images \+ camera motion \+ voice \+ captions|wc\.heroFormatSublabel)/);
  assert.ok(wizardCopySrc.includes("heroFormatSublabel: 'Images + camera motion + voice + captions'"));
  assert.match(
    heroSrc,
    /setPreview\(lynxPreview\);\s*setBuildStage\('done'\);\s*setShortcutsExpanded\(false\);/
  );
});

// 3. Hero preview shows image-motion storyboard labeled "Free Story Reel preview" (NO true AI video)
check('Hero preview shows image-motion storyboard (no <video>) labeled "Free Story Reel preview"', () => {
  const heroStart = heroSrc.indexOf('data-testid="hero-live-story-card"');
  const heroEnd = heroSrc.indexOf('data-testid="hero-primary-free-cta"');
  assert.ok(heroStart > 0 && heroEnd > heroStart);
  const heroSection = heroSrc.slice(heroStart, heroEnd);
  assert.ok(!heroSection.includes('<video'), 'hero preview must NOT render true AI <video>');
  assert.ok(heroSection.includes('lr-ken-burns'), 'hero preview must animate image motion');
  assert.ok(
    (heroSection.includes('Free Story Reel preview') || heroSection.includes('wc.freePreviewBadge')) &&
      wizardCopySrc.includes("freePreviewBadge: 'Free Story Reel preview'"),
    'hero preview must be labeled "Free Story Reel preview"'
  );
});

// 4. ?template=lynx opens lynx storyboard preview, keeps UTMs, same honest label
check('?template=lynx opens Lynx storyboard preview, keeps UTMs, labeled "Free Story Reel preview"', () => {
  assert.match(appSrc, /const templateParam = \(params\.get\('template'\) \|\| ''\)\.trim\(\)\.toLowerCase\(\);/);
  assert.match(appSrc, /if \(templateParam === 'lynx'\) \{/);
  assert.match(
    heroSrc,
    /const templateParam = \(params\.get\('template'\) \|\| ''\)\.trim\(\)\.toLowerCase\(\);\s*if \(templateParam !== 'lynx'\) return;/
  );
  assert.match(
    heroSrc,
    /applyLynxBeatsIfMatched\(\s*buildInstantStoryPreview\(\s*LYNX_STRAY_KITTEN_STORY\.title/
  );
  assert.match(heroSrc, /setBuildStage\('done'\);/);
  assert.match(
    heroSrc,
    /data-testid="storyboard-honest-label"[\s\S]{0,400}(Free Story Reel preview|wc\.freePreviewBadge)/
  );
});

// 5. Hide inline feedback on first load
check('No inline_home feedback bar rendered on first load', () => {
  assert.equal(count(heroSrc, 'home-inline-feedback-bar'), 0);
  assert.equal(count(heroSrc, 'data-testid="home-manual-feedback-link"'), 1);
  assert.match(
    heroSrc,
    /\{preview && !isBuilding && \([\s\S]{0,250}data-testid="home-manual-feedback-link"/
  );
  assert.match(feedbackCardSrc, /\[eligible,\s*setEligible\]\s*=\s*useState<boolean>\(false\)/);
  assert.match(exitModalSrc, /isOpen,\s*setIsOpen\]\s*=\s*useState(<boolean>)?\(false\)/);
});

// 6. Collapse 2x2 shortcuts and 52-template gallery below preview by default
check('2x2 shortcuts and 52-template gallery stay collapsed below preview by default', () => {
  const heroBtnIdx = heroSrc.indexOf('data-testid="hero-primary-free-cta"');
  const buildIdx = heroSrc.indexOf('data-testid="calm-build-progress"');
  const previewIdx = heroSrc.indexOf('data-testid="instant-preview-card"');
  const shortcutsToggleIdx = heroSrc.indexOf('data-testid="toggle-shortcuts-drawer"');
  const templatesToggleIdx = heroSrc.indexOf('data-testid="toggle-templates-drawer"');
  const galleryIdx = heroSrc.indexOf('data-testid="visual-gallery-section"');
  const quickStripIdx = heroSrc.indexOf('data-testid="quick-start-strip"');
  const manualFeedbackIdx = heroSrc.indexOf('data-testid="home-manual-feedback-link"');

  assert.ok(heroBtnIdx > 0 && buildIdx > heroBtnIdx);
  assert.ok(previewIdx > buildIdx);
  assert.ok(shortcutsToggleIdx > previewIdx);
  assert.ok(templatesToggleIdx > shortcutsToggleIdx);
  assert.ok(galleryIdx > templatesToggleIdx);
  assert.ok(quickStripIdx > galleryIdx);
  assert.ok(manualFeedbackIdx > quickStripIdx);

  assert.match(heroSrc, /const \[shortcutsExpanded, setShortcutsExpanded\] = useState\(false\);/);
  assert.match(heroSrc, /const \[templatesExpanded, setTemplatesExpanded\] = useState\(false\);/);
});

// 7. After preview upsell: "Want true AI motion like Lynx? Build 40s True AI Video — $9.99" to existing plans
check('Upsell "Want true AI motion like Lynx? Build 40s True AI Video — $9.99" opens plans view', () => {
  assert.match(
    heroSrc,
    /data-testid="true-ai-upsell-banner"[\s\S]{0,120}onClick=\{onOpenPricing\}[\s\S]{0,500}(Want true AI motion like Lynx\? Build 40s True AI Video — \$9\.99|wc\.trueAiUpsellLabel)/
  );
  assert.ok(wizardCopySrc.includes("trueAiUpsellLabel: 'Want true AI motion like Lynx? Build 40s True AI Video — $9.99'"));
  assert.ok(
    heroSrc.indexOf('data-testid="true-ai-upsell-banner"') >
      heroSrc.indexOf('data-testid="instant-preview-card"'),
    'upsell must appear after/inside preview card'
  );
});

check('Single Pass enforces max 40s True AI Video and removes 60s Single Pass wording', () => {
  const passStoreSrc = fs.readFileSync(path.join(root, 'lib/stripePassStore.ts'), 'utf8');
  const pricingSrc = fs.readFileSync(path.join(root, 'src/components/PricingPlansView.tsx'), 'utf8');
  const subModalSrc = fs.readFileSync(path.join(root, 'src/components/SubscriptionModal.tsx'), 'utf8');
  const reviewQueueSrc = fs.readFileSync(path.join(root, 'src/components/ReviewQueue.tsx'), 'utf8');
  const autopilotSrc = fs.readFileSync(path.join(root, 'src/components/AutopilotStudio.tsx'), 'utf8');
  const rulesSrc = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  const mirrorSrc = fs.readFileSync(path.join(root, 'src/data/videoPassesClient.ts'), 'utf8');

  assert.match(passStoreSrc, /export const SINGLE_AI_VIDEO_PASS_MAX_DURATION_SEC = 40;/);
  assert.match(rulesSrc, /data\.maxDurationSec == 40/);
  assert.ok(!rulesSrc.includes('data.maxDurationSec == 60'));
  assert.match(mirrorSrc, /maxDurationSec:\s*40,/);
  assert.ok(pricingSrc.includes('Build a 40s True AI Video — $9.99'));
  assert.ok(!pricingSrc.includes('up to 60 seconds'));
  assert.ok(subModalSrc.includes('Build a 40s True AI Video'));
  assert.ok(!subModalSrc.includes('up to 60s animated'));
  assert.match(reviewQueueSrc, /totalSceneDur > 40\.5/);
  assert.match(reviewQueueSrc, /estTotalDur > 40\.5/);
  assert.match(autopilotSrc, /usePassForRun && channel\.videoLength === '60s'/);
});

// 8. Email sign-in visible in sign-in modal & unlock modal for Facebook/Instagram browsers
check('Email sign-in is visible by default in both SignInModal and GuestUnlockCard', () => {
  assert.match(signInSrc, /data-testid="sign-in-email-section"/);
  assert.match(signInSrc, /data-testid="sign-in-email-input"/);
  assert.match(signInSrc, /data-testid="sign-in-password-input"/);
  assert.match(signInSrc, /data-testid="sign-in-email-submit-btn"/);
  assert.match(signInSrc, /signInOrCreateWithEmailPassword/);
  assert.match(signInSrc, /isMetaInAppBrowser/);
  assert.match(guestUnlockSrc, /const \[emailOpen, setEmailOpen\] = useState\(true\);/);
  assert.match(guestUnlockSrc, /isMetaInAppBrowser/);
});

// 9. No misleading "real 60s AI video" in free preview banner
check('Free preview banner copy does not promise true AI video', () => {
  assert.ok(!i18nSrc.includes('Ready for real 60s AI video'));
  assert.ok(!i18nSrc.includes('generate real AI scenes, studio voiceover'));
  assert.match(i18nSrc, /previewBannerTitle:\s*'Free Story Reel preview · Ready to render'/);
});

// 10. Default first preview is Lynx storyboard preview (never baby-monitor pixel dragon) and More ways to create is collapsed
check('Default first preview is Lynx storyboard and rejects stale baby-monitor/pixel-dragon seeds', () => {
  assert.match(heroSrc, /function buildLynxStoryboardPreview\(\): InstantStoryPreview/);
  assert.match(heroSrc, /function isLegacyBabyMonitorOrPixelSeed\(saved: InstantStoryPreview \| null\): boolean/);
  assert.match(heroSrc, /saved && !isLegacyBabyMonitorOrPixelSeed\(saved\)/);
  assert.match(heroSrc, /return buildLynxStoryboardPreview\(\);/);
  assert.match(heroSrc, /data-testid="storyboard-format-sublabel"[\s\S]{0,160}(Images \+ camera motion \+ voice \+ captions|wc\.heroFormatSublabel)/);
  assert.match(heroSrc, /const \[customComposerOpen, setCustomComposerOpen\] = useState\(false\);/);
  assert.match(heroSrc, /const \[shortcutsExpanded, setShortcutsExpanded\] = useState\(false\);/);
  assert.match(heroSrc, /const \[templatesExpanded, setTemplatesExpanded\] = useState\(false\);/);
  assert.equal(count(heroSrc, 'data-testid="visual-action-grid"'), 1);
  const expandedGateIdx = heroSrc.indexOf('{shortcutsExpanded && (');
  const actionGridIdx = heroSrc.indexOf('data-testid="visual-action-grid"');
  const templatesSectionIdx = heroSrc.indexOf('data-testid="toggle-templates-drawer"');
  assert.ok(
    expandedGateIdx > 0 && actionGridIdx > expandedGateIdx && actionGridIdx < templatesSectionIdx,
    'visual-action-grid must be strictly gated inside shortcutsExpanded'
  );
  // Ensure default first preview uses true_story / pixar Lynx scenes
  const previewInitStart = heroSrc.indexOf('const [preview, setPreview] = useState');
  const previewInitEnd = heroSrc.indexOf('const [activeSceneIdx', previewInitStart);
  const previewInitBlock = heroSrc.slice(previewInitStart, previewInitEnd);
  assert.ok(!previewInitBlock.includes('horror'), 'default preview initializer must not reference horror');
  assert.ok(!previewInitBlock.includes('baby monitor'), 'default preview initializer must not reference baby monitor');
  assert.ok(!previewInitBlock.includes('dragon'), 'default preview initializer must not reference dragon');
});

// 11. Voice · Captions button has aria-expanded, active styling, mobile bottom sheet drawer and desktop inline tray
check('Voice · Captions button toggles active state, mobile bottom sheet and desktop tray', () => {
  assert.match(heroSrc, /data-testid="storyboard-voice-captions-btn"/);
  assert.match(heroSrc, /aria-expanded=\{showVoiceCaptionTray\}/);
  assert.match(heroSrc, /data-testid="voice-caption-drawer-mobile"/);
  assert.match(heroSrc, /data-testid="voice-caption-tray-desktop"/);
  assert.match(heroSrc, /data-testid="mobile-voice-done-btn"/);
  assert.match(heroSrc, /data-testid=\{`mobile-voice-option-\$\{v\.id\}`\}/);
  assert.match(heroSrc, /data-testid=\{`mobile-caption-option-\$\{opt\.style\}`\}/);
});

// 12. Caption, Comment, Remix, and Upsell buttons function with tactile feedback
check('Caption, Comment, Remix, and Upsell buttons function with tactile feedback', () => {
  assert.match(heroSrc, /data-testid="preview-copy-caption-btn"[\s\S]{0,350}onClick=\{.*handleCopyViralCaption/);
  assert.match(heroSrc, /copiedCaption \? 'Copied!' : ui\.captionShort/);
  assert.match(heroSrc, /data-testid="preview-copy-pinned-btn"[\s\S]{0,350}onClick=\{.*handleCopyPinnedComment/);
  assert.match(heroSrc, /copiedComment \? 'Copied!' : ui\.commentShort/);
  assert.match(heroSrc, /data-testid="preview-remix-btn"[\s\S]{0,200}onClick=\{handleRemix\}/);
  assert.match(heroSrc, /const handleRemix = \(\) => \{/);
  assert.match(heroSrc, /data-testid="true-ai-upsell-banner"[\s\S]{0,100}onClick=\{onOpenPricing\}/);
});

console.log(results.join('\n'));
console.log(`\nTotal: ${results.length}/${results.length} passed (0 paid API calls).`);
