-- ========================================================
-- Script khởi tạo Database cho Family Expense App
-- Hệ thống Quản lý Tài chính Gia đình Thông minh (MS SQL Server)
-- ========================================================

IF NOT EXISTS (SELECT * FROM sys.databases WHERE name = 'FamilyExpenseDB')
BEGIN
    CREATE DATABASE FamilyExpenseDB;
END
GO

USE FamilyExpenseDB;
GO

-- ========================================================
-- 1. Bảng Users (Người dùng & Phân quyền)
-- Role = 1: Admin / Chủ hộ (xem, duyệt tất cả hóa đơn trong nhóm)
-- Role = 2: Thành viên (quét hóa đơn, đóng góp chi tiêu vào nhóm)
-- ========================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Users')
BEGIN
    CREATE TABLE Users (
        user_id INT IDENTITY(1,1) PRIMARY KEY,
        full_name NVARCHAR(150) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        role INT NOT NULL DEFAULT 2 CHECK (role IN (1, 2)),
        avatar_url NVARCHAR(500) NULL,
        created_at DATETIME NOT NULL DEFAULT GETDATE()
    );
END
GO

-- ========================================================
-- 2. Bảng Groups (Nhóm Gia đình / Bạn bè)
-- ========================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Groups')
BEGIN
    CREATE TABLE Groups (
        group_id INT IDENTITY(1,1) PRIMARY KEY,
        group_name NVARCHAR(150) NOT NULL,
        created_by INT NULL FOREIGN KEY REFERENCES Users(user_id) ON DELETE SET NULL,
        created_at DATETIME NOT NULL DEFAULT GETDATE()
    );
END
GO

-- ========================================================
-- 3. Bảng GroupMembers (Thành viên trong Nhóm)
-- ========================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'GroupMembers')
BEGIN
    CREATE TABLE GroupMembers (
        id INT IDENTITY(1,1) PRIMARY KEY,
        group_id INT NOT NULL FOREIGN KEY REFERENCES Groups(group_id) ON DELETE CASCADE,
        user_id INT NOT NULL FOREIGN KEY REFERENCES Users(user_id) ON DELETE CASCADE,
        role INT NOT NULL DEFAULT 2 CHECK (role IN (1, 2)),
        joined_at DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT UQ_GroupMembers_Group_User UNIQUE (group_id, user_id)
    );
END
GO

-- ========================================================
-- 4. Bảng Messages (Tin nhắn 1-1 và Nhóm)
-- ========================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Messages')
BEGIN
    CREATE TABLE Messages (
        message_id INT IDENTITY(1,1) PRIMARY KEY,
        sender_id INT NOT NULL FOREIGN KEY REFERENCES Users(user_id),
        receiver_id INT NULL FOREIGN KEY REFERENCES Users(user_id),
        group_id INT NULL FOREIGN KEY REFERENCES Groups(group_id) ON DELETE CASCADE,
        content NVARCHAR(MAX) NOT NULL,
        is_read BIT NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL DEFAULT GETDATE()
    );
END
GO

-- ========================================================
-- 5. Bảng Categories (Danh mục chi tiêu chuẩn)
-- ========================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Categories')
BEGIN
    CREATE TABLE Categories (
        CategoryID INT IDENTITY(1,1) PRIMARY KEY,
        CategoryName NVARCHAR(100) NOT NULL UNIQUE,
        Icon NVARCHAR(50) NULL,
        Color NVARCHAR(20) NULL
    );

    INSERT INTO Categories (CategoryName, Icon, Color) VALUES
    (N'Ăn uống', 'Utensils', '#f97316'),
    (N'Mua sắm', 'ShoppingBag', '#3b82f6'),
    (N'Hóa đơn', 'Receipt', '#eab308'),
    (N'Hóa đơn điện nước', 'Zap', '#f59e0b'),
    (N'Di chuyển', 'Car', '#8b5cf6'),
    (N'Y tế', 'HeartPulse', '#ef4444'),
    (N'Giáo dục', 'GraduationCap', '#06b6d4'),
    (N'Khác', 'MoreHorizontal', '#64748b');
END
GO

-- ========================================================
-- 6. Bảng Transactions (Giao dịch chi tiêu / Hóa đơn OCR)
-- ========================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Transactions')
BEGIN
    CREATE TABLE Transactions (
        TransactionID INT IDENTITY(1,1) PRIMARY KEY,
        GroupID INT NOT NULL FOREIGN KEY REFERENCES Groups(group_id),
        UserID INT NOT NULL FOREIGN KEY REFERENCES Users(user_id),
        StoreName NVARCHAR(255) NOT NULL,
        TotalAmount DECIMAL(18, 2) NOT NULL CHECK (TotalAmount >= 0),
        TransactionDate DATETIME NOT NULL DEFAULT GETDATE(),
        Category NVARCHAR(100) NOT NULL DEFAULT N'Khác',
        ReceiptImageUrl NVARCHAR(500) NULL,
        ItemsJson NVARCHAR(MAX) NULL,
        Status NVARCHAR(20) NOT NULL DEFAULT N'Pending' CHECK (Status IN (N'Pending', N'Approved', N'Rejected')),
        ApprovedBy INT NULL FOREIGN KEY REFERENCES Users(user_id),
        ApprovedAt DATETIME NULL,
        CreatedAt DATETIME NOT NULL DEFAULT GETDATE()
    );

    CREATE INDEX IX_Transactions_GroupID_Date
        ON Transactions (GroupID, TransactionDate DESC);

    CREATE INDEX IX_Transactions_UserID_CreatedAt
        ON Transactions (UserID, CreatedAt DESC);
END
GO

PRINT N'✅ Khởi tạo Database FamilyExpenseDB (Users, Groups, GroupMembers, Messages, Categories, Transactions) thành công!';
GO

-- ========================================================
-- 7. Bảng Friendships (Kết bạn & Người thân)
-- ========================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Friendships')
BEGIN
    CREATE TABLE Friendships (
        FriendshipID INT IDENTITY(1,1) PRIMARY KEY,
        RequesterID INT NOT NULL FOREIGN KEY REFERENCES Users(user_id),
        AddresseeID INT NOT NULL FOREIGN KEY REFERENCES Users(user_id),
        Status NVARCHAR(20) NOT NULL DEFAULT N'Pending' CHECK (Status IN (N'Pending', N'Accepted', N'Declined')),
        CreatedAt DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT UQ_Friendships_Pair UNIQUE (RequesterID, AddresseeID)
    );

    CREATE INDEX IX_Friendships_Addressee_Status ON Friendships (AddresseeID, Status);
END
GO

-- ========================================================
-- 8. Bảng Posts (Đăng bài & Đính kèm hóa đơn)
-- ========================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Posts')
BEGIN
    CREATE TABLE Posts (
        PostID INT IDENTITY(1,1) PRIMARY KEY,
        UserID INT NOT NULL FOREIGN KEY REFERENCES Users(user_id),
        GroupID INT NULL FOREIGN KEY REFERENCES Groups(group_id),
        Content NVARCHAR(MAX) NULL,
        ImageUrl NVARCHAR(500) NULL,
        TransactionID INT NULL FOREIGN KEY REFERENCES Transactions(TransactionID) ON DELETE SET NULL,
        Feeling NVARCHAR(100) NULL,
        CreatedAt DATETIME NOT NULL DEFAULT GETDATE()
    );

    CREATE INDEX IX_Posts_Group_CreatedAt ON Posts (GroupID, CreatedAt DESC);
    CREATE INDEX IX_Posts_User_CreatedAt ON Posts (UserID, CreatedAt DESC);
END
GO

-- ========================================================
-- 9. Bảng PostLikes & PostComments (Tương tác bài viết)
-- ========================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'PostLikes')
BEGIN
    CREATE TABLE PostLikes (
        LikeID INT IDENTITY(1,1) PRIMARY KEY,
        PostID INT NOT NULL FOREIGN KEY REFERENCES Posts(PostID) ON DELETE CASCADE,
        UserID INT NOT NULL FOREIGN KEY REFERENCES Users(user_id),
        CreatedAt DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT UQ_PostLikes_Post_User UNIQUE (PostID, UserID)
    );
END
GO

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'PostComments')
BEGIN
    CREATE TABLE PostComments (
        CommentID INT IDENTITY(1,1) PRIMARY KEY,
        PostID INT NOT NULL FOREIGN KEY REFERENCES Posts(PostID) ON DELETE CASCADE,
        UserID INT NOT NULL FOREIGN KEY REFERENCES Users(user_id),
        Content NVARCHAR(1000) NOT NULL,
        CreatedAt DATETIME NOT NULL DEFAULT GETDATE()
    );

    CREATE INDEX IX_PostComments_Post_CreatedAt ON PostComments (PostID, CreatedAt ASC);
END
GO

-- ========================================================
-- 10. Bảng Stories (Khoảnh khắc gia đình - hết hạn sau 24 giờ)
-- ========================================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Stories')
BEGIN
    CREATE TABLE Stories (
        StoryID INT IDENTITY(1,1) PRIMARY KEY,
        UserID INT NOT NULL FOREIGN KEY REFERENCES Users(user_id),
        GroupID INT NULL FOREIGN KEY REFERENCES Groups(group_id),
        MediaUrl NVARCHAR(500) NOT NULL,
        Caption NVARCHAR(300) NULL,
        CreatedAt DATETIME NOT NULL DEFAULT GETDATE(),
        ExpiresAt DATETIME NOT NULL DEFAULT DATEADD(HOUR, 24, GETDATE())
    );

    CREATE INDEX IX_Stories_ExpiresAt ON Stories (ExpiresAt DESC);
END
GO

PRINT N'✅ Khởi tạo các bảng Social (Friendships, Posts, PostLikes, PostComments, Stories) thành công!';
GO

-- ========================================================
-- 11. Cập nhật Transactions (Thêm tọa độ vị trí) & Tạo bảng SavedPlaces (Bản đồ Du lịch)
-- ========================================================
IF EXISTS (SELECT * FROM sys.tables WHERE name = 'Transactions')
BEGIN
    IF COL_LENGTH('Transactions', 'LocationName') IS NULL
        ALTER TABLE Transactions ADD LocationName NVARCHAR(255) NULL;
    IF COL_LENGTH('Transactions', 'Latitude') IS NULL
        ALTER TABLE Transactions ADD Latitude DECIMAL(10, 7) NULL;
    IF COL_LENGTH('Transactions', 'Longitude') IS NULL
        ALTER TABLE Transactions ADD Longitude DECIMAL(10, 7) NULL;
END
GO

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'SavedPlaces')
BEGIN
    CREATE TABLE SavedPlaces (
        PlaceID INT IDENTITY(1,1) PRIMARY KEY,
        GroupID INT NOT NULL FOREIGN KEY REFERENCES Groups(group_id) ON DELETE CASCADE,
        UserID INT NOT NULL FOREIGN KEY REFERENCES Users(user_id),
        PlaceName NVARCHAR(255) NOT NULL,
        Address NVARCHAR(500) NULL,
        Latitude DECIMAL(10, 7) NOT NULL,
        Longitude DECIMAL(10, 7) NOT NULL,
        Note NVARCHAR(500) NULL,
        CreatedAt DATETIME NOT NULL DEFAULT GETDATE()
    );

    CREATE INDEX IX_SavedPlaces_GroupID_CreatedAt ON SavedPlaces (GroupID, CreatedAt DESC);
END
GO

PRINT N'✅ Cập nhật Transactions và tạo bảng SavedPlaces thành công!';
