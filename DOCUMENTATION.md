# Tài liệu Đặc tả Nghiệp vụ, Kiến trúc & Cơ sở dữ liệu — FamilyExpense AI

> **Phiên bản:** 1.0  
> **Tech Stack:** ReactJS (Vite + Tailwind CSS + Leaflet + Three.js), Node.js (Express.js + Multer + `@google/genai`), Microsoft SQL Server (`mssql`).

---

## 1. Tổng quan Nghiệp vụ & Ma trận Phân quyền

**FamilyExpense AI** là nền tảng quản lý tài chính gia đình và nhóm bạn bè kết hợp mạng xã hội nội bộ, tự động hóa bóc tách hóa đơn bằng AI (Gemini 2.5 Flash) và khám phá bản đồ du lịch 2D/3D.

### 1.1. Luồng hoạt động theo Nhóm (`GroupID`)
1. Mỗi người dùng (`Users`) có vai trò hệ thống (`role = 1` hoặc `role = 2`) và có thể tham gia một hoặc nhiều nhóm (`Groups` thông qua `GroupMembers`).
2. Mọi giao dịch chi tiêu (`Transactions`), bài đăng bảng tin (`Posts`), khoảnh khắc (`Stories`), tin nhắn nhóm (`Messages`) và điểm đến du lịch (`SavedPlaces`) đều gắn với `GroupID` và `UserID` của người tạo.
3. Khi thành viên quét hóa đơn mới (`POST /api/transactions`), hệ thống tự động gán trạng thái:
   - **`Pending`** nếu người tạo là Thành viên (`Role = 2`) — chờ Chủ hộ duyệt.
   - **`Approved`** nếu người tạo là Chủ hộ / Admin (`Role = 1`).

### 1.2. Ma trận Phân quyền (RBAC)

| Chức năng / Nghiệp vụ | Role = 1 (Admin / Chủ hộ) | Role = 2 (Thành viên) | Khách (Chưa đăng nhập) |
| :--- | :---: | :---: | :---: |
| Đăng ký / Đăng nhập / Quên mật khẩu (OTP) | ✅ | ✅ | ✅ |
| Quét hóa đơn AI OCR (`POST /api/receipts/scan`) | ✅ | ✅ | ✅ (Demo) |
| Lưu chi tiêu vào nhóm (`POST /api/transactions`) | ✅ (Tự động `Approved`) | ✅ (Trạng thái `Pending`) | ❌ |
| Xem tất cả hóa đơn trong nhóm (`GET /api/transactions`) | ✅ | ✅ (Trong nhóm / của mình) | ❌ |
| Duyệt / Từ chối hóa đơn (`PATCH /api/transactions/:id/status`) | ✅ | ❌ (`403 Forbidden`) | ❌ (`401`) |
| Trợ lý AI Chatbot hỏi đáp số liệu nhóm (`POST /api/chat`) | ✅ (Toàn nhóm) | ✅ (Nhóm của mình) | ⚠️ (Không có dữ liệu DB) |
| Kết bạn, Trang cá nhân, Story 24h, Đăng bài, Like, Bình luận | ✅ | ✅ | ❌ |
| Bản đồ Du lịch 2D/3D & Lưu điểm đến (`SavedPlaces`) | ✅ (Xóa mọi điểm đến) | ✅ (Chỉ xóa điểm do mình tạo) | ✅ (Chỉ xem 2D/3D) |
| Bảng điều khiển Quản trị (`/admin/*`) | ✅ | ❌ | ❌ |

---

## 2. Thiết kế Cơ sở dữ liệu (MS SQL Server — `FamilyExpenseDB`)

### 2.1. Sơ đồ quan hệ thực thể (ERD)

```mermaid
erDiagram
    Users ||--o{ Groups : "creates (created_by)"
    Users ||--o{ GroupMembers : "joins"
    Groups ||--o{ GroupMembers : "has"
    Users ||--o{ Messages : "sends/receives"
    Groups ||--o{ Messages : "contains"
    Users ||--o{ Transactions : "creates / approves"
    Groups ||--o{ Transactions : "owns"
    Users ||--o{ Friendships : "requests / receives"
    Users ||--o{ Posts : "authors"
    Groups ||--o{ Posts : "belongs to"
    Transactions ||--o{ Posts : "attached to"
    Posts ||--o{ PostLikes : "receives"
    Users ||--o{ PostLikes : "likes"
    Posts ||--o{ PostComments : "has"
    Users ||--o{ PostComments : "writes"
    Users ||--o{ Stories : "posts"
    Groups ||--o{ Stories : "shared in"
    Users ||--o{ SavedPlaces : "pins"
    Groups ||--o{ SavedPlaces : "plans"

    Users {
        int user_id PK
        nvarchar full_name
        varchar email UK
        varchar password_hash
        int role
        nvarchar avatar_url
        datetime created_at
    }
    Groups {
        int group_id PK
        nvarchar group_name
        int created_by FK
        datetime created_at
    }
    GroupMembers {
        int id PK
        int group_id FK
        int user_id FK
        int role
        datetime joined_at
    }
    Categories {
        int CategoryID PK
        nvarchar CategoryName UK
        nvarchar Icon
        nvarchar Color
    }
    Transactions {
        int TransactionID PK
        int GroupID FK
        int UserID FK
        nvarchar StoreName
        decimal TotalAmount
        datetime TransactionDate
        nvarchar Category
        nvarchar ReceiptImageUrl
        nvarchar ItemsJson
        nvarchar Status
        int ApprovedBy FK
        datetime ApprovedAt
        nvarchar LocationName
        decimal Latitude
        decimal Longitude
        datetime CreatedAt
    }
    Friendships {
        int FriendshipID PK
        int RequesterID FK
        int AddresseeID FK
        nvarchar Status
        datetime CreatedAt
    }
    Posts {
        int PostID PK
        int UserID FK
        int GroupID FK
        nvarchar Content
        nvarchar ImageUrl
        int TransactionID FK
        nvarchar Feeling
        datetime CreatedAt
    }
    PostLikes {
        int LikeID PK
        int PostID FK
        int UserID FK
        datetime CreatedAt
    }
    PostComments {
        int CommentID PK
        int PostID FK
        int UserID FK
        nvarchar Content
        datetime CreatedAt
    }
    Stories {
        int StoryID PK
        int UserID FK
        int GroupID FK
        nvarchar MediaUrl
        nvarchar Caption
        datetime CreatedAt
        datetime ExpiresAt
    }
    SavedPlaces {
        int PlaceID PK
        int GroupID FK
        int UserID FK
        nvarchar PlaceName
        nvarchar Address
        decimal Latitude
        decimal Longitude
        nvarchar Note
        datetime CreatedAt
    }
```

### 2.2. Chi tiết các bảng

1. **`Users`**: `user_id` (INT, PK, Identity), `full_name` (NVARCHAR(150)), `email` (VARCHAR(255), UNIQUE), `password_hash` (VARCHAR(255)), `role` (INT: `1` Admin / `2` Thành viên), `avatar_url` (NVARCHAR(500), NULL), `created_at` (DATETIME).
2. **`Groups`**: `group_id` (INT, PK, Identity), `group_name` (NVARCHAR(150)), `created_by` (INT, FK -> `Users`), `created_at` (DATETIME).
3. **`GroupMembers`**: `id` (INT, PK, Identity), `group_id` (INT, FK -> `Groups`), `user_id` (INT, FK -> `Users`), `role` (INT), `joined_at` (DATETIME). Unique `(group_id, user_id)`.
4. **`Messages`**: `message_id` (INT, PK, Identity), `sender_id` (INT, FK -> `Users`), `receiver_id` (INT, FK -> `Users`, NULL nếu chat nhóm), `group_id` (INT, FK -> `Groups`, NULL nếu chat 1-1), `content` (NVARCHAR(MAX)), `is_read` (BIT), `created_at` (DATETIME).
5. **`Categories`**: `CategoryID` (INT, PK, Identity), `CategoryName` (NVARCHAR(100), UNIQUE), `Icon` (NVARCHAR(50)), `Color` (NVARCHAR(20)).
6. **`Transactions`**: `TransactionID` (INT, PK, Identity), `GroupID` (INT, FK -> `Groups`), `UserID` (INT, FK -> `Users`), `StoreName` (NVARCHAR(255)), `TotalAmount` (DECIMAL(18,2)), `TransactionDate` (DATETIME), `Category` (NVARCHAR(100)), `ReceiptImageUrl` (NVARCHAR(500)), `ItemsJson` (NVARCHAR(MAX)), `Status` (`Pending` / `Approved` / `Rejected`), `ApprovedBy` (INT, FK -> `Users`), `ApprovedAt` (DATETIME), `LocationName` (NVARCHAR(255)), `Latitude` (DECIMAL(10,7)), `Longitude` (DECIMAL(10,7)), `CreatedAt` (DATETIME).
7. **`Friendships`**: `FriendshipID` (INT, PK, Identity), `RequesterID` (INT, FK -> `Users`), `AddresseeID` (INT, FK -> `Users`), `Status` (`Pending` / `Accepted` / `Declined`), `CreatedAt` (DATETIME). Unique `(RequesterID, AddresseeID)`.
8. **`Posts`**: `PostID` (INT, PK, Identity), `UserID` (INT, FK -> `Users`), `GroupID` (INT, FK -> `Groups`), `Content` (NVARCHAR(MAX)), `ImageUrl` (NVARCHAR(500)), `TransactionID` (INT, FK -> `Transactions`, NULL), `Feeling` (NVARCHAR(100)), `CreatedAt` (DATETIME).
9. **`PostLikes`**: `LikeID` (INT, PK, Identity), `PostID` (INT, FK -> `Posts`), `UserID` (INT, FK -> `Users`), `CreatedAt` (DATETIME). Unique `(PostID, UserID)`.
10. **`PostComments`**: `CommentID` (INT, PK, Identity), `PostID` (INT, FK -> `Posts`), `UserID` (INT, FK -> `Users`), `Content` (NVARCHAR(1000)), `CreatedAt` (DATETIME).
11. **`Stories`**: `StoryID` (INT, PK, Identity), `UserID` (INT, FK -> `Users`), `GroupID` (INT, FK -> `Groups`), `MediaUrl` (NVARCHAR(500)), `Caption` (NVARCHAR(300)), `CreatedAt` (DATETIME), `ExpiresAt` (DATETIME, mặc định +24 giờ).
12. **`SavedPlaces`**: `PlaceID` (INT, PK, Identity), `GroupID` (INT, FK -> `Groups`), `UserID` (INT, FK -> `Users`), `PlaceName` (NVARCHAR(255)), `Address` (NVARCHAR(500)), `Latitude` (DECIMAL(10,7)), `Longitude` (DECIMAL(10,7)), `Note` (NVARCHAR(500)), `CreatedAt` (DATETIME).

---

## 3. Đặc tả Luồng xử lý từng Chức năng (Data Flow)

### 3.1. Quét hóa đơn thông minh AI OCR
1. **Frontend (`ReceiptScanner.jsx`)**: Người dùng kéo/thả hoặc chụp ảnh (`jpg`, `jpeg`, `png`, `webp`, tối đa 5MB) ở trạng thái **Upload**, gửi `FormData` lên `POST /api/receipts/scan` (chuyển sang trạng thái **Processing**).
2. **Backend (`uploadMiddleware.js` -> `receiptController.js` -> `geminiReceiptService.js`)**:
   - Multer kiểm tra định dạng/dung lượng và lưu file vào `backend/uploads/receipts/`.
   - `geminiReceiptService` đọc ảnh base64, gọi `@google/genai` model `gemini-2.5-flash` kèm `responseMimeType: 'application/json'` và `responseSchema` ép kiểu 5 trường (`storeName`, `totalAmount`, `transactionDate`, `category`, `items`). Nếu ảnh mờ không đọc được -> xóa file tạm và trả mã `422`.
3. **Review & Confirm**: Frontend hiển thị bố cục 2 cột (ảnh gốc đối chiếu bên trái, form chỉnh sửa + gắn vị trí bản đồ bên phải). Khi bấm **"Xác nhận & Lưu chi tiêu"**, gọi `POST /api/transactions` lưu vào MS SQL Server.

### 3.2. Trợ lý AI Chatbot hỏi đáp dữ liệu SQL
1. **Frontend (`MiniChatWidget.jsx`)**: Gửi `{ message, groupId, userId }` kèm `Bearer Token` tới `POST /api/chat`.
2. **Backend (`routes/aiChat.js`)**:
   - Truy vấn `Transactions` trong MS SQL Server (tổng hợp chi tiêu tháng hiện tại theo `Category` + 60 giao dịch gần nhất).
   - Đính kèm JSON số liệu thực tế vào `systemInstruction` và gọi `gemini-2.5-flash` để trả lời chính xác bằng tiếng Việt.

### 3.3. Bản đồ Du lịch 2D (Leaflet/OSM) & Nhập vai 3D (Three.js)
1. **Bản đồ 2D (`MapExplorer.jsx`)**: Tải theo yêu cầu (`React.lazy`), dùng OpenStreetMap TileLayer kết hợp CSS Dark Mode filter, tìm kiếm và Reverse Geocoding miễn phí qua Nominatim, cho phép lưu điểm đến (`POST /api/places`) hoặc gắn tọa độ vào hóa đơn.
2. **Bản đồ 3D (`TravelWorld3D.jsx`)**: Tải lười khi chuyển sang tab **Bản đồ 3D**, dựng thế giới Low-poly với 5 Landmark + các cột mốc `SavedPlaces`, nhân vật 3D điều khiển bằng `W/A/S/D`, mũi tên, `Shift` hoặc D-pad ảo, camera góc nhìn thứ 3 có xoay chuột, tự động thống kê chi tiêu tại Checkpoint và dọn dẹp WebGL (`dispose`) khi đóng.

### 3.4. Mạng xã hội Gia đình (`UserHome.jsx` & `UserProfile.jsx`)
- **Bạn bè & Trang cá nhân**: Tìm kiếm người dùng, gửi/chấp nhận/từ chối lời mời kết bạn (`Friendships`); bấm vào thành viên mở `/user/profile/:userId` gồm Tab Bài viết và Tab Ảnh (kèm Lightbox phóng to).
- **Story 24h**: Upload ảnh khoảnh khắc (`POST /api/stories`), hiển thị các Story còn hạn trong 24h bằng Story Viewer toàn màn hình có thanh tiến trình tự chuyển.
- **Bảng tin**: Đăng bài kèm ảnh/video, cảm xúc và đính kèm hóa đơn có sẵn từ `Transactions`; hỗ trợ Thích và Bình luận trực tiếp.

---

## 4. Danh sách API Endpoints

| Method | Endpoint | Mô tả chức năng | Yêu cầu Auth |
| :--- | :--- | :--- | :---: |
| `POST` | `/api/auth/register` | Đăng ký tài khoản mới (mặc định `role = 2`) | Không |
| `POST` | `/api/auth/login` | Đăng nhập, cấp JWT Token | Không |
| `POST` | `/api/auth/forgot-password` | Gửi mã OTP 6 số qua Gmail | Không |
| `POST` | `/api/auth/verify-otp` | Xác minh mã OTP | Không |
| `POST` | `/api/auth/reset-password` | Đặt lại mật khẩu mới | Không |
| `GET` | `/api/auth/me` | Lấy thông tin người dùng hiện tại | JWT |
| `PUT` | `/api/auth/change-password` | Đổi mật khẩu khi đã đăng nhập | JWT |
| `POST` | `/api/receipts/scan` | Quét ảnh hóa đơn bằng Gemini 2.5 Flash OCR | Tùy chọn |
| `GET` | `/api/transactions` | Lấy danh sách giao dịch (phân trang `page`, `limit`) | Tùy chọn |
| `GET` | `/api/transactions/groups` | Lấy danh sách nhóm của người dùng | Tùy chọn |
| `POST` | `/api/transactions` | Lưu giao dịch đã xác nhận vào SQL Server | Tùy chọn |
| `PATCH` | `/api/transactions/:id/status` | Duyệt / Từ chối hóa đơn (`Role = 1`) | JWT (`Role=1`) |
| `POST` | `/api/chat` | Chat với Trợ lý AI Gemini 2.5 kèm dữ liệu SQL | Tùy chọn |
| `GET` | `/api/places/:groupId` | Lấy danh sách địa điểm du lịch đã lưu của nhóm | Tùy chọn |
| `POST` | `/api/places` | Lưu điểm đến mới lên bản đồ nhóm | Tùy chọn |
| `DELETE` | `/api/places/:placeId` | Xóa điểm đến (chủ sở hữu hoặc Admin) | Tùy chọn |
| `GET` | `/api/friends/search` | Tìm kiếm người dùng kèm trạng thái kết bạn | Tùy chọn |
| `POST` | `/api/friends/request` | Gửi lời mời kết bạn | Tùy chọn |
| `PUT` | `/api/friends/respond` | Chấp nhận / Từ chối lời mời kết bạn | Tùy chọn |
| `GET` | `/api/friends/list` | Lấy danh sách bạn bè & lời mời đang chờ | Tùy chọn |
| `GET` | `/api/users/:userId/profile` | Lấy hồ sơ, bạn chung, bài viết & bộ sưu tập ảnh | Tùy chọn |
| `GET` | `/api/stories` | Lấy danh sách Story còn hạn (24h) | Tùy chọn |
| `POST` | `/api/stories` | Upload ảnh Story mới (tối đa 5MB) | Tùy chọn |
| `GET` | `/api/posts` | Lấy bảng tin gia đình (phân trang `page`, `limit`) | Tùy chọn |
| `POST` | `/api/posts` | Đăng bài mới (text, media, cảm xúc, hóa đơn) | Tùy chọn |
| `POST` | `/api/posts/:id/like` | Thả tim / Bỏ tim bài viết | Tùy chọn |
| `POST` | `/api/posts/:id/comment` | Thêm bình luận vào bài viết | Tùy chọn |
| `POST` | `/api/messages` | Gửi tin nhắn 1-1 hoặc tin nhắn nhóm | Không |
| `GET` | `/api/messages/contacts/:userId` | Lấy danh bạ và số tin chưa đọc | Không |
| `GET` | `/api/messages/groups/:userId` | Lấy danh sách nhóm chat của user | Không |
| `POST` | `/api/messages/groups` | Tạo nhóm chat mới | Không |
