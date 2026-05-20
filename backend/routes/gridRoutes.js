const express = require('express');

const router = express.Router();
const controller = require('../controllers/infrastructureController');

router.get('/impact/:nodeId', controller.getGridImpact);

module.exports = router;