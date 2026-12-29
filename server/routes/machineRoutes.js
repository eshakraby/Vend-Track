const express = require('express');
const {
  getAllMachines,
  getMachineById,
  createMachine,
  updateMachine,
  updateMachineStatus,
  deleteMachine,
} = require('../controllers/machineController');
const { authenticateToken, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);
router.get('/', getAllMachines);
router.get('/:id', getMachineById);
router.post('/', requireAdmin, createMachine);
router.put('/:id', requireAdmin, updateMachine);
router.patch('/:id/status', requireAdmin, updateMachineStatus);
router.delete('/:id', requireAdmin, deleteMachine);

module.exports = router;
