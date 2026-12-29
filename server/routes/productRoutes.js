const express = require('express');
const {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  updateProductPrice,
  deleteProduct,
} = require('../controllers/productController');
const { authenticateToken, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);
router.get('/', getAllProducts);
router.get('/:id', getProductById);
router.post('/', requireAdmin, createProduct);
router.put('/:id', requireAdmin, updateProduct);
router.patch('/:id/price', requireAdmin, updateProductPrice);
router.delete('/:id', requireAdmin, deleteProduct);

module.exports = router;
