import React, { useMemo } from 'react';
import { DollarSign } from 'lucide-react';
import type { OwnerRevenuePeriodTotals, OwnerRevenueSummary } from '../data/purchaseFunnelClient';

interface OwnerRevenueSectionProps {
  summary: OwnerRevenueSummary | null;
  loading: boolean;
  errorMsg: string | null;
}

function formatUsd(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

function formatEtDateTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Unknown date';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(ms));
}

const PERIOD_ROWS: Array<{
  key: keyof OwnerRevenueSummary['periods'];
  label: string;
}> = [
  { key: 'today', label: 'Today' },
  { key: 'last7Days', label: 'Last 7 days' },
  { key: 'last30Days', label: 'Last 30 days' },
  { key: 'allTime', label: 'All-time' },
];

function PeriodCard({ label, totals }: { label: string; totals: OwnerRevenuePeriodTotals }) {
  return (
    <div className="rounded-xl bg-slate-950 px-3 py-2.5 space-y-1">
      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</div>
      <div className="text-lg font-black text-white tabular-nums">{formatUsd(totals.netCents)}</div>
      <div className="text-[11px] text-slate-400 tabular-nums">
        Gross {formatUsd(totals.grossCents)} · Refunds −{formatUsd(totals.refundCents)}
      </div>
      <div className="text-[11px] text-slate-400 tabular-nums">
        {totals.paidPurchases} paid · Founding {totals.foundingClaims}/{totals.foundingMaxSpots}
      </div>
    </div>
  );
}

/**
 * Dedicated Owner Revenue section. Source of truth is the server Stripe
 * Purchase ledger only — owner/QA/promo/free activity never counts, and an
 * empty ledger shows an honest $0.00.
 */
export const OwnerRevenueSection: React.FC<OwnerRevenueSectionProps> = ({
  summary,
  loading,
  errorMsg,
}) => {
  const maxDailyNetCents = useMemo(
    () =>
      Math.max(
        1,
        ...(summary?.dailyLast30Days || []).map((day) => Math.abs(day.netCents))
      ),
    [summary]
  );
  const isEmpty = Boolean(summary && summary.periods.allTime.paidPurchases === 0);

  return (
    <div
      data-testid="owner-revenue-section"
      className="bg-slate-900/90 border border-amber-500/25 rounded-2xl p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
          <DollarSign className="w-3.5 h-3.5" /> Revenue
        </h3>
        <span className="text-[11px] text-slate-400">
          Server-verified Stripe payments only · America/New_York
        </span>
      </div>

      {errorMsg ? (
        <p className="text-xs text-red-300">Revenue ledger unavailable: {errorMsg}</p>
      ) : !summary ? (
        <p className="text-xs text-slate-500">{loading ? 'Loading revenue…' : 'Revenue not loaded yet.'}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {PERIOD_ROWS.map((row) => (
              <PeriodCard key={row.key} label={row.label} totals={summary.periods[row.key]} />
            ))}
          </div>

          {isEmpty && (
            <p className="text-xs text-slate-400" data-testid="owner-revenue-empty">
              No paid purchases yet — revenue is honestly $0.00. Promo credits, owner activity,
              QA/test, and free trials never count here.
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                By product (all-time net)
              </div>
              <div className="space-y-1.5">
                {summary.byProduct.map((product) => (
                  <div
                    key={product.key}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-slate-300 truncate">
                      {product.label}
                      <span className="text-slate-500"> · {product.paidPurchases} paid</span>
                    </span>
                    <span className="font-mono font-bold text-white tabular-nums shrink-0">
                      {formatUsd(product.netCents)}
                      {product.refundCents > 0 && (
                        <span className="text-slate-500 font-normal">
                          {' '}
                          (gross {formatUsd(product.grossCents)})
                        </span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Daily net revenue — last 30 days (ET)
              </div>
              <div
                className="flex items-end gap-[2px] h-20"
                role="img"
                aria-label={`Daily net revenue last 30 days, total ${formatUsd(summary.periods.last30Days.netCents)}`}
              >
                {summary.dailyLast30Days.map((day) => {
                  const heightPct =
                    day.netCents === 0
                      ? 2
                      : Math.max(6, Math.round((Math.abs(day.netCents) / maxDailyNetCents) * 100));
                  return (
                    <div
                      key={day.dateEt}
                      title={`${day.dateEt} ET · Gross ${formatUsd(day.grossCents)} · Refunds −${formatUsd(day.refundCents)} · Net ${formatUsd(day.netCents)}`}
                      className={`flex-1 rounded-sm ${
                        day.netCents > 0
                          ? 'bg-emerald-400'
                          : day.netCents < 0
                            ? 'bg-red-400'
                            : 'bg-slate-800'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  );
                })}
              </div>
              <div className="flex justify-between text-[10px] text-slate-500 tabular-nums">
                <span>{summary.dailyLast30Days[0]?.dateEt}</span>
                <span>{summary.dailyLast30Days[summary.dailyLast30Days.length - 1]?.dateEt}</span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
              Latest paid purchases
            </div>
            {summary.latestPurchases.length === 0 ? (
              <p className="text-xs text-slate-500">No paid purchases recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase font-mono text-slate-400">
                      <th className="py-1.5 pr-3">Date (ET)</th>
                      <th className="py-1.5 pr-3">Product</th>
                      <th className="py-1.5 pr-3 text-right">Amount</th>
                      <th className="py-1.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {summary.latestPurchases.map((purchase) => (
                      <tr key={purchase.purchaseId} className="hover:bg-slate-800/30">
                        <td className="py-1.5 pr-3 text-slate-300 tabular-nums">
                          {formatEtDateTime(purchase.createdAtIso)}
                        </td>
                        <td className="py-1.5 pr-3 text-slate-200">{purchase.productLabel}</td>
                        <td className="py-1.5 pr-3 text-right font-mono text-white tabular-nums">
                          {formatUsd(purchase.amountCents)}
                          {purchase.refundedCents > 0 && (
                            <span className="text-slate-500">
                              {' '}
                              (−{formatUsd(purchase.refundedCents)})
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 text-right">
                          <span
                            className={`px-2 py-0.5 rounded-md border font-bold text-[11px] ${
                              purchase.status === 'paid'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : purchase.status === 'refunded'
                                  ? 'bg-red-500/15 text-red-300 border-red-500/30'
                                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            }`}
                          >
                            {purchase.status === 'paid'
                              ? 'Paid'
                              : purchase.status === 'refunded'
                                ? 'Refunded'
                                : 'Partially refunded'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <p className="text-[11px] text-slate-500">
            Refunds count on the refund date and subtract from net. Founding claims count each
            first-time Founding Creator buyer once (cap 100); renewals are revenue, not new claims.
          </p>
        </>
      )}
    </div>
  );
};
