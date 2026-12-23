import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import {
  getSingleProduct,
  getAllCategories,
  addCartItem,
  updateCartQuantity,
} from '../../apiAdapters';
import { productSizeLabels } from '../../utils';

import AddShoppingCartIcon from '@mui/icons-material/AddShoppingCart';
import { Oval } from 'react-loader-spinner';

function SingleProduct({ token, cart, setCart, getCart }) {
  const { product_id } = useParams();
  const [product, setProduct] = useState([]);
  const [categories, setCategories] = useState([]);
  const [cartStatus, setCartStatus] = useState({
    show: false,
    amountToAdd: 1,
    error: '',
    cartLoading: false,
  });

  async function getAllCategoryFilter() {
    try {
      const result = await getAllCategories();
      if (result.success) {
        setCategories(result.categories);
        return result;
      }
    } catch (error) {
      console.log(error);
    }
  }

  function handleCartInputChange(evt, productInventory) {
    const numEvtValue = Number(evt.target.value);
    if (numEvtValue > 0) {
      if (numEvtValue <= productInventory) {
        setCartStatus({
          ...cartStatus,
          amountToAdd: numEvtValue,
          error: '',
        });
      } else {
        setCartStatus({
          ...cartStatus,
          error: `Max quantity available is ${productInventory}.`,
        });
      }
    } else {
      setCartStatus({
        ...cartStatus,
        error: 'Value must be greater than 1',
      });
    }
  }

  async function handleShoppingCartClick() {
    setCartStatus({
      ...cartStatus,
      show: !cartStatus.show,
    });
  }

  async function handleCartInputSubmit(evt, productId, productInventory) {
    try {
      if (
        cartStatus.amountToAdd < 1 ||
        typeof cartStatus.amountToAdd !== 'number'
      ) {
        setCartStatus({
          ...cartStatus,
          error: 'Quantity cannot be less than 1',
        });
      } else if (cartStatus.amountToAdd > productInventory) {
        setCartStatus({
          ...cartStatus,
          error: `Max quantity available is ${productInventory}.`,
        });
      } else {
        setCartStatus({
          ...cartStatus,
          cartLoading: true,
        });

        const cartItem = cart.items.find((item) => {
          return item.product_id === productId;
        });

        if (!cartItem) {
          const result = await addCartItem(
            token,
            productId,
            cartStatus.amountToAdd
          );

          if (result.success) {
            const cartResult = await getCart(token);
            setCartStatus({
              ...cartStatus,
              amountToAdd: 1,
              show: false,
              error: '',
              cartLoading: false,
            });
            setCart(cartResult);
          } else {
            setCartStatus({
              ...cartStatus,
              error: 'Error updating cart',
              cartLoading: false,
            });
          }
        } else {
          const result = await updateCartQuantity(
            token,
            cartItem.id,
            cartItem.quantity + cartStatus.amountToAdd
          );

          if (result.success) {
            const cartResult = await getCart(token);
            setCartStatus({
              ...cartStatus,
              amountToAdd: 1,
              show: false,
              error: '',
              cartLoading: false,
            });
            setCart(cartResult);
          } else {
            setCartStatus({
              ...cartStatus,
              error: 'Error updating cart',
              cartLoading: false,
            });
          }
        }
      }
    } catch (err) {
      console.log(err);
    }
  }

  const categoryIdToName = (id) => {
    const pair = categories.filter((category) => {
      return category.id === id;
    });
    return pair.length > 0 ? pair[0].category_name : null;
  };

  useEffect(() => {
    getAllCategoryFilter();
  }, []);

  useEffect(() => {
    let active = true;
    getSingleProduct(product_id).then((result) => {
      if (active && result?.success) setProduct(result.product);
    });
    return () => {
      active = false;
    };
  }, [product_id]);

  return (
    <div id="single-product-page">
      <div id="single-product-top">
        <div id="single-left">
          <img src={product.pic_url} id="single-product-pic" />
        </div>
        <div id="single-right">
          <div id="single-top">
            <h2 className="important-product-detail" id="product-name">
              {product.name}
            </h2>
            <p id="product-description">{product.description}</p>
            <h4>Size: {productSizeLabels[product.size] ?? product.size}</h4>
            <h3 className="important-product-detail" id="product-price">
              {product.price}
            </h3>
          </div>
          <hr />
          {token ? (
            <div className="add-cart-container loader-container">
              <div className="add-shopping-cart-icon-container">
                <AddShoppingCartIcon
                  className={
                    'add-shopping-cart-icon' +
                    (cartStatus.cartLoading ? ' fade-loader' : '')
                  }
                  onClick={(evt) => {
                    handleShoppingCartClick(evt, product.id);
                  }}
                />
                {cartStatus.show ? (
                  <p className={cartStatus.cartLoading ? 'fade-loader' : null}>
                    How many to add?
                  </p>
                ) : null}
              </div>
              {cartStatus.show ? (
                <div
                  className={
                    'show-cart-input' +
                    (cartStatus.cartLoading ? ' fade-loader' : '')
                  }
                >
                  <input
                    className="single-cart-input"
                    onChange={(evt) => {
                      handleCartInputChange(evt, product.inventory);
                    }}
                    type="number"
                    value={cartStatus.amountToAdd}
                  />
                  <button
                    type="submit"
                    className="cart-button"
                    onClick={(evt) => {
                      handleCartInputSubmit(evt, product.id, product.inventory);
                    }}
                  >
                    Add
                  </button>
                </div>
              ) : null}
              {cartStatus.error ? (
                <p
                  className={
                    'cart-warning' +
                    (cartStatus.cartLoading ? ' fade-loader' : '')
                  }
                >
                  {cartStatus.error}
                </p>
              ) : null}
              {cartStatus.cartLoading ? (
                <div className="spinner-container">
                  <Oval
                    className="loading-spinner"
                    height={'2em'}
                    width={'2em'}
                    color="#db7c5a"
                    wrapperStyle={{}}
                    wrapperClass=""
                    visible={true}
                    ariaLabel="oval-loading"
                    secondaryColor="#db7c5a"
                    strokeWidth={20}
                    strokeWidthSecondary={20}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      <h4 id="details-header">Details:</h4>
      <div id="single-product-bottom">
        <p>
          <span className="detail-header">Fragrance:</span> {product.fragrance}
        </p>
        <p>
          <span className="detail-header">Color:</span> {product.color}
        </p>
        <p>
          <span className="detail-header">Category:</span>{' '}
          {categoryIdToName(product.category_id)}
        </p>
      </div>
      <br />
    </div>
  );
}

export default SingleProduct;
