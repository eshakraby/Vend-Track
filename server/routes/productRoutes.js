const express = require('express');
const {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  updateProductPrice,
  deleteProduct,
} = require('../controllers/productController');
const { authenticateToken } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);
router.get('/', getAllProducts);
router.get('/:id', getProductById);
router.post('/', createProduct);
router.put('/:id', updateProduct);
router.patch('/:id/price', updateProductPrice);
router.delete('/:id', deleteProduct);

module.exports = router;
