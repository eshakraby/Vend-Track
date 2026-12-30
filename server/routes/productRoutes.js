const express = require('express');
const {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  updateProductPrice,
  deleteProduct,
  uploadProductImage,
} = require('../controllers/productController');
const { authenticateToken, requireAdmin } = require('../middleware/authMiddleware');
const { handleProductImageUpload } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.use(authenticateToken);
router.get('/', getAllProducts);
router.post('/upload-image', requireAdmin, handleProductImageUpload, uploadProductImage);
router.get('/:id', getProductById);
router.post('/', requireAdmin, createProduct);
router.put('/:id', requireAdmin, updateProduct);
router.patch('/:id/price', requireAdmin, updateProductPrice);
router.delete('/:id', requireAdmin, deleteProduct);

module.exports = router;
