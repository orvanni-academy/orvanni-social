const express = require('express');
const router = express.Router();
const { v4: uuid } = require('uuid');
const pool = require('../db/pool');
const { auth } = require('../middleware/auth');
const ai = require('../services/ai');

// POST /api/finance/transactions — registra lançamento
router.post('/transactions', auth, async (req, res) => {
  const { type, category, amount, currency = 'USD', description, date } = req.body;
  if (!type || !amount) return res.status(400).json({ error: 'Tipo e valor são obrigatórios.' });
  if (!['income', 'expense'].includes(type))
    return res.status(400).json({ error: 'Tipo deve ser income ou expense.' });

  try {
    const { rows } = await pool.query(
      `INSERT INTO transactions (id, user_id, type, category, amount, currency, description, date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [uuid(), req.user.id, type, category, amount, currency, description, date || new Date()]
    );
    res.status(201).json({ transaction: rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/finance/transactions — lista lançamentos com filtros
router.get('/transactions', auth, async (req, res) => {
  const { type, category, from, to, limit = 30, offset = 0 } = req.query;
  try {
    let q = 'SELECT * FROM transactions WHERE user_id=$1';
    const params = [req.user.id];
    if (type)     { params.push(type);     q += ` AND type=$${params.length}`; }
    if (category) { params.push(category); q += ` AND category=$${params.length}`; }
    if (from)     { params.push(from);     q += ` AND date>=$${params.length}`; }
    if (to)       { params.push(to);       q += ` AND date<=$${params.length}`; }
    q += ` ORDER BY date DESC, created_at DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(limit, offset);

    const { rows } = await pool.query(q, params);
    res.json({ transactions: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/finance/transactions/:id
router.delete('/transactions/:id', auth, async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      'DELETE FROM transactions WHERE id=$1 AND user_id=$2',
      [req.params.id, req.user.id]
    );
    if (!rowCount) return res.status(404).json({ error: 'Lançamento não encontrado.' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/finance/summary — resumo do período com IA
router.get('/summary', auth, async (req, res) => {
  const { period = 'week' } = req.query;
  const interval = period === 'month' ? '1 month' : '7 days';

  try {
    const { rows: txs } = await pool.query(
      `SELECT type, category, COALESCE(SUM(amount),0) as total, currency
       FROM transactions
       WHERE user_id=$1 AND date >= NOW() - INTERVAL '${interval}'
       GROUP BY type, category, currency`,
      [req.user.id]
    );

    const income   = txs.filter(t => t.type === 'income').reduce((s, t) => s + +t.total, 0);
    const expenses = txs.filter(t => t.type === 'expense').reduce((s, t) => s + +t.total, 0);
    const currency = txs[0]?.currency || 'USD';

    const categories = txs
      .filter(t => t.type === 'expense')
      .map(t => ({ category: t.category, total: +t.total }));

    const insight = await ai.generateFinanceSummary({ income, expenses, categories, currency });

    res.json({ income, expenses, balance: income - expenses, currency, categories, insight });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/finance/overview — números rápidos pro dashboard
router.get('/overview', auth, async (req, res) => {
  try {
    const [today, month] = await Promise.all([
      pool.query(
        `SELECT
           COALESCE(SUM(CASE WHEN type='income'  THEN amount ELSE 0 END),0) as income,
           COALESCE(SUM(CASE WHEN type='expense' THEN amount ELSE 0 END),0) as expenses
         FROM transactions WHERE user_id=$1 AND date=CURRENT_DATE`,
        [req.user.id]
      ),
      pool.query(
        `SELECT
           COALESCE(SUM(CASE WHEN type='income'  THEN amount ELSE 0 END),0) as income,
           COALESCE(SUM(CASE WHEN type='expense' THEN amount ELSE 0 END),0) as expenses
         FROM transactions WHERE user_id=$1
         AND DATE_TRUNC('month',date)=DATE_TRUNC('month',NOW())`,
        [req.user.id]
      ),
    ]);

    res.json({ today: today.rows[0], month: month.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
