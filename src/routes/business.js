const express = require('express');
const router = express.Router();
const { v4: uuid } = require('uuid');
const pool = require('../db/pool');
const { auth } = require('../middleware/auth');
const ai = require('../services/ai');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

// POST /api/business/products — cria produto
router.post('/products', auth, async (req, res) => {
  const { name, description, price, currency = 'USD', audience } = req.body;
  if (!name || !price) return res.status(400).json({ error: 'Nome e preço são obrigatórios.' });

  try {
    // cria produto e preço no Stripe
    const stripeProduct = await stripe.products.create({ name, description });
    const stripePrice = await stripe.prices.create({
      product: stripeProduct.id,
      unit_amount: Math.round(price * 100),
      currency: currency.toLowerCase(),
    });

    // gera copy de vendas com IA
    const copy = await ai.generateSalesCopy({ productName: name, description, price, currency, audience });

    const { rows } = await pool.query(
      `INSERT INTO business_products (id, user_id, name, description, price, currency, stripe_price_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [uuid(), req.user.id, name, description, price, currency, stripePrice.id]
    );

    res.status(201).json({ product: rows[0], copy });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/business/products — lista produtos
router.get('/products', auth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM business_products WHERE user_id=$1 AND active=true ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json({ products: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/business/checkout/:productId — gera link de checkout Stripe
router.post('/checkout/:productId', auth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM business_products WHERE id=$1 AND user_id=$2',
      [req.params.productId, req.user.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Produto não encontrado.' });

    const product = rows[0];
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [{ price: product.stripe_price_id, quantity: 1 }],
      mode: 'payment',
      success_url: `${process.env.APP_URL}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.APP_URL}/checkout/cancel`,
      metadata: { product_id: product.id, seller_id: req.user.id },
    });

    // salva url no produto
    await pool.query('UPDATE business_products SET checkout_url=$1 WHERE id=$2', [session.url, product.id]);

    res.json({ checkoutUrl: session.url, sessionId: session.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/business/webhook — webhook Stripe (registra venda)
router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return res.status(400).json({ error: `Webhook error: ${err.message}` });
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const { product_id, seller_id } = session.metadata;

    await pool.query(
      `INSERT INTO sales (id, user_id, product_id, buyer_email, amount, currency, stripe_session_id, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'paid')`,
      [uuid(), seller_id, product_id, session.customer_email,
       session.amount_total / 100, session.currency.toUpperCase(), session.id]
    );

    await pool.query(
      'UPDATE business_products SET sales_count = sales_count + 1 WHERE id=$1',
      [product_id]
    );
  }

  res.json({ received: true });
});

// GET /api/business/sales — histórico de vendas
router.get('/sales', auth, async (req, res) => {
  const { limit = 20, offset = 0 } = req.query;
  try {
    const { rows } = await pool.query(
      `SELECT s.*, p.name as product_name FROM sales s
       JOIN business_products p ON p.id = s.product_id
       WHERE s.user_id=$1 ORDER BY s.created_at DESC LIMIT $2 OFFSET $3`,
      [req.user.id, limit, offset]
    );

    const totals = await pool.query(
      `SELECT COALESCE(SUM(amount),0) as total, COUNT(*) as count
       FROM sales WHERE user_id=$1 AND status='paid'`,
      [req.user.id]
    );

    res.json({ sales: rows, totals: totals.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/business/dashboard — resumo do negócio
router.get('/dashboard', auth, async (req, res) => {
  try {
    const [today, month, products] = await Promise.all([
      pool.query(
        `SELECT COALESCE(SUM(amount),0) as revenue, COUNT(*) as sales
         FROM sales WHERE user_id=$1 AND status='paid' AND DATE(created_at)=CURRENT_DATE`,
        [req.user.id]
      ),
      pool.query(
        `SELECT COALESCE(SUM(amount),0) as revenue, COUNT(*) as sales
         FROM sales WHERE user_id=$1 AND status='paid'
         AND DATE_TRUNC('month',created_at)=DATE_TRUNC('month',NOW())`,
        [req.user.id]
      ),
      pool.query(
        'SELECT COUNT(*) as count FROM business_products WHERE user_id=$1 AND active=true',
        [req.user.id]
      ),
    ]);

    res.json({
      today: today.rows[0],
      month: month.rows[0],
      products: products.rows[0],
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
