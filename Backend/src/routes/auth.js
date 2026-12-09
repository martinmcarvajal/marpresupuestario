const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db'); // Ajustá esta ruta si tu pool está en otro archivo (ej: ../config/db)

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_key';

function signToken(userId) {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: '7d' });
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { name, business_name, email, password, phone, default_notes } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Nombre, email y contraseña son obligatorios' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [normalizedEmail]);

    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Ya existe una cuenta con ese email' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const result = await pool.query(
      `INSERT INTO users (name, business_name, email, password_hash, phone, default_notes)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, business_name, email, phone, default_notes, created_at`,
      [
        name.trim(),
        business_name ? business_name.trim() : null,
        normalizedEmail,
        passwordHash,
        phone ? phone.trim() : null,
        default_notes ? default_notes.trim() : null,
      ]
    );

    const user = result.rows[0];
    const token = signToken(user.id);

    return res.status(201).json({ token, user });
  } catch (error) {
    console.error('Error en /register:', error);
    return res.status(500).json({ error: 'Error al registrar usuario' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email y contraseña obligatorios' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const result = await pool.query(
      `SELECT id, name, business_name, email, password_hash, phone, default_notes
       FROM users
       WHERE email = $1`,
      [normalizedEmail]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);

    if (!validPassword) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    delete user.password_hash;
    const token = signToken(user.id);

    return res.json({ token, user });
  } catch (error) {
    console.error('Error en /login:', error);
    return res.status(500).json({ error: 'Error al iniciar sesión' });
  }
});

module.exports = router;