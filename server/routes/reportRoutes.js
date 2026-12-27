const express = require('express');
const { getReportsOverview } = require('../controllers/reportController');
const { authenticateToken } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);
router.get('/overview', getReportsOverview);

module.exports = router;
