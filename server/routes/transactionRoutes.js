const express = require('express');
const {
  getTransactions,
  getTransactionById,
  createTransaction,
  cancelTransaction,
} = require('../controllers/transactionController');
const { authenticateToken } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);
router.get('/', getTransactions);
router.get('/:id', getTransactionById);
router.post('/', createTransaction);
router.patch('/:id/cancel', cancelTransaction);

module.exports = router;
