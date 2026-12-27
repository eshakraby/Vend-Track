const express = require('express');
const { getDashboardOverview } = require('../controllers/dashboardController');
const { authenticateToken } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);
router.get('/', getDashboardOverview);

module.exports = router;
