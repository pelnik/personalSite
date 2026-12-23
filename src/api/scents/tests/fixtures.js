const client = require('../db/client');
const { dropTables, createTables } = require('../db/seed');
const { createUser, createCategory } = require('../db');
const { stampMigrations } = require('../../migrations');

// A small, known data set, for the API tests and the e2e seed. The real seed
// creates 100 products and calls Stripe for every one, so this builds the
// tables from it and inserts fixtures directly. `accounts` comes from
// seedAccounts().
async function createFixtures(accounts) {
  await dropTables();
  await createTables();

  await createUser({
    id: accounts.sandra.id,
    username: 'sandra',
    name: 'sandra',
    email: 'sandra@email.com',
    is_admin: true,
  });
  await createUser({
    id: accounts.glamgal.id,
    username: 'glamgal',
    name: 'Joshua',
    email: 'joshua@email.com',
  });

  await createCategory({ category_name: 'Candle' });
  await createCategory({ category_name: 'Diffuser' });

  // Inserted directly, because createProduct() creates a Stripe product first.
  await client.query(`
    INSERT INTO products(name, description, price, pic_url, size, inventory, category_id, color, fragrance, stripe_product_id, stripe_price_id)
    VALUES
      ('Blue Jasmine', 'Floral and green', '$10.99', '/Media/Candle 1.jpg', 'S', 3, 1, 'Blue', 'Jasmine', 'prod_fixture_1', 'price_fixture_1'),
      ('Cedar Smoke', 'Warm and woody', '$24.50', '/Media/Candle 2.jpg', 'L', 5, 1, 'Brown', 'Cedar', 'prod_fixture_2', 'price_fixture_2'),
      ('Sea Breeze', 'Fresh and salty', '$15.00', '/Media/Diffuser 1.jpg', 'M', 2, 2, 'White', 'Ocean', 'prod_fixture_3', 'price_fixture_3');
  `);

  await stampMigrations('scents');
}

module.exports = { createFixtures };
