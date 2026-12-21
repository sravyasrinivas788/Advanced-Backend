exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE inventory (
      product_id INTEGER PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
      stock_count INTEGER NOT NULL CHECK (stock_count >= 0),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
};

exports.down = (pgm) => {
  pgm.sql(`DROP TABLE inventory;`);
};
