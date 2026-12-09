const express = require('express');
const cors = require('cors');
const pool = require('./config/db');
const authRoutes = require('./routes/auth');
const requireAuth = require('./middleware/auth');
const quotesRoutes = require('./routes/quotes.routes');
const clientsRoutes = require('./routes/clients.routes');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
  res.json({
    message: 'API de Presupuestario activa',
    endpoints: ['/health', '/api/auth', '/api/quotes', '/api/clients'],
  });
});

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    console.error('Error en /health:', err);
    res.status(500).json({
      status: 'error',
      database: 'disconnected',
    });
  }
});

// Rutas públicas de registro y login
app.use('/api/auth', authRoutes);

// Rutas protegidas: exigen token JWT válido y exponen req.userId
app.use('/api/quotes', requireAuth, quotesRoutes);
app.use('/api/clients', requireAuth, clientsRoutes);

module.exports = app;