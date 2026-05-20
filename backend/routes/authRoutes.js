const express = require('express');
const router = express.Router();
const controller = require('../controllers/authController');

router.post('/qr-login', controller.qrLogin);
router.post('/login', controller.passwordLogin);
router.post('/register-engineer', controller.registerEngineer);

module.exports = router;