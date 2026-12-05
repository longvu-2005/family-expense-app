const express = require('express');
const router = express.Router();
const friendController = require('../controllers/friendController');
const { optionalAuthMiddleware } = require('../middleware/authMiddleware');

router.get('/search', optionalAuthMiddleware, friendController.searchUsers);
router.post('/request', optionalAuthMiddleware, friendController.sendFriendRequest);
router.put('/respond', optionalAuthMiddleware, friendController.respondFriendRequest);
router.get('/list', optionalAuthMiddleware, friendController.getFriendsList);

module.exports = router;
