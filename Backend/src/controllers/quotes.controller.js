const pool = require('../config/db');

const sendQuoteEmail = async ({ toEmail, clientName, quote, items, summary }) => {
  const itemsText = items
    .map(
      (item) =>
        `- ${item.description}: ${item.quantity} x $${Number(item.unit_price).toFixed(2)}`
    )
    .join('\n');

  const fromEmail =
    process.env.RESEND_FROM_EMAIL || 'Mar Presupuestario <noreplyg@marpresupuestario.com.ar>';
  const replyToEmail = process.env.RESEND_REPLY_TO || undefined;

  const payload = {
    from: fromEmail,
    to: [toEmail],
    subject: `Presupuesto ${quote.quote_number} — ${quote.title}`,
    text: `Hola ${clientName || ''},\n\nTe enviamos el detalle del presupuesto "${quote.title}" (${quote.quote_number}):\n\n${itemsText}\n\nSubtotal: $${summary.subtotal}\nDescuento: $${summary.discount}\nTotal: $${summary.total}\n\n${quote.notes ? `Notas:\n${quote.notes}` : ''}`,
  };

  if (replyToEmail) {
    payload.reply_to = replyToEmail;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();

  if (!response.ok) {
    console.error('Error de Resend al enviar presupuesto:', data);
    return { sent: false, error: data };
  }

  return { sent: true, id: data.id };
};

const getAllQuotes = async (req, res) => {
  try {
    const query = `
      SELECT
        q.*,
        c.name AS client_name,
        c.company AS client_company,
        c.email AS client_email,
        c.phone AS client_phone
      FROM quotes q
      LEFT JOIN clients c ON q.client_id = c.id AND c.user_id = q.user_id
      WHERE q.user_id = $1
      ORDER BY q.id DESC
    `;
    const result = await pool.query(query, [req.userId]);
    res.json({
      count: result.rows.length,
      quotes: result.rows,
    });
  } catch (err) {
    console.error('Error al obtener presupuestos:', err);
    res.status(500).json({
      error: 'Error al consultar los presupuestos en la base de datos',
    });
  }
};

const createQuote = async (req, res) => {
  const {
    client_id = null,
    quote_number,
    title,
    status = 'draft',
    discount_type = 'amount',
    discount_value = 0,
    valid_until = null,
    notes = null,
    items = [],
  } = req.body;

  if (!title || !String(title).trim()) {
    return res.status(400).json({
      error: 'El campo title es obligatorio',
    });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      error: 'Debes enviar al menos un ítem en "items"',
    });
  }

  const normalizedDiscountType =
    discount_type === 'percent' ? 'percent' : 'amount';

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const hasClientId =
      client_id !== null && client_id !== undefined && client_id !== '';

    if (status !== 'draft' && !hasClientId) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        error: 'Debes asignar un cliente con email para enviar el presupuesto',
      });
    }

    let clientEmail = null;
    let clientName = null;

    if (hasClientId) {
      const clientCheck = await client.query(
        'SELECT id, name, email FROM clients WHERE id = $1 AND user_id = $2',
        [client_id, req.userId]
      );
      if (clientCheck.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: 'El client_id indicado no existe o no pertenece a tu usuario',
        });
      }
      clientEmail = clientCheck.rows[0].email;
      clientName = clientCheck.rows[0].name;

      if (
        status !== 'draft' &&
        (!clientEmail || !String(clientEmail).trim())
      ) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: 'El cliente seleccionado no tiene un email cargado para enviar el presupuesto',
        });
      }
    }

    const generatedQuoteNumber =
      quote_number && String(quote_number).trim()
        ? String(quote_number).trim()
        : `Q-${Date.now()}`;

    const insertQuoteQuery = `
      INSERT INTO quotes (
        user_id,
        client_id,
        quote_number,
        title,
        status,
        discount_type,
        discount_value,
        valid_until,
        notes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `;

    const quoteValues = [
      req.userId,
      client_id || null,
      generatedQuoteNumber,
      String(title).trim(),
      status,
      normalizedDiscountType,
      Number(discount_value) || 0,
      valid_until,
      notes,
    ];

    const quoteResult = await client.query(insertQuoteQuery, quoteValues);
    const createdQuote = quoteResult.rows[0];

    const insertedItems = [];
    let subtotal = 0;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const description = item.description ? String(item.description).trim() : '';
      const quantity = Number(item.quantity ?? 1);
      const unitPrice = Number(item.unit_price ?? 0);
      const position = item.position !== undefined ? Number(item.position) : i;

      if (!description) {
        throw new Error(`El ítem en posición ${i} no tiene descripción`);
      }
      if (Number.isNaN(quantity) || quantity <= 0) {
        throw new Error(`La cantidad del ítem "${description}" debe ser mayor a 0`);
      }
      if (Number.isNaN(unitPrice) || unitPrice < 0) {
        throw new Error(`El precio unitario del ítem "${description}" no puede ser negativo`);
      }

      subtotal += quantity * unitPrice;

      const insertItemQuery = `
        INSERT INTO quote_items (
          quote_id,
          description,
          quantity,
          unit_price,
          position
        )
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *
      `;

      const itemResult = await client.query(insertItemQuery, [
        createdQuote.id,
        description,
        quantity,
        unitPrice,
        position,
      ]);

      insertedItems.push(itemResult.rows[0]);
    }

    let discountAmount = 0;
    const numericDiscount = Number(discount_value) || 0;

    if (normalizedDiscountType === 'percent') {
      discountAmount = subtotal * (numericDiscount / 100);
    } else {
      discountAmount = numericDiscount;
    }

    const total = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));
    const summary = {
      subtotal: Number(subtotal.toFixed(2)),
      discount: Number(discountAmount.toFixed(2)),
      total,
    };

    await client.query('COMMIT');

    let emailResult = null;
    if (status !== 'draft' && clientEmail) {
      try {
        emailResult = await sendQuoteEmail({
          toEmail: String(clientEmail).trim(),
          clientName,
          quote: createdQuote,
          items: insertedItems,
          summary,
        });
      } catch (emailErr) {
        console.error('Fallo inesperado enviando mail del presupuesto:', emailErr);
        emailResult = { sent: false, error: emailErr.message };
      }
    }

    res.status(201).json({
      quote: createdQuote,
      items: insertedItems,
      summary,
      email: emailResult,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error al crear presupuesto (ROLLBACK ejecutado):', err);

    if (err.code === '23503') {
      return res.status(400).json({
        error: 'client_id o user_id no existe en su tabla correspondiente',
        detail: err.detail,
      });
    }

    if (err.code === '23505') {
      return res.status(409).json({
        error: 'Ya existe un registro con ese valor único (por ejemplo quote_number)',
        detail: err.detail,
      });
    }

    if (err.code === '23502') {
      return res.status(400).json({
        error: 'Falta completar una columna obligatoria en la base de datos',
        detail: err.detail,
      });
    }

    res.status(400).json({
      error: err.message || 'No se pudo crear el presupuesto',
    });
  } finally {
    client.release();
  }
};

const getQuoteById = async (req, res) => {
  const { id } = req.params;
  const quoteId = Number(id);

  if (!Number.isInteger(quoteId) || quoteId <= 0) {
    return res.status(400).json({
      error: 'El id del presupuesto debe ser un número entero positivo',
    });
  }

  try {
    const quoteQuery = `
      SELECT
        q.*,
        c.name AS client_name,
        c.company AS client_company,
        c.email AS client_email,
        c.phone AS client_phone
      FROM quotes q
      LEFT JOIN clients c ON q.client_id = c.id AND c.user_id = q.user_id
      WHERE q.id = $1 AND q.user_id = $2
    `;
    const quoteResult = await pool.query(quoteQuery, [quoteId, req.userId]);

    if (quoteResult.rows.length === 0) {
      return res.status(404).json({
        error: 'Presupuesto no encontrado',
      });
    }

    const quote = quoteResult.rows[0];

    const itemsQuery = `
      SELECT *
      FROM quote_items
      WHERE quote_id = $1
      ORDER BY position ASC, id ASC
    `;
    const itemsResult = await pool.query(itemsQuery, [quoteId]);
    const items = itemsResult.rows;

    const subtotal = items.reduce((acc, item) => {
      return acc + Number(item.quantity) * Number(item.unit_price);
    }, 0);

    const numericDiscount = Number(quote.discount_value) || 0;
    let discountAmount = 0;

    if (quote.discount_type === 'percent') {
      discountAmount = subtotal * (numericDiscount / 100);
    } else {
      discountAmount = numericDiscount;
    }

    const total = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));

    res.json({
      quote,
      items,
      summary: {
        subtotal: Number(subtotal.toFixed(2)),
        discount: Number(discountAmount.toFixed(2)),
        total,
      },
    });
  } catch (err) {
    console.error('Error al obtener presupuesto por id:', err);
    res.status(500).json({
      error: 'Error al consultar el presupuesto en la base de datos',
    });
  }
};

const updateQuote = async (req, res) => {
  const { id } = req.params;
  const quoteId = Number(id);

  if (!Number.isInteger(quoteId) || quoteId <= 0) {
    return res.status(400).json({
      error: 'El id del presupuesto debe ser un número entero positivo',
    });
  }

  const {
    client_id,
    quote_number,
    title,
    status,
    discount_type,
    discount_value,
    valid_until,
    notes,
  } = req.body;

  if (title !== undefined && !String(title).trim()) {
    return res.status(400).json({
      error: 'El campo title no puede estar vacío',
    });
  }

  try {
    const existingResult = await pool.query(
      'SELECT * FROM quotes WHERE id = $1 AND user_id = $2',
      [quoteId, req.userId]
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({
        error: 'Presupuesto no encontrado',
      });
    }

    const current = existingResult.rows[0];

    const updatedClientId =
      client_id !== undefined ? client_id || null : current.client_id;
    const updatedQuoteNumber =
      quote_number !== undefined && String(quote_number).trim()
        ? String(quote_number).trim()
        : current.quote_number;
    const updatedTitle =
      title !== undefined ? String(title).trim() : current.title;
    const updatedStatus =
      status !== undefined ? status : current.status;

    if (updatedStatus !== 'draft' && !updatedClientId) {
      return res.status(400).json({
        error: 'Debes asignar un cliente con email para enviar el presupuesto',
      });
    }

    let clientEmail = null;
    let clientName = null;

    if (updatedClientId) {
      const clientCheck = await pool.query(
        'SELECT id, name, email FROM clients WHERE id = $1 AND user_id = $2',
        [updatedClientId, req.userId]
      );
      if (clientCheck.rows.length === 0) {
        return res.status(400).json({
          error: 'El client_id indicado no existe o no pertenece a tu usuario',
        });
      }
      clientEmail = clientCheck.rows[0].email;
      clientName = clientCheck.rows[0].name;

      if (
        updatedStatus !== 'draft' &&
        (!clientEmail || !String(clientEmail).trim())
      ) {
        return res.status(400).json({
          error: 'El cliente seleccionado no tiene un email cargado para enviar el presupuesto',
        });
      }
    }

    const updatedDiscountType =
      discount_type !== undefined
        ? discount_type === 'percent'
          ? 'percent'
          : 'amount'
        : current.discount_type;
    const updatedDiscountValue =
      discount_value !== undefined
        ? Number(discount_value) || 0
        : Number(current.discount_value) || 0;
    const updatedValidUntil =
      valid_until !== undefined ? valid_until : current.valid_until;
    const updatedNotes =
      notes !== undefined ? notes : current.notes;

    const updateQuery = `
      UPDATE quotes
      SET
        client_id = $1,
        quote_number = $2,
        title = $3,
        status = $4,
        discount_type = $5,
        discount_value = $6,
        valid_until = $7,
        notes = $8
      WHERE id = $9 AND user_id = $10
      RETURNING *
    `;

    const updateResult = await pool.query(updateQuery, [
      updatedClientId,
      updatedQuoteNumber,
      updatedTitle,
      updatedStatus,
      updatedDiscountType,
      updatedDiscountValue,
      updatedValidUntil,
      updatedNotes,
      quoteId,
      req.userId,
    ]);

    const updatedQuote = updateResult.rows[0];

    let emailResult = null;
    if (updatedStatus !== 'draft' && clientEmail) {
      try {
        const itemsResult = await pool.query(
          'SELECT * FROM quote_items WHERE quote_id = $1 ORDER BY position ASC, id ASC',
          [quoteId]
        );
        const items = itemsResult.rows;

        const subtotal = items.reduce((acc, item) => {
          return acc + Number(item.quantity) * Number(item.unit_price);
        }, 0);

        let discountAmount = 0;
        if (updatedDiscountType === 'percent') {
          discountAmount = subtotal * (updatedDiscountValue / 100);
        } else {
          discountAmount = updatedDiscountValue;
        }

        const total = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));
        const summary = {
          subtotal: Number(subtotal.toFixed(2)),
          discount: Number(discountAmount.toFixed(2)),
          total,
        };

        emailResult = await sendQuoteEmail({
          toEmail: String(clientEmail).trim(),
          clientName,
          quote: updatedQuote,
          items,
          summary,
        });
      } catch (emailErr) {
        console.error('Fallo inesperado enviando mail del presupuesto:', emailErr);
        emailResult = { sent: false, error: emailErr.message };
      }
    }

    return res.json({
      quote: updatedQuote,
      email: emailResult,
    });
  } catch (err) {
    console.error('Error al actualizar presupuesto:', err);

    if (err.code === '23503') {
      return res.status(400).json({
        error: 'client_id no existe en la tabla clients',
        detail: err.detail,
      });
    }

    if (err.code === '23505') {
      return res.status(409).json({
        error: 'Ya existe un presupuesto con ese quote_number',
        detail: err.detail,
      });
    }

    return res.status(500).json({
      error: 'Error al actualizar el presupuesto en la base de datos',
    });
  }
};

const deleteQuote = async (req, res) => {
  const { id } = req.params;
  const quoteId = Number(id);

  if (!Number.isInteger(quoteId) || quoteId <= 0) {
    return res.status(400).json({
      error: 'El id del presupuesto debe ser un número entero positivo',
    });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const quoteCheck = await client.query(
      'SELECT id FROM quotes WHERE id = $1 AND user_id = $2',
      [quoteId, req.userId]
    );

    if (quoteCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'Presupuesto no encontrado',
      });
    }

    await client.query('DELETE FROM quote_items WHERE quote_id = $1', [quoteId]);

    const result = await client.query(
      'DELETE FROM quotes WHERE id = $1 AND user_id = $2 RETURNING id, quote_number, title',
      [quoteId, req.userId]
    );

    await client.query('COMMIT');

    return res.json({
      message: 'Presupuesto eliminado correctamente',
      deleted: result.rows[0],
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error al eliminar presupuesto:', err);
    return res.status(500).json({
      error: 'Error al eliminar el presupuesto en la base de datos',
    });
  } finally {
    client.release();
  }
};

module.exports = {
  getAllQuotes,
  createQuote,
  getQuoteById,
  updateQuote,
  deleteQuote,
};