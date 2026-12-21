const express=require('express')
const router=express.Router();
const {createOrder,getOrder}=require('../controllers/orderController')

router.post('/neworder',createOrder);
router.get('/:id',getOrder)

module.exports=router;