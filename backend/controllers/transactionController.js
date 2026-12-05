const { poolPromise, sql } = require('../config/db');

const VALID_STATUSES = ['Pending', 'Approved', 'Rejected'];

const parsePositiveInt = (value) => {
    const num = Number(value);
    return Number.isInteger(num) && num > 0 ? num : null;
};

/**
 * POST /api/transactions
 * Lưu giao dịch đã được người dùng kiểm tra & xác nhận vào bảng Transactions (MS SQL Server).
 */
exports.createTransaction = async (req, res) => {
    try {
        const body = req.body || {};

        const groupId = parsePositiveInt(body.groupId ?? body.GroupID);
        const userId = parsePositiveInt(body.userId ?? body.UserID ?? req.user?.user_id);
        const storeName = String(body.storeName ?? body.StoreName ?? '').trim();
        const rawAmount = body.totalAmount ?? body.TotalAmount;
        const totalAmount = Number(rawAmount);
        const rawDate = body.transactionDate ?? body.TransactionDate;
        const category = String(body.category ?? body.Category ?? 'Khác').trim() || 'Khác';
        const receiptImageUrl = body.receiptImageUrl ?? body.ReceiptImageUrl ?? null;
        const items = Array.isArray(body.items) ? body.items : null;
        const locationName = String(body.locationName ?? body.LocationName ?? '').trim() || null;
        const rawLat = body.latitude ?? body.Latitude;
        const rawLng = body.longitude ?? body.Longitude;
        const latitude = rawLat !== undefined && rawLat !== null && rawLat !== '' && Number.isFinite(Number(rawLat)) ? Number(rawLat) : null;
        const longitude = rawLng !== undefined && rawLng !== null && rawLng !== '' && Number.isFinite(Number(rawLng)) ? Number(rawLng) : null;

        if (!groupId) {
            return res.status(400).json({
                success: false,
                message: 'Thiếu hoặc sai định dạng GroupID (Nhóm gia đình).'
            });
        }

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: 'Thiếu hoặc sai định dạng UserID (Người tạo hóa đơn).'
            });
        }

        if (!storeName) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập Tên cửa hàng / đơn vị bán.'
            });
        }

        if (!Number.isFinite(totalAmount) || totalAmount < 0) {
            return res.status(400).json({
                success: false,
                message: 'Tổng tiền giao dịch không hợp lệ.'
            });
        }

        const parseTransactionDate = (input) => {
            if (!input) return new Date();
            const text = String(input).trim();
            if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
                return new Date(`${text}T12:00:00`);
            }
            return new Date(text);
        };

        const parsedDate = parseTransactionDate(rawDate);
        if (Number.isNaN(parsedDate.getTime())) {
            return res.status(400).json({
                success: false,
                message: 'Ngày giao dịch không đúng định dạng.'
            });
        }

        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({
                success: false,
                message: 'Không thể kết nối tới cơ sở dữ liệu SQL Server.'
            });
        }

        // Kiểm tra User tồn tại và lấy Role (1 = Admin/Chủ hộ, 2 = Thành viên)
        const userCheck = await pool.request()
            .input('UserID', sql.Int, userId)
            .query('SELECT user_id, full_name, role FROM Users WHERE user_id = @UserID');

        if (userCheck.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: `Không tìm thấy người dùng với UserID = ${userId}.`
            });
        }

        // Kiểm tra Group tồn tại
        const groupCheck = await pool.request()
            .input('GroupID', sql.Int, groupId)
            .query('SELECT group_id, group_name FROM Groups WHERE group_id = @GroupID');

        if (groupCheck.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: `Không tìm thấy nhóm gia đình với GroupID = ${groupId}.`
            });
        }

        const userRole = Number(userCheck.recordset[0].role);
        // Nếu Admin/Chủ hộ (Role = 1) tự tạo -> tự động Approved; Thành viên (Role = 2) -> Pending chờ duyệt
        const initialStatus = userRole === 1 ? 'Approved' : 'Pending';
        const approvedBy = userRole === 1 ? userId : null;
        const itemsJson = items && items.length > 0 ? JSON.stringify(items) : null;

        const insertResult = await pool.request()
            .input('GroupID', sql.Int, groupId)
            .input('UserID', sql.Int, userId)
            .input('StoreName', sql.NVarChar(255), storeName)
            .input('TotalAmount', sql.Decimal(18, 2), totalAmount)
            .input('TransactionDate', sql.DateTime, parsedDate)
            .input('Category', sql.NVarChar(100), category)
            .input('ReceiptImageUrl', sql.NVarChar(500), receiptImageUrl ? String(receiptImageUrl).trim() : null)
            .input('ItemsJson', sql.NVarChar(sql.MAX), itemsJson)
            .input('Status', sql.NVarChar(20), initialStatus)
            .input('ApprovedBy', sql.Int, approvedBy)
            .input('LocationName', sql.NVarChar(255), locationName)
            .input('Latitude', sql.Decimal(10, 7), latitude)
            .input('Longitude', sql.Decimal(10, 7), longitude)
            .query(`
                INSERT INTO Transactions (
                    GroupID,
                    UserID,
                    StoreName,
                    TotalAmount,
                    TransactionDate,
                    Category,
                    ReceiptImageUrl,
                    ItemsJson,
                    Status,
                    ApprovedBy,
                    ApprovedAt,
                    LocationName,
                    Latitude,
                    Longitude,
                    CreatedAt
                )
                OUTPUT
                    INSERTED.TransactionID,
                    INSERTED.GroupID,
                    INSERTED.UserID,
                    INSERTED.StoreName,
                    INSERTED.TotalAmount,
                    INSERTED.TransactionDate,
                    INSERTED.Category,
                    INSERTED.ReceiptImageUrl,
                    INSERTED.ItemsJson,
                    INSERTED.Status,
                    INSERTED.ApprovedBy,
                    INSERTED.ApprovedAt,
                    INSERTED.LocationName,
                    INSERTED.Latitude,
                    INSERTED.Longitude,
                    INSERTED.CreatedAt
                VALUES (
                    @GroupID,
                    @UserID,
                    @StoreName,
                    @TotalAmount,
                    @TransactionDate,
                    @Category,
                    @ReceiptImageUrl,
                    @ItemsJson,
                    @Status,
                    @ApprovedBy,
                    CASE WHEN @Status = N'Approved' THEN GETDATE() ELSE NULL END,
                    @LocationName,
                    @Latitude,
                    @Longitude,
                    GETDATE()
                )
            `);

        const created = insertResult.recordset[0];

        return res.status(201).json({
            success: true,
            message: userRole === 1
                ? 'Đã lưu và duyệt giao dịch chi tiêu vào nhóm!'
                : 'Đã lưu giao dịch chi tiêu vào nhóm (đang chờ Chủ hộ duyệt)!',
            data: created
        });
    } catch (err) {
        console.error('Lỗi khi lưu giao dịch:', err);
        return res.status(500).json({
            success: false,
            message: 'Lỗi máy chủ khi lưu giao dịch vào SQL Server: ' + err.message
        });
    }
};

/**
 * GET /api/transactions
 * Role = 1 (Admin/Chủ hộ): Xem tất cả hóa đơn trong nhóm.
 * Role = 2 (Thành viên): Xem hóa đơn đóng góp trong nhóm / của bản thân.
 */
exports.getTransactions = async (req, res) => {
    try {
        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({
                success: false,
                message: 'Không thể kết nối tới cơ sở dữ liệu SQL Server.'
            });
        }

        const groupId = parsePositiveInt(req.query.groupId ?? req.query.GroupID);
        const userId = parsePositiveInt(req.query.userId ?? req.query.UserID ?? req.user?.user_id);
        const role = Number(req.user?.role ?? req.query.role ?? 2);
        const page = Math.max(1, Number(req.query.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
        const offset = (page - 1) * limit;

        const request = pool.request()
            .input('Offset', sql.Int, offset)
            .input('Limit', sql.Int, limit);
        const conditions = [];

        if (groupId) {
            request.input('GroupID', sql.Int, groupId);
            conditions.push('t.GroupID = @GroupID');
        } else if (role !== 1 && userId) {
            // Nếu không chọn nhóm cụ thể và là thành viên thường -> chỉ lấy giao dịch của mình
            request.input('UserID', sql.Int, userId);
            conditions.push('t.UserID = @UserID');
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

        const result = await request.query(`
            SELECT
                t.TransactionID,
                t.GroupID,
                t.UserID,
                t.StoreName,
                t.TotalAmount,
                t.TransactionDate,
                t.Category,
                t.ReceiptImageUrl,
                t.ItemsJson,
                t.Status,
                t.ApprovedBy,
                t.ApprovedAt,
                t.LocationName,
                t.Latitude,
                t.Longitude,
                t.CreatedAt,
                u.full_name AS CreatedByName,
                u.role AS CreatedByRole,
                g.group_name AS GroupName
            FROM Transactions t
            LEFT JOIN Users u ON t.UserID = u.user_id
            LEFT JOIN Groups g ON t.GroupID = g.group_id
            ${whereClause}
            ORDER BY t.TransactionDate DESC, t.CreatedAt DESC
            OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
        `);

        return res.json({
            success: true,
            data: result.recordset
        });
    } catch (err) {
        console.error('Lỗi khi lấy danh sách giao dịch:', err);
        return res.status(500).json({
            success: false,
            message: 'Lỗi máy chủ khi truy vấn danh sách giao dịch: ' + err.message
        });
    }
};

/**
 * PATCH /api/transactions/:id/status
 * Chỉ Role = 1 (Admin/Chủ hộ) được phép duyệt hoặc từ chối hóa đơn trong nhóm.
 */
exports.updateTransactionStatus = async (req, res) => {
    try {
        const role = Number(req.user?.role);
        if (role !== 1) {
            return res.status(403).json({
                success: false,
                message: 'Chỉ Chủ hộ / Admin (Role = 1) mới có quyền duyệt hóa đơn.'
            });
        }

        const transactionId = parsePositiveInt(req.params.id);
        const status = String(req.body?.status || '').trim();

        if (!transactionId) {
            return res.status(400).json({
                success: false,
                message: 'TransactionID không hợp lệ.'
            });
        }

        if (!VALID_STATUSES.includes(status)) {
            return res.status(400).json({
                success: false,
                message: `Trạng thái không hợp lệ. Chỉ chấp nhận: ${VALID_STATUSES.join(', ')}.`
            });
        }

        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({
                success: false,
                message: 'Không thể kết nối tới cơ sở dữ liệu SQL Server.'
            });
        }

        const approverId = parsePositiveInt(req.user?.user_id);

        const result = await pool.request()
            .input('TransactionID', sql.Int, transactionId)
            .input('Status', sql.NVarChar(20), status)
            .input('ApprovedBy', sql.Int, approverId)
            .query(`
                UPDATE Transactions
                SET
                    Status = @Status,
                    ApprovedBy = @ApprovedBy,
                    ApprovedAt = GETDATE()
                OUTPUT
                    INSERTED.TransactionID,
                    INSERTED.Status,
                    INSERTED.ApprovedBy,
                    INSERTED.ApprovedAt
                WHERE TransactionID = @TransactionID
            `);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy hóa đơn cần duyệt.'
            });
        }

        return res.json({
            success: true,
            message: status === 'Approved' ? 'Đã duyệt hóa đơn thành công!' : 'Đã cập nhật trạng thái hóa đơn.',
            data: result.recordset[0]
        });
    } catch (err) {
        console.error('Lỗi khi duyệt hóa đơn:', err);
        return res.status(500).json({
            success: false,
            message: 'Lỗi máy chủ khi duyệt hóa đơn: ' + err.message
        });
    }
};

/**
 * GET /api/transactions/groups
 * Lấy danh sách nhóm của user đang đăng nhập (hoặc toàn bộ nhóm cho Role = 1).
 */
exports.getAvailableGroups = async (req, res) => {
    try {
        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({
                success: false,
                message: 'Không thể kết nối tới cơ sở dữ liệu SQL Server.'
            });
        }

        const userId = parsePositiveInt(req.query.userId ?? req.user?.user_id);
        const role = Number(req.user?.role ?? 2);

        if (role === 1 || !userId) {
            const allGroups = await pool.request().query(`
                SELECT group_id, group_name, created_by, created_at
                FROM Groups
                ORDER BY created_at DESC
            `);
            return res.json({ success: true, data: allGroups.recordset });
        }

        const userGroups = await pool.request()
            .input('UserID', sql.Int, userId)
            .query(`
                SELECT DISTINCT g.group_id, g.group_name, g.created_by, g.created_at
                FROM Groups g
                LEFT JOIN GroupMembers gm ON g.group_id = gm.group_id
                WHERE gm.user_id = @UserID OR g.created_by = @UserID
                ORDER BY g.created_at DESC
            `);

        return res.json({ success: true, data: userGroups.recordset });
    } catch (err) {
        console.error('Lỗi khi lấy danh sách nhóm:', err);
        return res.status(500).json({
            success: false,
            message: 'Lỗi máy chủ khi lấy danh sách nhóm: ' + err.message
        });
    }
};
