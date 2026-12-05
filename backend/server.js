const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
require('dotenv').config();
const { poolPromise } = require('./config/db');

if (!process.env.JWT_SECRET) {
    console.warn('⚠️ [Bảo mật] Chưa khai báo JWT_SECRET trong backend/.env.');
}

const app = express();

// Bảo mật HTTP Headers (cho phép nạp ảnh từ /uploads qua cross-origin Frontend)
app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
}));

// Nén dữ liệu JSON/Text phản hồi (Gzip/Brotli)
app.use(compression());

app.use(cors({
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true
}));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Rate Limit chống spam & bảo vệ hạn mức Gemini AI
const generalApiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Quá nhiều yêu cầu từ IP này. Vui lòng thử lại sau ít phút.' }
});

const aiEndpointLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Bạn đã gọi AI quá giới hạn tạm thời. Vui lòng thử lại sau 15 phút.' }
});

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Thao tác đăng nhập/OTP quá nhanh. Vui lòng thử lại sau.' }
});

app.use('/api', generalApiLimiter);
app.use('/api/receipts/scan', aiEndpointLimiter);
app.use('/api/scan-receipt', aiEndpointLimiter);
app.use('/api/chat', aiEndpointLimiter);
app.use('/api/ai/chat', aiEndpointLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);

// Phục vụ tĩnh ảnh hóa đơn đã tải lên
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// 1. Test route kiểm tra server và kết nối database
app.get('/', async (req, res) => {
    try {
        const pool = await poolPromise;
        if (pool) {
            res.json({
                status: 'online',
                message: '🚀 Server và SQL Server (FamilyExpenseDB) đã kết nối thành công!',
                timestamp: new Date()
            });
        } else {
            res.json({
                status: 'warning',
                message: '⚠️ Server Node.js đang chạy, nhưng chưa kết nối được tới SQL Server.',
                tip: 'Kiểm tra SQL Server service và file .env (thử DB_SERVER=localhost\\SQLEXPRESS)'
            });
        }
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Lỗi kiểm tra Database: ' + err.message });
    }
});

// 2. Khai báo các đường dẫn API
const authRoutes = require('./routes/authRoutes');
const receiptRoutes = require('./routes/receiptRoutes');
const transactionRoutes = require('./routes/transactionRoutes');
const aiChatRoutes = require('./routes/aiChat');
const messageRoutes = require('./routes/messageRoutes');
const friendRoutes = require('./routes/friendRoutes');
const userRoutes = require('./routes/userRoutes');
const storyRoutes = require('./routes/storyRoutes');
const postRoutes = require('./routes/postRoutes');
const placeRoutes = require('./routes/placeRoutes');

app.use('/api/auth', authRoutes);
app.use('/api', receiptRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/ai', aiChatRoutes);
app.use('/api', aiChatRoutes); // Hỗ trợ cả POST /api/chat và POST /api/ai/chat
app.use('/api/messages', messageRoutes);
app.use('/api/friends', friendRoutes);
app.use('/api/users', userRoutes);
app.use('/api/stories', storyRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/places', placeRoutes);

// 3. Xử lý 404 và Error Handler
app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Đường dẫn API không tồn tại.' });
});

app.use((err, req, res, next) => {
    console.error('Unhandled Error:', err);
    res.status(500).json({ success: false, message: 'Lỗi máy chủ nội bộ: ' + err.message });
});

// 4. Khởi chạy Server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`🔥 Server đang chạy tại: http://localhost:${PORT}`);
});
