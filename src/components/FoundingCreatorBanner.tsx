import React from 'react';
import { Check, Crown, ExternalLink, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import type { FoundingCreatorStatus } from '../data/foundingCreatorClient';
import { trackInitiateCheckout } from '../utils/metaPixel';
import { useAppLanguage } from '../data/i18n';

interface FoundingCreatorBannerProps {
  status: FoundingCreatorStatus;
  isStartingCheckout?: boolean;
  onClaimOffer: () => void;
  variant?: 'homepage' | 'pricing';
}

export const FoundingCreatorBanner: React.FC<FoundingCreatorBannerProps> = ({
  status,
  isStartingCheckout = false,
  onClaimOffer,
  variant = 'pricing',
}) => {
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  const {
    maxSpots,
    claimedSpots,
    remainingSpots,
    soldOut,
    userAlreadyClaimed,
    firstMonthUsd,
    renewalMonthlyUsd,
    monthlyCredits,
  } = status;
  const pctClaimed = Math.min(100, Math.max(0, Math.round((claimedSpots / Math.max(1, maxSpots)) * 100)));
  const savingsUsd = Math.max(0, renewalMonthlyUsd - firstMonthUsd);
  const discountPct = Math.max(
    1,
    Math.min(99, Math.round((1 - firstMonthUsd / Math.max(0.01, renewalMonthlyUsd)) * 100))
  );

  const handleClick = () => {
    if (soldOut || userAlreadyClaimed || isStartingCheckout) return;
    trackInitiateCheckout({
      value: firstMonthUsd,
      currency: 'USD',
      content_name: 'Founding Creator 50% Off First Month (Creator Daily)',
    });
    onClaimOffer();
  };

  const containerClass =
    variant === 'homepage'
      ? 'max-w-[1100px] mx-auto px-4 sm:px-6 pt-4'
      : 'w-full';

  return (
    <div className={containerClass}>
      <div
        className={`relative overflow-hidden rounded-2xl border p-4 sm:p-5 shadow-xl ${
          soldOut
            ? 'bg-slate-900/90 border-slate-700'
            : 'bg-gradient-to-r from-amber-950/60 via-slate-900 to-emerald-950/50 border-amber-500/60 ring-1 ring-amber-400/25'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                  soldOut
                    ? 'bg-slate-800 text-slate-300 border-slate-600'
                    : 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                }`}
              >
                <Crown className="w-3 h-3" />
                {soldOut
                  ? isEs
                    ? 'Oferta terminada · 100/100 reclamados'
                    : 'Offer Ended · 100/100 Claimed'
                  : isEs
                    ? `${discountPct}% DTO Mes 1 · Primeros 100 suscriptores`
                    : `${discountPct}% OFF Month 1 · First 100 Subscribers`}
              </span>
              <span className="text-[11px] font-mono font-bold text-emerald-300 tabular-nums">
                {soldOut
                  ? isEs
                    ? `0 de ${maxSpots} lugares disponibles`
                    : `0 of ${maxSpots} spots left`
                  : isEs
                    ? `Quedan ${remainingSpots} de ${maxSpots} lugares`
                    : `${remainingSpots} of ${maxSpots} spots left`}
              </span>
            </div>

            <h3 className="text-base sm:text-lg font-black text-white leading-snug flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span>
                {isEs
                  ? `Creador Fundador — ${discountPct}% dto en el primer mes:`
                  : `Founding Creator — ${discountPct}% Off First Month:`}
              </span>
              <span className="text-slate-400 line-through font-bold text-sm">
                ${renewalMonthlyUsd.toFixed(2)}
              </span>
              <span className="text-emerald-300">${firstMonthUsd.toFixed(2)}</span>
              {savingsUsd > 0 && (
                <span className="text-xs font-bold text-amber-300">
                  {isEs ? `(Ahorras $${savingsUsd.toFixed(2)})` : `(Save $${savingsUsd.toFixed(2)})`}
                </span>
              )}
            </h3>

            <p className="text-xs text-slate-200 leading-relaxed max-w-2xl">
              {soldOut ? (
                <span>
                  {isEs
                    ? `Los ${maxSpots} lugares de Creador Fundador ya fueron reclamados. Aún puedes suscribirte a Creator Daily al precio normal de `
                    : `All ${maxSpots} Founding Creator spots have been claimed by paid subscribers. You can still subscribe to Creator Daily at the regular rate of `}
                  <strong className="text-white">
                    ${renewalMonthlyUsd.toFixed(2)}/{isEs ? 'mes' : 'month'}
                  </strong>{' '}
                  ({monthlyCredits} {isEs ? 'créditos/mes' : 'credits/mo'}) {isEs ? 'abajo.' : 'below.'}
                </span>
              ) : isEs ? (
                <span>
                  Incluye todos los beneficios de <strong className="text-amber-200">Creator Daily</strong>:{' '}
                  <strong className="text-white">{monthlyCredits} créditos/mes</strong>, 3 canales en Piloto Automático, Imágenes IA + Movimiento y Video IA Real con créditos (25 cr/escena), voz y subtítulos.{' '}
                  <strong className="text-emerald-300">
                    Pagas ${firstMonthUsd.toFixed(2)} hoy, luego se renueva a ${renewalMonthlyUsd.toFixed(2)}/mes. Cancela cuando quieras.
                  </strong>
                </span>
              ) : (
                <span>
                  Includes full <strong className="text-amber-200">Creator Daily</strong> benefits:{' '}
                  <strong className="text-white">{monthlyCredits} credits/month</strong>, 3 Autopilot channels, AI Images + Motion &amp; credit-based True AI Video (25 cr/scene), voiceover &amp; captions.{' '}
                  <strong className="text-emerald-300">
                    ${firstMonthUsd.toFixed(2)} due today, then ${renewalMonthlyUsd.toFixed(2)}/mo auto-renews. Cancel anytime.
                  </strong>
                </span>
              )}
            </p>

            {/* Honest real-count progress bar */}
            <div className="max-w-md space-y-1 pt-0.5">
              <div className="h-2 rounded-full bg-slate-950/90 border border-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    soldOut
                      ? 'bg-slate-500'
                      : 'bg-gradient-to-r from-amber-400 to-emerald-400'
                  }`}
                  style={{ width: `${pctClaimed}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-400">
                <span className="font-mono tabular-nums">
                  {claimedSpots} / {maxSpots} {isEs ? 'lugares reclamados' : 'paid spots claimed'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-emerald-400" />
                  {isEs ? 'Pago seguro Stripe' : 'Stripe Secure'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Zap className="w-3 h-3 text-amber-400" />
                  {isEs ? 'Cancela cuando quieras' : 'Cancel anytime'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-stretch sm:items-end gap-1.5 shrink-0">
            {userAlreadyClaimed ? (
              <div className="px-4 py-3 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-black text-xs flex items-center justify-center gap-1.5">
                <Check className="w-4 h-4" />
                <span>{isEs ? 'Creador Fundador Activo' : 'Founding Creator Active'}</span>
              </div>
            ) : soldOut ? (
              <div className="px-5 py-3 rounded-xl bg-slate-800 border border-slate-600 text-slate-300 font-black text-xs text-center">
                {isEs ? `Agotado (${maxSpots}/${maxSpots})` : `Sold Out (${maxSpots}/${maxSpots} Claimed)`}
              </div>
            ) : (
              <button
                type="button"
                disabled={isStartingCheckout}
                onClick={handleClick}
                className="min-h-[48px] px-5 sm:px-6 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-amber-300 to-emerald-300 hover:from-amber-300 hover:to-emerald-200 disabled:opacity-60 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/25 flex items-center justify-center gap-2 cursor-pointer transition-all whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {isStartingCheckout
                    ? isEs
                      ? 'Abriendo pago seguro de Stripe...'
                      : 'Opening Stripe Checkout...'
                    : isEs
                      ? `Reclamar ${discountPct}% dto — $${firstMonthUsd.toFixed(2)}`
                      : `Claim ${discountPct}% Off — $${firstMonthUsd.toFixed(2)}`}
                </span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
            {!soldOut && !userAlreadyClaimed && (
              <span className="text-[10px] text-slate-400 text-center sm:text-right">
                {isEs
                  ? `$${firstMonthUsd.toFixed(2)} primer mes · luego $${renewalMonthlyUsd.toFixed(2)}/mes`
                  : `$${firstMonthUsd.toFixed(2)} first month · renews at $${renewalMonthlyUsd.toFixed(2)}/mo`}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
