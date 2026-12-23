// The normal entry point loads Stripe's script as soon as it's imported. This
// one waits until loadStripe() is called, so only the checkout pages load it.
import { loadStripe } from '@stripe/stripe-js/pure';

// A publishable test key, which is meant to be public.
const PUBLISHABLE_KEY =
  'pk_test_51MvPLvDL8W5WinuDzV4Ky34H450ujpVjQXHLfCb2oZ4u0ZrrxXAIFowf1klW3GGdpdlejzaU5NcWPtnI1z8LJZsg00YoYbXcsw';

let stripePromise;

// Always the same promise: <Elements> can't switch to a different Stripe object.
export function getStripe() {
  stripePromise ??= loadStripe(PUBLISHABLE_KEY);
  return stripePromise;
}
