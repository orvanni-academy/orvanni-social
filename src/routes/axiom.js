const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const axiom = require('../services/axiom');
const pool = require('../db/pool');

// POST /api/axiom/chat
// Envia uma mensagem e recebe resposta do AXIOM
router.post('/chat', auth, async (req, res) => {
  const { messages } = req.body;

  if (!messages || !Array.isArray(messages) || !messages.length) {
    return res.status(400).json({ error: 'Envie um array de mensagens.' });
  }

  // limita histórico a últimas 20 mensagens pra não explodir o contexto
  const trimmed = messages.slice(-20);

  try {
    const reply = await axiom.chat({
      messages: trimmed,
      userContext: {
        name: req.user.name,
        niche: req.user.niche,
        plan: req.user.plan,
      },
    });

    res.json({ message: reply });
  } catch (err) {
    console.error('AXIOM chat error:', err);
    res.status(500).json({ error: 'AXIOM fora do ar por um segundo. Tenta de novo.' });
  }
});

// GET /api/axiom/suggestions
// Retorna sugestões contextuais do dia (baseadas nos dados do usuário)
router.get('/suggestions', auth, async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];

    const [checkin, meals, transactions] = await Promise.all([
      pool.query('SELECT * FROM checkins WHERE user_id=$1 AND date=$2', [req.user.id, today]),
      pool.query('SELECT COALESCE(SUM(calories),0) as total FROM meals WHERE user_id=$1 AND date=$2', [req.user.id, today]),
      pool.query('SELECT COALESCE(SUM(amount),0) as total FROM transactions WHERE user_id=$1 AND type=$2 AND date=$3', [req.user.id, 'income', today]),
    ]);

    const ci = checkin.rows[0];
    const suggestions = [];

    if (!ci || !ci.did_content)
      suggestions.push({ type: 'content', text: 'Você ainda não gerou conteúdo hoje. Bora?' });
    if (!ci || !ci.did_health)
      suggestions.push({ type: 'health', text: `${meals.rows[0].total} kcal registradas. Meta batida?` });
    if (!ci || !ci.did_finance)
      suggestions.push({ type: 'finance', text: 'Nenhum lançamento financeiro hoje. Registra agora.' });
    if (!ci || !ci.did_business)
      suggestions.push({ type: 'business', text: 'Confere as vendas de hoje — tem algo novo?' });

    res.json({ suggestions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
