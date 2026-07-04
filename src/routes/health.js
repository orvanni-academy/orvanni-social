const express = require('express');
const router = express.Router();
const { v4: uuid } = require('uuid');
const multer = require('multer');
const fs = require('fs');
const pool = require('../db/pool');
const { auth } = require('../middleware/auth');
const ai = require('../services/ai');

const upload = multer({
  dest: 'uploads/',
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/'))
      return cb(new Error('Apenas imagens são aceitas.'));
    cb(null, true);
  },
});

// POST /api/health/meals/photo — analisa foto de comida com IA
router.post('/meals/photo', auth, upload.single('photo'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Nenhuma imagem enviada.' });

  try {
    const imageBuffer = fs.readFileSync(req.file.path);
    const imageBase64 = imageBuffer.toString('base64');
    const result = await ai.analyzeFoodPhoto(imageBase64, req.file.mimetype);

    // limpa o arquivo temporário
    fs.unlinkSync(req.file.path);

    // salva a refeição automaticamente
    const { meal_type = 'other', date } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO meals (id, user_id, meal_type, description, calories, protein_g, carbs_g, fat_g, ai_raw, date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [
        uuid(), req.user.id, meal_type,
        result.description,
        result.calories, result.protein_g, result.carbs_g, result.fat_g,
        JSON.stringify(result),
        date || new Date(),
      ]
    );

    res.json({ meal: rows[0], analysis: result });
  } catch (err) {
    if (req.file?.path) fs.unlinkSync(req.file.path).catch(() => {});
    res.status(500).json({ error: err.message });
  }
});

// POST /api/health/meals — registra refeição manual
router.post('/meals', auth, async (req, res) => {
  const { meal_type, description, calories, protein_g, carbs_g, fat_g, date } = req.body;
  if (!description) return res.status(400).json({ error: 'Descrição da refeição é obrigatória.' });

  try {
    const { rows } = await pool.query(
      `INSERT INTO meals (id, user_id, meal_type, description, calories, protein_g, carbs_g, fat_g, date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [uuid(), req.user.id, meal_type || 'other', description,
       calories, protein_g, carbs_g, fat_g, date || new Date()]
    );
    res.status(201).json({ meal: rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/health/meals — lista refeições do dia
router.get('/meals', auth, async (req, res) => {
  const { date } = req.query;
  const targetDate = date || new Date().toISOString().split('T')[0];

  try {
    const { rows } = await pool.query(
      `SELECT * FROM meals WHERE user_id=$1 AND date=$2 ORDER BY created_at ASC`,
      [req.user.id, targetDate]
    );

    const totals = rows.reduce((acc, m) => ({
      calories:  acc.calories  + (m.calories  || 0),
      protein_g: acc.protein_g + (m.protein_g || 0),
      carbs_g:   acc.carbs_g  + (m.carbs_g   || 0),
      fat_g:     acc.fat_g    + (m.fat_g      || 0),
    }), { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });

    res.json({ meals: rows, totals, date: targetDate });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/health/meals/:id
router.delete('/meals/:id', auth, async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      'DELETE FROM meals WHERE id=$1 AND user_id=$2',
      [req.params.id, req.user.id]
    );
    if (!rowCount) return res.status(404).json({ error: 'Refeição não encontrada.' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/health/summary — resumo semanal de macros
router.get('/summary', auth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT
         date,
         COALESCE(SUM(calories),0)  as calories,
         COALESCE(SUM(protein_g),0) as protein_g,
         COALESCE(SUM(carbs_g),0)   as carbs_g,
         COALESCE(SUM(fat_g),0)     as fat_g
       FROM meals WHERE user_id=$1 AND date >= NOW() - INTERVAL '7 days'
       GROUP BY date ORDER BY date ASC`,
      [req.user.id]
    );
    res.json({ week: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
