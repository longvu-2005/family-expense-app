const express = require('express');
const router = express.Router();
const placeController = require('../controllers/placeController');
const { optionalAuthMiddleware } = require('../middleware/authMiddleware');

router.post('/', optionalAuthMiddleware, placeController.createSavedPlace);
router.get('/:groupId', optionalAuthMiddleware, placeController.getSavedPlacesByGroup);
router.delete('/:placeId', optionalAuthMiddleware, placeController.deleteSavedPlace);

module.exports = router;
