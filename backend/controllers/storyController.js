const { poolPromise, sql } = require('../config/db');

const parsePositiveInt = (val) => {
    const n = Number(val);
    return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * POST /api/stories
 * Upload ảnh khoảnh khắc mới (Multer) và lưu vào bảng Stories với hạn 24h.
 */
exports.createStory = async (req, res) => {
    try {
        const userId = parsePositiveInt(req.user?.user_id ?? req.body?.userId);
        const groupId = parsePositiveInt(req.body?.groupId);
        const caption = String(req.body?.caption || '').trim();

        if (!userId) {
            return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập để đăng khoảnh khắc.' });
        }

        if (!req.file) {
            return res.status(400).json({ success: false, message: 'Vui lòng chọn ảnh khoảnh khắc để tải lên.' });
        }

        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({ success: false, message: 'Không thể kết nối tới SQL Server.' });
        }

        const mediaUrl = `/uploads/stories/${req.file.filename}`;

        const inserted = await pool.request()
            .input('UserID', sql.Int, userId)
            .input('GroupID', sql.Int, groupId)
            .input('MediaUrl', sql.NVarChar(500), mediaUrl)
            .input('Caption', sql.NVarChar(300), caption || null)
            .query(`
                INSERT INTO Stories (UserID, GroupID, MediaUrl, Caption, CreatedAt, ExpiresAt)
                OUTPUT INSERTED.*
                VALUES (@UserID, @GroupID, @MediaUrl, @Caption, GETDATE(), DATEADD(HOUR, 24, GETDATE()))
            `);

        const story = inserted.recordset[0];
        const userRes = await pool.request()
            .input('UserID', sql.Int, userId)
            .query('SELECT full_name FROM Users WHERE user_id = @UserID');

        const author = userRes.recordset[0] || {};

        return res.status(201).json({
            success: true,
            message: 'Đã đăng khoảnh khắc gia đình thành công!',
            data: {
                id: story.StoryID,
                userId: story.UserID,
                groupId: story.GroupID,
                name: author.full_name || 'Thành viên',
                avatarUrl: author.avatar_url || null,
                mediaUrl: story.MediaUrl,
                caption: story.Caption || '',
                createdAt: story.CreatedAt,
                expiresAt: story.ExpiresAt
            }
        });
    } catch (err) {
        console.error('Lỗi đăng story:', err);
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ: ' + err.message });
    }
};

/**
 * GET /api/stories
 * Lấy danh sách Story còn hạn (ExpiresAt > GETDATE()) của bản thân, bạn bè hoặc thành viên cùng nhóm.
 */
exports.getActiveStories = async (req, res) => {
    try {
        const currentUserId = parsePositiveInt(req.user?.user_id ?? req.query.userId);
        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({ success: false, message: 'Không thể kết nối tới SQL Server.' });
        }

        const request = pool.request();
        let filterClause = '';

        if (currentUserId) {
            request.input('CurrentUserID', sql.Int, currentUserId);
            filterClause = `
                AND (
                    s.UserID = @CurrentUserID
                    OR EXISTS (
                        SELECT 1 FROM Friendships f
                        WHERE f.Status = N'Accepted'
                          AND ((f.RequesterID = @CurrentUserID AND f.AddresseeID = s.UserID)
                            OR (f.AddresseeID = @CurrentUserID AND f.RequesterID = s.UserID))
                    )
                    OR (
                        s.GroupID IS NOT NULL AND EXISTS (
                            SELECT 1 FROM GroupMembers gm
                            WHERE gm.group_id = s.GroupID AND gm.user_id = @CurrentUserID
                        )
                    )
                )
            `;
        }

        const result = await request.query(`
            SELECT
                s.StoryID,
                s.UserID,
                s.GroupID,
                s.MediaUrl,
                s.Caption,
                s.CreatedAt,
                s.ExpiresAt,
                u.full_name
            FROM Stories s
            INNER JOIN Users u ON s.UserID = u.user_id
            WHERE s.ExpiresAt > GETDATE()
            ${filterClause}
            ORDER BY s.CreatedAt DESC
        `);

        const data = result.recordset.map((row) => ({
            id: row.StoryID,
            userId: row.UserID,
            groupId: row.GroupID,
            name: row.full_name,
            avatarUrl: row.avatar_url || null,
            mediaUrl: row.MediaUrl,
            caption: row.Caption || '',
            createdAt: row.CreatedAt,
            expiresAt: row.ExpiresAt
        }));

        return res.json({ success: true, data });
    } catch (err) {
        console.error('Lỗi lấy danh sách story:', err);
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ: ' + err.message });
    }
};
