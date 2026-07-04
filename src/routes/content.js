const express = require('express');
const router = express.Router();
const { v4: uuid } = require('uuid');
const pool = require('../db/pool');
const { auth, requirePro } = require('../middleware/auth');
const ai = require('../services/ai');

// POST /api/content/ideas — gera ideias via IA
router.post('/ideas', auth, async (req, res) => {
  const { platform, format, tone, topic } = req.body;
  if (!platform || !format || !topic)
    return res.status(400).json({ error: 'Plataforma, formato e tema são obrigatórios.' });

  try {
    const user = await pool.query('SELECT niche, tone FROM users WHERE id=$1', [req.user.id]);
    const { niche, tone: userTone } = user.rows[0];

    const result = await ai.generateContentIdeas({ platform, format, tone, topic, userNiche: niche, userTone });

    const { rows } = await pool.query(
      `INSERT INTO content_ideas (id, user_id, platform, format, tone, topic, ideas)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [uuid(), req.user.id, platform, format, tone, topic, JSON.stringify(result.ideas)]
    );

    res.json({ idea: rows[0], ideas: result.ideas });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/content/ideas — lista ideias salvas
router.get('/ideas', auth, async (req, res) => {
  const { platform, bookmarked, limit = 20, offset = 0 } = req.query;
  try {
    let q = 'SELECT * FROM content_ideas WHERE user_id=$1';
    const params = [req.user.id];
    if (platform) { params.push(platform); q += ` AND platform=$${params.length}`; }
    if (bookmarked === 'true') q += ' AND bookmarked=true';
    q += ` ORDER BY created_at DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(limit, offset);

    const { rows } = await pool.query(q, params);
    res.json({ ideas: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/content/ideas/:id/bookmark
router.patch('/ideas/:id/bookmark', auth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `UPDATE content_ideas SET bookmarked = NOT bookmarked
       WHERE id=$1 AND user_id=$2 RETURNING id, bookmarked`,
      [req.params.id, req.user.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Ideia não encontrada.' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/content/script — gera script completo pra um hook
router.post('/script', auth, async (req, res) => {
  const { hook, topic, format, duration = 30, ideaId } = req.body;
  if (!hook || !topic) return res.status(400).json({ error: 'Hook e tema são obrigatórios.' });

  try {
    const user = await pool.query('SELECT tone FROM users WHERE id=$1', [req.user.id]);
    const result = await ai.generateVideoScript({ hook, topic, format, duration, userTone: user.rows[0].tone });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/content/video — cria job de geração de vídeo
router.post('/video', auth, requirePro, async (req, res) => {
  const { ideaId, mode, script, format = 'reels', duration = 30 } = req.body;
  if (!mode || !script) return res.status(400).json({ error: 'Modo e script são obrigatórios.' });

  // modos: 'text_animated' | 'avatar' | 'ai_generated'
  const validModes = ['text_animated', 'avatar', 'ai_generated'];
  if (!validModes.includes(mode))
    return res.status(400).json({ error: `Modo inválido. Use: ${validModes.join(', ')}` });

  try {
    const { rows } = await pool.query(
      `INSERT INTO videos (id, user_id, idea_id, mode, script, status)
       VALUES ($1,$2,$3,$4,$5,'processing') RETURNING *`,
      [uuid(), req.user.id, ideaId || null, mode, script]
    );

    // aqui entra a chamada pra API externa (HeyGen, Runway, ffmpeg)
    // por ora retorna o job criado — o worker processa em background
    res.status(202).json({
      video: rows[0],
      message: 'Vídeo em processamento. Você será notificado quando estiver pronto.',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/content/videos — lista vídeos do usuário
router.get('/videos', auth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM videos WHERE user_id=$1 ORDER BY created_at DESC LIMIT 30',
      [req.user.id]
    );
    res.json({ videos: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
