const {pool} =require('../db')

async function createProduct(req,res){
    const{sku, name, priceCents, initialStock}=req.body;
    if (!sku || !name || priceCents == null || initialStock == null) {
    return res.status(400).json({ error: 'sku, name, priceCents and initialStock are required' });
  }
  if (priceCents < 0 || initialStock < 0) {
    return res.status(400).json({ error: 'priceCents and initialStock must be >= 0' });
  }
  const client= await pool.connect();
  try{
    await client.query('BEGIN')
    const productResult=await client.query(
        'INSERT INTO products (sku, name, price_cents) VALUES ($1, $2, $3) RETURNING id, sku, name, price_cents, created_at',
      [sku, name, priceCents]
    );
    const product=productResult.rows[0];
    await client.query(
        'INSERT INTO inventory (product_id, stock_count) VALUES ($1, $2)',
      [product.id, initialStock]

    );
    await client.query('COMMIT');
    return res.status(201).json({...product,stockCount: initialStock});


    
  }
  catch(err){
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(409).json({ error: `sku '${sku}' already exists` });
    }

    console.error('createProduct failed:', err);
    return res.status(500).json({ error: 'Failed to create product' });

  }
  finally{
    client.release();
  }


}

async function getProduct(req,res) {
    const {id}=req.params;
     const { rows } = await pool.query(
    `SELECT p.id, p.sku, p.name, p.price_cents, p.created_at, i.stock_count
     FROM products p
     JOIN inventory i ON i.product_id = p.id
     WHERE p.id = $1`,
    [id]
  );

  if (rows.length === 0) {
    return res.status(404).json({ error: 'Product not found' });
  }

  return res.json(rows[0]);
}


async function restockInventory(req, res) {
  const { id } = req.params;
  const { quantity } = req.body;

  if (quantity == null || quantity <= 0) {
    return res.status(400).json({ error: 'quantity must be a positive number' });
  }

  
  const { rows } = await pool.query(
    'UPDATE inventory SET stock_count = stock_count + $1, updated_at = now() WHERE product_id = $2 RETURNING product_id, stock_count',
    [quantity, id]
  );

  if (rows.length === 0) {
    return res.status(404).json({ error: 'Product has no inventory record' });
  }

  return res.json(rows[0]);
}


module.exports={restockInventory,createProduct,getProduct}
    


