const { poolPromise, sql } = require('../config/db');

const parsePositiveInt = (val) => {
    const n = Number(val);
    return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * GET /api/users/:userId/profile
 * Trả về thông tin cơ bản, bạn bè chung, bài viết đã đăng và bộ sưu tập ảnh.
 */
exports.getUserProfile = async (req, res) => {
    try {
        const targetUserId = parsePositiveInt(req.params.userId);
        const viewerUserId = parsePositiveInt(req.user?.user_id ?? req.query.viewerId);

        if (!targetUserId) {
            return res.status(400).json({ success: false, message: 'UserID không hợp lệ.' });
        }

        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({ success: false, message: 'Không thể kết nối tới SQL Server.' });
        }

        const userResult = await pool.request()
            .input('TargetUserID', sql.Int, targetUserId)
            .query(`
                SELECT user_id, full_name, email, role, created_at
                FROM Users
                WHERE user_id = @TargetUserID
            `);

        if (userResult.recordset.length === 0) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng.' });
        }

        const profileUser = userResult.recordset[0];

        // Trạng thái bạn bè giữa viewer và targetUser
        let friendshipStatus = viewerUserId === targetUserId ? 'Self' : 'None';
        let friendshipId = null;

        if (viewerUserId && viewerUserId !== targetUserId) {
            const fsRes = await pool.request()
                .input('ViewerID', sql.Int, viewerUserId)
                .input('TargetID', sql.Int, targetUserId)
                .query(`
                    SELECT FriendshipID, RequesterID, AddresseeID, Status
                    FROM Friendships
                    WHERE (RequesterID = @ViewerID AND AddresseeID = @TargetID)
                       OR (RequesterID = @TargetID AND AddresseeID = @ViewerID)
                `);

            if (fsRes.recordset.length > 0) {
                const row = fsRes.recordset[0];
                friendshipId = row.FriendshipID;
                if (row.Status === 'Accepted') friendshipStatus = 'Accepted';
                else if (row.Status === 'Pending') {
                    friendshipStatus = Number(row.RequesterID) === viewerUserId ? 'PendingSent' : 'PendingReceived';
                } else {
                    friendshipStatus = row.Status;
                }
            }
        }

        // Danh sách bạn bè chung (nếu có viewerUserId) và tổng số bạn bè của targetUser
        const [mutualRes, friendsCountRes, postsRes, commentsRes, likesRes, storiesPhotosRes] = await Promise.all([
            viewerUserId && viewerUserId !== targetUserId
                ? pool.request()
                    .input('ViewerID', sql.Int, viewerUserId)
                    .input('TargetID', sql.Int, targetUserId)
                    .query(`
                        WITH TargetFriends AS (
                            SELECT CASE WHEN RequesterID = @TargetID THEN AddresseeID ELSE RequesterID END AS FriendID
                            FROM Friendships
                            WHERE (RequesterID = @TargetID OR AddresseeID = @TargetID) AND Status = N'Accepted'
                        ),
                        ViewerFriends AS (
                            SELECT CASE WHEN RequesterID = @ViewerID THEN AddresseeID ELSE RequesterID END AS FriendID
                            FROM Friendships
                            WHERE (RequesterID = @ViewerID OR AddresseeID = @ViewerID) AND Status = N'Accepted'
                        )
                        SELECT u.user_id, u.full_name, u.role
                        FROM TargetFriends tf
                        INNER JOIN ViewerFriends vf ON tf.FriendID = vf.FriendID
                        INNER JOIN Users u ON u.user_id = tf.FriendID
                    `)
                : Promise.resolve({ recordset: [] }),
            pool.request()
                .input('TargetID', sql.Int, targetUserId)
                .query(`
                    SELECT COUNT(*) AS total
                    FROM Friendships
                    WHERE (RequesterID = @TargetID OR AddresseeID = @TargetID) AND Status = N'Accepted'
                `),
            pool.request()
                .input('TargetID', sql.Int, targetUserId)
                .input('ViewerID', sql.Int, viewerUserId || 0)
                .query(`
                    SELECT
                        p.PostID,
                        p.UserID,
                        p.GroupID,
                        p.Content,
                        p.ImageUrl,
                        p.TransactionID,
                        p.Feeling,
                        p.CreatedAt,
                        u.full_name AS AuthorName,
                        u.role AS AuthorRole,
                        t.StoreName AS TxStoreName,
                        t.TotalAmount AS TxTotalAmount,
                        t.TransactionDate AS TxDate,
                        t.Category AS TxCategory,
                        (SELECT COUNT(*) FROM PostLikes pl WHERE pl.PostID = p.PostID) AS LikesCount,
                        CASE WHEN EXISTS (
                            SELECT 1 FROM PostLikes pl2 WHERE pl2.PostID = p.PostID AND pl2.UserID = @ViewerID
                        ) THEN 1 ELSE 0 END AS LikedByMe
                    FROM Posts p
                    INNER JOIN Users u ON p.UserID = u.user_id
                    LEFT JOIN Transactions t ON p.TransactionID = t.TransactionID
                    WHERE p.UserID = @TargetID
                    ORDER BY p.CreatedAt DESC
                `),
            pool.request()
                .input('TargetID', sql.Int, targetUserId)
                .query(`
                    SELECT
                        c.CommentID,
                        c.PostID,
                        c.UserID,
                        c.Content,
                        c.CreatedAt,
                        u.full_name AS AuthorName
                    FROM PostComments c
                    INNER JOIN Posts p ON c.PostID = p.PostID
                    INNER JOIN Users u ON c.UserID = u.user_id
                    WHERE p.UserID = @TargetID
                    ORDER BY c.CreatedAt ASC
                `),
            pool.request()
                .input('TargetID', sql.Int, targetUserId)
                .query(`
                    SELECT PostID, ImageUrl, CreatedAt
                    FROM Posts
                    WHERE UserID = @TargetID AND ImageUrl IS NOT NULL AND LTRIM(RTRIM(ImageUrl)) != ''
                    ORDER BY CreatedAt DESC
                `),
            pool.request()
                .input('TargetID', sql.Int, targetUserId)
                .query(`
                    SELECT StoryID, MediaUrl, Caption, CreatedAt
                    FROM Stories
                    WHERE UserID = @TargetID AND MediaUrl IS NOT NULL AND LTRIM(RTRIM(MediaUrl)) != ''
                    ORDER BY CreatedAt DESC
                `)
        ]);

        const commentsByPost = new Map();
        for (const c of commentsRes.recordset) {
            if (!commentsByPost.has(c.PostID)) commentsByPost.set(c.PostID, []);
            commentsByPost.get(c.PostID).push({
                id: c.CommentID,
                userId: c.UserID,
                name: c.AuthorName,
                text: c.Content,
                createdAt: c.CreatedAt
            });
        }

        const posts = postsRes.recordset.map((p) => ({
            id: p.PostID,
            userId: p.UserID,
            groupId: p.GroupID,
            name: p.AuthorName,
            avatarUrl: p.AuthorAvatar,
            role: p.AuthorRole,
            text: p.Content || '',
            image: p.ImageUrl || '',
            feeling: p.Feeling || '',
            createdAt: p.CreatedAt,
            likes: Number(p.LikesCount || 0),
            liked: Boolean(p.LikedByMe),
            comments: commentsByPost.get(p.PostID) || [],
            transaction: p.TransactionID
                ? {
                    transactionId: p.TransactionID,
                    storeName: p.TxStoreName,
                    totalAmount: Number(p.TxTotalAmount || 0),
                    transactionDate: p.TxDate,
                    category: p.TxCategory
                }
                : null
        }));

        const photos = [
            ...likesRes.recordset.map((item) => ({
                id: `post-${item.PostID}`,
                url: item.ImageUrl,
                source: 'post',
                createdAt: item.CreatedAt
            })),
            ...storiesPhotosRes.recordset.map((item) => ({
                id: `story-${item.StoryID}`,
                url: item.MediaUrl,
                caption: item.Caption || '',
                source: 'story',
                createdAt: item.CreatedAt
            }))
        ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        return res.json({
            success: true,
            data: {
                user: profileUser,
                friendshipStatus,
                friendshipId,
                friendsCount: Number(friendsCountRes.recordset[0]?.total || 0),
                mutualFriends: mutualRes.recordset,
                posts,
                photos
            }
        });
    } catch (err) {
        console.error('Lỗi lấy trang cá nhân:', err);
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ: ' + err.message });
    }
};
