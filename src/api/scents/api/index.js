const express = require('express');
const scentsRouter = express.Router();
const { ensureProfile } = require('../db');
const { authenticate } = require('../../auth');

scentsRouter.use(authenticate(ensureProfile));

// GET /api/health
scentsRouter.get('/health', async (req, res, next) => {
  res.send({
    message: 'All is well',
  });
});

// ROUTER: /api/users
const usersRouter = require('./users');
scentsRouter.use('/users', usersRouter);

// ROUTER: /api/carts
const cartsRouter = require('./carts');
scentsRouter.use('/carts', cartsRouter);

// ROUTER: /api/products
const productsRouter = require('./products');
scentsRouter.use('/products', productsRouter);

// ROUTER: /api/carts_products_router
const cartProductsRouter = require('./cart_products');
scentsRouter.use('/cart_products', cartProductsRouter);

// ROUTER: /api/categoriesRouter
const categoriesRouter = require('./categories');
scentsRouter.use('/categories', categoriesRouter);

module.exports = scentsRouter;
