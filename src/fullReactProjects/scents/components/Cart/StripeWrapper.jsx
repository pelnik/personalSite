import React, { useState, useEffect } from 'react';
import { Elements } from '@stripe/react-stripe-js';

import { stripeSecret } from '../../api-adapter';
import { getStripe } from '../../utils/stripe';

function StripeWrapper({ token, children }) {
  const [secret, setSecret] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function getUserSecret() {
      const result = await stripeSecret(token);
      if (!active) return;
      if (result?.success) {
        setSecret(result.client_secret);
      } else {
        setError(result?.message ?? 'Could not start the checkout.');
      }
    }

    void getUserSecret();
    return () => {
      active = false;
    };
  }, [token]);

  if (error) {
    return (
      <p className="cart-warning" role="alert">
        {error}
      </p>
    );
  }

  return secret ? (
    <Elements stripe={getStripe()} options={{ clientSecret: secret }}>
      {children}
    </Elements>
  ) : (
    <div>loading...</div>
  );
}

export default StripeWrapper;
