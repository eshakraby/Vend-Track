const express = require('express');
const { getMonitoringOverview } = require('../controllers/monitoringController');
const { authenticateToken } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);
router.get('/', getMonitoringOverview);

module.exports = router;
