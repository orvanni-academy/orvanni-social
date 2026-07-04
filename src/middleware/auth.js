const jwt = require('jsonwebtoken');
const pool = require('../db/pool');

async function auth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token não fornecido.' });
  }

  const token = header.split(' ')[1];
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const { rows } = await pool.query(
      'SELECT id, name, email, plan FROM users WHERE id = $1',
      [payload.userId]
    );
    if (!rows.length) return res.status(401).json({ error: 'Usuário não encontrado.' });
    req.user = rows[0];
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token inválido ou expirado.' });
  }
}

function requirePro(req, res, next) {
  if (req.user.plan === 'free') {
    return res.status(403).json({
      error: 'Recurso disponível apenas no plano pago.',
      upgrade: true,
    });
  }
  next();
}

module.exports = { auth, requirePro };
