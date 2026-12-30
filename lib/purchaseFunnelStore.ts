import crypto from 'crypto';
import path from 'path';
import { DurableJsonStore } from './durableStateStore.ts';

/**
 * Durable, server-authoritative Purchase funnel ledger.
 *
 * Records are created only from signature-verified Stripe webhooks or from a
 * server-side Stripe API lookup during post-checkout verification. Client URL
 * parameters, free/promo grants, and planTier profile values never create a
 * Purchase. The store is mirrored through the existing encrypted R2 durable
 * state mechanism; local JSON is only a cache/fallback.
 */
export type PurchasePlanTier = 'starter' | 'creator_daily' | 'agency_pro';
export type PurchaseSourceEventType =
  | 'checkout.session.completed'
  | 'invoice.paid'
  | 'invoice.payment_succeeded'
  | 'customer.subscription.created'
  | 'customer.subscription.updated'
  | 'server_verified_checkout';

export type RefundSourceEventType =
  | 'charge.refunded'
  | 'charge.refund.updated'
  | 'refund.created'
  | 'refund.updated';

/**
 * A server-verified Stripe refund, recorded only from signature-verified
 * webhooks. It counts against revenue only when it matches a countsAsPaid
 * Purchase (by payment intent / charge), so owner/test/promo refunds and
 * unmatched refunds never move the Revenue numbers.
 */
export interface PurchaseRefundRecord {
  refundId: string;
  eventType: 'Refund';
  sourceEventType: RefundSourceEventType;
  stripeEventId?: string;
  stripeRefundId?: string;
  stripeChargeId?: string;
  stripePaymentIntentId?: string;
  amountCents: number;
  currency: 'usd';
  livemode: boolean;
  isTest: boolean;
  status: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface PurchaseFunnelRecord {
  purchaseId: string;
  eventType: 'Purchase';
  sourceEventType: PurchaseSourceEventType;
  stripeEventId?: string;
  stripeSessionId?: string;
  stripeSubscriptionId?: string;
  stripeInvoiceId?: string;
  stripePaymentIntentId?: string;
  stripeChargeId?: string;
  userId?: string;
  customerEmailHash?: string;
  planTier?: PurchasePlanTier;
  planName: string;
  productType?: string;
  amountCents: number;
  amountUsd: number;
  currency: 'usd';
  livemode: boolean;
  isOwner: boolean;
  isTest: boolean;
  countsAsPaid: boolean;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface PurchaseFunnelStoreData {
  version: 1;
  purchases: Record<string, PurchaseFunnelRecord>;
  refunds: Record<string, PurchaseRefundRecord>;
}

export interface SanitizedPurchaseFunnelRecord {
  purchaseId: string;
  eventType: 'Purchase';
  sourceEventType: PurchaseSourceEventType;
  userId?: string;
  planTier?: PurchasePlanTier;
  planName: string;
  productType?: string;
  amountCents: number;
  amountUsd: number;
  currency: 'USD';
  livemode: boolean;
  isOwner: boolean;
  isTest: boolean;
  countsAsPaid: boolean;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  createdAtIso: string;
}

export interface PurchaseFunnelSummary {
  purchases: number;
  paidAccounts: number;
  paidUserIds: string[];
  revenueUsd: number;
  unknownAccountPurchases: number;
  ownerOrTestPurchases: number;
  records: SanitizedPurchaseFunnelRecord[];
}

export interface VerifiedPurchaseConfirmation {
  eventId: string;
  value: number;
  currency: 'USD';
  planName: string;
  planTier?: PurchasePlanTier;
  productType?: string;
  shouldTrackPixel: boolean;
  isOwner: boolean;
  isTest: boolean;
}

type StripeObjectLike = Record<string, any>;

const DEFAULT_STORE_PATH = path.resolve(process.cwd(), 'data', 'purchase-funnel.json');
const SAFE_UID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const INITIAL_SUBSCRIPTION_DEDUPE_MS = 7 * 24 * 60 * 60 * 1000;

const PLAN_BY_AMOUNT_CENTS: Record<number, { tier: PurchasePlanTier; name: string }> = {
  1499: { tier: 'starter', name: 'Starter Pass' },
  2899: { tier: 'creator_daily', name: 'Creator Daily' },
  5899: { tier: 'agency_pro', name: 'Agency Pro' },
};

function getStorePath(): string {
  const custom = process.env.PURCHASE_FUNNEL_STORE_PATH?.trim();
  return custom ? path.resolve(custom) : DEFAULT_STORE_PATH;
}

function emptyStore(): PurchaseFunnelStoreData {
  return { version: 1, purchases: {}, refunds: {} };
}

function cleanString(value: unknown, maxLength = 200): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function cleanOptional(value: unknown, maxLength = 200): string | undefined {
  const clean = cleanString(value, maxLength);
  return clean || undefined;
}

function idFromStripeValue(value: unknown): string {
  if (typeof value === 'string') return cleanString(value, 200);
  if (value && typeof value === 'object' && typeof (value as any).id === 'string') {
    return cleanString((value as any).id, 200);
  }
  return '';
}

function metadataOf(...objects: Array<StripeObjectLike | null | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const obj of objects) {
    const metadata = obj?.metadata;
    if (!metadata || typeof metadata !== 'object') continue;
    for (const [key, value] of Object.entries(metadata)) {
      if (typeof value === 'string' && value.trim()) out[key] = value.trim().slice(0, 200);
    }
  }
  return out;
}

function hashEmail(email: string): string | undefined {
  const clean = email.trim().toLowerCase();
  if (!clean || !clean.includes('@')) return undefined;
  return crypto.createHash('sha256').update(clean).digest('hex');
}

function derivePurchaseId(identity: string): string {
  const hash = crypto.createHash('sha256').update(identity).digest('hex').slice(0, 24);
  return `purchase_${hash}`;
}

function recordTimeMs(record: PurchaseFunnelRecord): number {
  const ms = Date.parse(record.createdAtIso || record.updatedAtIso || '');
  return Number.isFinite(ms) ? ms : 0;
}

export function normalizePurchaseFunnelStore(raw: unknown): PurchaseFunnelStoreData {
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<PurchaseFunnelStoreData>;
  const purchases: Record<string, PurchaseFunnelRecord> = {};
  if (parsed.purchases && typeof parsed.purchases === 'object') {
    for (const [purchaseId, record] of Object.entries(parsed.purchases)) {
      if (!record || typeof record !== 'object') continue;
      const amountCents = Math.round(Number(record.amountCents) || 0);
      if (amountCents <= 0 || String(record.currency || '').toLowerCase() !== 'usd') continue;
      const id = cleanString(record.purchaseId, 128) || purchaseId;
      purchases[id] = {
        ...record,
        purchaseId: id,
        eventType: 'Purchase',
        amountCents,
        amountUsd: amountCents / 100,
        currency: 'usd',
        livemode: record.livemode !== false,
        isTest: record.isTest === true || record.livemode === false,
        isOwner: record.isOwner === true,
        countsAsPaid:
          record.countsAsPaid !== false && record.isOwner !== true && record.livemode !== false,
      };
    }
  }
  const refunds: Record<string, PurchaseRefundRecord> = {};
  const rawRefunds = (parsed as Partial<PurchaseFunnelStoreData>).refunds;
  if (rawRefunds && typeof rawRefunds === 'object') {
    for (const [refundId, record] of Object.entries(rawRefunds)) {
      if (!record || typeof record !== 'object') continue;
      const amountCents = Math.round(Number(record.amountCents) || 0);
      if (amountCents <= 0 || String(record.currency || '').toLowerCase() !== 'usd') continue;
      if (!record.stripeRefundId && !record.stripeChargeId && !record.stripePaymentIntentId) continue;
      const id = cleanString(record.refundId, 128) || refundId;
      refunds[id] = {
        ...record,
        refundId: id,
        eventType: 'Refund',
        amountCents,
        currency: 'usd',
        livemode: record.livemode !== false,
        isTest: record.isTest === true || record.livemode === false,
        status: cleanString(record.status, 40) || 'succeeded',
      };
    }
  }
  return { version: 1, purchases, refunds };
}

function mergePurchaseRecords(
  a: PurchaseFunnelRecord,
  b: PurchaseFunnelRecord
): PurchaseFunnelRecord {
  const [first, other] = recordTimeMs(a) <= recordTimeMs(b) ? [a, b] : [b, a];
  return {
    ...other,
    ...first,
    stripeEventId: first.stripeEventId || other.stripeEventId,
    stripeSessionId: first.stripeSessionId || other.stripeSessionId,
    stripeSubscriptionId: first.stripeSubscriptionId || other.stripeSubscriptionId,
    stripeInvoiceId: first.stripeInvoiceId || other.stripeInvoiceId,
    stripePaymentIntentId: first.stripePaymentIntentId || other.stripePaymentIntentId,
    stripeChargeId: first.stripeChargeId || other.stripeChargeId,
    userId: first.userId || other.userId,
    customerEmailHash: first.customerEmailHash || other.customerEmailHash,
    planTier: first.planTier || other.planTier,
    planName: first.planName || other.planName,
    productType: first.productType || other.productType,
    utmSource: first.utmSource || other.utmSource,
    utmMedium: first.utmMedium || other.utmMedium,
    utmCampaign: first.utmCampaign || other.utmCampaign,
    updatedAtIso: other.updatedAtIso || first.updatedAtIso,
  };
}

function sameInitialSubscriptionPurchase(
  a: PurchaseFunnelRecord,
  b: PurchaseFunnelRecord
): boolean {
  if (!a.stripeSubscriptionId || a.stripeSubscriptionId !== b.stripeSubscriptionId) return false;
  const aIsActivation = a.sourceEventType.startsWith('customer.subscription.');
  const bIsActivation = b.sourceEventType.startsWith('customer.subscription.');
  if (aIsActivation || bIsActivation) return true;
  return (
    a.amountCents === b.amountCents &&
    Math.abs(recordTimeMs(a) - recordTimeMs(b)) <= INITIAL_SUBSCRIPTION_DEDUPE_MS
  );
}

function areSamePurchase(a: PurchaseFunnelRecord, b: PurchaseFunnelRecord): boolean {
  if (a.purchaseId === b.purchaseId) return true;
  if (a.stripeSessionId && a.stripeSessionId === b.stripeSessionId) return true;
  if (a.stripeInvoiceId && a.stripeInvoiceId === b.stripeInvoiceId) return true;
  if (
    a.stripePaymentIntentId &&
    a.stripePaymentIntentId === b.stripePaymentIntentId
  ) {
    return true;
  }
  return sameInitialSubscriptionPurchase(a, b);
}

/** Union merge: split-brain copies collapse by Stripe identity. */
export function mergePurchaseFunnelStoreData(
  a: PurchaseFunnelStoreData,
  b: PurchaseFunnelStoreData
): PurchaseFunnelStoreData {
  const all = [
    ...Object.values(normalizePurchaseFunnelStore(a).purchases),
    ...Object.values(normalizePurchaseFunnelStore(b).purchases),
  ].sort((x, y) => recordTimeMs(x) - recordTimeMs(y));
  const merged: PurchaseFunnelRecord[] = [];
  for (const record of all) {
    const existingIndex = merged.findIndex((candidate) => areSamePurchase(candidate, record));
    if (existingIndex >= 0) {
      merged[existingIndex] = mergePurchaseRecords(merged[existingIndex], record);
    } else {
      merged.push(record);
    }
  }
  const purchases: Record<string, PurchaseFunnelRecord> = {};
  for (const record of merged) purchases[record.purchaseId] = record;
  const refunds: Record<string, PurchaseRefundRecord> = {};
  for (const record of [
    ...Object.values(normalizePurchaseFunnelStore(a).refunds),
    ...Object.values(normalizePurchaseFunnelStore(b).refunds),
  ]) {
    const existing = refunds[record.refundId];
    refunds[record.refundId] = existing ? mergeRefundRecords(existing, record) : record;
  }
  return { version: 1, purchases, refunds };
}

function mergeRefundRecords(
  a: PurchaseRefundRecord,
  b: PurchaseRefundRecord
): PurchaseRefundRecord {
  const [first, other] =
    Date.parse(a.createdAtIso || '') <= Date.parse(b.createdAtIso || '') ? [a, b] : [b, a];
  return {
    ...other,
    ...first,
    // Cumulative charge.refunded fallbacks share one id; keep the largest
    // cumulative amount so a later partial-refund update never shrinks it.
    amountCents: Math.max(a.amountCents, b.amountCents),
    stripeRefundId: first.stripeRefundId || other.stripeRefundId,
    stripeChargeId: first.stripeChargeId || other.stripeChargeId,
    stripePaymentIntentId: first.stripePaymentIntentId || other.stripePaymentIntentId,
    status:
      a.status === 'succeeded' || b.status === 'succeeded'
        ? 'succeeded'
        : other.status || first.status,
    updatedAtIso: other.updatedAtIso || first.updatedAtIso,
  };
}

const durableStore = new DurableJsonStore<PurchaseFunnelStoreData>({
  stateName: 'purchase-funnel',
  localPath: getStorePath,
  empty: emptyStore,
  normalize: normalizePurchaseFunnelStore,
  merge: mergePurchaseFunnelStoreData,
  isEmpty: (data) =>
    Object.keys(data.purchases).length === 0 && Object.keys(data.refunds || {}).length === 0,
});

export async function initPurchaseFunnelStore(): Promise<void> {
  await durableStore.init();
  const current = durableStore.load();
  if (Object.keys(current.purchases).length > 0 || Object.keys(current.refunds || {}).length > 0) {
    durableStore.save(current);
    await durableStore.flushNow();
  }
}

export async function refreshPurchaseFunnelStore(): Promise<void> {
  await durableStore.refreshIfStale();
}

export async function flushPurchaseFunnelStore(): Promise<void> {
  await durableStore.flushNow();
}

function loadStore(): PurchaseFunnelStoreData {
  return durableStore.load();
}

function saveStore(store: PurchaseFunnelStoreData): void {
  durableStore.save(store);
  void durableStore.flushNow();
}

function inferPlan(input: {
  metadata: Record<string, string>;
  amountCents: number;
}): { planTier?: PurchasePlanTier; planName: string; productType?: string } {
  const productType = cleanOptional(input.metadata.product_type, 80);
  const metadataTier = cleanString(
    input.metadata.plan_tier || input.metadata.planTier || input.metadata.plan,
    80
  ).toLowerCase();
  const metadataPlanName = cleanOptional(
    input.metadata.plan_name || input.metadata.planName || input.metadata.product_name,
    100
  );

  if (productType === 'founding_creator' || metadataTier === 'founding_creator') {
    return {
      planTier: 'creator_daily',
      planName: 'Founding Creator (Creator Daily)',
      productType: 'founding_creator',
    };
  }
  if (productType === 'single_ai_video_pass' || metadataTier === 'single_video') {
    return {
      planName: 'Build a 40s True AI Video ($9.99)',
      productType: 'single_ai_video_pass',
    };
  }
  if (metadataTier === 'starter' || metadataTier === 'starter_pass') {
    return { planTier: 'starter', planName: metadataPlanName || 'Starter Pass', productType };
  }
  if (metadataTier === 'creator_daily' || metadataTier === 'creator') {
    return {
      planTier: 'creator_daily',
      planName: metadataPlanName || 'Creator Daily',
      productType,
    };
  }
  if (metadataTier === 'agency_pro' || metadataTier === 'agency') {
    return { planTier: 'agency_pro', planName: metadataPlanName || 'Agency Pro', productType };
  }
  const byAmount = PLAN_BY_AMOUNT_CENTS[input.amountCents];
  if (byAmount) return { planTier: byAmount.tier, planName: metadataPlanName || byAmount.name, productType };
  if (input.amountCents === 999) {
    return { planName: metadataPlanName || 'LoopReel $9.99 Purchase', productType };
  }
  return { planName: metadataPlanName || 'LoopReel Purchase', productType };
}

function buildRecord(input: {
  sourceEventType: PurchaseSourceEventType;
  stripeEventId?: string;
  sessionId?: string;
  subscriptionId?: string;
  invoiceId?: string;
  paymentIntentId?: string;
  chargeId?: string;
  userId?: string;
  customerEmail?: string;
  metadata: Record<string, string>;
  amountCents: number;
  currency: string;
  livemode: boolean;
  ownerEmail?: string;
  createdAtIso?: string;
}): PurchaseFunnelRecord | null {
  const amountCents = Math.round(Number(input.amountCents) || 0);
  if (amountCents <= 0) return null;
  if (cleanString(input.currency, 12).toLowerCase() !== 'usd') return null;

  const identity =
    (input.sessionId && `session:${input.sessionId}`) ||
    (input.invoiceId && `invoice:${input.invoiceId}`) ||
    (input.paymentIntentId && `payment_intent:${input.paymentIntentId}`) ||
    (input.subscriptionId && `subscription_activation:${input.subscriptionId}`) ||
    '';
  if (!identity) return null;

  const rawUid =
    cleanString(input.userId, 128) ||
    cleanString(input.metadata.firebase_uid, 128) ||
    cleanString(input.metadata.user_id, 128);
  const userId = SAFE_UID_PATTERN.test(rawUid) ? rawUid : undefined;
  const customerEmail = cleanString(input.customerEmail, 200).toLowerCase();
  const ownerEmail = cleanString(input.ownerEmail, 200).toLowerCase();
  const isOwner = Boolean(ownerEmail && customerEmail && customerEmail === ownerEmail);
  const isTest = input.livemode === false;
  const plan = inferPlan({ metadata: input.metadata, amountCents });
  const nowIso = input.createdAtIso || new Date().toISOString();

  return {
    purchaseId: derivePurchaseId(identity),
    eventType: 'Purchase',
    sourceEventType: input.sourceEventType,
    stripeEventId: cleanOptional(input.stripeEventId, 128),
    stripeSessionId: cleanOptional(input.sessionId, 200),
    stripeSubscriptionId: cleanOptional(input.subscriptionId, 200),
    stripeInvoiceId: cleanOptional(input.invoiceId, 200),
    stripePaymentIntentId: cleanOptional(input.paymentIntentId, 200),
    stripeChargeId: cleanOptional(input.chargeId, 200),
    userId,
    customerEmailHash: hashEmail(customerEmail),
    planTier: plan.planTier,
    planName: plan.planName,
    productType: plan.productType,
    amountCents,
    amountUsd: amountCents / 100,
    currency: 'usd',
    livemode: !isTest,
    isOwner,
    isTest,
    countsAsPaid: !isOwner && !isTest,
    utmSource: cleanOptional(input.metadata.utm_source, 60),
    utmMedium: cleanOptional(input.metadata.utm_medium, 60),
    utmCampaign: cleanOptional(input.metadata.utm_campaign, 100),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

function insertRecord(record: PurchaseFunnelRecord): {
  recorded: boolean;
  duplicate: boolean;
  record: PurchaseFunnelRecord;
} {
  const store = loadStore();
  const existing = Object.values(store.purchases).find((candidate) =>
    areSamePurchase(candidate, record)
  );
  if (existing) {
    const merged = mergePurchaseRecords(existing, record);
    if (JSON.stringify(merged) !== JSON.stringify(existing)) {
      delete store.purchases[existing.purchaseId];
      store.purchases[merged.purchaseId] = merged;
      saveStore(store);
    }
    return { recorded: false, duplicate: true, record: merged };
  }
  store.purchases[record.purchaseId] = record;
  saveStore(store);
  return { recorded: true, duplicate: false, record };
}

export function recordPurchaseFromCheckoutSession(
  session: StripeObjectLike,
  options: {
    stripeEventId?: string;
    livemode?: boolean;
    ownerEmail?: string;
    sourceEventType?: PurchaseSourceEventType;
    verifiedUserId?: string;
    verifiedUserEmail?: string;
  } = {}
): { recorded: boolean; duplicate: boolean; reason?: string; record?: PurchaseFunnelRecord } {
  if (!session || typeof session !== 'object') {
    return { recorded: false, duplicate: false, reason: 'Missing checkout session.' };
  }
  if (session.payment_status !== 'paid') {
    return { recorded: false, duplicate: false, reason: 'Checkout session is not paid.' };
  }
  if (session.mode && !['payment', 'subscription'].includes(session.mode)) {
    return { recorded: false, duplicate: false, reason: 'Checkout mode is not a purchase.' };
  }
  const metadata = metadataOf(session);
  const record = buildRecord({
    sourceEventType: options.sourceEventType || 'checkout.session.completed',
    stripeEventId: options.stripeEventId,
    sessionId: idFromStripeValue(session.id),
    subscriptionId: idFromStripeValue(session.subscription),
    invoiceId: idFromStripeValue(session.invoice),
    paymentIntentId: idFromStripeValue(session.payment_intent),
    userId:
      options.verifiedUserId ||
      metadata.firebase_uid ||
      cleanString(session.client_reference_id, 128),
    customerEmail:
      options.verifiedUserEmail ||
      cleanString(session.customer_details?.email, 200) ||
      cleanString(session.customer_email, 200),
    metadata,
    amountCents: Number(session.amount_total),
    currency: cleanString(session.currency, 12),
    livemode:
      typeof options.livemode === 'boolean'
        ? options.livemode
        : typeof session.livemode === 'boolean'
          ? session.livemode
          : true,
    ownerEmail: options.ownerEmail,
    createdAtIso:
      typeof session.created === 'number'
        ? new Date(session.created * 1000).toISOString()
        : undefined,
  });
  if (!record) {
    return {
      recorded: false,
      duplicate: false,
      reason: 'Paid USD amount or Stripe identity missing; no Purchase recorded.',
    };
  }
  return insertRecord(record);
}

export function recordPurchaseFromInvoice(
  invoice: StripeObjectLike,
  options: {
    stripeEventId?: string;
    livemode?: boolean;
    ownerEmail?: string;
    sourceEventType?: 'invoice.paid' | 'invoice.payment_succeeded';
  } = {}
): { recorded: boolean; duplicate: boolean; reason?: string; record?: PurchaseFunnelRecord } {
  if (!invoice || typeof invoice !== 'object') {
    return { recorded: false, duplicate: false, reason: 'Missing invoice.' };
  }
  const amountPaid = Number(invoice.amount_paid);
  if (invoice.status && invoice.status !== 'paid') {
    return { recorded: false, duplicate: false, reason: 'Invoice is not paid.' };
  }
  if (!Number.isFinite(amountPaid) || amountPaid <= 0) {
    return { recorded: false, duplicate: false, reason: 'Invoice has no paid amount.' };
  }
  const lineMetadata = Array.isArray(invoice.lines?.data)
    ? invoice.lines.data.map((line: StripeObjectLike) => line?.metadata).filter(Boolean)
    : [];
  const metadata = metadataOf(
    invoice,
    invoice.subscription_details,
    invoice.parent?.subscription_details,
    ...lineMetadata.map((metadata: Record<string, string>) => ({ metadata }))
  );
  const record = buildRecord({
    sourceEventType: options.sourceEventType || 'invoice.paid',
    stripeEventId: options.stripeEventId,
    invoiceId: idFromStripeValue(invoice.id),
    subscriptionId:
      idFromStripeValue(invoice.subscription) ||
      idFromStripeValue(invoice.parent?.subscription_details?.subscription),
    paymentIntentId: idFromStripeValue(invoice.payment_intent),
    chargeId: idFromStripeValue(invoice.charge),
    userId: metadata.firebase_uid,
    customerEmail: cleanString(invoice.customer_email, 200),
    metadata,
    amountCents: amountPaid,
    currency: cleanString(invoice.currency, 12),
    livemode:
      typeof options.livemode === 'boolean'
        ? options.livemode
        : typeof invoice.livemode === 'boolean'
          ? invoice.livemode
          : true,
    ownerEmail: options.ownerEmail,
    createdAtIso:
      typeof invoice.created === 'number'
        ? new Date(invoice.created * 1000).toISOString()
        : undefined,
  });
  if (!record) {
    return { recorded: false, duplicate: false, reason: 'Invoice did not qualify as a USD Purchase.' };
  }
  return insertRecord(record);
}

export function recordPurchaseFromSubscriptionActivation(
  subscription: StripeObjectLike,
  options: {
    stripeEventId?: string;
    livemode?: boolean;
    ownerEmail?: string;
    sourceEventType?: 'customer.subscription.created' | 'customer.subscription.updated';
  } = {}
): { recorded: boolean; duplicate: boolean; reason?: string; record?: PurchaseFunnelRecord } {
  if (!subscription || typeof subscription !== 'object') {
    return { recorded: false, duplicate: false, reason: 'Missing subscription.' };
  }
  if (subscription.status !== 'active') {
    return {
      recorded: false,
      duplicate: false,
      reason: 'Subscription is not active; free/trial/promo activation is not a Purchase.',
    };
  }
  const firstItem = Array.isArray(subscription.items?.data) ? subscription.items.data[0] : null;
  const unitAmount = Number(firstItem?.price?.unit_amount);
  const quantity = Math.max(1, Number(firstItem?.quantity) || 1);
  const metadata = metadataOf(subscription, firstItem, firstItem?.price);
  const record = buildRecord({
    sourceEventType: options.sourceEventType || 'customer.subscription.created',
    stripeEventId: options.stripeEventId,
    subscriptionId: idFromStripeValue(subscription.id),
    invoiceId: idFromStripeValue(subscription.latest_invoice),
    userId: metadata.firebase_uid,
    customerEmail: cleanString(subscription.customer_email, 200),
    metadata,
    amountCents: Number.isFinite(unitAmount) ? unitAmount * quantity : 0,
    currency: cleanString(firstItem?.price?.currency || subscription.currency, 12),
    livemode:
      typeof options.livemode === 'boolean'
        ? options.livemode
        : typeof subscription.livemode === 'boolean'
          ? subscription.livemode
          : true,
    ownerEmail: options.ownerEmail,
    createdAtIso:
      typeof subscription.created === 'number'
        ? new Date(subscription.created * 1000).toISOString()
        : undefined,
  });
  if (!record) {
    return {
      recorded: false,
      duplicate: false,
      reason: 'Active subscription has no paid USD amount; no Purchase recorded.',
    };
  }
  return insertRecord(record);
}

function insertRefundRecord(record: PurchaseRefundRecord): {
  recorded: boolean;
  duplicate: boolean;
  record: PurchaseRefundRecord;
} {
  const store = loadStore();
  if (!store.refunds) store.refunds = {};
  const existing = store.refunds[record.refundId];
  if (existing) {
    const merged = mergeRefundRecords(existing, record);
    if (JSON.stringify(merged) !== JSON.stringify(existing)) {
      store.refunds[merged.refundId] = merged;
      saveStore(store);
    }
    return { recorded: false, duplicate: true, record: merged };
  }
  store.refunds[record.refundId] = record;
  saveStore(store);
  return { recorded: true, duplicate: false, record };
}

function buildRefundRecord(input: {
  sourceEventType: RefundSourceEventType;
  stripeEventId?: string;
  stripeRefundId?: string;
  stripeChargeId?: string;
  stripePaymentIntentId?: string;
  amountCents: number;
  currency: string;
  livemode: boolean;
  status?: string;
  createdAtIso?: string;
  cumulativeChargeFallback?: boolean;
}): PurchaseRefundRecord | null {
  const amountCents = Math.round(Number(input.amountCents) || 0);
  if (amountCents <= 0) return null;
  if (cleanString(input.currency, 12).toLowerCase() !== 'usd') return null;
  const identity = input.stripeRefundId
    ? `refund:${input.stripeRefundId}`
    : input.cumulativeChargeFallback && input.stripeChargeId
      ? `charge_refunded_cumulative:${input.stripeChargeId}`
      : '';
  if (!identity) return null;
  const nowIso = input.createdAtIso || new Date().toISOString();
  return {
    refundId: derivePurchaseId(identity).replace('purchase_', 'refund_'),
    eventType: 'Refund',
    sourceEventType: input.sourceEventType,
    stripeEventId: cleanOptional(input.stripeEventId, 128),
    stripeRefundId: cleanOptional(input.stripeRefundId, 200),
    stripeChargeId: cleanOptional(input.stripeChargeId, 200),
    stripePaymentIntentId: cleanOptional(input.stripePaymentIntentId, 200),
    amountCents,
    currency: 'usd',
    livemode: input.livemode !== false,
    isTest: input.livemode === false,
    status: cleanString(input.status, 40) || 'succeeded',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

/**
 * Record a refund from a signature-verified Stripe webhook event.
 * Handles refund.created/refund.updated/charge.refund.updated (refund object)
 * and charge.refunded (charge object; individual refunds when listed,
 * otherwise the cumulative amount_refunded as one idempotent record).
 * Only succeeded refunds ever subtract from revenue (see buildRevenueSummary).
 */
export function recordRefundFromStripeWebhookEvent(
  event: StripeObjectLike
): { recorded: boolean; duplicate: boolean; reason?: string; refunds: PurchaseRefundRecord[] } {
  const type = cleanString(event?.type, 100) as RefundSourceEventType;
  const object = event?.data?.object;
  const livemode = typeof event?.livemode === 'boolean' ? event.livemode : true;
  const stripeEventId = cleanOptional(event?.id, 128);
  if (!object || typeof object !== 'object') {
    return { recorded: false, duplicate: false, reason: 'Missing refund object.', refunds: [] };
  }
  const createdAtIso =
    typeof object.created === 'number'
      ? new Date(object.created * 1000).toISOString()
      : undefined;

  if (type === 'refund.created' || type === 'refund.updated' || type === 'charge.refund.updated') {
    const record = buildRefundRecord({
      sourceEventType: type,
      stripeEventId,
      stripeRefundId: idFromStripeValue(object.id),
      stripeChargeId: idFromStripeValue(object.charge),
      stripePaymentIntentId: idFromStripeValue(object.payment_intent),
      amountCents: Number(object.amount),
      currency: cleanString(object.currency, 12),
      livemode,
      status: cleanString(object.status, 40) || 'succeeded',
      createdAtIso,
    });
    if (!record) {
      return { recorded: false, duplicate: false, reason: 'Refund did not qualify as a USD refund.', refunds: [] };
    }
    const outcome = insertRefundRecord(record);
    return { ...outcome, refunds: [outcome.record] };
  }

  if (type === 'charge.refunded') {
    const chargeId = idFromStripeValue(object.id);
    const paymentIntentId = idFromStripeValue(object.payment_intent);
    const listed = Array.isArray(object.refunds?.data) ? object.refunds.data : [];
    const records: PurchaseRefundRecord[] = [];
    for (const refund of listed) {
      const record = buildRefundRecord({
        sourceEventType: type,
        stripeEventId,
        stripeRefundId: idFromStripeValue(refund?.id),
        stripeChargeId: chargeId,
        stripePaymentIntentId: paymentIntentId,
        amountCents: Number(refund?.amount),
        currency: cleanString(refund?.currency || object.currency, 12),
        livemode,
        status: cleanString(refund?.status, 40) || 'succeeded',
        createdAtIso:
          typeof refund?.created === 'number'
            ? new Date(refund.created * 1000).toISOString()
            : createdAtIso,
      });
      if (record) records.push(record);
    }
    if (records.length === 0) {
      const cumulative = buildRefundRecord({
        sourceEventType: type,
        stripeEventId,
        stripeChargeId: chargeId,
        stripePaymentIntentId: paymentIntentId,
        amountCents: Number(object.amount_refunded),
        currency: cleanString(object.currency, 12),
        livemode,
        status: 'succeeded',
        createdAtIso,
        cumulativeChargeFallback: true,
      });
      if (cumulative) records.push(cumulative);
    }
    if (records.length === 0) {
      return { recorded: false, duplicate: false, reason: 'Charge refund did not qualify as a USD refund.', refunds: [] };
    }
    let recorded = false;
    let duplicate = true;
    const saved: PurchaseRefundRecord[] = [];
    for (const record of records) {
      const outcome = insertRefundRecord(record);
      recorded = recorded || outcome.recorded;
      duplicate = duplicate && outcome.duplicate;
      saved.push(outcome.record);
    }
    return { recorded, duplicate, refunds: saved };
  }

  return { recorded: false, duplicate: false, reason: `Ignored Stripe event ${type || 'unknown'}.`, refunds: [] };
}

export function recordPurchaseFromStripeWebhookEvent(
  event: StripeObjectLike,
  options: { ownerEmail?: string } = {}
): { recorded: boolean; duplicate: boolean; reason?: string; record?: PurchaseFunnelRecord } {
  const type = cleanString(event?.type, 100);
  const object = event?.data?.object;
  const common = {
    stripeEventId: cleanOptional(event?.id, 128),
    livemode: typeof event?.livemode === 'boolean' ? event.livemode : undefined,
    ownerEmail: options.ownerEmail,
  };
  if (type === 'checkout.session.completed') {
    return recordPurchaseFromCheckoutSession(object, common);
  }
  if (type === 'invoice.paid' || type === 'invoice.payment_succeeded') {
    return recordPurchaseFromInvoice(object, { ...common, sourceEventType: type });
  }
  if (
    type === 'charge.refunded' ||
    type === 'charge.refund.updated' ||
    type === 'refund.created' ||
    type === 'refund.updated'
  ) {
    const refundOutcome = recordRefundFromStripeWebhookEvent(event);
    return {
      recorded: refundOutcome.recorded,
      duplicate: refundOutcome.duplicate,
      reason: refundOutcome.reason || 'Refund recorded in Purchase ledger.',
    };
  }
  if (type === 'customer.subscription.created' || type === 'customer.subscription.updated') {
    return recordPurchaseFromSubscriptionActivation(object, {
      ...common,
      sourceEventType: type,
    });
  }
  return { recorded: false, duplicate: false, reason: `Ignored Stripe event ${type || 'unknown'}.` };
}

export function sanitizePurchaseRecord(
  record: PurchaseFunnelRecord
): SanitizedPurchaseFunnelRecord {
  return {
    purchaseId: record.purchaseId,
    eventType: 'Purchase',
    sourceEventType: record.sourceEventType,
    userId: record.userId,
    planTier: record.planTier,
    planName: record.planName,
    productType: record.productType,
    amountCents: record.amountCents,
    amountUsd: record.amountCents / 100,
    currency: 'USD',
    livemode: record.livemode,
    isOwner: record.isOwner,
    isTest: record.isTest,
    countsAsPaid: record.countsAsPaid,
    utmSource: record.utmSource,
    utmMedium: record.utmMedium,
    utmCampaign: record.utmCampaign,
    createdAtIso: record.createdAtIso,
  };
}

export function summarizePurchaseRecords(
  records: PurchaseFunnelRecord[]
): PurchaseFunnelSummary {
  const paid = records.filter((record) => record.countsAsPaid);
  const paidUserIds = Array.from(
    new Set(paid.map((record) => record.userId).filter((uid): uid is string => Boolean(uid)))
  );
  return {
    purchases: paid.length,
    paidAccounts: paidUserIds.length,
    paidUserIds,
    revenueUsd: paid.reduce((sum, record) => sum + record.amountCents, 0) / 100,
    unknownAccountPurchases: paid.filter((record) => !record.userId).length,
    ownerOrTestPurchases: records.length - paid.length,
    records: [...paid]
      .sort((a, b) => recordTimeMs(b) - recordTimeMs(a))
      .map(sanitizePurchaseRecord),
  };
}

export function getPurchaseFunnelSummary(): PurchaseFunnelSummary {
  return summarizePurchaseRecords(Object.values(loadStore().purchases));
}

export function getUserPurchaseSummary(userId: string): PurchaseFunnelSummary {
  return summarizePurchaseRecords(
    Object.values(loadStore().purchases).filter((record) => record.userId === userId)
  );
}

export function buildVerifiedPurchaseConfirmation(
  record: PurchaseFunnelRecord | undefined,
  input: { userId: string; isOwner?: boolean }
): VerifiedPurchaseConfirmation | null {
  if (!record || record.userId !== input.userId) return null;
  const isOwner = record.isOwner || input.isOwner === true;
  return {
    eventId: record.purchaseId,
    value: record.amountCents / 100,
    currency: 'USD',
    planName: record.planName,
    planTier: record.planTier,
    productType: record.productType,
    shouldTrackPixel: record.countsAsPaid && !isOwner && !record.isTest && record.livemode,
    isOwner,
    isTest: record.isTest,
  };
}

// ---------------------------------------------------------------------------
// Owner Revenue summary (read-only aggregation of the ledger above)
// ---------------------------------------------------------------------------

export type RevenueProductKey =
  | 'founding_creator'
  | 'starter'
  | 'creator_daily'
  | 'agency_pro'
  | 'single_ai_video_pass'
  | 'other';

export interface RevenuePeriodTotals {
  grossCents: number;
  refundCents: number;
  netCents: number;
  grossUsd: number;
  refundsUsd: number;
  netUsd: number;
  paidPurchases: number;
  foundingClaims: number;
  foundingMaxSpots: number;
}

export interface RevenueProductTotals {
  key: RevenueProductKey;
  label: string;
  grossCents: number;
  refundCents: number;
  netCents: number;
  netUsd: number;
  paidPurchases: number;
}

export interface RevenueDayPoint {
  /** America/New_York calendar date, YYYY-MM-DD. */
  dateEt: string;
  grossCents: number;
  refundCents: number;
  netCents: number;
  netUsd: number;
}

export interface RevenueLatestPurchase {
  purchaseId: string;
  createdAtIso: string;
  productKey: RevenueProductKey;
  productLabel: string;
  planName: string;
  amountCents: number;
  amountUsd: number;
  refundedCents: number;
  status: 'paid' | 'partially_refunded' | 'refunded';
}

export interface OwnerRevenueSummary {
  generatedAtIso: string;
  timezone: 'America/New_York';
  periods: {
    today: RevenuePeriodTotals;
    last7Days: RevenuePeriodTotals;
    last30Days: RevenuePeriodTotals;
    allTime: RevenuePeriodTotals;
  };
  byProduct: RevenueProductTotals[];
  dailyLast30Days: RevenueDayPoint[];
  latestPurchases: RevenueLatestPurchase[];
  /** Succeeded refunds that matched no paid Purchase; never counted. */
  unmatchedRefunds: number;
}

export const REVENUE_PRODUCT_LABELS: Record<RevenueProductKey, string> = {
  founding_creator: 'Founding Creator',
  starter: 'Starter',
  creator_daily: 'Creator Daily',
  agency_pro: 'Agency Pro',
  single_ai_video_pass: 'Build a 40s True AI Video ($9.99)',
  other: 'Other',
};

const ET_DAY_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** America/New_York calendar day (YYYY-MM-DD) for a timestamp. */
export function revenueEtDayKey(ms: number): string {
  return ET_DAY_FORMAT.format(new Date(ms));
}

function shiftEtDayKey(dayKey: string, deltaDays: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function revenueProductKey(record: PurchaseFunnelRecord): RevenueProductKey {
  if (record.productType === 'founding_creator') return 'founding_creator';
  if (record.productType === 'single_ai_video_pass') return 'single_ai_video_pass';
  if (record.planTier === 'starter') return 'starter';
  if (record.planTier === 'creator_daily') return 'creator_daily';
  if (record.planTier === 'agency_pro') return 'agency_pro';
  if (record.amountCents === 999) return 'single_ai_video_pass';
  return 'other';
}

interface CountedRefund {
  refund: PurchaseRefundRecord;
  purchase: PurchaseFunnelRecord;
  countedCents: number;
  dayKey: string;
}

/**
 * Aggregate revenue from ledger records only.
 *
 * - Only countsAsPaid purchases count (owner/QA-test/promo/free never enter
 *   the ledger as paid, and are filtered again here).
 * - A refund subtracts only when it succeeded, is live-mode, and matches a
 *   counted purchase by payment intent or charge; counted refunds for one
 *   purchase are capped at that purchase amount, allocated chronologically.
 * - Periods are America/New_York calendar windows ending today (today,
 *   last 7 days incl. today, last 30 days incl. today, all-time). Refunds
 *   count in the period of the refund date.
 * - Founding claims = distinct first-time Founding Creator buyers whose
 *   first founding purchase falls in the period (renewals never re-claim).
 */
export function buildRevenueSummary(
  purchases: PurchaseFunnelRecord[],
  refunds: PurchaseRefundRecord[],
  nowMs: number = Date.now()
): OwnerRevenueSummary {
  const paid = purchases
    .filter((record) => record.countsAsPaid && !record.isOwner && !record.isTest && record.livemode)
    .sort((a, b) => recordTimeMs(a) - recordTimeMs(b));

  const byPaymentIntent = new Map<string, PurchaseFunnelRecord>();
  const byCharge = new Map<string, PurchaseFunnelRecord>();
  for (const record of paid) {
    if (record.stripePaymentIntentId) byPaymentIntent.set(record.stripePaymentIntentId, record);
    if (record.stripeChargeId) byCharge.set(record.stripeChargeId, record);
  }

  const refundedByPurchase = new Map<string, number>();
  const countedRefunds: CountedRefund[] = [];
  let unmatchedRefunds = 0;
  const succeeded = refunds
    .filter((refund) => refund.status === 'succeeded' && !refund.isTest && refund.livemode)
    .sort((a, b) => Date.parse(a.createdAtIso) - Date.parse(b.createdAtIso));
  for (const refund of succeeded) {
    const purchase =
      (refund.stripePaymentIntentId && byPaymentIntent.get(refund.stripePaymentIntentId)) ||
      (refund.stripeChargeId && byCharge.get(refund.stripeChargeId)) ||
      undefined;
    if (!purchase) {
      unmatchedRefunds += 1;
      continue;
    }
    const already = refundedByPurchase.get(purchase.purchaseId) || 0;
    const countedCents = Math.max(0, Math.min(refund.amountCents, purchase.amountCents - already));
    refundedByPurchase.set(purchase.purchaseId, already + countedCents);
    countedRefunds.push({
      refund,
      purchase,
      countedCents,
      dayKey: revenueEtDayKey(Date.parse(refund.createdAtIso) || nowMs),
    });
  }

  const todayKey = revenueEtDayKey(nowMs);
  const windows = {
    today: todayKey,
    last7Days: shiftEtDayKey(todayKey, -6),
    last30Days: shiftEtDayKey(todayKey, -29),
    allTime: '0000-01-01',
  } as const;

  // First founding purchase per buyer identity, for claim counting.
  const foundingFirstDayByBuyer = new Map<string, string>();
  for (const record of paid) {
    if (revenueProductKey(record) !== 'founding_creator') continue;
    const buyer =
      record.userId || record.stripeSubscriptionId || record.customerEmailHash || record.purchaseId;
    if (!foundingFirstDayByBuyer.has(buyer)) {
      foundingFirstDayByBuyer.set(buyer, revenueEtDayKey(recordTimeMs(record)));
    }
  }

  const periodTotals = (fromDayKey: string): RevenuePeriodTotals => {
    const inWindow = (dayKey: string) => dayKey >= fromDayKey && dayKey <= todayKey;
    const periodPurchases = paid.filter((record) =>
      fromDayKey === windows.allTime
        ? true
        : inWindow(revenueEtDayKey(recordTimeMs(record)))
    );
    const grossCents = periodPurchases.reduce((sum, record) => sum + record.amountCents, 0);
    const refundCents = countedRefunds
      .filter((entry) => (fromDayKey === windows.allTime ? true : inWindow(entry.dayKey)))
      .reduce((sum, entry) => sum + entry.countedCents, 0);
    const foundingClaims = Array.from(foundingFirstDayByBuyer.values()).filter((dayKey) =>
      fromDayKey === windows.allTime ? true : inWindow(dayKey)
    ).length;
    return {
      grossCents,
      refundCents,
      netCents: grossCents - refundCents,
      grossUsd: grossCents / 100,
      refundsUsd: refundCents / 100,
      netUsd: (grossCents - refundCents) / 100,
      paidPurchases: periodPurchases.length,
      foundingClaims,
      foundingMaxSpots: 100,
    };
  };

  const productKeys: RevenueProductKey[] = [
    'founding_creator',
    'starter',
    'creator_daily',
    'agency_pro',
    'single_ai_video_pass',
    'other',
  ];
  const byProduct = productKeys.map((key) => {
    const rows = paid.filter((record) => revenueProductKey(record) === key);
    const grossCents = rows.reduce((sum, record) => sum + record.amountCents, 0);
    const refundCents = countedRefunds
      .filter((entry) => revenueProductKey(entry.purchase) === key)
      .reduce((sum, entry) => sum + entry.countedCents, 0);
    return {
      key,
      label: REVENUE_PRODUCT_LABELS[key],
      grossCents,
      refundCents,
      netCents: grossCents - refundCents,
      netUsd: (grossCents - refundCents) / 100,
      paidPurchases: rows.length,
    };
  });

  const dailyLast30Days: RevenueDayPoint[] = [];
  for (let offset = 29; offset >= 0; offset -= 1) {
    const dateEt = shiftEtDayKey(todayKey, -offset);
    const grossCents = paid
      .filter((record) => revenueEtDayKey(recordTimeMs(record)) === dateEt)
      .reduce((sum, record) => sum + record.amountCents, 0);
    const refundCents = countedRefunds
      .filter((entry) => entry.dayKey === dateEt)
      .reduce((sum, entry) => sum + entry.countedCents, 0);
    dailyLast30Days.push({
      dateEt,
      grossCents,
      refundCents,
      netCents: grossCents - refundCents,
      netUsd: (grossCents - refundCents) / 100,
    });
  }

  const latestPurchases: RevenueLatestPurchase[] = [...paid]
    .sort((a, b) => recordTimeMs(b) - recordTimeMs(a))
    .slice(0, 10)
    .map((record) => {
      const refundedCents = refundedByPurchase.get(record.purchaseId) || 0;
      const key = revenueProductKey(record);
      return {
        purchaseId: record.purchaseId,
        createdAtIso: record.createdAtIso,
        productKey: key,
        productLabel: REVENUE_PRODUCT_LABELS[key],
        planName: record.planName,
        amountCents: record.amountCents,
        amountUsd: record.amountCents / 100,
        refundedCents,
        status:
          refundedCents >= record.amountCents
            ? 'refunded'
            : refundedCents > 0
              ? 'partially_refunded'
              : 'paid',
      };
    });

  return {
    generatedAtIso: new Date(nowMs).toISOString(),
    timezone: 'America/New_York',
    periods: {
      today: periodTotals(windows.today),
      last7Days: periodTotals(windows.last7Days),
      last30Days: periodTotals(windows.last30Days),
      allTime: periodTotals(windows.allTime),
    },
    byProduct,
    dailyLast30Days,
    latestPurchases,
    unmatchedRefunds,
  };
}

export function getOwnerRevenueSummary(nowMs: number = Date.now()): OwnerRevenueSummary {
  const store = loadStore();
  return buildRevenueSummary(
    Object.values(store.purchases),
    Object.values(store.refunds || {}),
    nowMs
  );
}
