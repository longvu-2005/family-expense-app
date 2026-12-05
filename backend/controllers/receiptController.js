const fs = require('fs/promises');
const { scanReceiptWithGemini, ReceiptScanError } = require('../services/geminiReceiptService');

/**
 * POST /api/receipts/scan
 * Nhận ảnh hóa đơn qua Multer, gọi Gemini 2.5 Flash (responseSchema) bóc tách JSON chuẩn.
 */
exports.scanReceipt = async (req, res) => {
    const uploadedFile = req.file;

    if (!uploadedFile) {
        return res.status(400).json({
            success: false,
            message: 'Vui lòng tải lên ảnh hóa đơn (trường file: receipt).'
        });
    }

    try {
        const extractedData = await scanReceiptWithGemini(
            uploadedFile.path,
            uploadedFile.mimetype || 'image/jpeg'
        );

        const receiptImageUrl = `/uploads/receipts/${uploadedFile.filename}`;

        return res.status(200).json({
            success: true,
            message: 'Quét và trích xuất dữ liệu hóa đơn thành công!',
            data: {
                ...extractedData,
                receiptImageUrl
            }
        });
    } catch (err) {
        // Dọn file tạm nếu quét thất bại hoặc ảnh không đọc được
        if (uploadedFile?.path) {
            await fs.unlink(uploadedFile.path).catch(() => {});
        }

        if (err instanceof ReceiptScanError) {
            return res.status(err.statusCode).json({
                success: false,
                message: err.message
            });
        }

        console.error('Lỗi khi quét hóa đơn:', err);
        return res.status(500).json({
            success: false,
            message: 'Đã xảy ra lỗi khi quét hóa đơn: ' + (err.message || 'Lỗi không xác định')
        });
    }
};
