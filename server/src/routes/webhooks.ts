import { Router, type Request } from 'express';
import { Booking } from '../models/index.js';
import { confirmPayment, paymentFailed } from '../services/bookings.js';
import { getGateway, type GatewayEvent } from '../services/payments.js';

export const webhooksRouter = Router();

// Stripe tells us a payment finished. The body must stay raw: the signature covers the exact bytes.
webhooksRouter.post('/stripe', async (req: Request, res) => {
  const signature = req.get('stripe-signature');
  let event: GatewayEvent;
  try {
    if (!signature || !Buffer.isBuffer(req.body)) throw new Error('missing signature or body');
    event = getGateway().parseWebhook(req.body, signature);
  } catch {
    res.status(400).json({ success: false, message: 'Invalid webhook signature.', code: 'INVALID_SIGNATURE', errors: [] });
    return;
  }
  try {
    const intent = event.intent;
    if (intent && event.type === 'payment_intent.succeeded') {
      const booking = await Booking.findOne({ 'payment.intentId': intent.id }).select('bookingReference').lean();
      if (booking) await confirmPayment(booking.bookingReference);
    } else if (intent && event.type === 'payment_intent.payment_failed') {
      await paymentFailed(intent.id);
    }
    res.json({ received: true });
  } catch (err) {
    console.error('Stripe webhook handling failed:', err instanceof Error ? err.message : err);
    res.status(500).json({ success: false, message: 'Could not process the event.', code: 'WEBHOOK_FAILED', errors: [] }); // Stripe will retry
  }
});
