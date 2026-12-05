# Tài liệu Phân tích Cấu trúc Mã nguồn & Hướng dẫn Bảo trì — FamilyExpense

> Tài liệu này mô tả chi tiết cấu trúc thư mục, nhiệm vụ từng module/controller/service/component, các hàm quan trọng và hướng dẫn vị trí chỉnh sửa trực tiếp trong mã nguồn dự án **FamilyExpense**.

---

## 1. Sơ đồ cây thư mục dự án (Directory Tree)

```text
family-expense-app/
├── DOCUMENTATION.md                 # Tài liệu đặc tả nghiệp vụ, ERD & danh sách API
├── CODE_STRUCTURE_DOCS.md           # Tài liệu phân tích từng module/class & hướng dẫn sửa code
├── backend/
│   ├── .env                         # Biến môi trường (DB, JWT_SECRET, EMAIL, GEMINI_API_KEY, GEMINI_MODEL)
│   ├── database.sql                 # Script SQL Server khởi tạo toàn bộ 12 bảng
│   ├── server.js                    # Điểm khởi chạy Express, Helmet, Compression, CORS, Rate Limit & mount Routes
│   ├── config/
│   │   ├── db.js                    # Cấu hình kết nối MS SQL Server (mssql ConnectionPool)
│   │   └── initTables.js            # Tự động kiểm tra và tạo bảng thiếu khi server khởi động
│   ├── middleware/
│   │   ├── authMiddleware.js        # Xác thực JWT (bắt buộc & tùy chọn)
│   │   └── uploadMiddleware.js      # Cấu hình Multer lưu ảnh/video vào uploads/ (giới hạn 5MB/10MB)
│   ├── services/
│   │   └── geminiReceiptService.js  # Giao tiếp Google GenAI SDK (gemini-3.5-flash-lite) đọc hóa đơn
│   ├── controllers/
│   │   ├── authController.js        # Đăng ký, đăng nhập, OTP quên mật khẩu, đổi mật khẩu
│   │   ├── receiptController.js     # Nhận ảnh hóa đơn & gọi geminiReceiptService
│   │   ├── transactionController.js # Lưu, truy vấn phân trang & duyệt hóa đơn nhóm
│   │   ├── friendController.js      # Tìm kiếm, gửi/chấp nhận/từ chối kết bạn
│   │   ├── userProfileController.js # Lấy hồ sơ cá nhân, bạn chung, bài viết & ảnh
│   │   ├── postController.js        # Đăng bài, bảng tin phân trang, thả tim, bình luận
│   │   ├── storyController.js       # Đăng & lấy khoảnh khắc gia đình (24h)
│   │   ├── placeController.js       # Lưu, xem & xóa điểm đến du lịch trên bản đồ
│   │   └── messageController.js     # Nhắn tin 1-1 và chat nhóm
│   ├── routes/
│   │   ├── aiChat.js                # API Chatbot AI (SQL Server -> Gemini 3.5 Flash Lite)
│   │   ├── authRoutes.js            # Định tuyến /api/auth/*
│   │   ├── receiptRoutes.js         # Định tuyến /api/receipts/scan & /api/scan-receipt
│   │   ├── transactionRoutes.js     # Định tuyến /api/transactions/*
│   │   ├── friendRoutes.js          # Định tuyến /api/friends/*
│   │   ├── userRoutes.js            # Định tuyến /api/users/:userId/profile
│   │   ├── postRoutes.js            # Định tuyến /api/posts/*
│   │   ├── storyRoutes.js           # Định tuyến /api/stories/*
│   │   ├── placeRoutes.js           # Định tuyến /api/places/*
│   │   └── messageRoutes.js         # Định tuyến /api/messages/*
│   └── utils/
│       └── sendEmail.js             # Gửi email OTP qua Gmail SMTP (Nodemailer)
└── frontend/
    ├── .env                         # Biến môi trường Frontend (VITE_API_URL)
    └── src/
        ├── App.jsx                  # Khai báo Router, bảo vệ Route & Lazy Loading
        ├── index.css                # Tailwind CSS & CSS Dark Mode cho bản đồ Leaflet
        ├── context/
        │   └── ThemeContext.jsx     # Quản lý trạng thái giao diện Sáng / Tối
        ├── components/
        │   ├── AdminRoute.jsx       # Bảo vệ route chỉ cho Role = 1
        │   ├── UserRoute.jsx        # Bảo vệ route chỉ cho Role = 2
        │   ├── MiniChatWidget.jsx   # Bong bóng Chatbot AI nổi góc màn hình
        │   ├── MapExplorer.jsx      # Bản đồ 2D (Leaflet + OpenStreetMap + Nominatim) & chuyển đổi 3D
        │   ├── TravelWorld3D.jsx    # Không gian Bản đồ 3D nhập vai nhân vật (Three.js)
        │   └── ThemeToggle.jsx      # Nút chuyển đổi Dark / Light Mode
        └── pages/
            ├── Home.jsx             # Trang chủ giới thiệu, Demo AI, nút Bản đồ & Chatbot
            ├── ReceiptScanner.jsx   # Trang Quét hóa đơn 3 trạng thái & lịch sử duyệt
            ├── Login.jsx / Register.jsx / ForgotPassword.jsx
            ├── pagesUser/
            │   ├── UserHome.jsx     # Bảng tin gia đình, Story 24h, Kết bạn & Bản đồ
            │   ├── UserProfile.jsx  # Trang cá nhân bạn bè (Tab Bài viết & Tab Ảnh + Lightbox)
            │   └── ChatPage.jsx     # Trang nhắn tin 1-1 & nhóm
            └── pagesAdmin/
                └── AdminDashboard.jsx # Giao diện quản trị hệ thống (Overview, Users, Groups, AI Usage...)
```

---

## 2. Phân tích chi tiết từng Module ở Backend

### 2.1. `geminiReceiptService`
- **Đường dẫn file:** `backend/services/geminiReceiptService.js`
- **Nhiệm vụ chính:** Gửi ảnh hóa đơn lên Google GenAI (`@google/genai`) bằng Structured Outputs (`responseSchema`) để bóc tách JSON chuẩn.
- **Các hàm quan trọng:**
  - `scanReceiptWithGemini(filePath, mimeType)`:
    - *Input:* Đường dẫn file ảnh trên đĩa (`filePath`), loại MIME (`mimeType`).
    - *Output:* Object chuẩn `{ storeName, totalAmount, transactionDate, category, items }`. Ném `ReceiptScanError` (`422`/`502`/`503`) nếu ảnh mờ hoặc thiếu key.
  - `normalizeAmount(value)`, `normalizeDate(value, fallbackDate)`, `normalizeCategory(value)`, `normalizeItems(items)`: Chuẩn hóa dữ liệu trước khi trả về controller.
- **Hướng dẫn tự sửa:**
  - *Đổi tên model AI:* Sửa biến `GEMINI_MODEL` ở **dòng 4** (hoặc sửa `GEMINI_MODEL` trong `backend/.env`).
  - *Đổi danh mục cho phép:* Sửa mảng `ALLOWED_CATEGORIES` ở **dòng 6–13**.
  - *Đổi prompt hướng dẫn OCR:* Sửa mảng `prompt` ở **dòng 138–148**.

### 2.2. `receiptController`
- **Đường dẫn file:** `backend/controllers/receiptController.js`
- **Nhiệm vụ chính:** Nhận file ảnh từ Multer, gọi `scanReceiptWithGemini` và tự động xóa file tạm nếu quét thất bại.
- **Các hàm quan trọng:**
  - `scanReceipt(req, res)`:
    - *Input:* `req.file` (từ Multer).
    - *Output:* JSON `{ success: true, data: { ...extractedData, receiptImageUrl } }`.
- **Hướng dẫn tự sửa:**
  - *Đổi đường dẫn URL ảnh trả về cho Frontend:* Sửa biến `receiptImageUrl` ở **dòng 21**.

### 2.3. `aiChat` (Chatbot AI + SQL Server)
- **Đường dẫn file:** `backend/routes/aiChat.js`
- **Nhiệm vụ chính:** Truy vấn số liệu chi tiêu thực tế từ bảng `Transactions` trong SQL Server rồi đưa vào `systemInstruction` cho Gemini trả lời câu hỏi tiếng Việt.
- **Các hàm quan trọng:**
  - `fetchFinancialContext({ groupId, userId, role })`:
    - *Input:* `groupId`, `userId`, `role`.
    - *Output:* Object JSON gồm `currentMonthTotalVND`, `monthlyByCategory` và `recentTransactions` (60 giao dịch gần nhất).
  - `router.post('/chat', ...)`:
    - *Input:* `req.body = { message, groupId?, userId? }`.
    - *Output:* JSON `{ success: true, reply, model, hasDatabaseContext }`.
- **Hướng dẫn tự sửa:**
  - *Đổi model AI:* Sửa `GEMINI_MODEL` ở **dòng 8** hoặc trong `backend/.env`.
  - *Đổi câu truy vấn SQL lấy ngữ cảnh cho AI:* Sửa 2 câu query trong `fetchFinancialContext` ở **dòng 72–112**.
  - *Đổi phong cách trả lời / prompt hệ thống:* Sửa mảng `systemInstruction` ở **dòng 167–179**.

### 2.4. `transactionController`
- **Đường dẫn file:** `backend/controllers/transactionController.js`
- **Nhiệm vụ chính:** Quản lý lưu trữ, truy vấn phân trang và phân quyền duyệt hóa đơn trong nhóm.
- **Các hàm quan trọng:**
  - `createTransaction(req, res)`: Kiểm tra `GroupID`, `UserID`, gán `Status = 'Approved'` nếu `role = 1` hoặc `'Pending'` nếu `role = 2`, lưu vào bảng `Transactions` (kèm tọa độ `LocationName`, `Latitude`, `Longitude` nếu có).
  - `getTransactions(req, res)`: Truy vấn danh sách giao dịch có phân trang `OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY`.
  - `updateTransactionStatus(req, res)`: Chỉ cho phép `role === 1` cập nhật `Status` (`Approved`/`Rejected`).
  - `getAvailableGroups(req, res)`: Trả về danh sách nhóm của user (hoặc toàn bộ nhóm với `role = 1`).
- **Hướng dẫn tự sửa:**
  - *Thay đổi logic duyệt tự động theo Role:* Sửa `initialStatus` ở **dòng 120** trong `createTransaction`.
  - *Đổi số bản ghi mặc định mỗi trang:* Sửa `limit` ở **dòng 222** trong `getTransactions`.

### 2.5. `authController` & `authMiddleware`
- **Đường dẫn file:** `backend/controllers/authController.js`, `backend/middleware/authMiddleware.js`
- **Nhiệm vụ chính:** Xác thực tài khoản (bcrypt + JWT), khôi phục mật khẩu bằng OTP 6 số qua Gmail, bảo vệ các route cần đăng nhập.
- **Các hàm quan trọng:**
  - `register`, `login`, `forgotPassword`, `verifyOtp`, `resetPassword`, `getMe`, `changePassword`.
  - `authMiddleware(req, res, next)`: Bắt buộc Bearer Token hợp lệ.
  - `optionalAuthMiddleware(req, res, next)`: Gắn `req.user` nếu có token, không chặn nếu chưa đăng nhập.
- **Hướng dẫn tự sửa:**
  - *Đổi thời hạn JWT Token:* Sửa `{ expiresIn: '7d' }` trong `register` / `login` của `authController.js`.

### 2.6. Các Controller Mạng xã hội & Bản đồ
- **`friendController.js`** (`backend/controllers/friendController.js`):
  - `searchUsers`, `sendFriendRequest`, `respondFriendRequest`, `getFriendsList` — thao tác với bảng `Friendships` và `Users`.
- **`userProfileController.js`** (`backend/controllers/userProfileController.js`):
  - `getUserProfile` — tổng hợp thông tin người dùng, bạn bè chung, bài viết (`Posts`) và ảnh (`Posts` + `Stories`).
- **`postController.js`** (`backend/controllers/postController.js`):
  - `createPost`, `getPosts` (có phân trang `OFFSET/FETCH`), `toggleLike` (`PostLikes`), `addComment` (`PostComments`).
- **`storyController.js`** (`backend/controllers/storyController.js`):
  - `createStory` (lưu ảnh + `ExpiresAt = +24h`), `getActiveStories` (`WHERE ExpiresAt > GETDATE()`).
- **`placeController.js`** (`backend/controllers/placeController.js`):
  - `createSavedPlace`, `getSavedPlacesByGroup`, `deleteSavedPlace` (chỉ chủ sở hữu hoặc Admin `role = 1` được xóa).
- **`messageController.js`** (`backend/controllers/messageController.js`):
  - `sendMessage`, `getMessages`, `getGroupMessages`, `getContacts`, `getUserGroups`, `createGroup`, `getUnreadCount`.

### 2.7. `uploadMiddleware` & `db` / `initTables` / `server.js`
- **`uploadMiddleware.js`** (`backend/middleware/uploadMiddleware.js`): Giới hạn ảnh tối đa `5MB` (`jpg`, `jpeg`, `png`, `webp`) cho hóa đơn/story và `10MB` cho media bài đăng (`jpg`, `jpeg`, `png`, `webp`, `mp4`, `webm`).
- **`db.js` & `initTables.js`** (`backend/config/`): Kết nối `FamilyExpenseDB` và tự động tạo các bảng còn thiếu khi khởi động.
- **`server.js`** (`backend/server.js`): Bật `helmet`, `compression`, `cors`, `express-rate-limit` (giới hạn 25 request / 15 phút cho các API AI để bảo vệ hạn mức) và phục vụ tĩnh `/uploads`.

---

## 3. Phân tích chi tiết từng Component / Page ở Frontend

| File / Component | Đường dẫn | Nhiệm vụ giao diện | State quan trọng | API Backend gọi tới |
| :--- | :--- | :--- | :--- | :--- |
| **`App.jsx`** | `frontend/src/App.jsx` | Định tuyến React Router, bảo vệ quyền `UserRoute`/`AdminRoute`, tách bundle bằng `React.lazy` | — | — |
| **`Home.jsx`** | `frontend/src/pages/Home.jsx` | Landing Page, Header đồng bộ Dark Mode hiển thị tên/vai trò/nhóm, Demo OCR, mở Bản đồ & Chatbot | `mobileMenuOpen`, `isMapOpen`, `isScanModalOpen`, `activeGroupName` | `GET /api/transactions/groups` |
| **`ReceiptScanner.jsx`** | `frontend/src/pages/ReceiptScanner.jsx` | Quét hóa đơn 3 trạng thái (Upload -> Processing -> Review 2 cột), gắn vị trí bản đồ, duyệt hóa đơn (`Role=1`) | `step`, `selectedFile`, `formData`, `transactions`, `showMapPicker` | `POST /api/receipts/scan`, `POST /api/transactions`, `GET /api/transactions`, `PATCH /api/transactions/:id/status` |
| **`MiniChatWidget.jsx`** | `frontend/src/components/MiniChatWidget.jsx` | Bong bóng Chatbot AI nổi góc màn hình, gợi ý câu hỏi nhanh & hiển thị câu trả lời theo dữ liệu SQL | `isOpen`, `messages`, `input`, `loading` | `POST /api/chat` |
| **`MapExplorer.jsx`** | `frontend/src/components/MapExplorer.jsx` | Bản đồ 2D Dark Mode (Leaflet + OpenStreetMap + Nominatim), lưu điểm đến & nút chuyển sang Bản đồ 3D | `viewMode`, `searchText`, `suggestions`, `selectedPlace`, `savedPlaces` | `GET /api/places/:groupId`, `POST /api/places`, `DELETE /api/places/:placeId`, `GET /api/transactions` |
| **`TravelWorld3D.jsx`** | `frontend/src/components/TravelWorld3D.jsx` | Thế giới 3D Low-poly (Three.js), nhân vật điều khiển `WASD`/D-pad, camera góc nhìn thứ 3, Checkpoint chi tiêu | `activeZone`, `sprintActive`, `allLandmarks`, `zoneSpending` | Nhận dữ liệu `savedPlaces` & `transactions` từ `MapExplorer.jsx` |
| **`UserHome.jsx`** | `frontend/src/pages/pagesUser/UserHome.jsx` | Mạng xã hội gia đình: Bảng tin, Đăng bài (ảnh/cảm xúc/hóa đơn), Story 24h + Story Viewer, Bạn bè & Lời mời | `activeNav`, `posts`, `stories`, `friends`, `pendingRequests`, `viewerStoryIndex` | `/api/posts/*`, `/api/stories`, `/api/friends/*`, `/api/transactions` |
| **`UserProfile.jsx`** | `frontend/src/pages/pagesUser/UserProfile.jsx` | Trang cá nhân thành viên/bạn bè với nút kết bạn, Tab Bài viết & Tab Ảnh (Lightbox) | `profileData`, `activeTab`, `lightboxPhoto` | `GET /api/users/:userId/profile`, `POST /api/friends/request`, `PUT /api/friends/respond` |
| **`ChatPage.jsx`** | `frontend/src/pages/pagesUser/ChatPage.jsx` | Nhắn tin 1-1 và tạo/nhắn tin nhóm gia đình | `activeTab`, `contacts`, `groups`, `messages` | `/api/messages/*` |

---

## 4. Luồng chạy từ đầu đến cuối (End-to-End Flow)

1. **Quét hóa đơn AI OCR:**
   `ReceiptScanner.jsx` (chọn/kéo ảnh) -> `POST /api/receipts/scan` -> `uploadMiddleware.js` (lưu ảnh vào `uploads/receipts/`, kiểm tra <= 5MB) -> `receiptController.js` -> `geminiReceiptService.js` (gọi `gemini-3.5-flash-lite` với `responseSchema`) -> Trả JSON về `ReceiptScanner.jsx` (Review 2 cột, chọn thêm vị trí trên `MapExplorer`) -> Bấm **"Xác nhận & Lưu chi tiêu"** -> `POST /api/transactions` -> `transactionController.js` -> Lưu vào bảng **`Transactions`** (MS SQL Server).
2. **Trợ lý AI Chatbot:**
   `MiniChatWidget.jsx` (gửi câu hỏi + `groupId` + `userId`) -> `POST /api/chat` -> `routes/aiChat.js` (`fetchFinancialContext` truy vấn bảng **`Transactions`**) -> Đính kèm JSON số liệu vào `systemInstruction` -> Gọi `gemini-3.5-flash-lite` -> Trả câu trả lời chính xác về UI.
3. **Bản đồ Du lịch 2D & Nhập vai 3D:**
   Bấm **"Bản đồ du lịch"** (`Home.jsx` / `UserHome.jsx`) -> Lazy load `MapExplorer.jsx` -> Tìm địa điểm qua Nominatim / click bản đồ -> Bấm **"Lưu điểm đến"** -> `POST /api/places` -> Lưu vào bảng **`SavedPlaces`**. Khi chuyển sang **"Bản đồ 3D"**, lazy load `TravelWorld3D.jsx` hiển thị 5 Landmark + các điểm `SavedPlaces` dưới dạng cột mốc 3D.
4. **Mạng xã hội Gia đình:**
   - *Kết bạn:* `UserHome.jsx` -> `GET /api/friends/search` -> `POST /api/friends/request` -> `PUT /api/friends/respond` -> Lưu bảng **`Friendships`**.
   - *Story 24h:* Chọn ảnh -> `POST /api/stories` -> Lưu `uploads/stories/` & bảng **`Stories`** (`ExpiresAt = +24h`).
   - *Đăng bài:* Nhập nội dung, ảnh/video, cảm xúc, đính kèm hóa đơn -> `POST /api/posts` -> Lưu bảng **`Posts`**, tương tác qua **`PostLikes`** và **`PostComments`**.
