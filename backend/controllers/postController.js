const { poolPromise, sql } = require('../config/db');

const parsePositiveInt = (val) => {
    const n = Number(val);
    return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * POST /api/posts
 * Tạo bài viết mới (text, upload ảnh/video, cảm xúc, đính kèm hóa đơn từ Transactions).
 */
exports.createPost = async (req, res) => {
    try {
        const userId = parsePositiveInt(req.user?.user_id ?? req.body?.userId);
        const groupId = parsePositiveInt(req.body?.groupId);
        const transactionId = parsePositiveInt(req.body?.transactionId);
        const content = String(req.body?.content || '').trim();
        const feeling = String(req.body?.feeling || '').trim();
        const externalImageUrl = String(req.body?.imageUrl || '').trim();

        if (!userId) {
            return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập để đăng bài.' });
        }

        const imageUrl = req.file
            ? `/uploads/posts/${req.file.filename}`
            : (externalImageUrl || null);

        if (!content && !imageUrl && !transactionId) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập nội dung, chọn ảnh/video hoặc đính kèm hóa đơn.'
            });
        }

        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({ success: false, message: 'Không thể kết nối tới SQL Server.' });
        }

        const inserted = await pool.request()
            .input('UserID', sql.Int, userId)
            .input('GroupID', sql.Int, groupId)
            .input('Content', sql.NVarChar(sql.MAX), content || null)
            .input('ImageUrl', sql.NVarChar(500), imageUrl)
            .input('TransactionID', sql.Int, transactionId)
            .input('Feeling', sql.NVarChar(100), feeling || null)
            .query(`
                INSERT INTO Posts (UserID, GroupID, Content, ImageUrl, TransactionID, Feeling, CreatedAt)
                OUTPUT INSERTED.*
                VALUES (@UserID, @GroupID, @Content, @ImageUrl, @TransactionID, @Feeling, GETDATE())
            `);

        const postRow = inserted.recordset[0];

        const [userRes, txRes] = await Promise.all([
            pool.request()
                .input('UserID', sql.Int, userId)
                .query('SELECT full_name, role FROM Users WHERE user_id = @UserID'),
            transactionId
                ? pool.request()
                    .input('TransactionID', sql.Int, transactionId)
                    .query('SELECT TransactionID, StoreName, TotalAmount, TransactionDate, Category, Status FROM Transactions WHERE TransactionID = @TransactionID')
                : Promise.resolve({ recordset: [] })
        ]);

        const author = userRes.recordset[0] || {};
        const tx = txRes.recordset[0] || null;

        return res.status(201).json({
            success: true,
            message: 'Đăng bài viết thành công!',
            data: {
                id: postRow.PostID,
                userId: postRow.UserID,
                groupId: postRow.GroupID,
                name: author.full_name || 'Thành viên',
                avatarUrl: author.avatar_url || null,
                role: author.role || 2,
                text: postRow.Content || '',
                image: postRow.ImageUrl || '',
                feeling: postRow.Feeling || '',
                createdAt: postRow.CreatedAt,
                likes: 0,
                liked: false,
                comments: [],
                transaction: tx
                    ? {
                        transactionId: tx.TransactionID,
                        storeName: tx.StoreName,
                        totalAmount: Number(tx.TotalAmount || 0),
                        transactionDate: tx.TransactionDate,
                        category: tx.Category,
                        status: tx.Status
                    }
                    : null
            }
        });
    } catch (err) {
        console.error('Lỗi đăng bài:', err);
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ: ' + err.message });
    }
};

/**
 * GET /api/posts
 * Lấy danh sách bài viết mới nhất kèm thông tin tác giả, likes, comments và hóa đơn đính kèm.
 */
exports.getPosts = async (req, res) => {
    try {
        const currentUserId = parsePositiveInt(req.user?.user_id ?? req.query.userId) || 0;
        const groupId = parsePositiveInt(req.query.groupId);
        const page = Math.max(1, Number(req.query.page) || 1);
        const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
        const offset = (page - 1) * limit;

        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({ success: false, message: 'Không thể kết nối tới SQL Server.' });
        }

        const request = pool.request()
            .input('ViewerID', sql.Int, currentUserId)
            .input('Offset', sql.Int, offset)
            .input('Limit', sql.Int, limit);

        let whereClause = '';
        if (groupId) {
            request.input('GroupID', sql.Int, groupId);
            whereClause = 'WHERE (p.GroupID = @GroupID OR p.GroupID IS NULL)';
        }

        const [postsRes, commentsRes] = await Promise.all([
            request.query(`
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
                    t.Status AS TxStatus,
                    (SELECT COUNT(*) FROM PostLikes pl WHERE pl.PostID = p.PostID) AS LikesCount,
                    CASE WHEN EXISTS (
                        SELECT 1 FROM PostLikes pl2 WHERE pl2.PostID = p.PostID AND pl2.UserID = @ViewerID
                    ) THEN 1 ELSE 0 END AS LikedByMe
                FROM Posts p
                INNER JOIN Users u ON p.UserID = u.user_id
                LEFT JOIN Transactions t ON p.TransactionID = t.TransactionID
                ${whereClause}
                ORDER BY p.CreatedAt DESC
                OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
            `),
            pool.request().query(`
                SELECT
                    c.CommentID,
                    c.PostID,
                    c.UserID,
                    c.Content,
                    c.CreatedAt,
                    u.full_name AS AuthorName
                FROM PostComments c
                INNER JOIN Users u ON c.UserID = u.user_id
                ORDER BY c.CreatedAt ASC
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

        const data = postsRes.recordset.map((p) => ({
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
                    category: p.TxCategory,
                    status: p.TxStatus
                }
                : null
        }));

        return res.json({ success: true, data });
    } catch (err) {
        console.error('Lỗi lấy bảng tin:', err);
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ: ' + err.message });
    }
};

/**
 * POST /api/posts/:id/like
 * Toggle thả tim bài viết.
 */
exports.toggleLike = async (req, res) => {
    try {
        const postId = parsePositiveInt(req.params.id);
        const userId = parsePositiveInt(req.user?.user_id ?? req.body?.userId);

        if (!postId || !userId) {
            return res.status(400).json({ success: false, message: 'Thiếu thông tin bài viết hoặc người dùng.' });
        }

        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({ success: false, message: 'Không thể kết nối tới SQL Server.' });
        }

        const existing = await pool.request()
            .input('PostID', sql.Int, postId)
            .input('UserID', sql.Int, userId)
            .query('SELECT LikeID FROM PostLikes WHERE PostID = @PostID AND UserID = @UserID');

        let liked;
        if (existing.recordset.length > 0) {
            await pool.request()
                .input('PostID', sql.Int, postId)
                .input('UserID', sql.Int, userId)
                .query('DELETE FROM PostLikes WHERE PostID = @PostID AND UserID = @UserID');
            liked = false;
        } else {
            await pool.request()
                .input('PostID', sql.Int, postId)
                .input('UserID', sql.Int, userId)
                .query('INSERT INTO PostLikes (PostID, UserID, CreatedAt) VALUES (@PostID, @UserID, GETDATE())');
            liked = true;
        }

        const countRes = await pool.request()
            .input('PostID', sql.Int, postId)
            .query('SELECT COUNT(*) AS total FROM PostLikes WHERE PostID = @PostID');

        return res.json({
            success: true,
            data: {
                postId,
                liked,
                likes: Number(countRes.recordset[0]?.total || 0)
            }
        });
    } catch (err) {
        console.error('Lỗi like bài viết:', err);
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ: ' + err.message });
    }
};

/**
 * POST /api/posts/:id/comment
 * Bình luận bài viết.
 */
exports.addComment = async (req, res) => {
    try {
        const postId = parsePositiveInt(req.params.id);
        const userId = parsePositiveInt(req.user?.user_id ?? req.body?.userId);
        const content = String(req.body?.content || req.body?.text || '').trim();

        if (!postId || !userId || !content) {
            return res.status(400).json({ success: false, message: 'Vui lòng nhập nội dung bình luận.' });
        }

        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({ success: false, message: 'Không thể kết nối tới SQL Server.' });
        }

        const inserted = await pool.request()
            .input('PostID', sql.Int, postId)
            .input('UserID', sql.Int, userId)
            .input('Content', sql.NVarChar(1000), content)
            .query(`
                INSERT INTO PostComments (PostID, UserID, Content, CreatedAt)
                OUTPUT INSERTED.*
                VALUES (@PostID, @UserID, @Content, GETDATE())
            `);

        const comment = inserted.recordset[0];
        const userRes = await pool.request()
            .input('UserID', sql.Int, userId)
            .query('SELECT full_name FROM Users WHERE user_id = @UserID');

        return res.status(201).json({
            success: true,
            data: {
                id: comment.CommentID,
                postId: comment.PostID,
                userId: comment.UserID,
                name: userRes.recordset[0]?.full_name || 'Thành viên',
                text: comment.Content,
                createdAt: comment.CreatedAt
            }
        });
    } catch (err) {
        console.error('Lỗi bình luận bài viết:', err);
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ: ' + err.message });
    }
};
