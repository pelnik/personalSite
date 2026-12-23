import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { checkout } from '../../api-adapter';
import { getStripe } from '../../utils/stripe';

// Stripe sends the shopper here after they pay. RequireUser has already loaded
// the cart by the time this renders.
const PaymentStatus = ({ token, cart, getCart, setCart }) => {
  const [message, setMessage] = useState(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Completing the same cart twice fails, and StrictMode runs effects twice in
  // development.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    async function completeCart(status, successMessage) {
      const response = await checkout(token, cart.id, status);
      if (!response?.success) {
        setMessage('Stripe updated, but not cart');
        return;
      }

      const newCart = await getCart(token);
      if (!newCart?.id) {
        setMessage('Stripe and cart updated, but not browser. Please refresh.');
        return;
      }
      setCart(newCart);
      setMessage(successMessage);
    }

    async function checkPayment() {
      if (!cart.id) {
        setMessage('Could not load your cart. Please refresh.');
        return;
      }
      if (cart.id !== Number(searchParams.get('cart-id'))) {
        setMessage(
          'This order has already been placed. You can see it on your profile.'
        );
        return;
      }

      try {
        const stripe = await getStripe();
        const { paymentIntent } = await stripe.retrievePaymentIntent(
          searchParams.get('payment_intent_client_secret')
        );

        switch (paymentIntent?.status) {
          case 'succeeded':
            await completeCart(
              'Completed',
              "You're gonna love these candles. You're checked out! Return to our homepage by hitting the button below."
            );
            break;
          case 'processing':
            await completeCart(
              'Processing',
              "Payment processing. We'll update you when payment is received."
            );
            break;
          case 'requires_payment_method':
            navigate('/scents/stripe-checkout', { replace: true });
            break;
          default:
            setMessage('Something went wrong.');
        }
      } catch (error) {
        console.error('error checking the payment', error);
        setMessage('Something went wrong.');
      }
    }

    void checkPayment();
  }, [token, cart, getCart, setCart, navigate, searchParams]);

  return (
    <div id="confirmation-page">
      <p>{message}</p>
      <div id="checkout-confirm-buttons">
        <button
          className="cart-button"
          onClick={() => {
            navigate('/scents/cart');
          }}
        >
          Back to Cart
        </button>
        <button
          className="cart-button"
          onClick={() => {
            navigate('/scents');
          }}
        >
          Home
        </button>
      </div>
    </div>
  );
};

export default PaymentStatus;
