import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AddShoppingCart, ExpandLess, ExpandMore } from '@mui/icons-material';

import {
  getAllProducts,
  deleteProduct,
  addCartItem,
  getAllCategories,
  updateCartQuantity,
} from '../../apiAdapters';
import { CategoryFilter } from '..';
import { productSizeLabels } from '../../utils';

import { Oval } from 'react-loader-spinner';

const sizeOrder = Object.keys(productSizeLabels);
const initialCartInput = { show: false, amount: 1, error: '' };

function Products({
  token,
  user,
  setSelectedProduct,
  cart,
  setCart,
  getCart,
  setCategoryList,
}) {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [selectedSizes, setSelectedSizes] = useState([]);
  const [selectedVariants, setSelectedVariants] = useState({});
  const [showCategory, setShowCategory] = useState(false);
  const [showSize, setShowSize] = useState(false);
  const [cartInputs, setCartInputs] = useState({});
  const [pendingProductId, setPendingProductId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();

  async function getAllProductsPage() {
    try {
      const result = await getAllProducts();
      if (result?.success) {
        setProducts(result.products);
      }
    } catch (error) {
      console.log(error);
    }
  }

  async function removeProduct(product_id) {
    try {
      const result = await deleteProduct(token, product_id);
      if (result?.success) {
        setProducts((current) =>
          current.filter((product) => product.id !== product_id)
        );
      }
    } catch (error) {
      console.log(error);
    }
  }

  function updateCartInput(productId, changes) {
    setCartInputs((current) => ({
      ...current,
      [productId]: { ...initialCartInput, ...current[productId], ...changes },
    }));
  }

  async function handleCartInputSubmit(event, product) {
    event.preventDefault();
    if (pendingProductId !== null || !cart?.items) return;

    const amount = Number(cartInputs[product.id]?.amount ?? 1);
    const existingItem = cart.items.find(
      (item) => item.product_id === product.id
    );
    const available = product.inventory - (existingItem?.quantity ?? 0);

    if (!Number.isInteger(amount) || amount < 1) {
      updateCartInput(product.id, { error: 'Enter a whole quantity of at least 1.' });
      return;
    }
    if (amount > available) {
      updateCartInput(product.id, {
        error:
          available > 0
            ? `You can add up to ${available} more of this size.`
            : 'Your cart already contains all available stock for this size.',
      });
      return;
    }

    setPendingProductId(product.id);
    updateCartInput(product.id, { error: '' });
    try {
      const result = existingItem
        ? await updateCartQuantity(
            token,
            existingItem.id,
            existingItem.quantity + amount
          )
        : await addCartItem(token, product.id, amount);

      if (!result?.success) {
        updateCartInput(product.id, { error: 'Error updating cart.' });
        return;
      }

      const updatedCart = await getCart(token);
      if (!updatedCart?.items) {
        setCart({});
        updateCartInput(product.id, {
          error: 'Item added. Reload the page to refresh your cart.',
        });
        return;
      }
      setCart(updatedCart);
      updateCartInput(product.id, initialCartInput);
    } finally {
      setPendingProductId(null);
    }
  }

  async function getAllCategoryFilter() {
    try {
      const result = await getAllCategories();
      if (result.success) {
        setCategories(result.categories);
        setCategoryList(result.categories);
        return result;
      }
    } catch (error) {
      console.log(error);
    }
  }

  function toggleFilter(setFilter, value, checked) {
    setFilter((current) =>
      checked ? [...current, value] : current.filter((item) => item !== value)
    );
  }

  const search = searchTerm.trim().toLowerCase();
  const productGroups = new Map();
  for (const product of products) {
    if (
      selectedCategories.length &&
      !selectedCategories.includes(product.category_id)
    ) {
      continue;
    }
    if (selectedSizes.length && !selectedSizes.includes(product.size)) continue;

    const searchableFields = [
      product.name,
      product.size,
      productSizeLabels[product.size],
      product.description,
      product.fragrance,
      product.color,
    ];
    if (
      !searchableFields.some((field) => field?.toLowerCase().includes(search))
    ) {
      continue;
    }

    const groupKey = JSON.stringify([product.category_id, product.name]);
    if (!productGroups.has(groupKey)) productGroups.set(groupKey, []);
    productGroups.get(groupKey).push(product);
  }

  const listings = Array.from(productGroups, ([groupKey, sizes]) => {
    sizes.sort((a, b) => sizeOrder.indexOf(a.size) - sizeOrder.indexOf(b.size));
    const product =
      sizes.find(({ id }) => id === selectedVariants[groupKey]) ??
      sizes.find(({ inventory }) => inventory > 0) ??
      sizes[0];
    return { groupKey, product, sizes };
  });

  useEffect(() => {
    getAllProductsPage();
  }, []);

  useEffect(() => {
    getAllCategoryFilter();
  }, []);

  return (
    <div id="products-page-container">
      <div id="products-header">
        <div id="products-header-left">
          <h1>Products</h1>
          <input
            id="products-search"
            type="text"
            placeholder="Search for Product"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
        </div>
        {user.is_admin ? (
          <button
            className="add-button product-button"
            onClick={() => {
              navigate('/products/new');
            }}
          >
            Add New Product
          </button>
        ) : null}
      </div>
      <div id="side-by-side">
        <div id="products-filter">
          <h2>Filters</h2>
          <CategoryFilter token={token} user={user} />
          <div className="category-container">
            Category
            <button
              aria-label="Filter by category"
              aria-expanded={showCategory}
              onClick={() => {
                setShowCategory(!showCategory);
              }}
            >
              {showCategory ? (
                <ExpandLess fontSize="small" />
              ) : (
                <ExpandMore fontSize="small" />
              )}
            </button>
          </div>
          {showCategory ? (
            <ul className="category-list">
              {categories.map((category) => (
                <li key={category.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={selectedCategories.includes(category.id)}
                      onChange={(event) =>
                        toggleFilter(setSelectedCategories, category.id, event.target.checked)
                      }
                    />
                    {category.category_name}
                  </label>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="size-container">
            Size
            <button
              aria-label="Filter by size"
              aria-expanded={showSize}
              onClick={() => {
                setShowSize(!showSize);
              }}
            >
              {showSize ? (
                <ExpandLess fontSize="small" />
              ) : (
                <ExpandMore fontSize="small" />
              )}
            </button>
          </div>
          {showSize ? (
            <ul className="size-list">
              {sizeOrder.map((size) => (
                <li key={size}>
                  <label>
                    <input
                      type="checkbox"
                      checked={selectedSizes.includes(size)}
                      onChange={(event) => toggleFilter(setSelectedSizes, size, event.target.checked)}
                    />
                    {productSizeLabels[size]}
                  </label>
                </li>
              ))}
            </ul>
          ) : null}
          <div>
            <p>Showing {listings.length} results</p>
          </div>
        </div>
        <div id="products-list">
          {listings.length ? (
            listings.map(({ groupKey, product, sizes }) => {
              const cartInput = cartInputs[product.id] ?? initialCartInput;
              const isAdding = pendingProductId === product.id;
              return (
                <div className="products-container" key={groupKey}>
                  <Link className="product-detail" to={`/products/${product.id}`}>
                    <div className="product-image-box">
                      {product.inventory <= 0 ? (
                        <span className="sold-out-icon">SOLD OUT</span>
                      ) : null}
                      <img
                        src={product.pic_url}
                        className="product-pic"
                        alt={product.name}
                      />
                    </div>
                    <div className="product-text-detail">
                      <h4>{product.name}</h4>
                    </div>
                  </Link>
                  <div className="product-size-and-price">
                    {sizes.length > 1 ? (
                      <label>
                        Size
                        <select
                          aria-label={`Size for ${product.name}`}
                          value={product.id}
                          disabled={isAdding}
                          onChange={(event) => {
                            const variantId = Number(event.target.value);
                            setSelectedVariants((current) => ({
                              ...current,
                              [groupKey]: variantId,
                            }));
                          }}
                        >
                          {sizes.map((variant) => (
                            <option key={variant.id} value={variant.id}>
                              {productSizeLabels[variant.size] ?? variant.size}
                              {variant.inventory <= 0 ? ' (Sold out)' : ''}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <h5>Size: {productSizeLabels[product.size] ?? product.size}</h5>
                    )}
                    <h3 className="important-product-detail">{product.price}</h3>
                  </div>
                  {product.inventory > 0 && token ? (
                    <div className="add-cart-container loader-container">
                      <div className="add-shopping-cart-icon-container">
                        <button
                          type="button"
                          className="product-cart-toggle"
                          aria-label={`Add ${product.name} to cart`}
                          aria-expanded={cartInput.show}
                          disabled={isAdding}
                          onClick={() => updateCartInput(product.id, { show: !cartInput.show })}
                        >
                          <AddShoppingCart className="add-shopping-cart-icon" />
                        </button>
                        {cartInput.show ? <p>How many to add?</p> : null}
                      </div>
                      {cartInput.show ? (
                        <form
                          className="show-cart-input"
                          onSubmit={(event) => handleCartInputSubmit(event, product)}
                        >
                          <input
                            aria-label="Quantity"
                            type="number"
                            min="1"
                            step="1"
                            required
                            value={cartInput.amount}
                            disabled={isAdding}
                            onChange={(event) =>
                              updateCartInput(product.id, { amount: event.target.value, error: '' })
                            }
                          />
                          <button
                            type="submit"
                            className="cart-button"
                            disabled={pendingProductId !== null || !cart?.items}
                          >
                            Add
                          </button>
                        </form>
                      ) : null}
                      {cartInput.error ? (
                        <p className="cart-warning" role="alert">{cartInput.error}</p>
                      ) : null}
                      {isAdding ? (
                        <div className="spinner-container">
                          <Oval
                            className="loading-spinner"
                            height="2em"
                            width="2em"
                            color="#db7c5a"
                            ariaLabel="Adding to cart"
                            secondaryColor="#db7c5a"
                            strokeWidth={20}
                            strokeWidthSecondary={20}
                          />
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  {user.is_admin ? (
                    <div className="admin-product-card">
                      <div id="product-inventory">
                        <p>Inventory: {product.inventory}</p>
                      </div>
                      <div className="product-buttons-container">
                        <button
                          className="product-button"
                          onClick={() => {
                            setSelectedProduct({
                              product_id: product.id,
                              name: product.name,
                              description: product.description,
                              price: product.price,
                              pic_url: product.pic_url,
                              inventory: product.inventory,
                            });
                            navigate(`/products/edit/${product.id}`);
                          }}
                        >
                          Edit
                        </button>
                        <button
                          className="product-button"
                          onClick={() => {
                            removeProduct(product.id);
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })
          ) : (
            <p>No matching product</p>
          )}
        </div>
      </div>
    </div>
  );
}

export default Products;
