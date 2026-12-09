const pool = require('../config/db');

const getAllClients = async (req, res) => {
  try {
    const query = `
      SELECT id, user_id, name, email, phone, company, created_at
      FROM clients
      WHERE user_id = $1
      ORDER BY id DESC
    `;
    const result = await pool.query(query, [req.userId]);
    res.json({
      count: result.rows.length,
      clients: result.rows,
    });
  } catch (err) {
    console.error('Error al obtener clientes:', err);
    res.status(500).json({
      error: 'Error al consultar los clientes en la base de datos',
    });
  }
};

const getClientById = async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query(
      `SELECT id, user_id, name, email, phone, company, created_at
       FROM clients
       WHERE id = $1 AND user_id = $2`,
      [id, req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Cliente no encontrado' });
    }

    return res.json({ client: result.rows[0] });
  } catch (err) {
    console.error('Error en getClientById:', err);
    return res.status(500).json({ error: 'Error al obtener el cliente' });
  }
};

const createClient = async (req, res) => {
  const {
    name,
    email = null,
    phone = null,
    company = null,
  } = req.body;

  if (!name || !String(name).trim()) {
    return res.status(400).json({
      error: 'El campo name es obligatorio',
    });
  }

  const normalizedName = String(name).trim().slice(0, 120);
  const normalizedEmail =
    email && String(email).trim() ? String(email).trim().slice(0, 160) : null;
  const normalizedPhone =
    phone && String(phone).trim() ? String(phone).trim().slice(0, 50) : null;
  const normalizedCompany =
    company && String(company).trim()
      ? String(company).trim().slice(0, 150)
      : null;

  try {
    const insertQuery = `
      INSERT INTO clients (
        user_id,
        name,
        email,
        phone,
        company
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, user_id, name, email, phone, company, created_at
    `;

    const values = [
      req.userId,
      normalizedName,
      normalizedEmail,
      normalizedPhone,
      normalizedCompany,
    ];

    const result = await pool.query(insertQuery, values);

    res.status(201).json({
      client: result.rows[0],
    });
  } catch (err) {
    console.error('Error al crear cliente:', err);

    if (err.code === '23503') {
      return res.status(400).json({
        error: 'El usuario asociado no existe',
        detail: err.detail,
      });
    }

    if (err.code === '23505') {
      return res.status(409).json({
        error: 'Ya existe un cliente con ese dato único',
        detail: err.detail,
      });
    }

    if (err.code === '23502') {
      return res.status(400).json({
        error: 'Falta completar una columna obligatoria en clients',
        detail: err.detail,
      });
    }

    res.status(500).json({
      error: 'No se pudo crear el cliente',
    });
  }
};

const updateClient = async (req, res) => {
  const { id } = req.params;
  const { name, email, phone, company } = req.body;

  try {
    const existing = await pool.query(
      `SELECT id, user_id, name, email, phone, company, created_at
       FROM clients
       WHERE id = $1 AND user_id = $2`,
      [id, req.userId]
    );

    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Cliente no encontrado' });
    }

    const current = existing.rows[0];
    const updatedName =
      name !== undefined && String(name).trim()
        ? String(name).trim().slice(0, 120)
        : current.name;
    const updatedEmail =
      email !== undefined
        ? email && String(email).trim()
          ? String(email).trim().slice(0, 160)
          : null
        : current.email;
    const updatedPhone =
      phone !== undefined
        ? phone && String(phone).trim()
          ? String(phone).trim().slice(0, 50)
          : null
        : current.phone;
    const updatedCompany =
      company !== undefined
        ? company && String(company).trim()
          ? String(company).trim().slice(0, 150)
          : null
        : current.company;

    const result = await pool.query(
      `UPDATE clients
       SET name = $1, email = $2, phone = $3, company = $4
       WHERE id = $5 AND user_id = $6
       RETURNING id, user_id, name, email, phone, company, created_at`,
      [updatedName, updatedEmail, updatedPhone, updatedCompany, id, req.userId]
    );

    return res.json({
      message: 'Cliente actualizado correctamente',
      client: result.rows[0],
    });
  } catch (err) {
    console.error('Error en updateClient:', err);
    return res.status(500).json({ error: 'Error al actualizar el cliente' });
  }
};

const deleteClient = async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query(
      `DELETE FROM clients
       WHERE id = $1 AND user_id = $2
       RETURNING id, name`,
      [id, req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Cliente no encontrado' });
    }

    return res.json({
      message: 'Cliente eliminado correctamente',
      deleted: result.rows[0],
    });
  } catch (err) {
    if (err.code === '23503') {
      return res.status(409).json({
        error: 'No se puede eliminar el cliente porque tiene presupuestos asociados',
      });
    }

    console.error('Error en deleteClient:', err);
    return res.status(500).json({ error: 'Error al eliminar el cliente' });
  }
};

module.exports = {
  getAllClients,
  getClientById,
  createClient,
  updateClient,
  deleteClient,
};