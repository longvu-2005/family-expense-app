const express = require('express');
const router = express.Router();
require('dotenv').config();
const { GoogleGenAI } = require('@google/genai');
const { poolPromise, sql } = require('../config/db');
const { optionalAuthMiddleware } = require('../middleware/authMiddleware');

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

const parsePositiveInt = (value) => {
    const num = Number(value);
    return Number.isInteger(num) && num > 0 ? num : null;
};

/**
 * Truy vấn dữ liệu giao dịch thực tế từ bảng Transactions trong MS SQL Server
 * để cung cấp ngữ cảnh tài chính chính xác cho Gemini 2.5.
 */
async function fetchFinancialContext({ groupId, userId, role }) {
    const pool = await poolPromise;
    if (!pool) {
        return {
            connected: false,
            note: 'Hiện chưa kết nối được tới cơ sở dữ liệu SQL Server.'
        };
    }

    try {
        let resolvedGroupId = groupId;

        // Nếu chưa truyền groupId, tự động tìm nhóm của user
        if (!resolvedGroupId && userId) {
            const memberGroup = await pool.request()
                .input('UserID', sql.Int, userId)
                .query(`
                    SELECT TOP 1 g.group_id, g.group_name
                    FROM Groups g
                    LEFT JOIN GroupMembers gm ON g.group_id = gm.group_id
                    WHERE gm.user_id = @UserID OR g.created_by = @UserID
                    ORDER BY g.created_at DESC
                `);

            if (memberGroup.recordset.length > 0) {
                resolvedGroupId = memberGroup.recordset[0].group_id;
            }
        }

        // Nếu vẫn chưa có và là Admin (role = 1), lấy nhóm đầu tiên nếu có
        if (!resolvedGroupId && role === 1) {
            const firstGroup = await pool.request().query(`
                SELECT TOP 1 group_id, group_name FROM Groups ORDER BY created_at DESC
            `);
            if (firstGroup.recordset.length > 0) {
                resolvedGroupId = firstGroup.recordset[0].group_id;
            }
        }

        const request = pool.request();
        const conditions = [];

        if (resolvedGroupId) {
            request.input('GroupID', sql.Int, resolvedGroupId);
            conditions.push('t.GroupID = @GroupID');
        } else if (userId) {
            request.input('UserID', sql.Int, userId);
            conditions.push('t.UserID = @UserID');
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

        const [txResult, monthlySummaryResult] = await Promise.all([
            request.query(`
                SELECT TOP 60
                    t.TransactionID,
                    t.GroupID,
                    g.group_name AS GroupName,
                    t.UserID,
                    u.full_name AS CreatedByName,
                    t.StoreName,
                    t.TotalAmount,
                    CONVERT(VARCHAR(10), t.TransactionDate, 23) AS TransactionDate,
                    t.Category,
                    t.Status
                FROM Transactions t
                LEFT JOIN Users u ON t.UserID = u.user_id
                LEFT JOIN Groups g ON t.GroupID = g.group_id
                ${whereClause}
                ORDER BY t.TransactionDate DESC, t.CreatedAt DESC
            `),
            pool.request()
                .input('FilterGroupID', sql.Int, resolvedGroupId || null)
                .input('FilterUserID', sql.Int, !resolvedGroupId && userId ? userId : null)
                .query(`
                    SELECT
                        t.Category,
                        COUNT(*) AS TransactionCount,
                        SUM(t.TotalAmount) AS TotalAmount
                    FROM Transactions t
                    WHERE YEAR(t.TransactionDate) = YEAR(GETDATE())
                      AND MONTH(t.TransactionDate) = MONTH(GETDATE())
                      AND (@FilterGroupID IS NULL OR t.GroupID = @FilterGroupID)
                      AND (@FilterUserID IS NULL OR t.UserID = @FilterUserID)
                    GROUP BY t.Category
                    ORDER BY TotalAmount DESC
                `)
        ]);

        const transactions = txResult.recordset || [];
        const monthlyByCategory = monthlySummaryResult.recordset || [];
        const currentMonthTotal = monthlyByCategory.reduce(
            (sum, row) => sum + Number(row.TotalAmount || 0),
            0
        );

        return {
            connected: true,
            groupId: resolvedGroupId || null,
            currentMonth: new Date().toISOString().slice(0, 7),
            currentMonthTotalVND: currentMonthTotal,
            monthlyByCategory,
            recentTransactionsCount: transactions.length,
            recentTransactions: transactions
        };
    } catch (dbErr) {
        console.warn('⚠️ Không thể truy vấn Transactions cho AI Chat:', dbErr.message);
        return {
            connected: false,
            note: `Lỗi truy vấn bảng Transactions: ${dbErr.message}`
        };
    }
}

/**
 * POST /api/chat (và alias POST /api/ai/chat)
 * Body: { message: string, groupId?: number, userId?: number }
 */
router.post('/chat', optionalAuthMiddleware, async (req, res) => {
    try {
        const { message, groupId, userId } = req.body || {};

        if (!message || typeof message !== 'string' || !message.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập nội dung câu hỏi!'
            });
        }

        const apiKey = process.env.GEMINI_API_KEY?.trim();
        if (!apiKey || apiKey === 'API_Key_Gemini_Cua_Ban') {
            return res.status(503).json({
                success: false,
                message: 'Chưa cấu hình GEMINI_API_KEY hợp lệ trong file backend/.env.'
            });
        }

        const resolvedUserId = parsePositiveInt(userId ?? req.user?.user_id);
        const resolvedGroupId = parsePositiveInt(groupId);
        const resolvedRole = Number(req.user?.role ?? 2);

        const financialContext = await fetchFinancialContext({
            groupId: resolvedGroupId,
            userId: resolvedUserId,
            role: resolvedRole
        });

        const todayVN = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });

        const systemInstruction = [
            'Bạn là Trợ lý Tài chính Gia đình Thông minh (FamilyExpense AI).',
            `Ngày hôm nay (múi giờ Việt Nam): ${todayVN}.`,
            'Nhiệm vụ: Trả lời câu hỏi của người dùng bằng tiếng Việt tự nhiên, súc tích, rõ ràng và chính xác dựa trên dữ liệu giao dịch thực tế từ MS SQL Server được cung cấp dưới đây.',
            'Quy tắc:',
            '- Khi người dùng hỏi về chi tiêu (theo tháng, danh mục, cửa hàng, thành viên, trạng thái duyệt...), hãy tính toán và trích dẫn đúng số liệu từ JSON bên dưới (đơn vị VNĐ, định dạng dễ đọc như 150.000đ).',
            '- Nếu `connected` là false hoặc `recentTransactions` trống, hãy thông báo trung thực là chưa có dữ liệu giao dịch phù hợp trong nhóm hoặc chưa kết nối được SQL Server, tuyệt đối không bịa số liệu.',
            '- Với câu hỏi tư vấn tài chính chung, trả lời hữu ích và ngắn gọn.',
            '',
            'DỮ LIỆU GIAO DỊCH THỰC TẾ (JSON):',
            JSON.stringify(financialContext)
        ].join('\n');

        const ai = new GoogleGenAI({ apiKey });

        const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: message.trim(),
            config: {
                systemInstruction,
                maxOutputTokens: 1024,
                temperature: 0.3
            }
        });

        const replyText = response?.text?.trim();
        if (!replyText) {
            return res.status(502).json({
                success: false,
                message: 'Gemini AI không trả về nội dung phản hồi. Vui lòng thử lại!'
            });
        }

        return res.json({
            success: true,
            reply: replyText,
            model: GEMINI_MODEL,
            hasDatabaseContext: financialContext.connected
        });
    } catch (error) {
        console.error('❌ [Gemini AI Chat Error]:', {
            message: error?.message,
            status: error?.status || error?.statusCode,
            details: error?.errorDetails || error?.stack
        });

        const rawMsg = String(error?.message || '');
        let userMessage = 'Lỗi kết nối tới trợ lý Gemini AI: ' + (rawMsg || 'Không xác định');

        if (rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('API key not valid') || error?.status === 401 || error?.status === 403) {
            userMessage = 'GEMINI_API_KEY không hợp lệ hoặc chưa được cấp quyền. Vui lòng kiểm tra lại file backend/.env.';
        } else if (rawMsg.includes('429') || rawMsg.toLowerCase().includes('quota') || error?.status === 429) {
            userMessage = 'GEMINI_API_KEY đã hết hạn mức (quota) tạm thời. Vui lòng thử lại sau ít phút.';
        }

        return res.status(error?.status && error.status >= 400 && error.status < 600 ? error.status : 500).json({
            success: false,
            message: userMessage
        });
    }
});

module.exports = router;
