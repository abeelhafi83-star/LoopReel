import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { Check, Copy, Gift, Link2, MessageSquareText, Share2 } from 'lucide-react';
import { fetchReferralStatus, type ReferralStatus } from '../data/growthClient';
import { copyTextToClipboard } from '../utils/clipboard';
import { buildViralCaptionPack, type ViralCaptionInput } from '../utils/viralCaption';

async function copyWithFeedback(
  text: string,
  setCopiedKey: (key: string | null) => void,
  key: string,
  showToast?: (msg: string) => void
): Promise<void> {
  const ok = await copyTextToClipboard(text);
  if (ok) {
    setCopiedKey(key);
    showToast?.('Copied — ready to paste.');
    window.setTimeout(() => setCopiedKey(null), 2200);
  } else {
    showToast?.('Copy blocked by this browser — long-press the text box to copy manually.');
  }
}

export function ReferralEarnCard({
  user,
  compact = false,
  showToast,
  onBonusCredits,
}: {
  user: User;
  compact?: boolean;
  showToast?: (msg: string) => void;
  onBonusCredits?: (bonusCredits: number) => void;
}) {
  const [status, setStatus] = useState<ReferralStatus | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchReferralStatus(user).then((next) => {
      if (cancelled) return;
      if (next) {
        setStatus(next);
        onBonusCredits?.(next.bonusCredits);
      } else {
        setLoadError(true);
      }
    });
    return () => {
      cancelled = true;
    };
    // onBonusCredits is a stable setter wrapper from App.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.uid]);

  const shareText = useMemo(
    () =>
      status
        ? `Make a full story video with voiceover on your phone in 60 seconds — try LoopReel free: ${status.referralLink}`
        : '',
    [status]
  );

  const handleShare = async () => {
    if (!status) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'LoopReel Studio', text: shareText, url: status.referralLink });
        return;
      }
    } catch {
      // User cancelled the share sheet; fall through to copy.
    }
    await copyWithFeedback(status.referralLink, setCopiedKey, 'link', showToast);
  };

  return (
    <section
      data-testid="referral-earn-card"
      className={`rounded-3xl border border-emerald-500/25 bg-emerald-500/[0.06] ${compact ? 'p-4' : 'p-5'} text-left`}
    >
      <div className="flex items-start gap-3">
        <div className="rounded-2xl bg-emerald-500/15 p-2.5 text-emerald-300">
          <Gift className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-black text-white">Share &amp; Earn +50 Free Credits</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            Send your link. When a friend signs up and generates their 1 free trial video, you get{' '}
            <span className="font-bold text-emerald-300">+50 credits</span> automatically
            {status ? ` (up to ${status.cap} friends)` : ''}.
          </p>
        </div>
      </div>

      {loadError && !status ? (
        <p className="mt-3 text-xs text-amber-300">
          Referral link could not load right now — refresh and it will appear here.
        </p>
      ) : (
        <>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              readOnly
              value={status?.referralLink || 'Loading your link…'}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Your referral link"
              className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-xs text-slate-200 outline-none"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!status}
                onClick={() =>
                  status && void copyWithFeedback(status.referralLink, setCopiedKey, 'link', showToast)
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2.5 text-xs font-black text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {copiedKey === 'link' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey === 'link' ? 'Copied' : 'Copy Link'}
              </button>
              <button
                type="button"
                disabled={!status}
                onClick={() => void handleShare()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 px-3.5 py-2.5 text-xs font-black text-emerald-200 transition hover:bg-emerald-500/10 disabled:opacity-50"
              >
                <Share2 className="h-3.5 w-3.5" /> Share
              </button>
            </div>
          </div>
          {status && (
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-black/25 px-2 py-2">
                <div className="text-sm font-black text-white">{status.pendingCount}</div>
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Pending</div>
              </div>
              <div className="rounded-xl bg-black/25 px-2 py-2">
                <div className="text-sm font-black text-emerald-300">
                  {status.rewardedCount}/{status.cap}
                </div>
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Earned</div>
              </div>
              <div className="rounded-xl bg-black/25 px-2 py-2">
                <div className="text-sm font-black text-white">+{status.earnedCredits} cr</div>
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  {status.capRemaining} spots left
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function ReadyToPostPack({
  input,
  compact = false,
  showToast,
}: {
  input: ViralCaptionInput;
  compact?: boolean;
  showToast?: (msg: string) => void;
}) {
  const pack = useMemo(() => buildViralCaptionPack(input), [
    input.title,
    input.description,
    input.topic,
    input.style,
    input.lane,
    input.durationSec,
    input.hasVoiceover,
    input.hasCaptions,
    input.silent,
    Array.isArray(input.hashtags) ? input.hashtags.join(' ') : input.hashtags,
  ]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fields: Array<{ key: string; label: string; value: string; rows: number }> = [
    { key: 'title', label: 'Title', value: pack.title, rows: 1 },
    { key: 'caption', label: 'Caption', value: pack.caption, rows: compact ? 2 : 3 },
    { key: 'hashtags', label: 'Hashtags', value: pack.hashtagLine, rows: 1 },
    { key: 'pinned', label: 'Pinned Comment', value: pack.pinnedComment, rows: 2 },
  ];

  return (
    <section
      data-testid="ready-to-post-pack"
      className={`rounded-3xl border border-white/10 bg-white/[0.03] ${compact ? 'p-3.5' : 'p-5'} text-left`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-2 text-sm font-black text-white">
          <MessageSquareText className="h-4 w-4 text-violet-300" />
          Ready-to-Post Pack
        </h3>
        <button
          type="button"
          onClick={() => void copyWithFeedback(pack.combined, setCopiedKey, 'both', showToast)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-violet-500 px-3.5 py-2 text-xs font-black text-white transition hover:bg-violet-400"
        >
          {copiedKey === 'both' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copiedKey === 'both' ? 'Copied Both' : 'Copy Viral Caption + Pinned Comment'}
        </button>
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
        Post the MP4, paste the caption, then pin the comment so viewers know it was made with LoopReel.
      </p>
      <div className="mt-3 space-y-2.5">
        {fields.map((field) => (
          <div key={field.key}>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                {field.label}
              </label>
              <button
                type="button"
                onClick={() => void copyWithFeedback(field.value, setCopiedKey, field.key, showToast)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[10px] font-bold text-slate-200 transition hover:bg-white/10"
              >
                {copiedKey === field.key ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedKey === field.key ? 'Copied' : `Copy ${field.label}`}
              </button>
            </div>
            <textarea
              readOnly
              rows={field.rows}
              value={field.value}
              onFocus={(e) => e.currentTarget.select()}
              aria-label={field.label}
              className="w-full resize-none rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs leading-relaxed text-slate-200 outline-none"
            />
          </div>
        ))}
        <button
          type="button"
          onClick={() =>
            void copyWithFeedback(pack.captionWithHashtags, setCopiedKey, 'caption-tags', showToast)
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/40 px-3.5 py-2 text-xs font-black text-violet-200 transition hover:bg-violet-500/10"
        >
          <Link2 className="h-3.5 w-3.5" />
          {copiedKey === 'caption-tags' ? 'Copied Caption + Hashtags' : 'Copy Caption + Hashtags'}
        </button>
      </div>
    </section>
  );
}
