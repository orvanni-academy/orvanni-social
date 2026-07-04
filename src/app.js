require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const app = express();

// ── MIDDLEWARES GLOBAIS ─────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || '*',
  credentials: true,
}));

// webhook do Stripe precisa do body raw — registrar ANTES do json()
app.use('/api/business/webhook', express.raw({ type: 'application/json' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// rate limit global
app.use(rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 200,
  message: { error: 'Muitas requisições. Respira e tenta de novo em 15 minutos.' },
}));

// rate limit específico pra rotas de IA (mais pesadas)
const aiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 min
  max: 20,
  message: { error: 'Calma aí. Muitas chamadas de IA por minuto.' },
});

// ── ROTAS ──────────────────────────────────────────────────────────────────
app.use('/api/auth',     require('./routes/auth'));
app.use('/api/axiom',    aiLimiter, require('./routes/axiom'));
app.use('/api/content',  aiLimiter, require('./routes/content'));
app.use('/api/business', require('./routes/business'));
app.use('/api/finance',  require('./routes/finance'));
app.use('/api/health',   require('./routes/health'));
app.use('/api/checkin',  require('./routes/checkin'));

// ── FRONTEND ESTÁTICO (ORVANNI SOCIAL) ─────────────────────────────────────
app.use(express.static(path.join(__dirname, '..', 'public')));

// ── HEALTH CHECK ───────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    app: 'Orvanni OS',
    version: '1.0.0',
    ai: 'AXIOM online',
    time: new Date().toISOString(),
  });
});

// ── 404 ────────────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: 'Rota não encontrada.' });
});

// ── ERROR HANDLER ──────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Erro não tratado:', err);
  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'production'
      ? 'Erro interno. Tenta de novo.'
      : err.message,
  });
});

// ── START ──────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`
  ██████  ██████  ██    ██  █████  ███    ██ ███    ██ ██
 ██    ██ ██   ██ ██    ██ ██   ██ ████   ██ ████   ██ ██
 ██    ██ ██████  ██    ██ ███████ ██ ██  ██ ██ ██  ██ ██
 ██    ██ ██   ██  ██  ██  ██   ██ ██  ██ ██ ██  ██ ██ ██
  ██████  ██   ██   ████   ██   ██ ██   ████ ██   ████ ██

  🚀 Orvanni OS rodando na porta ${PORT}
  🤖 AXIOM ativo
  🌍 Ambiente: ${process.env.NODE_ENV || 'development'}
  `);
});

module.exports = app;
