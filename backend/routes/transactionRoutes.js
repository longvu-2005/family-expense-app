const express = require('express');
const router = express.Router();
const transactionController = require('../controllers/transactionController');
const authMiddleware = require('../middleware/authMiddleware');
const { optionalAuthMiddleware } = authMiddleware;

// Lấy danh sách nhóm khả dụng cho người dùng
router.get('/groups', optionalAuthMiddleware, transactionController.getAvailableGroups);

// Lấy danh sách giao dịch / hóa đơn trong nhóm
router.get('/', optionalAuthMiddleware, transactionController.getTransactions);

// Lưu giao dịch sau khi người dùng kiểm tra & xác nhận
router.post('/', optionalAuthMiddleware, transactionController.createTransaction);

// Duyệt / Từ chối hóa đơn (Chỉ Role = 1 - Admin/Chủ hộ)
router.patch('/:id/status', authMiddleware, transactionController.updateTransactionStatus);

module.exports = router;
