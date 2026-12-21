exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE orders (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      status VARCHAR(20) NOT NULL DEFAULT 'pending_payment'
        CHECK (status IN ('pending_payment', 'paid', 'failed', 'fulfilled', 'cancelled')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE INDEX idx_orders_user_id ON orders(user_id);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`DROP TABLE orders;`);
};
