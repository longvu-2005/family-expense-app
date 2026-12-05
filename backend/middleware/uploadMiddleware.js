const fs = require('fs');
const path = require('path');
const multer = require('multer');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'receipts');
const STORIES_UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'stories');
const POSTS_UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'posts');

[UPLOAD_DIR, STORIES_UPLOAD_DIR, POSTS_UPLOAD_DIR].forEach((dir) => {
    fs.mkdirSync(dir, { recursive: true });
});

const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_IMAGE_MIMES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp'
]);

const ALLOWED_POST_EXTS = new Set([...ALLOWED_IMAGE_EXTS, '.mp4', '.webm']);
const ALLOWED_POST_MIMES = new Set([
    ...ALLOWED_IMAGE_MIMES,
    'video/mp4',
    'video/webm'
]);

const createDiskUploader = (targetDir, prefix, allowedMimes, allowedExts, maxFileSizeMB = 5) => {
    const storage = multer.diskStorage({
        destination: (req, file, cb) => {
            fs.mkdirSync(targetDir, { recursive: true });
            cb(null, targetDir);
        },
        filename: (req, file, cb) => {
            const ext = path.extname(file.originalname || '').toLowerCase();
            const safeExt = allowedExts.has(ext) ? ext : '.jpg';
            const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
            cb(null, `${prefix}-${uniqueSuffix}${safeExt}`);
        }
    });

    const fileFilter = (req, file, cb) => {
        const mime = (file.mimetype || '').toLowerCase();
        const ext = path.extname(file.originalname || '').toLowerCase();

        if (!allowedMimes.has(mime) || (ext && !allowedExts.has(ext))) {
            const err = new Error('Định dạng tệp không hợp lệ. Chỉ cho phép ảnh JPG, JPEG, PNG, WEBP.');
            err.statusCode = 400;
            return cb(err, false);
        }
        cb(null, true);
    };

    return multer({
        storage,
        fileFilter,
        limits: {
            fileSize: maxFileSizeMB * 1024 * 1024
        }
    });
};

const wrapMulter = (uploader, fieldName, maxMB) => (req, res, next) => {
    uploader.single(fieldName)(req, res, (err) => {
        if (!err) return next();

        if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(400).json({
                    success: false,
                    message: `Dung lượng tệp vượt quá giới hạn tối đa (${maxMB}MB).`
                });
            }
            return res.status(400).json({
                success: false,
                message: `Lỗi tải tệp lên: ${err.message}`
            });
        }

        return res.status(err.statusCode || 400).json({
            success: false,
            message: err.message || 'Không thể xử lý tệp đã tải lên.'
        });
    });
};

const receiptUploader = createDiskUploader(UPLOAD_DIR, 'receipt', ALLOWED_IMAGE_MIMES, ALLOWED_IMAGE_EXTS, 5);
const storyUploader = createDiskUploader(STORIES_UPLOAD_DIR, 'story', ALLOWED_IMAGE_MIMES, ALLOWED_IMAGE_EXTS, 5);
const postUploader = createDiskUploader(POSTS_UPLOAD_DIR, 'post', ALLOWED_POST_MIMES, ALLOWED_POST_EXTS, 10);

module.exports = {
    uploadReceiptImage: wrapMulter(receiptUploader, 'receipt', 5),
    uploadStoryMedia: wrapMulter(storyUploader, 'media', 5),
    uploadPostMedia: wrapMulter(postUploader, 'media', 10),
    UPLOAD_DIR,
    STORIES_UPLOAD_DIR,
    POSTS_UPLOAD_DIR
};




