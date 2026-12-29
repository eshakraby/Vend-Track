const express = require('express');
const {
  getInventory,
  getLowStockAlerts,
  getInventoryLogs,
  updateInventoryStock,
} = require('../controllers/inventoryController');
const { authenticateToken, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);
router.get('/', getInventory);
router.get('/alerts', getLowStockAlerts);
router.get('/logs', getInventoryLogs);
router.post('/update', requireAdmin, updateInventoryStock);

module.exports = router;
