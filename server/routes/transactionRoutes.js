const express = require('express');
const {
  getTransactions,
  getTransactionById,
  createTransaction,
  cancelTransaction,
} = require('../controllers/transactionController');
const { authenticateToken, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);
router.get('/', getTransactions);
router.get('/:id', getTransactionById);
router.post('/', requireAdmin, createTransaction);
router.patch('/:id/cancel', requireAdmin, cancelTransaction);

module.exports = router;
