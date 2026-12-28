import Stripe from 'stripe';
import { env } from '../config/env.js';

export interface IntentInfo {
  id: string;
  status: string; // Stripe PaymentIntent status, e.g. "succeeded", "requires_payment_method"
  amount: number; // cents
  currency: string;
  clientSecret: string | null;
  metadata: Record<string, string>;
}

export interface GatewayEvent {
  type: string;
  intent?: IntentInfo;
}

/** Everything the app needs from a payment provider. Stripe in production; a fake in tests. */
export interface PaymentGateway {
  configured: boolean;
  createIntent(args: { amount: number; bookingReference: string }): Promise<IntentInfo>;
  retrieveIntent(id: string): Promise<IntentInfo>;
  cancelIntent(id: string): Promise<void>;
  refund(intentId: string): Promise<{ id: string; status: string }>;
  parseWebhook(rawBody: Buffer, signature: string): GatewayEvent; // throws if the signature is invalid
}

const toInfo = (pi: Stripe.PaymentIntent): IntentInfo => ({
  id: pi.id, status: pi.status, amount: pi.amount, currency: pi.currency, clientSecret: pi.client_secret, metadata: (pi.metadata ?? {}) as Record<string, string>,
});

export class StripeGateway implements PaymentGateway {
  configured = true;
  private stripe: Stripe;
  constructor(secretKey: string, private webhookSecret: string | undefined) {
    this.stripe = new Stripe(secretKey);
  }
  async createIntent({ amount, bookingReference }: { amount: number; bookingReference: string }) {
    const pi = await this.stripe.paymentIntents.create(
      { amount, currency: 'eur', automatic_payment_methods: { enabled: true }, metadata: { bookingReference }, description: `Aurelia Cove Resort booking ${bookingReference}` },
      { idempotencyKey: `pi-${bookingReference}` },
    );
    return toInfo(pi);
  }
  async retrieveIntent(id: string) {
    return toInfo(await this.stripe.paymentIntents.retrieve(id));
  }
  async cancelIntent(id: string) {
    await this.stripe.paymentIntents.cancel(id);
  }
  async refund(intentId: string) {
    const r = await this.stripe.refunds.create({ payment_intent: intentId }, { idempotencyKey: `refund-${intentId}` });
    return { id: r.id, status: r.status ?? 'pending' };
  }
  parseWebhook(rawBody: Buffer, signature: string): GatewayEvent {
    if (!this.webhookSecret) throw new Error('STRIPE_WEBHOOK_SECRET is not set.');
    const event = this.stripe.webhooks.constructEvent(rawBody, signature, this.webhookSecret);
    const obj = event.data.object as unknown as Stripe.PaymentIntent;
    return { type: event.type, intent: event.type.startsWith('payment_intent.') ? toInfo(obj) : undefined };
  }
}

const unconfigured: PaymentGateway = {
  configured: false,
  async createIntent() { throw new Error('Payments are not configured.'); },
  async retrieveIntent() { throw new Error('Payments are not configured.'); },
  async cancelIntent() { /* nothing to cancel */ },
  async refund() { throw new Error('Payments are not configured.'); },
  parseWebhook() { throw new Error('Payments are not configured.'); },
};

let override: PaymentGateway | undefined;
/** Tests install a fake here. */
export const setGateway = (g: PaymentGateway | undefined) => { override = g; };

let stripeGateway: PaymentGateway | undefined;
export function getGateway(): PaymentGateway {
  if (override) return override;
  if (!env.STRIPE_SECRET_KEY) return unconfigured;
  stripeGateway ??= new StripeGateway(env.STRIPE_SECRET_KEY, env.STRIPE_WEBHOOK_SECRET);
  return stripeGateway;
}
