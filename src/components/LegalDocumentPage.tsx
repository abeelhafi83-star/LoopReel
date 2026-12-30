import React, { useEffect } from 'react';
import { ArrowLeft, CreditCard, FileText, Mail, ShieldCheck, Video } from 'lucide-react';
import { LoopReelBrandMark, NON_REFUNDABLE_POLICY_LINE } from './PreviewShell';

export type LegalDocType = 'privacy' | 'terms';

interface LegalDocumentPageProps {
  docType: LegalDocType;
  onNavigateHome: () => void;
  onSwitchDoc: (next: LegalDocType) => void;
}

const LAST_UPDATED = 'December 2026';

export const LegalDocumentPage: React.FC<LegalDocumentPageProps> = ({
  docType,
  onNavigateHome,
  onSwitchDoc,
}) => {
  const isPrivacy = docType === 'privacy';

  useEffect(() => {
    document.title = isPrivacy
      ? 'Privacy Policy — LoopReel Studio'
      : 'Terms of Service — LoopReel Studio';
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [isPrivacy]);

  return (
    <div
      data-testid={isPrivacy ? 'public-privacy-page' : 'public-terms-page'}
      className="min-h-screen bg-[#0D0E12] text-[#F5F5F7] flex flex-col"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#262934] bg-[#0D0E12]/95 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigateHome();
            }}
            className="flex min-h-[40px] items-center gap-2 text-base font-bold tracking-tight text-[#F5F5F7] transition hover:opacity-90"
          >
            <LoopReelBrandMark className="h-8 w-8 shrink-0" />
            <span>
              Loop<span className="text-[#E06D53]">Reel</span>
            </span>
          </a>

          <div className="flex items-center gap-2">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#262934] bg-[#171920] px-3.5 text-sm font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/50"
            >
              <ArrowLeft className="h-4 w-4 text-[#E06D53]" />
              <span>Back to Studio</span>
            </a>
          </div>
        </div>
      </header>

      {/* Main Legal Document */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        {/* Switcher Tabs */}
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <a
            href="/privacy"
            onClick={(e) => {
              e.preventDefault();
              onSwitchDoc('privacy');
            }}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-2xl border px-4 text-sm font-semibold transition ${
              isPrivacy
                ? 'border-[#E06D53] bg-[#E06D53]/15 text-[#F5F5F7]'
                : 'border-[#262934] bg-[#171920] text-[#9CA3AF] hover:border-[#E06D53]/40 hover:text-[#F5F5F7]'
            }`}
          >
            <ShieldCheck className="h-4 w-4 text-[#E06D53]" />
            <span>Privacy Policy</span>
          </a>
          <a
            href="/terms"
            onClick={(e) => {
              e.preventDefault();
              onSwitchDoc('terms');
            }}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-2xl border px-4 text-sm font-semibold transition ${
              !isPrivacy
                ? 'border-[#E06D53] bg-[#E06D53]/15 text-[#F5F5F7]'
                : 'border-[#262934] bg-[#171920] text-[#9CA3AF] hover:border-[#E06D53]/40 hover:text-[#F5F5F7]'
            }`}
          >
            <FileText className="h-4 w-4 text-[#E06D53]" />
            <span>Terms of Service</span>
          </a>
        </div>

        <article className="rounded-3xl border border-[#262934] bg-[#171920] p-6 sm:p-10 shadow-xl space-y-8">
          <header className="space-y-2 border-b border-[#262934] pb-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#F28B74]">
              LoopReel Studio · tryloopreel.com
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F5F5F7]">
              {isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
            </h1>
            <p className="text-sm text-[#9CA3AF]">
              Last updated: {LAST_UPDATED} · Questions? Email{' '}
              <a
                href="mailto:support@tryloopreel.com"
                className="text-[#F28B74] underline-offset-2 hover:underline"
              >
                support@tryloopreel.com
              </a>
            </p>
          </header>

          {/* Highlighted Digital Billing & Non-Refundable Policy Box */}
          <div className="rounded-2xl border border-[#E06D53]/40 bg-[#0D0E12] p-4 sm:p-5 space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#F5F5F7]">
              <CreditCard className="h-4 w-4 text-[#E06D53] shrink-0" />
              <span>Digital Credits, Passes &amp; Billing Policy</span>
            </div>
            <p className="text-sm leading-relaxed text-[#F1F5F9]">
              {NON_REFUNDABLE_POLICY_LINE}
            </p>
          </div>

          {isPrivacy ? (
            <div className="space-y-7 text-base leading-relaxed text-[#F5F5F7]/90">
              <section className="space-y-2">
                <h2 className="text-xl font-bold text-[#F5F5F7]">1. Who We Are</h2>
                <p className="text-[#9CA3AF]">
                  LoopReel Studio (<strong className="text-[#F5F5F7]">tryloopreel.com</strong>) is a
                  web-based AI vertical video creation platform that helps creators turn story ideas
                  and images into 9:16 vertical short-form videos with AI-generated scenes,
                  voiceovers, and captions.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-xl font-bold text-[#F5F5F7]">
                  2. Information We Collect &amp; Google Sign-In
                </h2>
                <ul className="list-disc pl-5 space-y-2 text-[#9CA3AF]">
                  <li>
                    <strong className="text-[#F5F5F7]">Google Sign-In Authentication:</strong> When
                    you sign in with Google via Firebase Authentication, we receive your unique
                    account identifier (UID), email address, display name, and profile photo URL so
                    we can secure your account, track your 1 Free Story Reel Pass, and manage plan
                    credits across sessions.
                  </li>
                  <li>
                    <strong className="text-[#F5F5F7]">User-Generated AI Videos &amp; Prompts:</strong>{' '}
                    We process the story ideas, scripts, uploaded reference images, voiceover
                    selections, and rendered MP4 videos you create in LoopReel Studio so you can
                    preview, download, and revisit your projects.
                  </li>
                  <li>
                    <strong className="text-[#F5F5F7]">Stripe Billing Metadata:</strong> Payments are
                    processed exclusively by Stripe. LoopReel Studio never sees or stores your full
                    payment card number or CVV. We store only plan tier, credit balances, pass
                    counts, and Stripe transaction references required to fulfill your subscription
                    or one-time pass.
                  </li>
                  <li>
                    <strong className="text-[#F5F5F7]">Basic Usage &amp; Diagnostics:</strong> We
                    collect minimal technical telemetry (such as render completion status, browser
                    language preference, and optional guest feedback) to keep exports fast and
                    reliable.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-xl font-bold text-[#F5F5F7]">
                  3. How We Use &amp; Store Your Data
                </h2>
                <p className="text-[#9CA3AF]">
                  We use your information solely to operate LoopReel Studio—generating AI scenes,
                  narrations, and MP4 renders, saving your project library, processing subscriptions
                  and single passes, and responding to support requests. We do{' '}
                  <strong className="text-[#F5F5F7]">not</strong> sell your personal data to third
                  parties.
                </p>
                <p className="text-[#9CA3AF]">
                  Account records are stored securely in Google Cloud / Firebase Firestore, and
                  compiled video files are delivered via encrypted HTTPS cloud storage (Cloudflare
                  R2) and temporary server render directories that are cleaned automatically.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-xl font-bold text-[#F5F5F7]">
                  4. Third-Party Service Providers
                </h2>
                <p className="text-[#9CA3AF]">
                  To deliver LoopReel Studio, we rely on trusted infrastructure providers: Google
                  Firebase (authentication &amp; database), Google AI / Gemini models (script,
                  voice, image, and video generation), Stripe (payment processing), Cloudflare R2
                  (media delivery), and optional user-configured automation webhooks (such as
                  Make.com) only when explicitly enabled by you.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-xl font-bold text-[#F5F5F7]">
                  5. Your Rights, Data Retention &amp; Deletion
                </h2>
                <p className="text-[#9CA3AF]">
                  You can request export or permanent deletion of your LoopReel Studio account and
                  associated cloud project data at any time by emailing{' '}
                  <a
                    href="mailto:support@tryloopreel.com"
                    className="text-[#F28B74] hover:underline"
                  >
                    support@tryloopreel.com
                  </a>{' '}
                  from your account email. We process verified deletion requests promptly.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-xl font-bold text-[#F5F5F7]">6. Children&apos;s Privacy</h2>
                <p className="text-[#9CA3AF]">
                  LoopReel Studio is not intended for children under 13 (or the minimum legal age in
                  your jurisdiction). We do not knowingly collect personal information from
                  children.
                </p>
              </section>
            </div>
          ) : (
            <div className="space-y-7 text-base leading-relaxed text-[#F5F5F7]/90">
              <section className="space-y-2">
                <h2 className="text-xl font-bold text-[#F5F5F7]">1. Acceptance of Terms</h2>
                <p className="text-[#9CA3AF]">
                  By accessing or using LoopReel Studio at{' '}
                  <strong className="text-[#F5F5F7]">tryloopreel.com</strong>, you agree to these
                  Terms of Service and our{' '}
                  <a
                    href="/privacy"
                    onClick={(e) => {
                      e.preventDefault();
                      onSwitchDoc('privacy');
                    }}
                    className="text-[#F28B74] hover:underline"
                  >
                    Privacy Policy
                  </a>
                  . If you do not agree, please do not use the service.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-xl font-bold text-[#F5F5F7]">
                  2. Accounts &amp; Google Sign-In
                </h2>
                <p className="text-[#9CA3AF]">
                  <strong className="text-[#F5F5F7]">No account is required to preview:</strong>{' '}
                  you can enter an idea, choose a visual style, and create an instant 60-second
                  scene-by-scene storyboard preview on the home page before signing up. Rendering
                  and downloading full AI MP4 videos, redeeming your 1 Free Story Reel Pass, or
                  purchasing plans and passes requires signing in with a valid Google account. You
                  are responsible for keeping your account secure and for all activity conducted
                  under it. Creating multiple accounts to abuse free-trial passes is prohibited.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-xl font-bold text-[#F5F5F7]">
                  3. User-Generated AI Videos, Commercial Usage &amp; AI Disclosure
                </h2>
                <ul className="list-disc pl-5 space-y-2 text-[#9CA3AF]">
                  <li>
                    <strong className="text-[#F5F5F7]">Commercial Usage Rights:</strong> Subject to
                    these Terms and applicable law, you may use, publish, and monetize the videos
                    you export from LoopReel Studio on personal or commercial channels (including
                    YouTube Shorts, TikTok, Instagram Reels, and Facebook Reels). Platform
                    monetization eligibility and copyright protections for AI-assisted content vary
                    by platform and jurisdiction, and LoopReel Studio does not guarantee platform
                    monetization approval or exclusive copyright over raw AI outputs.
                  </li>
                  <li>
                    <strong className="text-[#F5F5F7]">
                      Required &ldquo;Made with AI&rdquo; Platform Disclosure:
                    </strong>{' '}
                    You are responsible for enabling required AI-generated or synthetic-media
                    disclosure labels (such as Instagram/Facebook &ldquo;AI info&rdquo;, TikTok
                    &ldquo;AI-generated content&rdquo;, and YouTube &ldquo;Altered or synthetic
                    content&rdquo;) whenever publishing AI videos created with LoopReel Studio.
                  </li>
                  <li>
                    <strong className="text-[#F5F5F7]">Responsible Creation:</strong> You must have
                    rights to any photos, audio, or prompts you upload. You agree not to generate or
                    distribute illegal content, non-consensual likenesses, hate speech, harassment,
                    fraud, or content violating third-party copyrights or platform safety rules.
                  </li>
                  <li>
                    <strong className="text-[#F5F5F7]">AI Output Disclaimer:</strong> AI-generated
                    scripts, visuals, and voiceovers are produced automatically and should be
                    reviewed by you before publishing.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-xl font-bold text-[#F5F5F7]">
                  4. Plans, Credit Allowances, Stripe Billing &amp; Non-Refundable Policy
                </h2>
                <ul className="list-disc pl-5 space-y-2 text-[#9CA3AF]">
                  <li>
                    <strong className="text-[#F5F5F7]">Free Trial Pass:</strong> Eligible new
                    accounts receive 1 free 60-second 1080×1920 AI Story Reel (AI Story Scenes +
                    Smooth Camera Motion + AI Voiceover + Bold Captions, with a brief LoopReel end
                    card) with no payment card required. True AI Video full-motion animation is
                    separate and requires monthly credits or the one-time 40s True AI Video Pass
                    ($9.99).
                  </li>
                  <li>
                    <strong className="text-[#F5F5F7]">Monthly Plans &amp; Credit Allowances:</strong>{' '}
                    Paid plans are credit-based (not unlimited) and include watermark-free 1080×1920
                    MP4 exports:{' '}
                    <strong className="text-[#F5F5F7]">Starter Pass ($14.99/mo)</strong> includes 30
                    monthly credits and up to 1 Autopilot channel;{' '}
                    <strong className="text-[#F5F5F7]">Creator Daily ($28.99/mo)</strong> includes
                    150 monthly credits and up to 3 Autopilot channels;{' '}
                    <strong className="text-[#F5F5F7]">Agency Pro ($58.99/mo)</strong> includes 600
                    monthly credits, up to 10 Autopilot channels, commercial usage for exported
                    videos, and optional user-configured Make/Zapier/n8n webhook support. Standard
                    AI Images + Motion videos use 4–12 credits per video; True AI Video clips use 25
                    credits per scene. Agency Pro is a single-account high-credit plan and does not
                    include white-label branding, multi-seat team billing, or guaranteed uptime SLAs.
                  </li>
                  <li>
                    <strong className="text-[#F5F5F7]">One-Time True AI Video Pass ($9.99):</strong>{' '}
                    Grants 1 single True AI Video pass (up to 40 seconds max) with no recurring
                    subscription.
                  </li>
                  <li>
                    <strong className="text-[#F5F5F7]">Stripe Billing &amp; Credit Refresh:</strong>{' '}
                    All paid plans and one-time passes are processed securely via Stripe. Monthly
                    subscriptions renew automatically unless canceled before the next billing date;
                    monthly credits refresh each billing cycle and unused monthly credits do not
                    roll over or carry cash value.
                  </li>
                  <li>
                    <strong className="text-[#F5F5F7]">Non-Refundable Digital Credits &amp; Passes:</strong>{' '}
                    Because AI generation and video rendering incur immediate third-party compute
                    costs,{' '}
                    <span className="text-[#F5F5F7] font-medium">
                      {NON_REFUNDABLE_POLICY_LINE}
                    </span>{' '}
                    Except where required by applicable law or in the case of a verified duplicate
                    billing charge (reportable to support@tryloopreel.com), no refunds or partial
                    billing-period credits are issued.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-xl font-bold text-[#F5F5F7]">
                  5. Service Availability &amp; Limitation of Liability
                </h2>
                <p className="text-[#9CA3AF]">
                  LoopReel Studio is provided on an &ldquo;as is&rdquo; and &ldquo;as
                  available&rdquo; basis. While we strive for reliable exports and uptime, we do not
                  guarantee uninterrupted availability or specific social media views, reach, or
                  revenue. To the maximum extent permitted by law, LoopReel Studio&apos;s total
                  liability for any claim relating to the service is limited to the amount you paid
                  us in the 30 days preceding the claim.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-xl font-bold text-[#F5F5F7]">6. Contact</h2>
                <p className="text-[#9CA3AF]">
                  For billing assistance, copyright notices, or legal inquiries, contact{' '}
                  <a
                    href="mailto:support@tryloopreel.com"
                    className="text-[#F28B74] hover:underline"
                  >
                    support@tryloopreel.com
                  </a>
                  .
                </p>
              </section>
            </div>
          )}

          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#262934] pt-6 text-sm text-[#9CA3AF]">
            <div className="flex items-center gap-2">
              <Video className="h-4 w-4 text-[#E06D53]" />
              <span>LoopReel Studio · tryloopreel.com</span>
            </div>
            <a
              href="mailto:support@tryloopreel.com"
              className="inline-flex items-center gap-1.5 text-[#F5F5F7] hover:text-[#F28B74] transition"
            >
              <Mail className="h-4 w-4 text-[#E06D53]" />
              <span>support@tryloopreel.com</span>
            </a>
          </footer>
        </article>
      </main>
    </div>
  );
};
