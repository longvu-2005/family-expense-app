const express = require('express');
const router = express.Router();
const receiptController = require('../controllers/receiptController');
const { uploadReceiptImage } = require('../middleware/uploadMiddleware');

// Endpoint chính theo chuẩn mới: POST /api/receipts/scan
router.post('/receipts/scan', uploadReceiptImage, receiptController.scanReceipt);

// Giữ alias tương thích ngược: POST /api/scan-receipt
router.post('/scan-receipt', uploadReceiptImage, receiptController.scanReceipt);

module.exports = router;
