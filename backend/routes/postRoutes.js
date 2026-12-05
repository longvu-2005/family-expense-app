const express = require('express');
const router = express.Router();
const postController = require('../controllers/postController');
const { optionalAuthMiddleware } = require('../middleware/authMiddleware');
const { uploadPostMedia } = require('../middleware/uploadMiddleware');

router.get('/', optionalAuthMiddleware, postController.getPosts);
router.post('/', optionalAuthMiddleware, uploadPostMedia, postController.createPost);
router.post('/:id/like', optionalAuthMiddleware, postController.toggleLike);
router.post('/:id/comment', optionalAuthMiddleware, postController.addComment);

module.exports = router;
