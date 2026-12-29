const express = require('express');
const { getSettings, updateProfile, changePassword } = require('../controllers/settingsController');
const { authenticateToken, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);
router.get('/', getSettings);
router.put('/profile', requireAdmin, updateProfile);
router.put('/password', requireAdmin, changePassword);

module.exports = router;
