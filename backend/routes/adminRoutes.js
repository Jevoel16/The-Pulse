const express = require('express');
const router = express.Router();
const controller = require('../controllers/adminController');

router.get('/pending-engineers', controller.getPendingEngineers);
router.post('/approve-engineer/:id', controller.approveEngineer);

module.exports = router;