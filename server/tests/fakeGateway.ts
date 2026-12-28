import Stripe from 'stripe';
import { StripeGateway, type GatewayEvent, type IntentInfo, type PaymentGateway } from '../src/services/payments.js';

export const WEBHOOK_SECRET = 'whsec_test_secret';
// The real Stripe class verifies webhook signatures offline, so the signature path is tested for real.
const parser = new StripeGateway('sk_test_unused', WEBHOOK_SECRET);

/** In-memory stand-in for Stripe. `pay()` plays the part of the guest completing the card payment. */
export class FakeGateway implements PaymentGateway {
  configured = true;
  intents = new Map<string, IntentInfo>();
  refunds: string[] = [];
  cancelled: string[] = [];
  failRefund = false;
  failCreate = false;
  private n = 0;

  async createIntent({ amount, bookingReference }: { amount: number; bookingReference: string }) {
    if (this.failCreate) throw new Error('gateway down');
    const id = `pi_test_${++this.n}`;
    const info: IntentInfo = { id, status: 'requires_payment_method', amount, currency: 'eur', clientSecret: `${id}_secret`, metadata: { bookingReference } };
    this.intents.set(id, info);
    return info;
  }
  async retrieveIntent(id: string) {
    const i = this.intents.get(id);
    if (!i) throw new Error('no such intent');
    return { ...i };
  }
  async cancelIntent(id: string) {
    this.cancelled.push(id);
    const i = this.intents.get(id);
    if (i) i.status = 'canceled';
  }
  async refund(intentId: string) {
    if (this.failRefund) throw new Error('gateway down');
    this.refunds.push(intentId);
    return { id: `re_${intentId}`, status: 'succeeded' };
  }
  parseWebhook(raw: Buffer, sig: string): GatewayEvent {
    return parser.parseWebhook(raw, sig);
  }
  pay(id: string, over: Partial<IntentInfo> = {}) {
    Object.assign(this.intents.get(id)!, { status: 'succeeded', ...over });
  }
  lastIntent() {
    return [...this.intents.values()].at(-1)!;
  }
}

/** Builds a signed Stripe webhook request body for an intent. */
export function signedEvent(type: string, intent: IntentInfo, secret = WEBHOOK_SECRET) {
  const payload = JSON.stringify({
    id: 'evt_test', object: 'event', type,
    data: { object: { id: intent.id, object: 'payment_intent', status: intent.status, amount: intent.amount, currency: intent.currency, client_secret: intent.clientSecret, metadata: intent.metadata } },
  });
  const header = Stripe.webhooks.generateTestHeaderString({ payload, secret });
  return { payload, header };
}
