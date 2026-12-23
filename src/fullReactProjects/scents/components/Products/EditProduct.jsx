import React, { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { updateProduct } from '../../api-adapter';

// The product comes from the store page, so it's missing after a refresh.
function EditProduct(props) {
  const { product_id } = useParams();

  return props.selectedProduct.product_id === Number(product_id) ? (
    <EditProductForm {...props} />
  ) : (
    <Navigate to="/scents" replace />
  );
}

function EditProductForm({ token, user, selectedProduct, setSelectedProduct }) {
  const [name, setName] = useState(selectedProduct.name);
  const [description, setDescription] = useState(selectedProduct.description);
  const [price, setPrice] = useState(selectedProduct.price.replace('$', ''));
  const [pic_url, setPic_url] = useState(selectedProduct.pic_url);
  const [inventory, setInventory] = useState(selectedProduct.inventory);
  const product_id = Number(selectedProduct.product_id);
  const [error, setError] = useState('');

  const navigate = useNavigate();

  async function updateSelectedProduct(
    name,
    description,
    price,
    pic_url,
    inventory
  ) {
    try {
      if (user.is_admin) {
        if (price < 0.01 || inventory < 1) {
          if (price < 0.01) {
            setError('The price must be higher than $0.');
          }
          if (inventory < 1) {
            setError('The inventory must be higher than 0.');
          }
        } else {
          const result = await updateProduct(
            token,
            product_id,
            name,
            description,
            price,
            pic_url,
            inventory
          );
          if (result.success) {
            setSelectedProduct({});
            navigate('/scents', { replace: true });
          }
        }
      } else {
        setError('You have to be an admin to edit a product.');
      }
    } catch (error) {
      console.error(error);
    }
  }
  return (
    <div className="new-product-form-container">
      <h1 className="pageTitle">Edit Product</h1>
      <form
        className="product-form"
        onSubmit={(e) => {
          e.preventDefault();
          updateSelectedProduct(name, description, price, pic_url, inventory);
        }}
      >
        <label className="formLabel">
          Name:
          <textarea
            id="textBox"
            type="text"
            name="name"
            value={name}
            required
            onChange={(e) => {
              setName(e.target.value);
            }}
          />
        </label>

        <label className="formLabel">
          Description:
          <textarea
            id="textBox"
            type="text"
            name="description"
            value={description}
            required
            onChange={(e) => {
              setDescription(e.target.value);
            }}
          />
        </label>

        <label className="formLabel">
          Price: $
          <input
            id="textBox"
            type="number"
            name="price"
            value={price}
            min="0.00"
            step="0.01"
            required
            onChange={(e) => {
              setPrice(e.target.value);
            }}
          />
        </label>

        <label className="formLabel">
          Picture (url):
          <textarea
            id="textBox"
            type="url"
            name="pic_url"
            value={pic_url}
            required
            onChange={(e) => {
              setPic_url(e.target.value);
            }}
          />
        </label>

        <label className="formLabel">
          Inventory:
          <input
            id="textBox"
            type="number"
            name="inventory"
            value={inventory}
            min="0"
            required
            onChange={(e) => {
              setInventory(e.target.value);
            }}
          />
        </label>
        <button type="submit" className="Button">
          Submit
        </button>
      </form>
      {error === '' ? null : <p className="error">{error}</p>}
    </div>
  );
}

export default EditProduct;
