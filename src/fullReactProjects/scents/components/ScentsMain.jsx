import React, { useState, useEffect } from 'react';
import { Navigate, Routes, Route } from 'react-router-dom';

import {
  Navbar,
  Cart,
  StripeWrapper,
  Products,
  SingleProduct,
  NewProduct,
  UserProfile,
  EditProfile,
  RequireUser,
  NotFound,
  AdminUsersPage,
  EditUser,
  EditProduct,
  PaymentStatus,
  StripeCheckout,
} from './';

import { usersMe, getActiveCart } from '../api-adapter';
import { useAuth } from '../../../components/Auth';
import '../../../css/scents.css';

function createCartQuantities(cart) {
  const newCartQuantity = {};

  cart.items?.forEach((item) => {
    newCartQuantity[item.id] = {
      quantity: item.quantity,
      showEdit: false,
      error: '',
      loaders: {
        edit: false,
        delete: false,
      },
    };
  });
  return newCartQuantity;
}

async function getCart(token) {
  const response = await getActiveCart(token);

  if (response?.success) {
    return response.cart;
  } else {
    console.error('error getting cart');
    return {};
  }
}

const ScentsMain = () => {
  const { token, logout } = useAuth();
  const [cart, setCart] = useState({});
  const hasItems = cart.items?.length > 0;

  const [user, setUser] = useState({});
  const [userError, setUserError] = useState('');
  const [loading, setLoading] = useState(Boolean(token));
  const [selectedProduct, setSelectedProduct] = useState({});

  const [cartQuantities, setCartQuantities] = useState({});

  // Cart stuff
  const [prevCartItems, setPrevCartItems] = useState(cart.items);
  if (cart.items !== prevCartItems) {
    setPrevCartItems(cart.items);
    setCartQuantities(createCartQuantities(cart));
  }

  useEffect(() => {
    document.title =
      'Makes Scents: Candles and Home Fragrances - Matthew Pelnik, Data Analyst, Databricks and Spark';
  }, []);

  useEffect(() => {
    // Set once the token changes or the page closes, so a slow response can't
    // bring back the previous user.
    let ignore = false;

    async function loadUserAndCart() {
      setUser({});
      setCart({});
      setUserError('');
      setLoading(Boolean(token));
      if (!token) return;

      const result = await usersMe(token);
      if (ignore) return;

      if (result?.success) {
        const activeCart = await getCart(token);
        if (ignore) return;
        setUser(result.user);
        setCart(activeCart);
      } else {
        setUserError(result?.message ?? 'Could not load your profile.');
      }
      setLoading(false);
    }

    void loadUserAndCart();
    return () => {
      ignore = true;
    };
  }, [token]);

  const requireUser = (page) => (
    <RequireUser token={token} user={user} loading={loading}>
      {page}
    </RequireUser>
  );

  return (
    <div id="scentsMain">
      <Navbar
        logUserOut={logout}
        token={token}
        user={user}
        cartQuantities={cartQuantities}
      />
      {userError ? (
        <p className="error" role="alert">
          {userError}
        </p>
      ) : null}
      <div id="page">
        <Routes>
          <Route
            path="loginregister"
            element={<Navigate to="/login?next=/scents" replace />}
          />
          <Route
            path="cart"
            element={
              <Cart
                token={token}
                cart={cart}
                setCart={setCart}
                hasItems={hasItems}
                cartQuantities={cartQuantities}
                setCartQuantities={setCartQuantities}
                loading={loading}
              />
            }
          />
          <Route
            path="/"
            element={
              <Products
                token={token}
                cart={cart}
                setCart={setCart}
                getCart={getCart}
                user={user}
                setSelectedProduct={setSelectedProduct}
              />
            }
          />
          <Route
            path="products/:product_id"
            element={
              <SingleProduct
                token={token}
                cart={cart}
                setCart={setCart}
                getCart={getCart}
              />
            }
          />
          <Route
            path="products/new"
            element={requireUser(<NewProduct token={token} user={user} />)}
          />
          <Route
            path="products/edit/:product_id"
            element={requireUser(
              <EditProduct
                token={token}
                user={user}
                selectedProduct={selectedProduct}
                setSelectedProduct={setSelectedProduct}
              />
            )}
          />
          <Route
            path="profile"
            element={requireUser(
              <UserProfile token={token} user={user} key={cart.id} />
            )}
          />
          <Route
            path="profile/edit"
            element={requireUser(
              <EditProfile user={user} token={token} setUser={setUser} />
            )}
          />
          <Route
            path="admin-users"
            element={requireUser(<AdminUsersPage token={token} />)}
          />
          <Route
            path="admin-users/edit-user/:id"
            element={requireUser(<EditUser token={token} />)}
          />
          <Route
            path="stripe-checkout"
            element={requireUser(
              hasItems ? (
                <StripeWrapper token={token}>
                  <StripeCheckout cart={cart} />
                </StripeWrapper>
              ) : (
                <p>You need some items!</p>
              )
            )}
          />
          <Route
            path="stripe-payment-status"
            element={requireUser(
              <PaymentStatus
                token={token}
                cart={cart}
                getCart={getCart}
                setCart={setCart}
              />
            )}
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </div>
    </div>
  );
};
export default ScentsMain;
