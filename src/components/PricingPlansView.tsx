import React from 'react';
import {
  Check,
  CreditCard,
  Crown,
  ExternalLink,
  Gift,
  Image as ImageIcon,
  ShieldCheck,
  Sparkles,
  Video,
  Zap,
} from 'lucide-react';
import { hasPaidOrPromoPlan, isFreeAccountProfile, PlanTier, UserProfileDoc } from '../data/autopilotFirestore';
import { withStripeClientReferenceId } from '../data/purchaseFunnelClient';
import { DEFAULT_STRIPE_LINKS } from '../data/settingsStorage';
import { UserSettings } from '../types/renderManifest';
import { trackInitiateCheckout } from '../utils/metaPixel';
import { FoundingCreatorBanner } from './FoundingCreatorBanner';
import type { FoundingCreatorStatus } from '../data/foundingCreatorClient';
import { NON_REFUNDABLE_POLICY_LINE } from './PreviewShell';
import { useAppLanguage } from '../data/i18n';

interface PricingPlansViewProps {
  authUid?: string;
  userSettings: UserSettings;
  userProfile?: UserProfileDoc | null;
  availableVideoPasses?: number;
  freeTrialEligible?: boolean;
  freeTrialUsed?: boolean;
  onTryFreeVideo?: () => void;
  passBanner?: { type: 'pending' | 'granted' | 'used' | 'info' | 'error'; message: string } | null;
  isBuyingPass?: boolean;
  onBuySingleAiVideoPass?: () => void;
  foundingStatus?: FoundingCreatorStatus;
  isStartingFoundingCheckout?: boolean;
  onClaimFoundingCreator?: () => void;
  onOpenModalWithTier?: (tier: PlanTier) => void;
  ownerUnlimited?: boolean;
}

const NON_REFUNDABLE_POLICY_LINE_ES =
  'Todas las ventas son finales. Las compras de crédito único, suscripciones, pases y complementos de True AI Video no son reembolsables una vez procesadas.';

export const PricingPlansView: React.FC<PricingPlansViewProps> = ({
  authUid,
  userSettings,
  userProfile,
  availableVideoPasses = 0,
  freeTrialEligible = false,
  freeTrialUsed = false,
  onTryFreeVideo,
  passBanner = null,
  isBuyingPass = false,
  onBuySingleAiVideoPass,
  foundingStatus,
  isStartingFoundingCheckout = false,
  onClaimFoundingCreator,
  onOpenModalWithTier,
  ownerUnlimited = false,
}) => {
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  const defaultUrl =
    userSettings.stripeCheckoutUrl?.trim() || DEFAULT_STRIPE_LINKS.creator_daily;

  const showFoundingCreatorOffer = Boolean(
    foundingStatus &&
      !foundingStatus.soldOut &&
      !foundingStatus.userAlreadyClaimed &&
      foundingStatus.remainingSpots > 0 &&
      onClaimFoundingCreator
  );

  const tiers: Array<{
    id: PlanTier;
    name: string;
    price: string;
    credits: string;
    channels: string;
    engineNote: string;
    url: string;
    badge?: string;
    accent: 'slate' | 'amber' | 'purple';
    features: string[];
  }> = [
    {
      id: 'starter',
      name: 'Starter Pass',
      price: isEs ? '$14.99/mes' : '$14.99/mo',
      credits: isEs ? '30 créditos / mes' : '30 credits / mo',
      channels: isEs ? '1 canal en Piloto Automático' : '1 Autopilot Channel',
      engineNote: isEs
        ? 'Imágenes IA + Movimiento • Video IA Real con créditos'
        : 'AI Images + Motion • True AI Video via credits',
      url: withStripeClientReferenceId(userSettings.stripeStarterUrl?.trim() || DEFAULT_STRIPE_LINKS.starter, authUid),
      accent: 'slate',
      features: isEs
        ? [
            'Hasta 3 videos/semana (15s–60s)',
            'Imágenes IA + movimiento de cámara cinematográfico (4–12 cr)',
            'Usa créditos para clips de Video IA Real (25 cr/escena)',
            'Voz neuronal + subtítulos automáticos + MP4 1080×1920',
          ]
        : [
            'Up to 3 videos/week (15s–60s)',
            'AI Images + Cinematic Camera Motion (4–12 cr)',
            'Use credits for True AI Video clips (25 cr/scene)',
            'Neural Voiceover + Auto-Captions + 1080×1920 MP4',
          ],
    },
    {
      id: 'creator_daily',
      name: 'Creator Daily',
      price: isEs ? '$28.99/mes' : '$28.99/mo',
      credits: isEs ? '150 créditos / mes' : '150 credits / mo',
      channels: isEs ? '3 canales en Piloto Automático' : '3 Autopilot Channels',
      engineNote: isEs
        ? 'Publicación diaria • Imágenes + Movimiento y Video IA'
        : 'Daily Posting • Images + Motion & AI Video',
      url: withStripeClientReferenceId(userSettings.stripeCreatorDailyUrl?.trim() || defaultUrl, authUid),
      badge: isEs ? 'Más Popular' : 'Most Popular',
      accent: 'amber',
      features: isEs
        ? [
            'Ideal para publicar diario en TikTok, IG Reels y YouTube Shorts',
            'Imágenes IA + movimiento de cámara (4–12 cr/episodio)',
            'Anima escenas gancho o videos IA completos con tus créditos',
            'Autopublicación Make.com / Zapier y protección contra duplicados',
          ]
        : [
            'Built for daily TikTok, IG Reels & YouTube Shorts',
            'AI Images + Camera Motion (4–12 cr/episode)',
            'Animate hook scenes or full AI videos with credits',
            'Make.com / Zapier auto-posting & Upload Guard',
          ],
    },
    {
      id: 'agency_pro',
      name: 'Agency Pro',
      price: isEs ? '$58.99/mes' : '$58.99/mo',
      credits: isEs ? '600 créditos / mes' : '600 credits / mo',
      channels: isEs ? 'Hasta 10 canales en Piloto Automático' : 'Up to 10 Autopilot Channels',
      engineNote: isEs
        ? '600 créditos/mes • Imagen+Movimiento y Video IA Real'
        : '600 credits/mo • Images+Motion & True AI Video',
      url: withStripeClientReferenceId(userSettings.stripeAgencyProUrl?.trim() || DEFAULT_STRIPE_LINKS.agency_pro, authUid),
      badge: isEs ? 'Mayor Volumen' : 'Highest Credit Volume',
      accent: 'purple',
      features: isEs
        ? [
            'Hasta 10 canales en Piloto Automático con cola lista para revisar',
            '600 créditos/mes (4–12 cr por video Imagen+Movimiento, o 25 cr/escena de Video IA Real)',
            'Exportaciones MP4 1080×1920 sin marca de agua + webhooks Make / Zapier / n8n',
            'Uso comercial de tus videos exportados (cumpliendo la etiqueta IA de cada plataforma)',
          ]
        : [
            'Up to 10 Autopilot channels with ready-to-review queue',
            '600 monthly credits (4–12 cr per Image+Motion video, or 25 cr/scene for True AI Video)',
            'Watermark-free 1080×1920 MP4 exports + Make / Zapier / n8n webhook support',
            'Commercial usage for exported videos (subject to platform AI disclosure rules)',
          ],
    },
  ];

  return (
    <div data-testid="pricing-plans-view" className="flex flex-col gap-5">
      {/* Section Header */}
      <div className="bg-[#171920] border border-[#262934] rounded-3xl p-5 shadow-lg space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#E06D53]/15 text-[#E06D53] border border-[#E06D53]/30">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-white">
                {isEs
                  ? 'Planes y Pases Únicos de LoopReel Studio'
                  : 'LoopReel Studio Plans & One-Time Passes'}
              </h3>
              <p className="text-xs text-slate-400">
                {isEs
                  ? 'Elige un plan mensual con créditos flexibles o compra un Video IA Real único sin suscripción.'
                  : 'Choose a monthly plan with flexible credits, or buy a single True AI Video with no subscription.'}
              </p>
            </div>
          </div>
          {(ownerUnlimited || userProfile || availableVideoPasses > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              {ownerUnlimited ? (
                <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-[#0D0E12] text-[#E06D53] border border-[#E06D53]/40">
                  ∞ {isEs ? 'Dueño Ilimitado' : 'Owner Unlimited'}
                </span>
              ) : userProfile ? (
                <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-[#E06D53]/15 text-[#F5F5F7] border border-[#E06D53]/40">
                  {isFreeAccountProfile(userProfile)
                    ? isEs
                      ? 'Cuenta gratis • 1 video gratis'
                      : 'Free account • 1 free video'
                    : userProfile.planSource === 'promo' || !userProfile.planSource
                      ? isEs
                        ? `Plan promo: ${userProfile.planTier.replace('_', ' ')} • ${Math.max(0, userProfile.monthlyCredits - userProfile.creditsUsed)} cr disp. (${userProfile.creditsUsed || 0} usados)`
                        : `Promo/default: ${userProfile.planTier.replace('_', ' ')} • ${Math.max(0, userProfile.monthlyCredits - userProfile.creditsUsed)} cr left (${userProfile.creditsUsed || 0} used)`
                      : isEs
                        ? `Plan activo: ${userProfile.planTier.replace('_', ' ')} • ${Math.max(0, userProfile.monthlyCredits - userProfile.creditsUsed)} cr disp. (${userProfile.creditsUsed || 0} usados)`
                        : `Active paid plan: ${userProfile.planTier.replace('_', ' ')} • ${Math.max(0, userProfile.monthlyCredits - userProfile.creditsUsed)} cr left (${userProfile.creditsUsed || 0} used)`}
                </span>
              ) : null}
              <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-[#0D0E12] text-[#F5F5F7] border border-[#262934]">
                {availableVideoPasses}{' '}
                {isEs
                  ? availableVideoPasses === 1
                    ? 'Pase IA listo'
                    : 'Pases IA listos'
                  : `AI Video ${availableVideoPasses === 1 ? 'Pass' : 'Passes'} ready`}
              </span>
            </div>
          )}
        </div>
        {freeTrialUsed ? (
          <div className="mt-2 px-3 py-2.5 rounded-2xl border bg-[#0D0E12] border-[#E06D53]/35 text-[#F5F5F7] text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">
              {isEs
                ? 'Ya usaste tu prueba gratis de 60s — elige un plan ($14.99 / $28.99 / $58.99) o Crea un Video IA Real de 40s ($9.99) abajo.'
                : 'Your free 60s Story Reel trial has been used — choose a plan ($14.99 / $28.99 / $58.99) or Build a 40s True AI Video ($9.99) below.'}
            </span>
          </div>
        ) : (
          onTryFreeVideo && (
            <div className="mt-2 px-3.5 py-3 rounded-2xl border bg-[#0D0E12] border-[#E06D53]/35 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="text-[#F5F5F7]">
                <strong className="text-[#E06D53]">
                  {isEs ? '¿Nuevo aquí?' : 'New here?'}
                </strong>{' '}
                {isEs
                  ? freeTrialEligible
                    ? 'Tu cuenta tiene 1 Reel de Historia de 60s gratis listo (imágenes + cámara + voz + subtítulos).'
                    : 'Reel de Historia 60s gratis: imágenes + cámara + voz + subtítulos. Video IA Real es aparte.'
                  : freeTrialEligible
                    ? 'Your account has 1 free 60s Story Reel ready (images + camera motion + voice + captions).'
                    : 'Free 60s Story Reel: images + camera motion + voice + captions. True AI Video is separate.'}
              </div>
              <button
                type="button"
                onClick={onTryFreeVideo}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#E06D53] to-[#D97757] hover:brightness-105 text-[#F5F5F7] font-semibold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Gift className="w-3.5 h-3.5" />
                {isEs ? 'Probar 1 video gratis' : 'Try 1 video free'}
              </button>
            </div>
          )
        )}
        {passBanner && (
          <div
            className={`mt-2 px-3 py-2 rounded-xl border text-xs font-semibold ${
              passBanner.type === 'error'
                ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                : 'bg-[#0D0E12] border-[#E06D53]/40 text-[#F5F5F7]'
            }`}
          >
            {passBanner.message}
          </div>
        )}
      </div>

      {/* Founding Creator Offer Banner (First 100 creators only) */}
      {foundingStatus && onClaimFoundingCreator && (
        <FoundingCreatorBanner
          status={foundingStatus}
          isStartingCheckout={isStartingFoundingCheckout}
          onClaimOffer={onClaimFoundingCreator}
          variant="pricing"
        />
      )}

      {/* 3 Monthly Subscription Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {tiers.map((tier) => {
          const isCurrent =
            userProfile?.planTier === tier.id &&
            (userProfile.planSource === 'paid' ||
              userProfile.planSource === 'founding' ||
              (tier.id !== 'starter' && hasPaidOrPromoPlan(userProfile)));
          const borderClass =
            tier.accent === 'amber'
              ? 'border-[#E06D53]/60 bg-[#171920] ring-1 ring-[#E06D53]/25'
              : 'border-[#262934] bg-[#171920]';

          return (
            <div
              key={tier.id}
              data-testid={`paid-plan-card-${tier.id}`}
              className={`relative rounded-3xl border p-5 flex flex-col justify-between gap-4 shadow-xl ${borderClass}`}
            >
              {tier.badge && (
                <span
                  className={`absolute -top-2.5 left-4 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shadow ${
                    tier.accent === 'purple'
                      ? 'bg-[#262934] text-[#F5F5F7] border border-[#E06D53]/40'
                      : 'bg-gradient-to-r from-[#E06D53] to-[#D97757] text-[#F5F5F7]'
                  }`}
                >
                  {tier.badge}
                </span>
              )}

              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-black text-[#F5F5F7]">{tier.name}</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#0D0E12] text-[#9CA3AF] border border-[#262934]">
                    {tier.credits}
                  </span>
                </div>

                <div>
                  {tier.id === 'creator_daily' && showFoundingCreatorOffer && foundingStatus ? (
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-2xl font-black text-emerald-300 tracking-tight">
                          ${foundingStatus.firstMonthUsd.toFixed(2)}
                        </span>
                        <span className="text-xs font-bold text-[#F28B74]">
                          {isEs
                            ? `/mes Mes 1 (${Math.max(1, Math.round((1 - foundingStatus.firstMonthUsd / Math.max(0.01, foundingStatus.renewalMonthlyUsd)) * 100))}% dto)`
                            : `/mo Mo 1 (${Math.max(1, Math.round((1 - foundingStatus.firstMonthUsd / Math.max(0.01, foundingStatus.renewalMonthlyUsd)) * 100))}% off)`}
                        </span>
                        <span className="text-xs text-[#9CA3AF] line-through">
                          {tier.price}
                        </span>
                      </div>
                      <div className="text-[11px] font-medium text-[#9CA3AF]">
                        {isEs
                          ? `Luego $${foundingStatus.renewalMonthlyUsd.toFixed(2)}/mes · ${tier.channels}`
                          : `Then $${foundingStatus.renewalMonthlyUsd.toFixed(2)}/mo · ${tier.channels}`}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="text-2xl font-black text-[#F5F5F7] tracking-tight">
                        {tier.price}
                      </div>
                      <div className="text-[11px] font-semibold text-[#F28B74] mt-0.5">
                        {tier.channels}
                      </div>
                    </>
                  )}
                </div>

                <div className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-lg border bg-[#0D0E12] text-[#F5F5F7] border-[#262934]">
                  {tier.accent === 'purple' ? (
                    <Video className="w-3 h-3 shrink-0 text-[#E06D53]" />
                  ) : (
                    <ImageIcon className="w-3 h-3 shrink-0 text-[#E06D53]" />
                  )}
                  <span>{tier.engineNote}</span>
                </div>

                <ul className="space-y-2 pt-1">
                  {tier.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2 text-xs text-[#F5F5F7]/85">
                      <Check className="w-3.5 h-3.5 text-[#E06D53] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-[#262934]">
                {tier.id === 'creator_daily' &&
                showFoundingCreatorOffer &&
                foundingStatus &&
                onClaimFoundingCreator &&
                !isCurrent ? (
                  <button
                    type="button"
                    data-testid="creator-daily-founding-cta"
                    disabled={isStartingFoundingCheckout}
                    onClick={() => {
                      trackInitiateCheckout({
                        value: foundingStatus.firstMonthUsd,
                        currency: 'USD',
                        content_name: 'Creator Daily — Founding 50% Off Month 1',
                      });
                      onClaimFoundingCreator();
                    }}
                    className="w-full min-h-[46px] py-2.5 px-4 rounded-2xl font-semibold text-sm flex items-center justify-center gap-1.5 shadow transition-all bg-gradient-to-r from-[#E06D53] to-[#D97757] hover:brightness-105 text-[#F5F5F7] cursor-pointer disabled:opacity-60"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>
                      {isEs
                        ? `Reclamar Oferta • $${foundingStatus.firstMonthUsd.toFixed(2)} Mes 1`
                        : `Claim Offer • $${foundingStatus.firstMonthUsd.toFixed(2)} Mo 1`}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <a
                    href={tier.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      const val =
                        tier.id === 'starter'
                          ? 14.99
                          : tier.id === 'agency_pro'
                          ? 58.99
                          : 28.99;
                      trackInitiateCheckout({
                        value: val,
                        currency: 'USD',
                        content_name: tier.name,
                      });
                    }}
                    className={`w-full min-h-[46px] py-2.5 px-4 rounded-2xl font-semibold text-sm flex items-center justify-center gap-1.5 shadow transition-all ${
                      tier.accent === 'amber'
                        ? 'bg-gradient-to-r from-[#E06D53] to-[#D97757] hover:brightness-105 text-[#F5F5F7]'
                        : 'bg-[#0D0E12] hover:border-[#E06D53]/60 text-[#F5F5F7] border border-[#262934]'
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>
                      {isCurrent
                        ? isEs
                          ? `Administrar ${tier.name}`
                          : `Manage ${tier.name}`
                        : isEs
                          ? `Suscribirse • ${tier.price}`
                          : `Subscribe • ${tier.price}`}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                {onOpenModalWithTier && (
                  <button
                    type="button"
                    onClick={() => onOpenModalWithTier(tier.id)}
                    className="w-full py-1.5 rounded-lg text-xs text-[#9CA3AF] hover:text-[#F5F5F7] transition-colors cursor-pointer"
                  >
                    {isEs ? 'Abrir ventana de pago rápido' : 'Open quick checkout popup'}
                  </button>
                )}
                <p
                  data-testid={`plan-refund-policy-${tier.id}`}
                  className="text-[11px] leading-relaxed text-[#9CA3AF]"
                >
                  {isEs ? NON_REFUNDABLE_POLICY_LINE_ES : NON_REFUNDABLE_POLICY_LINE}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Dedicated One-Time Purchase Banner: Single True AI Video Pass */}
      <div
        data-testid="single-pass-card"
        className="rounded-3xl p-5 bg-[#171920] border border-[#E06D53]/45 shadow-xl space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E06D53]/15 text-[#E06D53] border border-[#E06D53]/35 text-[10px] font-bold uppercase tracking-wider">
                <Sparkles className="w-3 h-3" />
                {isEs ? 'Pago único • Sin suscripción' : 'Pay Once • No Subscription'}
              </span>
              <h4 className="text-base font-bold text-[#F5F5F7]">
                {lang !== 'es'
                  ? 'Build a 40s True AI Video — $9.99'
                  : 'Crear Video IA Real de 40s — $9.99'}
              </h4>
            </div>
            <p className="text-xs text-[#9CA3AF] max-w-xl leading-relaxed">
              {isEs ? (
                <>
                  ¿Solo necesitas un corto animado cinematográfico? Paga <strong className="text-[#F5F5F7]">$9.99 una sola vez</strong> para crear un Video IA Real de 40s (máximo 40 segundos) — animación IA completa en escenas, voz neuronal, subtítulos dinámicos y descarga MP4 1080×1920.
                </>
              ) : (
                <>
                  Just need one cinematic animated short? Pay <strong className="text-[#F5F5F7]">$9.99 once</strong> to{' '}
                  <strong className="text-[#F5F5F7]">build a 40s True AI Video (max 40 seconds)</strong> — full AI motion animation across scenes, neural voiceover, kinetic captions, and 1080×1920 MP4 download.
                </>
              )}
              {availableVideoPasses > 0 && (
                <span className="ml-1.5 font-semibold text-[#E06D53]">
                  {isEs
                    ? `Tienes ${availableVideoPasses} ${availableVideoPasses === 1 ? 'pase disponible' : 'pases disponibles'} (0 créditos descontados al usarlo).`
                    : `You have ${availableVideoPasses} available ${availableVideoPasses === 1 ? 'pass' : 'passes'} (0 credits charged when used).`}
                </span>
              )}
            </p>
          </div>

          <button
            type="button"
            disabled={isBuyingPass}
            onClick={() => {
              trackInitiateCheckout({
                value: 9.99,
                currency: 'USD',
                content_name: 'Build a 40s True AI Video — $9.99',
              });
              onBuySingleAiVideoPass?.();
            }}
            className="min-h-[48px] px-5 py-3 rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] hover:brightness-105 disabled:opacity-60 text-[#F5F5F7] font-semibold text-sm shadow-lg shadow-[#E06D53]/20 flex items-center justify-center gap-2 shrink-0 transition-all cursor-pointer"
          >
            <Video className="w-4 h-4" />
            <span>
              {isBuyingPass
                ? isEs
                  ? 'Abriendo pago...'
                  : 'Opening Checkout...'
                : lang !== 'es'
                  ? 'Build a 40s True AI Video — $9.99'
                  : 'Crear Video IA Real 40s — $9.99'}
            </span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
        <p
          data-testid="single-pass-refund-policy"
          className="border-t border-[#262934] pt-2.5 text-[11px] leading-relaxed text-[#9CA3AF]"
        >
          {isEs ? NON_REFUNDABLE_POLICY_LINE_ES : NON_REFUNDABLE_POLICY_LINE}
        </p>
      </div>

      {/* Transparent 2-Engine Credit Breakdown */}
      <div className="bg-[#171920] border border-[#262934] rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-[#0D0E12] border border-[#262934] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#F5F5F7] flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-[#E06D53]" />
              {isEs
                ? 'Motor 1: Imágenes IA + Movimiento de cámara'
                : 'Engine 1: AI Images + Camera Motion'}
            </span>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#E06D53]/15 text-[#F28B74]">
              {isEs ? '4–12 créditos / video' : '4–12 credits / video'}
            </span>
          </div>
          <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
            {isEs
              ? 'Ideal para publicar a diario. Genera escenas IA 9:16 y compila zooms suaves, paneos, voz y subtítulos en un MP4.'
              : 'Best for daily posting. Generates 9:16 AI scenes and compiles smooth camera zooms, pans, overlays, voiceover, and captions into an MP4.'}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#0D0E12] border border-[#262934] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#F5F5F7] flex items-center gap-1.5">
              <Video className="w-4 h-4 text-[#E06D53]" />
              {isEs ? 'Motor 2: Animación Video IA Real' : 'Engine 2: True AI Video Animation'}
            </span>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#E06D53]/15 text-[#F28B74]">
              {isEs ? '25 cr/escena • o Pase 40s ($9.99)' : '25 cr/scene • or $9.99 40s Pass'}
            </span>
          </div>
          <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
            {isEs
              ? 'Disponible en cualquier plan con créditos o pago único ($9.99, máx. 40s). Convierte escenas en clips reales de video IA en movimiento.'
              : 'Available on every plan via credits or one-time: Build a 40s True AI Video ($9.99, max 40 seconds). Turns prompts or scene images into real moving AI video clips.'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-[#9CA3AF]">
        <span className="flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-[#E06D53]" />
          {isEs ? 'Pago seguro 256-bit con Stripe' : '256-bit Stripe Checkout'}
        </span>
        <span>•</span>
        <span className="flex items-center gap-1">
          <Zap className="w-3.5 h-3.5 text-[#E06D53]" />
          {isEs ? 'Cancela cuando quieras en planes mensuales' : 'Cancel anytime on monthly plans'}
        </span>
        <span>•</span>
        <a
          href="mailto:support@tryloopreel.com"
          className="hover:text-[#F28B74] transition-colors"
        >
          support@tryloopreel.com
        </a>
        <span>•</span>
        <a
          href="https://tryloopreel.com"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-[#F28B74] transition-colors"
        >
          tryloopreel.com
        </a>
      </div>
    </div>
  );
};
