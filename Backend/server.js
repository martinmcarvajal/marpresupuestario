require('dotenv').config();
const express = require('express');
const nodemailer = require('nodemailer');
const app = require('./src/app');

const PORT = process.env.PORT || 3000;

app.use(express.json());

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 587,
  secure: false, // STARTTLS en puerto 587
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD,
  },
  connectionTimeout: 10000, // 10 segundos máximo al conectar
});

app.post('/api/contact', async (req, res) => {
  const { name, email, message } = req.body || {};

  if (!name || !email || !message) {
    return res.status(400).json({ ok: false, error: 'Completá todos los campos.' });
  }

  try {
    await transporter.sendMail({
      from: `"Mar Presupuestario" <${process.env.GMAIL_USER}>`,
      to: process.env.GMAIL_USER,
      replyTo: email,
      subject: `Nuevo mensaje de contacto — ${name}`,
      text: `Nombre: ${name}\nCorreo: ${email}\n\nMensaje:\n${message}`,
    });

    return res.json({ ok: true });
  } catch (error) {
    console.error('Error enviando correo de contacto:', error);
    return res.status(500).json({ ok: false, error: 'No se pudo enviar el correo.' });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});