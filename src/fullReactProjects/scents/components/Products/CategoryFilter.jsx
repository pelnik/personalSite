import React, { useState } from 'react';
import { createCategory } from '../../api-adapter';

function CategoryFilter({ token, user }) {
  const [showForm, setShowForm] = useState(false);
  const [category_name, setCategory_name] = useState('');
  const [error, setError] = useState('');

  async function postNewCategory() {
    try {
      if (user.is_admin) {
        const result = await createCategory(token, category_name);
        if (result.success) {
          setCategory_name('');
          setError('');
          setShowForm(!showForm);
        } else {
          setError(result.message);
        }
      } else {
        setError('You have to be an admin to add a new category.');
      }
    } catch (error) {
      console.error(error);
    }
  }

  return (
    <div>
      {user.is_admin ? (
        <button
          className="product-button category-button"
          onClick={() => {
            setShowForm(!showForm);
          }}
        >
          Add New Category
        </button>
      ) : null}
      {showForm ? (
        <div id="add-category-form">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              postNewCategory();
            }}
          >
            <label className="add-category-name">
              Name:
              <input
                id="add-category-input"
                type="text"
                name="category_name"
                value={category_name}
                onChange={(e) => {
                  setCategory_name(e.target.value);
                }}
              />
            </label>
            <div id="add-category-button">
              <button className="product-button category-submit" type="submit">
                Submit
              </button>
            </div>
          </form>
          {error ? (
            <p className="cart-warning" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default CategoryFilter;
