const express = require('express');
const router = express.Router();
const { createProduct, getProduct, restockInventory } = require('../controllers/productController');

router.get('/:id/get-product',getProduct);
router.post('/create-product',createProduct);
router.patch('/:id/add-inv',restockInventory);

module.exports=router;