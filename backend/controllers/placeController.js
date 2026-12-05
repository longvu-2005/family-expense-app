const { poolPromise, sql } = require('../config/db');

const parsePositiveInt = (val) => {
    const n = Number(val);
    return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * POST /api/places
 * Lưu địa điểm du lịch / vị trí đã chọn trên Google Maps vào bảng SavedPlaces.
 */
exports.createSavedPlace = async (req, res) => {
    try {
        const body = req.body || {};
        const groupId = parsePositiveInt(body.groupId ?? body.GroupID);
        const userId = parsePositiveInt(body.userId ?? body.UserID ?? req.user?.user_id);
        const placeName = String(body.placeName ?? body.PlaceName ?? '').trim();
        const address = String(body.address ?? body.Address ?? '').trim();
        const latitude = Number(body.latitude ?? body.Latitude);
        const longitude = Number(body.longitude ?? body.Longitude);
        const note = String(body.note ?? body.Note ?? '').trim();

        if (!groupId) {
            return res.status(400).json({ success: false, message: 'Thiếu hoặc sai GroupID.' });
        }
        if (!userId) {
            return res.status(400).json({ success: false, message: 'Thiếu hoặc sai UserID.' });
        }
        if (!placeName) {
            return res.status(400).json({ success: false, message: 'Vui lòng cung cấp tên địa điểm (PlaceName).' });
        }
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            return res.status(400).json({ success: false, message: 'Tọa độ Latitude / Longitude không hợp lệ.' });
        }

        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({ success: false, message: 'Không thể kết nối tới SQL Server.' });
        }

        const result = await pool.request()
            .input('GroupID', sql.Int, groupId)
            .input('UserID', sql.Int, userId)
            .input('PlaceName', sql.NVarChar(255), placeName)
            .input('Address', sql.NVarChar(500), address || null)
            .input('Latitude', sql.Decimal(10, 7), latitude)
            .input('Longitude', sql.Decimal(10, 7), longitude)
            .input('Note', sql.NVarChar(500), note || null)
            .query(`
                INSERT INTO SavedPlaces (GroupID, UserID, PlaceName, Address, Latitude, Longitude, Note, CreatedAt)
                OUTPUT INSERTED.*
                VALUES (@GroupID, @UserID, @PlaceName, @Address, @Latitude, @Longitude, @Note, GETDATE())
            `);

        return res.status(201).json({
            success: true,
            message: 'Đã lưu điểm đến vào lịch trình nhóm!',
            data: result.recordset[0]
        });
    } catch (err) {
        console.error('Lỗi lưu địa điểm:', err);
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ: ' + err.message });
    }
};

/**
 * GET /api/places/:groupId
 * Lấy danh sách các địa điểm du lịch đã lưu của nhóm.
 */
exports.getSavedPlacesByGroup = async (req, res) => {
    try {
        const groupId = parsePositiveInt(req.params.groupId);
        if (!groupId) {
            return res.status(400).json({ success: false, message: 'GroupID không hợp lệ.' });
        }

        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({ success: false, message: 'Không thể kết nối tới SQL Server.' });
        }

        const result = await pool.request()
            .input('GroupID', sql.Int, groupId)
            .query(`
                SELECT
                    sp.PlaceID,
                    sp.GroupID,
                    sp.UserID,
                    sp.PlaceName,
                    sp.Address,
                    sp.Latitude,
                    sp.Longitude,
                    sp.Note,
                    sp.CreatedAt,
                    u.full_name AS CreatedByName
                FROM SavedPlaces sp
                LEFT JOIN Users u ON sp.UserID = u.user_id
                WHERE sp.GroupID = @GroupID
                ORDER BY sp.CreatedAt DESC
            `);

        return res.json({ success: true, data: result.recordset });
    } catch (err) {
        console.error('Lỗi lấy danh sách địa điểm:', err);
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ: ' + err.message });
    }
};

/**
 * DELETE /api/places/:placeId
 * Xóa điểm đến đã lưu khỏi bản đồ nhóm.
 */
exports.deleteSavedPlace = async (req, res) => {
    try {
        const placeId = parsePositiveInt(req.params.placeId);
        if (!placeId) {
            return res.status(400).json({ success: false, message: 'PlaceID không hợp lệ.' });
        }

        const pool = await poolPromise;
        if (!pool) {
            return res.status(503).json({ success: false, message: 'Không thể kết nối tới SQL Server.' });
        }

        const requesterId = parsePositiveInt(req.user?.user_id);
        const requesterRole = Number(req.user?.role || 2);

        const request = pool.request().input('PlaceID', sql.Int, placeId);
        let ownershipClause = '';
        if (requesterId && requesterRole !== 1) {
            request.input('RequesterID', sql.Int, requesterId);
            ownershipClause = 'AND UserID = @RequesterID';
        }

        const result = await request.query(
            `DELETE FROM SavedPlaces OUTPUT DELETED.PlaceID WHERE PlaceID = @PlaceID ${ownershipClause}`
        );

        if (result.recordset.length === 0) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy địa điểm hoặc bạn không có quyền xóa.' });
        }

        return res.json({ success: true, message: 'Đã xóa địa điểm khỏi lịch trình.' });
    } catch (err) {
        console.error('Lỗi xóa địa điểm:', err);
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ: ' + err.message });
    }
};
