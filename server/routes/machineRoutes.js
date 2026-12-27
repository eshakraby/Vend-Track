const express = require('express');
const {
  getAllMachines,
  getMachineById,
  createMachine,
  updateMachine,
  updateMachineStatus,
  deleteMachine,
} = require('../controllers/machineController');
const { authenticateToken } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);
router.get('/', getAllMachines);
router.get('/:id', getMachineById);
router.post('/', createMachine);
router.put('/:id', updateMachine);
router.patch('/:id/status', updateMachineStatus);
router.delete('/:id', deleteMachine);

module.exports = router;
