const express=require('express')
const app=express()
const ordersRouter=require('./routes/orders')
const productRouter=require('./routes/products')
app.use(express.json())

app.get('/health',(req,res)=>res.json({status:"ok"}));
app.use('/orders',ordersRouter);
app.use('/products',productRouter)

module.exports=app;