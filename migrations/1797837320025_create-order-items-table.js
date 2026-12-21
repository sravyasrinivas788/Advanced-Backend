exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE order_items (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      quantity INTEGER NOT NULL CHECK (quantity > 0)
    );

    CREATE INDEX idx_order_items_order_id ON order_items(order_id);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`DROP TABLE order_items;`);
};
