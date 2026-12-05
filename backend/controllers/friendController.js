const { poolPromise, sql } = require('../config/db');

const parsePositiveInt = (val) => {
    const n = Number(val);
    return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * GET /api/friends/search?q=...&userId=...
 * Tìm kiếm người dùng theo tên hoặc email kèm trạng thái kết bạn.
 */
exports.searchUsers = async (req, res) => {
    try {
        const currentUserId = parsePositiveInt(req.user?.user_id ?? req.query.userId);
        const q = String(req.query.q || '').trim();

        if (!currentUserId) {
            return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập để tìm kiếm bạn bè.' });
        }

        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({ success: false, message: 'Không thể kết nối tới SQL Server.' });
        }

        const likePattern = `%${q}%`;
        const result = await pool.request()
            .input('CurrentUserID', sql.Int, currentUserId)
            .input('Query', sql.NVarChar(255), likePattern)
            .query(`
                SELECT TOP 30
                    u.user_id,
                    u.full_name,
                    u.email,
                    u.role,
                    f.FriendshipID,
                    f.RequesterID,
                    f.AddresseeID,
                    f.Status AS RawStatus
                FROM Users u
                LEFT JOIN Friendships f
                    ON (f.RequesterID = @CurrentUserID AND f.AddresseeID = u.user_id)
                    OR (f.AddresseeID = @CurrentUserID AND f.RequesterID = u.user_id)
                WHERE u.user_id != @CurrentUserID
                  AND (
                      @Query = '%%'
                      OR u.full_name LIKE @Query
                      OR u.email LIKE @Query
                  )
                ORDER BY u.full_name ASC
            `);

        const data = result.recordset.map((row) => {
            let friendshipStatus = 'None';
            if (row.RawStatus === 'Accepted') {
                friendshipStatus = 'Accepted';
            } else if (row.RawStatus === 'Pending') {
                friendshipStatus = Number(row.RequesterID) === currentUserId ? 'PendingSent' : 'PendingReceived';
            } else if (row.RawStatus === 'Declined') {
                friendshipStatus = 'Declined';
            }

            return {
                user_id: row.user_id,
                full_name: row.full_name,
                email: row.email,
                role: row.role,
                avatar_url: row.avatar_url,
                friendshipId: row.FriendshipID || null,
                friendshipStatus
            };
        });

        return res.json({ success: true, data });
    } catch (err) {
        console.error('Lỗi tìm kiếm bạn bè:', err);
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ: ' + err.message });
    }
};

/**
 * POST /api/friends/request
 * Body: { addresseeId, requesterId? }
 */
exports.sendFriendRequest = async (req, res) => {
    try {
        const requesterId = parsePositiveInt(req.user?.user_id ?? req.body?.requesterId);
        const addresseeId = parsePositiveInt(req.body?.addresseeId ?? req.body?.targetUserId);

        if (!requesterId || !addresseeId) {
            return res.status(400).json({ success: false, message: 'Thiếu thông tin người gửi hoặc người nhận.' });
        }

        if (requesterId === addresseeId) {
            return res.status(400).json({ success: false, message: 'Không thể tự kết bạn với chính mình.' });
        }

        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({ success: false, message: 'Không thể kết nối tới SQL Server.' });
        }

        const existing = await pool.request()
            .input('RequesterID', sql.Int, requesterId)
            .input('AddresseeID', sql.Int, addresseeId)
            .query(`
                SELECT FriendshipID, RequesterID, AddresseeID, Status
                FROM Friendships
                WHERE (RequesterID = @RequesterID AND AddresseeID = @AddresseeID)
                   OR (RequesterID = @AddresseeID AND AddresseeID = @RequesterID)
            `);

        if (existing.recordset.length > 0) {
            const row = existing.recordset[0];
            if (row.Status === 'Accepted') {
                return res.status(400).json({ success: false, message: 'Hai bạn đã là bạn bè.' });
            }
            if (row.Status === 'Pending') {
                return res.status(400).json({ success: false, message: 'Lời mời kết bạn đang chờ xử lý.' });
            }

            // Nếu trước đó đã từ chối -> cho phép gửi lại
            const updated = await pool.request()
                .input('FriendshipID', sql.Int, row.FriendshipID)
                .input('RequesterID', sql.Int, requesterId)
                .input('AddresseeID', sql.Int, addresseeId)
                .query(`
                    UPDATE Friendships
                    SET RequesterID = @RequesterID,
                        AddresseeID = @AddresseeID,
                        Status = N'Pending',
                        CreatedAt = GETDATE()
                    OUTPUT INSERTED.*
                    WHERE FriendshipID = @FriendshipID
                `);

            return res.status(201).json({
                success: true,
                message: 'Đã gửi lại lời mời kết bạn!',
                data: updated.recordset[0]
            });
        }

        const inserted = await pool.request()
            .input('RequesterID', sql.Int, requesterId)
            .input('AddresseeID', sql.Int, addresseeId)
            .query(`
                INSERT INTO Friendships (RequesterID, AddresseeID, Status, CreatedAt)
                OUTPUT INSERTED.*
                VALUES (@RequesterID, @AddresseeID, N'Pending', GETDATE())
            `);

        return res.status(201).json({
            success: true,
            message: 'Đã gửi lời mời kết bạn thành công!',
            data: inserted.recordset[0]
        });
    } catch (err) {
        console.error('Lỗi gửi lời mời kết bạn:', err);
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ: ' + err.message });
    }
};

/**
 * PUT /api/friends/respond
 * Body: { friendshipId, status: 'Accepted' | 'Declined' }
 */
exports.respondFriendRequest = async (req, res) => {
    try {
        const currentUserId = parsePositiveInt(req.user?.user_id ?? req.body?.userId);
        const friendshipId = parsePositiveInt(req.body?.friendshipId);
        const status = String(req.body?.status || '').trim();

        if (!currentUserId || !friendshipId) {
            return res.status(400).json({ success: false, message: 'Thiếu thông tin xác thực hoặc mã lời mời.' });
        }

        if (!['Accepted', 'Declined'].includes(status)) {
            return res.status(400).json({ success: false, message: 'Trạng thái phải là Accepted hoặc Declined.' });
        }

        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({ success: false, message: 'Không thể kết nối tới SQL Server.' });
        }

        const result = await pool.request()
            .input('FriendshipID', sql.Int, friendshipId)
            .input('CurrentUserID', sql.Int, currentUserId)
            .input('Status', sql.NVarChar(20), status)
            .query(`
                UPDATE Friendships
                SET Status = @Status
                OUTPUT INSERTED.*
                WHERE FriendshipID = @FriendshipID
                  AND AddresseeID = @CurrentUserID
                  AND Status = N'Pending'
            `);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy lời mời kết bạn đang chờ hoặc bạn không có quyền xử lý.'
            });
        }

        return res.json({
            success: true,
            message: status === 'Accepted' ? 'Đã chấp nhận lời mời kết bạn!' : 'Đã từ chối lời mời kết bạn.',
            data: result.recordset[0]
        });
    } catch (err) {
        console.error('Lỗi phản hồi kết bạn:', err);
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ: ' + err.message });
    }
};

/**
 * GET /api/friends/list?userId=...
 * Lấy danh sách bạn bè hiện tại và danh sách lời mời đang chờ duyệt.
 */
exports.getFriendsList = async (req, res) => {
    try {
        const currentUserId = parsePositiveInt(req.user?.user_id ?? req.query.userId);
        if (!currentUserId) {
            return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập để xem danh sách bạn bè.' });
        }

        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({ success: false, message: 'Không thể kết nối tới SQL Server.' });
        }

        const [friendsRes, pendingRes] = await Promise.all([
            pool.request()
                .input('CurrentUserID', sql.Int, currentUserId)
                .query(`
                    SELECT
                        f.FriendshipID,
                        f.CreatedAt AS ConnectedAt,
                        u.user_id,
                        u.full_name,
                        u.email,
                        u.role
                    FROM Friendships f
                    INNER JOIN Users u
                        ON u.user_id = CASE
                            WHEN f.RequesterID = @CurrentUserID THEN f.AddresseeID
                            ELSE f.RequesterID
                        END
                    WHERE (f.RequesterID = @CurrentUserID OR f.AddresseeID = @CurrentUserID)
                      AND f.Status = N'Accepted'
                    ORDER BY u.full_name ASC
                `),
            pool.request()
                .input('CurrentUserID', sql.Int, currentUserId)
                .query(`
                    SELECT
                        f.FriendshipID,
                        f.CreatedAt,
                        u.user_id,
                        u.full_name,
                        u.email,
                        u.role
                    FROM Friendships f
                    INNER JOIN Users u ON u.user_id = f.RequesterID
                    WHERE f.AddresseeID = @CurrentUserID
                      AND f.Status = N'Pending'
                    ORDER BY f.CreatedAt DESC
                `)
        ]);

        return res.json({
            success: true,
            data: {
                friends: friendsRes.recordset,
                pendingRequests: pendingRes.recordset
            }
        });
    } catch (err) {
        console.error('Lỗi lấy danh sách bạn bè:', err);
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ: ' + err.message });
    }
};
