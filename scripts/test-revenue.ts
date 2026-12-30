/**
 * Owner Revenue section tests (local only: no network, no Stripe, no secrets).
 * Run: npx tsx scripts/test-revenue.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

for (const key of [
  'STORAGE_BUCKET',
  'STORAGE_ACCESS_KEY_ID',
  'STORAGE_SECRET_ACCESS_KEY',
  'S3_BUCKET',
  'AWS_S3_BUCKET',
]) {
  delete process.env[key];
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'loopreel-revenue-'));
process.env.PURCHASE_FUNNEL_STORE_PATH = path.join(tmp, 'purchase-funnel.json');

const purchase = await import('../lib/purchaseFunnelStore.ts');

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

// Fixed "now": Sat Dec 26, 2026 10:00 AM America/New_York.
const NOW_MS = Date.parse('2026-12-26T15:00:00.000Z');
const daysAgo = (days: number) => new Date(NOW_MS - days * 24 * 60 * 60 * 1000).toISOString();

const checkoutEvent = (
  id: string,
  sessionId: string,
  uid: string,
  amount: number,
  createdIso: string,
  metadata: Record<string, string> = {}
) => ({
  id,
  type: 'checkout.session.completed',
  livemode: true,
  data: {
    object: {
      id: sessionId,
      payment_status: 'paid',
      mode: amount === 999 && metadata.product_type === 'single_ai_video_pass' ? 'payment' : 'subscription',
      amount_total: amount,
      currency: 'usd',
      client_reference_id: uid,
      subscription: `sub_${sessionId}`,
      invoice: `in_${sessionId}`,
      payment_intent: `pi_${sessionId}`,
      customer_details: { email: `${uid}@example.com` },
      metadata: { firebase_uid: uid, ...metadata },
      created: Math.floor(Date.parse(createdIso) / 1000),
    },
  },
});

check('empty ledger shows honest $0.00 everywhere', () => {
  const summary = purchase.buildRevenueSummary([], [], NOW_MS);
  for (const period of Object.values(summary.periods)) {
    assert.equal(period.grossCents, 0);
    assert.equal(period.refundCents, 0);
    assert.equal(period.netCents, 0);
    assert.equal(period.netUsd, 0);
    assert.equal(period.paidPurchases, 0);
    assert.equal(period.foundingClaims, 0);
    assert.equal(period.foundingMaxSpots, 100);
  }
  assert.equal(summary.dailyLast30Days.length, 30);
  assert.ok(summary.dailyLast30Days.every((day) => day.netCents === 0));
  assert.equal(summary.latestPurchases.length, 0);
  assert.ok(summary.byProduct.every((product) => product.netCents === 0));
});

check('paid purchases land in right ET period and product buckets', () => {
  // Today: Founding Creator $9.99 + Single Pass $9.99
  purchase.recordPurchaseFromStripeWebhookEvent(
    checkoutEvent('evt_f', 'cs_f', 'founder1', 999, daysAgo(0), {
      product_type: 'founding_creator',
    })
  );
  purchase.recordPurchaseFromStripeWebhookEvent(
    checkoutEvent('evt_p', 'cs_p', 'passbuyer', 999, daysAgo(0), {
      product_type: 'single_ai_video_pass',
    })
  );
  // 3 days ago: Starter; 20 days ago: Creator Daily; 40 days ago: Agency Pro
  purchase.recordPurchaseFromStripeWebhookEvent(
    checkoutEvent('evt_s', 'cs_s', 'starter1', 1499, daysAgo(3))
  );
  purchase.recordPurchaseFromStripeWebhookEvent(
    checkoutEvent('evt_c', 'cs_c', 'creator1', 2899, daysAgo(20))
  );
  purchase.recordPurchaseFromStripeWebhookEvent(
    checkoutEvent('evt_a', 'cs_a', 'agency1', 5899, daysAgo(40))
  );

  const summary = purchase.getOwnerRevenueSummary(NOW_MS);
  assert.equal(summary.periods.today.grossCents, 1998);
  assert.equal(summary.periods.today.paidPurchases, 2);
  assert.equal(summary.periods.today.foundingClaims, 1);
  assert.equal(summary.periods.last7Days.grossCents, 1998 + 1499);
  assert.equal(summary.periods.last30Days.grossCents, 1998 + 1499 + 2899);
  assert.equal(summary.periods.allTime.grossCents, 1998 + 1499 + 2899 + 5899);
  assert.equal(summary.periods.allTime.paidPurchases, 5);
  assert.equal(summary.periods.allTime.foundingClaims, 1);

  const byKey = Object.fromEntries(summary.byProduct.map((p) => [p.key, p]));
  assert.equal(byKey.founding_creator.netCents, 999);
  assert.equal(byKey.single_ai_video_pass.netCents, 999);
  assert.equal(byKey.starter.netCents, 1499);
  assert.equal(byKey.creator_daily.netCents, 2899);
  assert.equal(byKey.agency_pro.netCents, 5899);
  assert.equal(byKey.other.netCents, 0);
});

check('refund subtracts from net on refund date; duplicate refund idempotent', () => {
  const chargeRefunded = {
    id: 'evt_refund_1',
    type: 'charge.refunded',
    livemode: true,
    data: {
      object: {
        id: 'ch_cs_c',
        payment_intent: 'pi_cs_c',
        amount: 2899,
        amount_refunded: 1000,
        currency: 'usd',
        created: Math.floor(NOW_MS / 1000),
      },
    },
  };
  const first = purchase.recordPurchaseFromStripeWebhookEvent(chargeRefunded);
  assert.equal(first.recorded, true);
  const dup = purchase.recordPurchaseFromStripeWebhookEvent({
    ...chargeRefunded,
    id: 'evt_refund_1_retry',
  });
  assert.equal(dup.duplicate, true);

  // Second, individual refund for the same purchase.
  const second = purchase.recordRefundFromStripeWebhookEvent({
    id: 'evt_refund_2',
    type: 'refund.created',
    livemode: true,
    data: {
      object: {
        id: 're_2',
        charge: 'ch_cs_c',
        payment_intent: 'pi_cs_c',
        amount: 500,
        currency: 'usd',
        status: 'succeeded',
        created: Math.floor(NOW_MS / 1000),
      },
    },
  });
  assert.equal(second.recorded, true);

  const summary = purchase.getOwnerRevenueSummary(NOW_MS);
  // Refunds dated today: today net = 1998 - 1500; all-time net reduced by 1500.
  assert.equal(summary.periods.today.refundCents, 1500);
  assert.equal(summary.periods.today.netCents, 498);
  assert.equal(summary.periods.allTime.refundCents, 1500);
  assert.equal(summary.periods.allTime.netCents, summary.periods.allTime.grossCents - 1500);
  const creator = summary.byProduct.find((p) => p.key === 'creator_daily');
  assert.equal(creator?.netCents, 2899 - 1500);
  const latestCreator = summary.latestPurchases.find((p) => p.productKey === 'creator_daily');
  assert.equal(latestCreator?.status, 'partially_refunded');
  assert.equal(latestCreator?.refundedCents, 1500);
  // Chart daily net sums to last-30-days net.
  const chartNet = summary.dailyLast30Days.reduce((sum, day) => sum + day.netCents, 0);
  assert.equal(chartNet, summary.periods.last30Days.netCents);
  // Latest list carries no PII / Stripe identifiers.
  const raw = JSON.stringify(summary.latestPurchases);
  assert.ok(!raw.includes('@example.com'));
  assert.ok(!raw.includes('pi_cs_'));
  assert.ok(!raw.includes('userId'));
});

check('owner / QA-test / promo activity adds $0; unmatched refund excluded', () => {
  const before = purchase.getOwnerRevenueSummary(NOW_MS);
  const owner = checkoutEvent('evt_owner', 'cs_owner', 'owner_uid', 2899, daysAgo(0));
  (owner.data.object as any).customer_details = { email: 'abeelhafi83@gmail.com' };
  purchase.recordPurchaseFromStripeWebhookEvent(owner, {
    ownerEmail: 'abeelhafi83@gmail.com',
  });
  const testEv = checkoutEvent('evt_test', 'cs_test', 'tester', 5899, daysAgo(0));
  (testEv as any).livemode = false;
  purchase.recordPurchaseFromStripeWebhookEvent(testEv);
  // Promo/free trial activation never becomes a Purchase.
  purchase.recordPurchaseFromStripeWebhookEvent({
    id: 'evt_promo',
    type: 'customer.subscription.created',
    livemode: true,
    data: {
      object: {
        id: 'sub_promo_free',
        status: 'trialing',
        metadata: { firebase_uid: 'promo_uid' },
        items: { data: [{ price: { unit_amount: 2899, currency: 'usd' }, quantity: 1 }] },
      },
    },
  });
  // Refund matching no paid purchase (and a pending refund) never subtract.
  purchase.recordRefundFromStripeWebhookEvent({
    id: 'evt_refund_unmatched',
    type: 'refund.created',
    livemode: true,
    data: {
      object: {
        id: 're_unmatched',
        charge: 'ch_nope',
        payment_intent: 'pi_nope',
        amount: 2899,
        currency: 'usd',
        status: 'succeeded',
        created: Math.floor(NOW_MS / 1000),
      },
    },
  });
  purchase.recordRefundFromStripeWebhookEvent({
    id: 'evt_refund_pending',
    type: 'refund.created',
    livemode: true,
    data: {
      object: {
        id: 're_pending',
        charge: 'ch_cs_f',
        payment_intent: 'pi_cs_f',
        amount: 999,
        currency: 'usd',
        status: 'pending',
        created: Math.floor(NOW_MS / 1000),
      },
    },
  });

  const after = purchase.getOwnerRevenueSummary(NOW_MS);
  assert.deepEqual(after.periods, before.periods);
  assert.deepEqual(after.byProduct, before.byProduct);
  assert.equal(after.unmatchedRefunds, before.unmatchedRefunds + 1);
});

check('founding renewal is revenue, not a new claim; full refund caps at amount', () => {
  const foundingFirst: any = {
    purchaseId: 'purchase_f1',
    eventType: 'Purchase',
    sourceEventType: 'checkout.session.completed',
    stripePaymentIntentId: 'pi_f1',
    userId: 'founder_x',
    planTier: 'creator_daily',
    planName: 'Founding Creator (Creator Daily)',
    productType: 'founding_creator',
    amountCents: 999,
    amountUsd: 9.99,
    currency: 'usd',
    livemode: true,
    isOwner: false,
    isTest: false,
    countsAsPaid: true,
    createdAtIso: daysAgo(40),
    updatedAtIso: daysAgo(40),
  };
  const foundingRenewal: any = {
    ...foundingFirst,
    purchaseId: 'purchase_f2',
    stripePaymentIntentId: 'pi_f2',
    amountCents: 2899,
    amountUsd: 28.99,
    createdAtIso: daysAgo(2),
    updatedAtIso: daysAgo(2),
  };
  const overRefund: any = {
    refundId: 'refund_over',
    eventType: 'Refund',
    sourceEventType: 'refund.created',
    stripeRefundId: 're_over',
    stripePaymentIntentId: 'pi_f1',
    amountCents: 5000,
    currency: 'usd',
    livemode: true,
    isTest: false,
    status: 'succeeded',
    createdAtIso: daysAgo(1),
    updatedAtIso: daysAgo(1),
  };
  const summary = purchase.buildRevenueSummary(
    [foundingFirst, foundingRenewal],
    [overRefund],
    NOW_MS
  );
  assert.equal(summary.periods.allTime.foundingClaims, 1);
  assert.equal(summary.periods.last7Days.foundingClaims, 0);
  assert.equal(summary.periods.allTime.grossCents, 999 + 2899);
  // Refund capped at the $9.99 purchase amount.
  assert.equal(summary.periods.allTime.refundCents, 999);
  const first = summary.latestPurchases.find((p) => p.purchaseId === 'purchase_f1');
  assert.equal(first?.status, 'refunded');
});

console.log(`\ntest-revenue: ALL PASS (${passed})`);
