// Applied migrations are immutable. Add schema changes as new entries.
module.exports = [{
  id: '001-baseline',
  async up(db) {
    await db.query(`
      CREATE TABLE IF NOT EXISTS users(
        id SERIAL PRIMARY KEY,
        username VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        name VARCHAR(255) NOT NULL,
        is_admin BOOLEAN NOT NULL DEFAULT false,
        is_active BOOLEAN NOT NULL DEFAULT true
      );
      CREATE TABLE IF NOT EXISTS categories(
        id SERIAL PRIMARY KEY,
        category_name VARCHAR(255) UNIQUE NOT NULL
      );
      CREATE TABLE IF NOT EXISTS carts(
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id),
        is_active BOOLEAN NOT NULL DEFAULT true,
        status VARCHAR(255) NOT NULL DEFAULT 'Created'
      );
      CREATE TABLE IF NOT EXISTS products(
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        price MONEY NOT NULL,
        pic_url VARCHAR(255) NOT NULL,
        size VARCHAR(1) NOT NULL,
        inventory INTEGER NOT NULL,
        category_id INTEGER REFERENCES categories(id),
        color VARCHAR(255) NOT NULL,
        fragrance VARCHAR(255) NOT NULL,
        stripe_product_id VARCHAR(255) UNIQUE NOT NULL,
        stripe_price_id VARCHAR(255) UNIQUE NOT NULL,
        UNIQUE(name, size)
      );
      CREATE TABLE IF NOT EXISTS cart_products(
        id SERIAL PRIMARY KEY,
        cart_id INTEGER REFERENCES carts(id),
        product_id INTEGER REFERENCES products(id),
        quantity INTEGER NOT NULL,
        UNIQUE(cart_id, product_id)
      );
    `);
  },
}, {
  id: '002-shared-accounts',
  async up(db) {
    await db.query(`
      DELETE FROM cart_products;
      DELETE FROM carts;
      DROP TABLE users CASCADE;
      CREATE TABLE users(
        id INTEGER PRIMARY KEY,
        username VARCHAR(255) UNIQUE NOT NULL,
        email VARCHAR(255) UNIQUE,
        name VARCHAR(255) NOT NULL,
        is_admin BOOLEAN NOT NULL DEFAULT false,
        is_active BOOLEAN NOT NULL DEFAULT true
      );
      ALTER TABLE carts ADD CONSTRAINT carts_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id);
    `);
  },
}];
