/**
 * Tự động kiểm tra và tạo các bảng còn thiếu trong FamilyExpenseDB khi Backend khởi động,
 * giúp tránh lỗi 500 "Invalid object name" nếu chưa chạy thủ công file database.sql.
 */
async function ensureTables(pool) {
    if (!pool) return;

    const sqlScript = `
        IF EXISTS (SELECT * FROM sys.tables WHERE name = 'Users')
           AND COL_LENGTH('Users', 'avatar_url') IS NULL
        BEGIN
            ALTER TABLE Users ADD avatar_url NVARCHAR(500) NULL;
        END;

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
            (N'Di chuyển', 'Car', '#8b5cf6'),
            (N'Y tế', 'HeartPulse', '#ef4444'),
            (N'Khác', 'MoreHorizontal', '#64748b');
        END;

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
        END;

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
        END;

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
        END;

        IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'PostLikes')
        BEGIN
            CREATE TABLE PostLikes (
                LikeID INT IDENTITY(1,1) PRIMARY KEY,
                PostID INT NOT NULL FOREIGN KEY REFERENCES Posts(PostID) ON DELETE CASCADE,
                UserID INT NOT NULL FOREIGN KEY REFERENCES Users(user_id),
                CreatedAt DATETIME NOT NULL DEFAULT GETDATE(),
                CONSTRAINT UQ_PostLikes_Post_User UNIQUE (PostID, UserID)
            );
        END;

        IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'PostComments')
        BEGIN
            CREATE TABLE PostComments (
                CommentID INT IDENTITY(1,1) PRIMARY KEY,
                PostID INT NOT NULL FOREIGN KEY REFERENCES Posts(PostID) ON DELETE CASCADE,
                UserID INT NOT NULL FOREIGN KEY REFERENCES Users(user_id),
                Content NVARCHAR(1000) NOT NULL,
                CreatedAt DATETIME NOT NULL DEFAULT GETDATE()
            );
        END;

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
        END;

        IF EXISTS (SELECT * FROM sys.tables WHERE name = 'Transactions')
        BEGIN
            IF COL_LENGTH('Transactions', 'LocationName') IS NULL
                ALTER TABLE Transactions ADD LocationName NVARCHAR(255) NULL;
            IF COL_LENGTH('Transactions', 'Latitude') IS NULL
                ALTER TABLE Transactions ADD Latitude DECIMAL(10, 7) NULL;
            IF COL_LENGTH('Transactions', 'Longitude') IS NULL
                ALTER TABLE Transactions ADD Longitude DECIMAL(10, 7) NULL;
        END;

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
        END;
    `;

    try {
        await pool.request().batch(sqlScript);
        console.log('✅ Đã đồng bộ các bảng SQL Server (Transactions, Friendships, Posts, PostLikes, PostComments, Stories).');
    } catch (err) {
        console.warn('⚠️ Không thể tự động đồng bộ bảng SQL Server:', err.message);
    }
}

module.exports = { ensureTables };
