const express = require('express');
const router = express.Router();
const controller = require('../controllers/infrastructureController');

router.get('/graph', controller.getGraph);
router.post('/stress-test', controller.stressTest);
router.post('/simulate', controller.simulateMaintenance);
router.post('/reset', controller.resetInfrastructure);
router.post('/', controller.createAsset);
router.put('/:id', controller.updateAsset);
router.delete('/:id', controller.deleteAsset);
router.post('/connection', controller.upsertConnection);
router.post('/pathfind', controller.pathfind);
router.get('/:id/dependencies', controller.dependencySearch);
router.post('/:id/status', controller.setStatus);
router.get('/export/all', controller.exportGraph);

module.exports = router;
