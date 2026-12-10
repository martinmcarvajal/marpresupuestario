CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  business_name VARCHAR(150),
  email VARCHAR(160) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  phone VARCHAR(50),
  default_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS clients (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160),
  phone VARCHAR(50),
  company VARCHAR(150),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS quotes (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  quote_number VARCHAR(40) NOT NULL,
  title VARCHAR(180) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'sent', 'approved', 'rejected')),
  discount_type VARCHAR(10) NOT NULL DEFAULT 'amount'
    CHECK (discount_type IN ('amount', 'percent')),
  discount_value NUMERIC(12, 2) NOT NULL DEFAULT 0
    CHECK (discount_value >= 0),
  valid_until DATE,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS quote_items (
  id SERIAL PRIMARY KEY,
  quote_id INTEGER NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  description VARCHAR(255) NOT NULL,
  quantity NUMERIC(12, 2) NOT NULL DEFAULT 1
    CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0
    CHECK (unit_price >= 0),
  position INTEGER NOT NULL DEFAULT 0
);

alter user postgres with password 'martin';

select * from quotes

INSERT INTO clients (name) VALUES ('Cliente de prueba') RETURNING id;

select * from users;

INSERT INTO users (name, business_name, email, password_hash, phone, default_notes)
VALUES (
  'Martín Carvajal',
  'Estudio de Sonido',
  'martin.prueba@example.com',
  'hash_de_prueba_123',
  '+54 3541 000000',
  'Presupuesto válido por 15 días.'
)
RETURNING id, name, email;

insert into clients (name) Values ('cliente demo')
returning id, name;