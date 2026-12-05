const jwt = require('jsonwebtoken');

const getJwtSecret = () => process.env.JWT_SECRET || 'ChuoiBiMatTuyetDoiCuaBan';

const authMiddleware = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({
            success: false,
            message: 'Vui lòng cung cấp token xác thực (Bearer Token).'
        });
    }

    try {
        const decoded = jwt.verify(token, getJwtSecret());
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(403).json({
            success: false,
            message: 'Token không hợp lệ hoặc đã hết hạn.'
        });
    }
};

/**
 * Middleware xác thực tùy chọn: nếu có Bearer Token hợp lệ thì gắn req.user,
 * nếu không có token vẫn cho đi tiếp để controller xử lý linh hoạt.
 */
const optionalAuthMiddleware = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return next();
    }

    try {
        req.user = jwt.verify(token, getJwtSecret());
    } catch {
        req.user = null;
    }

    return next();
};

module.exports = authMiddleware;
module.exports.authMiddleware = authMiddleware;
module.exports.optionalAuthMiddleware = optionalAuthMiddleware;
