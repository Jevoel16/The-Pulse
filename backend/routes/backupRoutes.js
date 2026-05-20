const express = require('express');
const router = express.Router();
const controller = require('../controllers/backupController');

router.get('/', controller.getBackup);

module.exports = router;