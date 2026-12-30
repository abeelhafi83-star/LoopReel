import React, { useEffect, useState } from 'react';
import {
  Check,
  CreditCard,
  Crown,
  ExternalLink,
  Flame,
  Gift,
  Image as ImageIcon,
  ShieldCheck,
  Sparkles,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { PlanTier } from '../data/autopilotFirestore';
import { DEFAULT_STRIPE_LINKS } from '../data/settingsStorage';
import { trackInitiateCheckout } from '../utils/metaPixel';
import { withStripeClientReferenceId } from '../data/purchaseFunnelClient';
import { NON_REFUNDABLE_POLICY_LINE } from './PreviewShell';
import type { FoundingCreatorStatus } from '../data/foundingCreatorClient';
import { useAppLanguage } from '../data/i18n';

interface SubscriptionModalProps {
  authUid?: string;
  isOpen: boolean;
  onClose: () => void;
  initialPlanId?: PlanTier;
  stripeCheckoutUrl?: string;
  stripeStarterUrl?: string;
  stripeCreatorDailyUrl?: string;
  stripeAgencyProUrl?: string;
  stripeSingleAiVideoUrl?: string;
  planName?: string;
  availableVideoPasses?: number;
  freeTrialUsed?: boolean;
  customNotice?: string | null;
  onTryFreeVideo?: () => void;
  isBuyingPass?: boolean;
  onBuySingleAiVideoPass?: () => void;
  foundingStatus?: FoundingCreatorStatus | null;
  onClaimFoundingCreator?: () => void;
}

const NON_REFUNDABLE_POLICY_LINE_ES =
  'Todas las ventas son finales. Las compras de crédito único, suscripciones, pases y complementos de True AI Video no son reembolsables una vez procesadas.';

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  authUid,
  isOpen,
  onClose,
  initialPlanId = 'creator_daily',
  stripeCheckoutUrl = DEFAULT_STRIPE_LINKS.creator_daily,
  stripeStarterUrl,
  stripeCreatorDailyUrl,
  stripeAgencyProUrl,
  planName = 'LoopReel Pro',
  availableVideoPasses = 0,
  freeTrialUsed = false,
  customNotice = null,
  onTryFreeVideo,
  isBuyingPass = false,
  onBuySingleAiVideoPass,
  foundingStatus = null,
  onClaimFoundingCreator,
}) => {
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  const [selectedPlanId, setSelectedPlanId] = useState<PlanTier>(initialPlanId);

  useEffect(() => {
    if (isOpen && initialPlanId) {
      setSelectedPlanId(initialPlanId);
    }
  }, [isOpen, initialPlanId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const defaultUrl = stripeCheckoutUrl.trim() || DEFAULT_STRIPE_LINKS.creator_daily;
  const displayPlanName =
    !planName?.trim() || /vip\s+storyteller\s+club/i.test(planName)
      ? 'LoopReel Pro'
      : planName.trim();

  const showFoundingOffer = Boolean(
    foundingStatus &&
      !foundingStatus.soldOut &&
      !foundingStatus.userAlreadyClaimed &&
      foundingStatus.remainingSpots > 0 &&
      onClaimFoundingCreator
  );

  const plans: Array<{
    id: PlanTier;
    name: string;
    price: string;
    credits: string;
    engineBadge: string;
    highlightAiVideo: boolean;
    desc: string;
    url: string;
    popular: boolean;
  }> = [
    {
      id: 'starter',
      name: 'Starter Pass',
      price: isEs ? '$14.99/mes' : '$14.99/mo',
      credits: isEs ? '30 créditos/mes' : '30 credits/mo',
      engineBadge: isEs ? 'Imágenes + Video IA' : 'Images + AI Video',
      highlightAiVideo: false,
      desc: isEs
        ? 'Hasta 3 reels/semana · 1 canal · Historias y Foto a Video'
        : 'Up to 3 reels/week · 1 channel · Story Reels & Photo-to-Video',
      url: withStripeClientReferenceId(
        stripeStarterUrl?.trim() || DEFAULT_STRIPE_LINKS.starter,
        authUid
      ),
      popular: false,
    },
    {
      id: 'creator_daily',
      name: 'Creator Daily',
      price: isEs ? '$28.99/mes' : '$28.99/mo',
      credits: isEs ? '150 créditos/mes' : '150 credits/mo',
      engineBadge: isEs ? 'El más equilibrado' : 'Best All-Around',
      highlightAiVideo: false,
      desc: isEs
        ? 'Publicación diaria · 3 canales · Historias de 60s y Bromas con Fotos'
        : 'Daily posting · 3 channels · Mix 60s Stories & Viral Photo Pranks',
      url: withStripeClientReferenceId(
        stripeCreatorDailyUrl?.trim() || defaultUrl,
        authUid
      ),
      popular: true,
    },
    {
      id: 'agency_pro',
      name: 'Agency Pro',
      price: isEs ? '$58.99/mes' : '$58.99/mo',
      credits: isEs ? '600 créditos/mes' : '600 credits/mo',
      engineBadge: isEs ? '600 cr · Hasta 10 canales' : '600 cr · Up to 10 Channels',
      highlightAiVideo: true,
      desc: isEs
        ? 'Hasta 10 canales · 600 cr/mes para Imagen+Movimiento (4–12 cr) y Video IA Real (25 cr/escena)'
        : 'Up to 10 channels · 600 cr/mo for Images+Motion (4–12 cr) & True AI Video (25 cr/scene)',
      url: withStripeClientReferenceId(
        stripeAgencyProUrl?.trim() || DEFAULT_STRIPE_LINKS.agency_pro,
        authUid
      ),
      popular: false,
    },
  ];

  const activePlan = plans.find((p) => p.id === selectedPlanId) || plans[1];

  const perks = isEs
    ? [
        'Exportaciones verticales HD 1080×1920 sin marca de agua',
        'Bromas virales con fotos y bloqueo de personaje (25 cr/clip)',
        'Reels de historia de 60s completos con voz y subtítulos (4–12 cr)',
        'Uso comercial para tus videos exportados (cumpliendo la etiqueta IA de cada red)',
      ]
    : [
        'HD 1080×1920 vertical exports with zero watermark',
        'Viral Photo Pranks & Character Lock (25 cr/clip)',
        'Full 60-second voiced & captioned Story Reels (4–12 cr)',
        'Commercial usage for exported videos (follow platform AI disclosure rules)',
      ];

  return (
    <div
      data-testid="subscription-plan-picker-modal"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-[115] flex items-end justify-center bg-black/80 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="lr-sheet-up relative w-full max-w-2xl max-h-[94dvh] overflow-y-auto bg-[#171920] border border-[#262934] rounded-t-[28px] sm:rounded-3xl p-5 sm:p-7 shadow-2xl space-y-5 my-auto"
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full border border-[#262934] bg-[#0D0E12] text-[#9CA3AF] hover:text-[#F5F5F7] transition-colors cursor-pointer"
          aria-label={isEs ? 'Cerrar' : 'Close modal'}
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center text-center space-y-2 pt-1 pr-8 sm:pr-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide uppercase text-[#F28B74]">
            <Crown className="w-4 h-4 text-[#E06D53] fill-[#E06D53]" />
            <span>
              {displayPlanName} · {isEs ? 'Con tecnología Stripe' : 'Powered by Stripe'}
            </span>
          </div>
          <h3 className="text-2xl font-black text-[#F5F5F7] tracking-tight">
            {customNotice
              ? isEs
                ? 'Desbloquea el acceso completo'
                : 'Unlock Full Creator Access'
              : isEs
                ? 'Elige tu Plan de Créditos'
                : 'Choose Your Creator Credit Plan'}
          </h3>
          <p className="text-xs sm:text-sm text-[#9CA3AF] max-w-lg">
            {isEs ? (
              <>
                Una sola billetera de créditos para <strong className="text-[#F5F5F7]">Reels de Historia de 60s</strong>{' '}
                y <strong className="text-[#F28B74]">Bromas con Fotos y Video IA en 1 toque</strong>.
              </>
            ) : (
              <>
                One credit wallet for <strong className="text-[#F5F5F7]">60s Voiced Story Reels</strong>{' '}
                and <strong className="text-[#F28B74]">1-Tap Photo Pranks &amp; AI Video</strong>.
              </>
            )}
          </p>

          {customNotice ? (
            <div
              data-testid="subscription-modal-saved-notice"
              className="mt-1 px-4 py-2.5 rounded-xl bg-[#0D0E12] border border-[#E06D53]/45 text-[#F5F5F7] text-sm font-semibold leading-snug"
            >
              {customNotice}
            </div>
          ) : freeTrialUsed ? (
            <div className="mt-1 px-3.5 py-2 rounded-xl bg-[#0D0E12] border border-[#E06D53]/35 text-[#F5F5F7] text-xs font-semibold">
              {isEs
                ? 'Tu prueba gratis de 60s ya se usó — elige un plan mensual o Crea un Video IA Real de 40s ($9.99) abajo.'
                : 'Your free 60s Story Reel trial has been used — choose a monthly plan or Build a 40s True AI Video ($9.99) below.'}
            </div>
          ) : (
            onTryFreeVideo && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTryFreeVideo();
                }}
                className="mt-1 min-h-[40px] px-4 py-2 rounded-xl bg-[#0D0E12] hover:border-[#E06D53] border border-[#E06D53]/45 text-[#F5F5F7] font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Gift className="w-3.5 h-3.5 text-[#E06D53]" />
                <span>
                  {isEs
                    ? 'Probar 1 video gratis (Reel de 60s · imágenes + voz + subtítulos)'
                    : 'Try 1 video free (60s Story Reel · images + voice + captions)'}
                </span>
              </button>
            )
          )}
        </div>

        {/* Live Founding Creator Offer Banner (Real remaining spots from /api/founding-creator/status) */}
        {showFoundingOffer && foundingStatus && (
          <div
            data-testid="subscription-founding-banner"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#E06D53]/60 bg-gradient-to-r from-[#261614] via-[#1C1417] to-[#171920] p-4"
          >
            <div className="space-y-0.5 text-left">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#F28B74]">
                <Flame className="h-4 w-4 text-[#E06D53]" />
                <span>
                  {isEs
                    ? `${Math.max(1, Math.round((1 - foundingStatus.firstMonthUsd / Math.max(0.01, foundingStatus.renewalMonthlyUsd)) * 100))}% DTO Mes 1 · Quedan ${foundingStatus.remainingSpots} de ${foundingStatus.maxSpots} lugares`
                    : `${Math.max(1, Math.round((1 - foundingStatus.firstMonthUsd / Math.max(0.01, foundingStatus.renewalMonthlyUsd)) * 100))}% OFF Month 1 · ${foundingStatus.remainingSpots} of ${foundingStatus.maxSpots} spots left`}
                </span>
              </div>
              <p className="text-sm font-bold text-[#F5F5F7] flex flex-wrap items-baseline gap-1.5">
                <span>Creator Daily:</span>
                <span className="text-xs text-[#9CA3AF] line-through">
                  ${foundingStatus.renewalMonthlyUsd.toFixed(2)}
                </span>
                <span className="text-emerald-300">
                  {isEs
                    ? `$${foundingStatus.firstMonthUsd.toFixed(2)} primer mes`
                    : `$${foundingStatus.firstMonthUsd.toFixed(2)} first month`}
                </span>
              </p>
              <p className="text-[11px] text-[#9CA3AF]">
                {isEs
                  ? `Primeros ${foundingStatus.maxSpots} suscriptores · ${foundingStatus.monthlyCredits} créditos/mes · Se renueva a $${foundingStatus.renewalMonthlyUsd.toFixed(2)}/mes · Cancela cuando quieras`
                  : `First ${foundingStatus.maxSpots} subscribers · ${foundingStatus.monthlyCredits} credits/mo · Renews at $${foundingStatus.renewalMonthlyUsd.toFixed(2)}/mo · Cancel anytime`}
              </p>
            </div>
            <button
              type="button"
              data-testid="subscription-claim-founding-btn"
              onClick={() => {
                trackInitiateCheckout({
                  value: foundingStatus.firstMonthUsd,
                  currency: 'USD',
                  content_name: 'Founding Creator 50% Off First Month',
                });
                onClose();
                onClaimFoundingCreator?.();
              }}
              className="min-h-[44px] shrink-0 rounded-xl bg-gradient-to-r from-[#E86B4E] to-[#D97757] px-4 text-xs font-bold text-[#F5F5F7] shadow-lg shadow-[#E06D53]/25 transition hover:brightness-105 cursor-pointer whitespace-nowrap"
            >
              {isEs
                ? `Reclamar $${foundingStatus.firstMonthUsd.toFixed(2)}`
                : `Claim $${foundingStatus.firstMonthUsd.toFixed(2)}`}
            </button>
          </div>
        )}

        {/* Concise 4-Point Value Checklist */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-2xl border border-[#262934] bg-[#0D0E12] p-3.5">
          {perks.map((perk, i) => (
            <div key={i} className="flex items-start gap-2 text-left">
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#E06D53]/20 text-[#F28B74]">
                <Check className="h-2.5 w-2.5 stroke-[3]" />
              </span>
              <span className="text-xs font-medium text-[#F5F5F7]/90 leading-snug">
                {perk}
              </span>
            </div>
          ))}
        </div>

        {/* Selectable Plan Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {plans.map((p) => {
            const isSelected = p.id === selectedPlanId;
            return (
              <div
                key={p.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedPlanId(p.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedPlanId(p.id);
                  }
                }}
                className={`relative p-4 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between ${
                  isSelected
                    ? 'bg-[#E06D53]/12 border-[#E06D53] shadow-lg shadow-[#E06D53]/15 ring-1 ring-[#E06D53]'
                    : 'bg-[#0D0E12] border-[#262934] hover:border-[#E06D53]/50'
                }`}
              >
                {p.popular && (
                  <span className="absolute -top-2.5 left-4 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#E06D53] to-[#D97757] text-[#F5F5F7] text-[10px] font-bold uppercase tracking-wider shadow whitespace-nowrap">
                    {isEs ? 'Más Popular' : 'Most Popular'}
                  </span>
                )}
                {p.highlightAiVideo && (
                  <span className="absolute -top-2.5 left-4 px-2.5 py-0.5 rounded-full bg-[#262934] border border-[#E06D53]/40 text-[#F5F5F7] text-[10px] font-bold uppercase tracking-wider shadow whitespace-nowrap">
                    {isEs ? 'Máximo Video IA' : 'Max AI Video'}
                  </span>
                )}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between gap-1">
                    <div className="text-xs font-bold text-[#F5F5F7]">{p.name}</div>
                    <span className="text-[11px] font-mono font-semibold text-[#F28B74]">
                      {p.credits}
                    </span>
                  </div>
                  <div className="text-xl font-black text-[#F5F5F7] tabular-nums">
                    {p.id === 'creator_daily' && showFoundingOffer && foundingStatus ? (
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <span className="text-emerald-300">
                          ${foundingStatus.firstMonthUsd.toFixed(2)}
                        </span>
                        <span className="text-[11px] font-bold text-[#F28B74]">
                          {isEs ? '/mes Mes 1' : '/mo Mo 1'}
                        </span>
                        <span className="text-xs font-semibold text-[#9CA3AF] line-through">
                          {p.price}
                        </span>
                      </div>
                    ) : (
                      p.price
                    )}
                  </div>
                  <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9CA3AF]">
                    {p.highlightAiVideo ? (
                      <Video className="w-3.5 h-3.5 shrink-0 text-[#E06D53]" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5 shrink-0 text-[#E06D53]" />
                    )}
                    <span>{p.engineBadge}</span>
                  </div>
                  <p className="text-[11px] text-[#9CA3AF] leading-snug pt-0.5">
                    {p.desc}
                  </p>
                </div>
                <div className="pt-3 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#F28B74]">
                    {isSelected
                      ? isEs
                        ? 'Seleccionado'
                        : 'Selected'
                      : isEs
                        ? 'Seleccionar'
                        : 'Select'}
                  </span>
                  <div
                    className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                      isSelected
                        ? 'bg-[#E06D53] border-[#E06D53] text-[#F5F5F7]'
                        : 'border-[#262934]'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Primary Stripe Checkout CTA */}
        <div className="space-y-3">
          {activePlan.id === 'creator_daily' && showFoundingOffer && foundingStatus ? (
            <button
              type="button"
              data-testid="subscription-continue-founding-btn"
              onClick={() => {
                trackInitiateCheckout({
                  value: foundingStatus.firstMonthUsd,
                  currency: 'USD',
                  content_name: 'Creator Daily — Founding 50% Off First Month',
                });
                onClose();
                onClaimFoundingCreator?.();
              }}
              className="w-full min-h-[54px] py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#E86B4E] via-[#E06D53] to-[#D97757] hover:brightness-105 text-[#F5F5F7] font-bold text-sm sm:text-base shadow-xl shadow-[#E06D53]/25 ring-1 ring-inset ring-white/20 flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              <CreditCard className="w-4 h-4 shrink-0" />
              <span>
                {isEs
                  ? `Continuar con Creator Daily ($${foundingStatus.firstMonthUsd.toFixed(2)} Mes 1)`
                  : `Continue with Creator Daily ($${foundingStatus.firstMonthUsd.toFixed(2)} Mo 1)`}
              </span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </button>
          ) : (
            <a
              href={activePlan.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                const val =
                  activePlan.id === 'starter'
                    ? 14.99
                    : activePlan.id === 'agency_pro'
                      ? 58.99
                      : 28.99;
                trackInitiateCheckout({
                  value: val,
                  currency: 'USD',
                  content_name: activePlan.name,
                });
              }}
              className="w-full min-h-[54px] py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#E86B4E] via-[#E06D53] to-[#D97757] hover:brightness-105 text-[#F5F5F7] font-bold text-sm sm:text-base shadow-xl shadow-[#E06D53]/25 ring-1 ring-inset ring-white/20 flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              <CreditCard className="w-4 h-4 shrink-0" />
              <span>
                {isEs
                  ? `Continuar con ${activePlan.name} (${activePlan.price})`
                  : `Continue with ${activePlan.name} (${activePlan.price})`}
              </span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </a>
          )}

          <p
            data-testid="subscription-modal-refund-policy"
            className="text-center text-[11px] leading-relaxed text-[#9CA3AF]"
          >
            {isEs ? NON_REFUNDABLE_POLICY_LINE_ES : NON_REFUNDABLE_POLICY_LINE}
          </p>

          {/* One-Time Option: Single True AI Video Pass */}
          <div className="p-3.5 rounded-2xl bg-[#0D0E12] border border-[#262934] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 text-left">
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#E06D53]" />
                <span className="text-xs font-bold text-[#F5F5F7]">
                  {lang !== 'es'
                    ? 'Build a 40s True AI Video · One-Time'
                    : 'Crear Video IA Real de 40s · Pago único'}
                </span>
              </div>
              <p className="text-[11px] text-[#9CA3AF]">
                {lang !== 'es'
                  ? 'No subscription — Build a 40s True AI Video (max 40s animated + voiceover + captions).'
                  : 'Sin suscripción — crea un Video IA Real de 40s (máx. 40s animado + voz + subtítulos).'}
                {availableVideoPasses > 0 && (
                  <span className="ml-1 font-semibold text-[#F28B74]">
                    ({availableVideoPasses} {isEs ? 'disponibles' : 'available'})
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
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#171920] hover:border-[#E06D53] border border-[#E06D53]/45 disabled:opacity-60 text-[#F5F5F7] font-semibold text-xs flex items-center justify-center gap-1.5 shrink-0 transition-all cursor-pointer whitespace-nowrap"
            >
              <Video className="w-3.5 h-3.5 text-[#E06D53]" />
              <span>
                {isBuyingPass
                  ? isEs
                    ? 'Abriendo...'
                    : 'Opening...'
                  : lang !== 'es'
                    ? 'Build 40s True AI Video ($9.99)'
                    : 'Video IA Real 40s ($9.99)'}
              </span>
              <ExternalLink className="w-3.5 h-3.5 text-[#9CA3AF]" />
            </button>
          </div>
        </div>

        {/* Footer Trust Row */}
        <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-[#9CA3AF] pt-1">
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#E06D53]" />
            {isEs ? 'Stripe Seguro 256-bit' : 'Stripe 256-bit Secure'}
          </span>
          <span>·</span>
          <span className="flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-[#E06D53]" />
            {isEs ? 'Activación instantánea de créditos' : 'Instant Credit Activation'}
          </span>
          <span>·</span>
          <a
            href="mailto:support@tryloopreel.com"
            className="hover:text-[#F28B74] transition-colors"
          >
            support@tryloopreel.com
          </a>
        </div>
      </div>
    </div>
  );
};
