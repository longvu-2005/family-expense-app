const fs = require('fs/promises');
const { GoogleGenAI, Type } = require('@google/genai');

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

const ALLOWED_CATEGORIES = [
    'Ăn uống',
    'Mua sắm',
    'Hóa đơn',
    'Di chuyển',
    'Y tế',
    'Khác'
];

const receiptResponseSchema = {
    type: Type.OBJECT,
    properties: {
        storeName: {
            type: Type.STRING,
            description: 'Tên cửa hàng, siêu thị hoặc đơn vị bán trên hóa đơn. Nếu không rõ hoặc ảnh không đọc được thì ghi "Không xác định".'
        },
        totalAmount: {
            type: Type.NUMBER,
            description: 'Tổng số tiền thanh toán cuối cùng (chỉ lấy số thuần túy, bỏ dấu phẩy/chấm ngăn cách hàng nghìn). Trả về 0 nếu không đọc được.'
        },
        transactionDate: {
            type: Type.STRING,
            description: 'Ngày trên hóa đơn theo định dạng YYYY-MM-DD. Nếu hóa đơn không ghi ngày, lấy ngày hiện tại.'
        },
        category: {
            type: Type.STRING,
            enum: ALLOWED_CATEGORIES,
            description: 'Danh mục chi tiêu phù hợp nhất với nội dung hóa đơn.'
        },
        items: {
            type: Type.ARRAY,
            description: 'Danh sách các món hàng/dịch vụ chi tiết đọc được từ hóa đơn (tùy chọn).',
            items: {
                type: Type.OBJECT,
                properties: {
                    name: {
                        type: Type.STRING,
                        description: 'Tên món hàng hoặc dịch vụ'
                    },
                    quantity: {
                        type: Type.NUMBER,
                        description: 'Số lượng (mặc định là 1 nếu không ghi rõ)'
                    },
                    price: {
                        type: Type.NUMBER,
                        description: 'Thành tiền hoặc đơn giá của món hàng (chỉ lấy số)'
                    }
                },
                required: ['name', 'price']
            }
        }
    },
    required: ['storeName', 'totalAmount', 'transactionDate', 'category']
};

class ReceiptScanError extends Error {
    constructor(message, statusCode = 500) {
        super(message);
        this.name = 'ReceiptScanError';
        this.statusCode = statusCode;
    }
}

const getTodayVN = () => {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
};

const normalizeAmount = (value) => {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return Math.max(0, Math.round(value));
    }
    if (typeof value === 'string') {
        const digits = value.replace(/[^\d.-]/g, '');
        const parsed = Number(digits);
        return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
    }
    return 0;
};

const normalizeDate = (value, fallbackDate) => {
    if (typeof value !== 'string') return fallbackDate;
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        const parsed = new Date(`${trimmed}T00:00:00`);
        if (!Number.isNaN(parsed.getTime())) {
            return trimmed;
        }
    }
    return fallbackDate;
};

const normalizeCategory = (value) => {
    if (typeof value !== 'string') return 'Khác';
    const clean = value.trim();
    if (ALLOWED_CATEGORIES.includes(clean)) return clean;
    if (clean.toLowerCase().includes('điện') || clean.toLowerCase().includes('nước')) {
        return 'Hóa đơn';
    }
    return 'Khác';
};

const normalizeItems = (items) => {
    if (!Array.isArray(items)) return [];
    return items
        .filter((item) => item && typeof item.name === 'string' && item.name.trim())
        .map((item) => ({
            name: item.name.trim(),
            quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
            price: normalizeAmount(item.price)
        }));
};

/**
 * Gọi Gemini 2.5 Flash với Structured Output (responseSchema) để bóc tách dữ liệu từ ảnh hóa đơn.
 * @param {string} filePath Đường dẫn file ảnh đã lưu trên đĩa
 * @param {string} mimeType MIME type của ảnh
 */
async function scanReceiptWithGemini(filePath, mimeType = 'image/jpeg') {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'API_Key_Gemini_Cua_Ban') {
        throw new ReceiptScanError(
            'Chưa cấu hình GEMINI_API_KEY hợp lệ trong file backend/.env.',
            503
        );
    }

    const imageBuffer = await fs.readFile(filePath);
    const base64Image = imageBuffer.toString('base64');
    const today = getTodayVN();

    const ai = new GoogleGenAI({ apiKey });

    const prompt = [
        'Bạn là hệ thống OCR tài chính chuyên bóc tách hóa đơn bán lẻ, siêu thị, nhà hàng và hóa đơn dịch vụ tại Việt Nam.',
        `Ngày hiện tại (múi giờ Việt Nam): ${today}.`,
        'Hãy phân tích kỹ hình ảnh đính kèm và trích xuất chính xác:',
        '1. storeName: Tên cửa hàng/đơn vị bán. Nếu không rõ ghi "Không xác định".',
        '2. totalAmount: Tổng số tiền thanh toán cuối cùng (ưu tiên dòng Tổng cộng / Thành tiền / Total / Thanh toán). Chỉ trả về số, bỏ hoàn toàn dấu phẩy, dấu chấm phân cách hàng nghìn và đơn vị tiền tệ.',
        `3. transactionDate: Ngày in trên hóa đơn theo định dạng YYYY-MM-DD. Nếu hóa đơn không có ngày thì dùng ${today}.`,
        `4. category: Chọn đúng 1 trong các giá trị: ${ALLOWED_CATEGORIES.join(', ')}.`,
        '5. items: Danh sách các món hàng chi tiết nếu đọc được (tên, số lượng, thành tiền).',
        'Nếu ảnh quá mờ, bị nhòe không đọc được chữ/số hoặc không phải hóa đơn, hãy đặt storeName là "Không xác định", totalAmount là 0 và items là mảng rỗng.'
    ].join('\n');

    let response;
    try {
        response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: [
                {
                    role: 'user',
                    parts: [
                        { text: prompt },
                        {
                            inlineData: {
                                data: base64Image,
                                mimeType
                            }
                        }
                    ]
                }
            ],
            config: {
                responseMimeType: 'application/json',
                responseSchema: receiptResponseSchema,
                temperature: 0.1
            }
        });
    } catch (apiError) {
        throw new ReceiptScanError(
            `Không thể kết nối hoặc xử lý qua Gemini AI: ${apiError.message || 'Lỗi không xác định'}`,
            502
        );
    }

    const rawText = (response?.text || '').trim();
    if (!rawText) {
        throw new ReceiptScanError(
            'AI không trả về dữ liệu từ ảnh này. Vui lòng thử chụp ảnh rõ nét hơn.',
            422
        );
    }

    let parsed;
    try {
        parsed = JSON.parse(rawText);
    } catch {
        throw new ReceiptScanError(
            'Dữ liệu AI trả về không đúng định dạng JSON chuẩn. Vui lòng quét lại.',
            502
        );
    }

    const normalized = {
        storeName: typeof parsed.storeName === 'string' && parsed.storeName.trim()
            ? parsed.storeName.trim()
            : 'Không xác định',
        totalAmount: normalizeAmount(parsed.totalAmount),
        transactionDate: normalizeDate(parsed.transactionDate, today),
        category: normalizeCategory(parsed.category),
        items: normalizeItems(parsed.items)
    };

    if (
        normalized.storeName === 'Không xác định' &&
        normalized.totalAmount <= 0 &&
        normalized.items.length === 0
    ) {
        throw new ReceiptScanError(
            'Ảnh hóa đơn quá mờ hoặc không chứa thông tin giao dịch hợp lệ. Vui lòng chụp lại rõ nét hơn!',
            422
        );
    }

    return normalized;
}

module.exports = {
    ALLOWED_CATEGORIES,
    ReceiptScanError,
    scanReceiptWithGemini
};
