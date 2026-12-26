require('dotenv').config();
const express = require('express');
const app = require('./src/app');

const PORT = process.env.PORT || 3000;

app.use(express.json());

app.post('/api/contact', async (req, res) => {
  const { name, email, message } = req.body || {};

  if (!name || !email || !message) {
    return res.status(400).json({ ok: false, error: 'Completá todos los campos.' });
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Mar Presupuestario <noreplay@marpresupuestario.com.ar>',
        to: [process.env.GMAIL_USER],
        reply_to: email,
        subject: `Nuevo mensaje de contacto — ${name}`,
        text: `Nombre: ${name}\nCorreo: ${email}\n\nMensaje:\n${message}`,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('Error de Resend:', data);
      return res.status(500).json({ ok: false, error: 'No se pudo enviar el correo.' });
    }

    return res.json({ ok: true });
  } catch (error) {
    console.error('Error enviando correo de contacto:', error);
    return res.status(500).json({ ok: false, error: 'No se pudo enviar el correo.' });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});