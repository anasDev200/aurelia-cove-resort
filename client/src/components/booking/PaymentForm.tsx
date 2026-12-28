import { useMemo, useState, type FormEvent } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { formatEur } from '../../lib/money';

const publishableKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined;

function Inner({ reference, total }: { reference: string; total: number }) {
  const stripe = useStripe();
  const elements = useElements();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!stripe || !elements || busy) return;
    setBusy(true);
    setError('');
    const { error: err } = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: `${window.location.origin}/booking/${reference}` },
    });
    // Only reached if the payment did not redirect: show what went wrong.
    if (err) setError(err.message ?? 'The payment could not be completed. Please try another card.');
    setBusy(false);
  }

  return (
    <form onSubmit={onSubmit} aria-label="Payment">
      <PaymentElement />
      {error && <p className="banner error" role="alert">{error}</p>}
      <button className="btn block" type="submit" disabled={!stripe || busy}>{busy ? 'Processing…' : `Pay ${formatEur(total)}`}</button>
      <p className="hint">Card details go straight to Stripe. We never see or store them.</p>
    </form>
  );
}

/** Stripe's payment form. The room stays held for a short time while the guest pays. */
export function PaymentForm({ clientSecret, reference, total }: { clientSecret: string; reference: string; total: number }) {
  const stripePromise = useMemo(() => (publishableKey ? loadStripe(publishableKey) : null), []);
  if (!stripePromise) {
    return <p className="banner error" role="alert">Online payment is not available right now. Please try again later or contact the resort.</p>;
  }
  return (
    <Elements stripe={stripePromise} options={{ clientSecret, appearance: { theme: 'stripe' } }}>
      <Inner reference={reference} total={total} />
    </Elements>
  );
}
