exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE products (
      id SERIAL PRIMARY KEY,
      sku VARCHAR(64) UNIQUE NOT NULL,
      name VARCHAR(255) NOT NULL,
      price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE INDEX idx_products_sku ON products(sku);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`DROP TABLE products;`);
};
