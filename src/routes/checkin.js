const express = require('express');
const router = express.Router();
const { v4: uuid } = require('uuid');
const pool = require('../db/pool');
const { auth } = require('../middleware/auth');

// POST /api/checkin — registra ou atualiza o check-in do dia
router.post('/', auth, async (req, res) => {
  const { did_content, did_business, did_finance, did_health, notes } = req.body;
  const today = new Date().toISOString().split('T')[0];

  try {
    // busca streak do dia anterior
    const prev = await pool.query(
      `SELECT streak_days FROM checkins WHERE user_id=$1 AND date=($2::date - INTERVAL '1 day')`,
      [req.user.id, today]
    );
    const prevStreak = prev.rows[0]?.streak_days || 0;

    // calcula novo streak
    const allDone = did_content && did_business && did_finance && did_health;
    const newStreak = allDone ? prevStreak + 1 : prevStreak;

    const { rows } = await pool.query(
      `INSERT INTO checkins (id, user_id, date, did_content, did_business, did_finance, did_health, streak_days, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (user_id, date) DO UPDATE SET
         did_content=$4, did_business=$5, did_finance=$6, did_health=$7,
         streak_days=$8, notes=$9
       RETURNING *`,
      [uuid(), req.user.id, today,
       did_content || false, did_business || false, did_finance || false, did_health || false,
       newStreak, notes || null]
    );

    res.json({ checkin: rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/checkin/today — checkin de hoje
router.get('/today', auth, async (req, res) => {
  const today = new Date().toISOString().split('T')[0];
  try {
    const { rows } = await pool.query(
      'SELECT * FROM checkins WHERE user_id=$1 AND date=$2',
      [req.user.id, today]
    );

    // se não tem checkin hoje, retorna estado vazio
    const checkin = rows[0] || {
      did_content: false, did_business: false,
      did_finance: false, did_health: false,
      streak_days: 0, date: today,
    };

    res.json({ checkin });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/checkin/history — histórico dos últimos 30 dias
router.get('/history', auth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM checkins WHERE user_id=$1
       AND date >= NOW() - INTERVAL '30 days'
       ORDER BY date DESC`,
      [req.user.id]
    );

    const streak = rows[0]?.streak_days || 0;
    const totalDays = rows.length;
    const perfectDays = rows.filter(c =>
      c.did_content && c.did_business && c.did_finance && c.did_health
    ).length;

    res.json({ history: rows, streak, totalDays, perfectDays });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/checkin/leaderboard — top streaks (futuro: ranking global)
router.get('/leaderboard', auth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.name, c.streak_days FROM checkins c
       JOIN users u ON u.id = c.user_id
       WHERE c.date = CURRENT_DATE
       ORDER BY c.streak_days DESC LIMIT 10`
    );
    res.json({ leaderboard: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
