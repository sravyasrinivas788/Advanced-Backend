const{pool}=require('../db');

async function createOrder(req,res){
    const {userId,items}=req.body;
    if (!userId || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'userId and a non-empty items array are required' });
    }
    const sortedItems=[...items].sort((a,b)=>a.productId-b.productId);
    const client=await pool.connect();
    try{
        await client.query('BEGIN');
        for(const{productId,quantity} of sortedItems){
            if (!productId || !quantity || quantity <= 0) {
        throw { status: 400, message: `Invalid item: ${JSON.stringify({ productId, quantity })}` };

        }
    
    const{rows}=await client.query(
        'SELECT stock_count from inventory WHERE product_id=$1 FOR UPDATE',[productId]

    );
    if (rows.length === 0) {
        throw { status: 404, message: `Product ${productId} has no inventory record` };
      }
    const {stock_count}=rows[0];
    if (stock_count < quantity) {
        throw { status: 409, message: `Product ${productId} is out of stock (have ${stock_count}, need ${quantity})` };
      }
    await client.query('UPDATE inventory SET stock_count=stock_count-$1,updated_at=now() WHERE product_id=$2',[quantity,productId]);
        };
    const orderResult=await client.query(
        `INSERT INTO orders (user_id, status) VALUES ($1, 'pending_payment') RETURNING id, status, created_at`,
      [userId]
    );

    const order=orderResult.rows[0];
    for(const{productId,quantity} of sortedItems){
        await client.query(
            'INSERT INTO order_items (order_id, product_id, quantity) VALUES ($1, $2, $3)',
        [order.id, productId, quantity]
        );
    }
    await client.query('COMMIT');
    return res.status(201).json({
        id: order.id,
      status: order.status,
      createdAt: order.created_at,
      items: sortedItems,

    });
}
catch(err){
    await client.query('ROLLBACK');
    if(err.status){
         return res.status(err.status).json({ error: err.message });

    }
    console.error('createOrder failed:', err);
    return res.status(500).json({ error: 'Failed to create order' });

}
finally{
    client.release();
}
}


async function getOrder(req,res){
    const {id}=req.params;
    const orderResult=await pool.query(
        'SELECT id, user_id, status, created_at FROM orders WHERE id = $1',[id]
    
    );
    if(orderResult.rows.length==0){
        return res.status(404).json({ error: 'Order not found' });
    }
    const itemResult=await pool.query(
        'SELECT product_id, quantity FROM order_items WHERE order_id = $1',
    [id]
    );
    return res.json({
        ...orderResult.rows[0],
        items: itemResult.rows
    });
    

}
module.exports={getOrder,createOrder};