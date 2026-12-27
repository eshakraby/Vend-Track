const express = require('express');
const { getSettings, updateProfile, changePassword } = require('../controllers/settingsController');
const { authenticateToken } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);
router.get('/', getSettings);
router.put('/profile', updateProfile);
router.put('/password', changePassword);

module.exports = router;
