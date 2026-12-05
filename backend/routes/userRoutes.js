const express = require('express');
const router = express.Router();
const userProfileController = require('../controllers/userProfileController');
const { optionalAuthMiddleware } = require('../middleware/authMiddleware');

router.get('/:userId/profile', optionalAuthMiddleware, userProfileController.getUserProfile);

module.exports = router;
