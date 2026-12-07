const client = require('../db/client');
const [baseline, sharedAccounts] = require('../db/migrations');

it('resets storefront profiles and carts while retaining the product catalog', async () => {
  const db = await client.connect();
  try {
    await db.query('BEGIN');
    await db.query('DROP TABLE cart_products, carts, products, categories, users');
    await baseline.up(db);
    const { rows: [category] } = await db.query(
      'INSERT INTO categories (category_name) VALUES ($1) RETURNING *', ['Candle'],
    );
    const { rows: [product] } = await db.query(
      `INSERT INTO products (name, description, price, pic_url, size, inventory, category_id,
                             color, fragrance, stripe_product_id, stripe_price_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      ['Alpine', 'Pine and citrus', '$11.00', '/alpine.png', 'S', 3, category.id, 'Green', 'Pine',
        'prod_legacy', 'price_legacy'],
    );
    const { rows: [user] } = await db.query(
      'INSERT INTO users (username, password, email, name) VALUES ($1, $2, $3, $4) RETURNING id',
      ['legacy', 'legacy-password', 'legacy@example.com', 'Legacy'],
    );
    const { rows: [cart] } = await db.query('INSERT INTO carts (user_id) VALUES ($1) RETURNING id', [user.id]);
    await db.query('INSERT INTO cart_products (cart_id, product_id, quantity) VALUES ($1, $2, $3)', [
      cart.id, product.id, 1,
    ]);

    await sharedAccounts.up(db);

    expect((await db.query('SELECT * FROM categories')).rows).toEqual([category]);
    expect((await db.query('SELECT * FROM products')).rows).toEqual([product]);
    expect((await db.query('SELECT * FROM carts')).rows).toEqual([]);
    expect((await db.query('SELECT * FROM cart_products')).rows).toEqual([]);
    const { rows: profiles, fields } = await db.query('SELECT * FROM users');
    expect(profiles).toEqual([]);
    expect(fields.map(({ name }) => name)).toEqual(['id', 'username', 'email', 'name', 'is_admin', 'is_active']);
  } finally {
    await db.query('ROLLBACK');
    db.release();
  }
});
