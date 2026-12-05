const express = require('express');
const router = express.Router();
const storyController = require('../controllers/storyController');
const { optionalAuthMiddleware } = require('../middleware/authMiddleware');
const { uploadStoryMedia } = require('../middleware/uploadMiddleware');

router.get('/', optionalAuthMiddleware, storyController.getActiveStories);
router.post('/', optionalAuthMiddleware, uploadStoryMedia, storyController.createStory);

module.exports = router;
