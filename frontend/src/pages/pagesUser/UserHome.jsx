import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import axios from "axios";
import {
    Home,
    Users,
    UsersRound,
    MessageSquare,
    Bell,
    Search,
    Receipt,
    Wallet,
    PieChart,
    User,
    Settings,
    LogOut,
    Heart,
    MessageCircle,
    Share2,
    Image as ImageIcon,
    Smile,
    Send,
    MoreHorizontal,
    Sparkles,
    Plus,
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    ShieldCheck,
    ScanLine,
    Cake,
    UserPlus,
    UserCheck,
    Check,
    X,
    XCircle,
    Clock,
    Globe,
    ArrowUpRight,
    Loader2,
    MapPin
} from "lucide-react";
import MiniChatWidget from "../../components/MiniChatWidget";
import ThemeToggle from "../../components/ThemeToggle";
const GoogleMapExplorer = lazy(() => import("../../components/MapExplorer"));
import "./UserHome.css";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000";

const FEELING_OPTIONS = [
    "😊 Vui vẻ",
    "🍽️ Ăn ngon",
    "🛍️ Mua sắm",
    "💖 Hạnh phúc",
    "🎉 Ăn mừng",
    "☕ Thư giãn"
];

const resolveMediaUrl = (url) => {
    if (!url) return "";
    if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:") || url.startsWith("blob:")) {
        return url;
    }
    return `${API_BASE}${url.startsWith("/") ? "" : "/"}${url}`;
};

const money = (value) =>
    new Intl.NumberFormat("vi-VN").format(Number(value || 0)) + "đ";

function readUser() {
    try {
        return JSON.parse(
            localStorage.getItem("user") ||
            localStorage.getItem("lw_user") ||
            "{}"
        );
    } catch {
        return {};
    }
}

export default function UserHome({ user: userProp }) {
    const navigate = useNavigate();
    const currentUser = userProp || readUser();
    const token = localStorage.getItem("token") || "";
    const myUserId = Number(currentUser?.user_id || currentUser?.id || 0);

    const authHeaders = useMemo(
        () => (token ? { Authorization: `Bearer ${token}` } : {}),
        [token]
    );

    const [activeNav, setActiveNav] = useState("Trang chủ");
    const [search, setSearch] = useState("");
    const [notice, setNotice] = useState("");
    const [userDropdown, setUserDropdown] = useState(false);

    // Dữ liệu thật từ SQL Server
    const [posts, setPosts] = useState([]);
    const [loadingPosts, setLoadingPosts] = useState(true);
    const [stories, setStories] = useState([]);
    const [friends, setFriends] = useState([]);
    const [pendingRequests, setPendingRequests] = useState([]);
    const [transactions, setTransactions] = useState([]);
    const [activeGroupId, setActiveGroupId] = useState(null);

    // Khung đăng bài
    const [showComposer, setShowComposer] = useState(false);
    const [postText, setPostText] = useState("");
    const [postImage, setPostImage] = useState("");
    const [selectedFile, setSelectedFile] = useState(null);
    const [selectedPreview, setSelectedPreview] = useState("");
    const [selectedFeeling, setSelectedFeeling] = useState("");
    const [showFeelingPicker, setShowFeelingPicker] = useState(false);
    const [selectedTransaction, setSelectedTransaction] = useState(null);
    const [showReceiptPicker, setShowReceiptPicker] = useState(false);
    const [publishingPost, setPublishingPost] = useState(false);

    // Bình luận
    const [commentInputs, setCommentInputs] = useState({});
    const [expandedComments, setExpandedComments] = useState({});

    // Modal đăng Story & Trình xem Story toàn màn hình
    const [showCreateStoryModal, setShowCreateStoryModal] = useState(false);
    const [storyFile, setStoryFile] = useState(null);
    const [storyPreview, setStoryPreview] = useState("");
    const [storyCaption, setStoryCaption] = useState("");
    const [uploadingStory, setUploadingStory] = useState(false);
    const [viewerStoryIndex, setViewerStoryIndex] = useState(null);
    const [storyProgress, setStoryProgress] = useState(0);

    // Trang Bạn bè & Người thân
    const [friendTab, setFriendTab] = useState("friends"); // 'friends' | 'requests' | 'search'
    const [friendSearchQuery, setFriendSearchQuery] = useState("");
    const [friendSearchResults, setFriendSearchResults] = useState([]);
    const [searchingFriends, setSearchingFriends] = useState(false);

    // Bản đồ du lịch Google Maps
    const [isMapOpen, setIsMapOpen] = useState(false);

    const displayName =
        currentUser.full_name ||
        currentUser.fullName ||
        currentUser.name ||
        "Thành viên gia đình";

    const avatarLetter = displayName.trim().charAt(0).toUpperCase() || "U";

    const notify = (message) => {
        setNotice(message);
        window.setTimeout(() => setNotice(""), 2800);
    };

    const loadSocialData = useCallback(async () => {
        if (!myUserId) return;
        try {
            setLoadingPosts(true);
            const [groupsRes, postsRes, storiesRes, friendsRes, txRes] = await Promise.allSettled([
                axios.get(`${API_BASE}/api/transactions/groups`, {
                    params: { userId: myUserId },
                    headers: authHeaders
                }),
                axios.get(`${API_BASE}/api/posts`, {
                    params: { userId: myUserId },
                    headers: authHeaders
                }),
                axios.get(`${API_BASE}/api/stories`, {
                    params: { userId: myUserId },
                    headers: authHeaders
                }),
                axios.get(`${API_BASE}/api/friends/list`, {
                    params: { userId: myUserId },
                    headers: authHeaders
                }),
                axios.get(`${API_BASE}/api/transactions`, {
                    params: { userId: myUserId, role: Number(currentUser?.role || 2) },
                    headers: authHeaders
                })
            ]);

            if (groupsRes.status === "fulfilled" && groupsRes.value.data?.success && groupsRes.value.data.data.length > 0) {
                setActiveGroupId(groupsRes.value.data.data[0].group_id);
            }
            if (postsRes.status === "fulfilled" && postsRes.value.data?.success) {
                setPosts(postsRes.value.data.data || []);
            }
            if (storiesRes.status === "fulfilled" && storiesRes.value.data?.success) {
                setStories(storiesRes.value.data.data || []);
            }
            if (friendsRes.status === "fulfilled" && friendsRes.value.data?.success) {
                setFriends(friendsRes.value.data.data?.friends || []);
                setPendingRequests(friendsRes.value.data.data?.pendingRequests || []);
            }
            if (txRes.status === "fulfilled" && txRes.value.data?.success) {
                setTransactions(txRes.value.data.data || []);
            }
        } finally {
            setLoadingPosts(false);
        }
    }, [myUserId, authHeaders, currentUser?.role]);

    useEffect(() => {
        loadSocialData();
    }, [loadSocialData]);

    // Tự động chạy thanh thời gian Story Viewer (5 giây / story)
    useEffect(() => {
        if (viewerStoryIndex === null || stories.length === 0) return undefined;
        setStoryProgress(0);

        const interval = window.setInterval(() => {
            setStoryProgress((prev) => {
                if (prev >= 100) {
                    if (viewerStoryIndex < stories.length - 1) {
                        setViewerStoryIndex((idx) => idx + 1);
                    } else {
                        setViewerStoryIndex(null);
                    }
                    return 0;
                }
                return prev + 2;
            });
        }, 100);

        return () => window.clearInterval(interval);
    }, [viewerStoryIndex, stories.length]);

    const visiblePosts = useMemo(() => {
        const keyword = search.trim().toLowerCase();
        if (!keyword) return posts;
        return posts.filter(
            (post) =>
                (post.name || "").toLowerCase().includes(keyword) ||
                (post.text || "").toLowerCase().includes(keyword) ||
                (post.transaction?.storeName || "").toLowerCase().includes(keyword)
        );
    }, [posts, search]);

    const handleLogout = () => {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        localStorage.removeItem("role");
        navigate("/login", { replace: true });
    };

    const handlePostFileChange = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
            notify("Vui lòng chọn tệp hình ảnh hoặc video hợp lệ.");
            return;
        }
        if (file.size > 20 * 1024 * 1024) {
            notify("Tệp đính kèm không được vượt quá 20 MB.");
            return;
        }

        if (selectedPreview) URL.revokeObjectURL(selectedPreview);
        setSelectedFile(file);
        setSelectedPreview(URL.createObjectURL(file));
        setPostImage("");
        setShowComposer(true);
        event.target.value = "";
    };

    const publishPost = async (event) => {
        event.preventDefault();
        if (!postText.trim() && !selectedFile && !postImage.trim() && !selectedTransaction) {
            notify("Vui lòng nhập nội dung, chọn ảnh hoặc đính kèm hóa đơn để đăng!");
            return;
        }

        setPublishingPost(true);
        try {
            const payload = new FormData();
            payload.append("userId", String(myUserId));
            if (activeGroupId) payload.append("groupId", String(activeGroupId));
            if (postText.trim()) payload.append("content", postText.trim());
            if (selectedFeeling) payload.append("feeling", selectedFeeling);
            if (selectedTransaction?.TransactionID) {
                payload.append("transactionId", String(selectedTransaction.TransactionID));
            }
            if (selectedFile) {
                payload.append("media", selectedFile);
            } else if (postImage.trim()) {
                payload.append("imageUrl", postImage.trim());
            }

            const res = await axios.post(`${API_BASE}/api/posts`, payload, {
                headers: {
                    "Content-Type": "multipart/form-data",
                    ...authHeaders
                }
            });

            if (res.data?.success && res.data?.data) {
                setPosts((prev) => [res.data.data, ...prev]);
                setPostText("");
                setPostImage("");
                setSelectedFile(null);
                if (selectedPreview) URL.revokeObjectURL(selectedPreview);
                setSelectedPreview("");
                setSelectedFeeling("");
                setSelectedTransaction(null);
                setShowFeelingPicker(false);
                setShowComposer(false);
                notify("Bài viết đã được lưu và chia sẻ lên bảng tin gia đình!");
            }
        } catch (err) {
            notify(err.response?.data?.message || "Không thể đăng bài viết. Vui lòng kiểm tra Backend/SQL Server.");
        } finally {
            setPublishingPost(false);
        }
    };

    const toggleLike = async (postId) => {
        try {
            const res = await axios.post(
                `${API_BASE}/api/posts/${postId}/like`,
                { userId: myUserId },
                { headers: authHeaders }
            );
            if (res.data?.success) {
                const { liked, likes } = res.data.data;
                setPosts((prev) =>
                    prev.map((post) => (post.id === postId ? { ...post, liked, likes } : post))
                );
            }
        } catch {
            notify("Không thể cập nhật lượt thích lúc này.");
        }
    };

    const addComment = async (postId) => {
        const text = (commentInputs[postId] || "").trim();
        if (!text) return;

        try {
            const res = await axios.post(
                `${API_BASE}/api/posts/${postId}/comment`,
                { userId: myUserId, content: text },
                { headers: authHeaders }
            );
            if (res.data?.success && res.data?.data) {
                setPosts((prev) =>
                    prev.map((post) =>
                        post.id === postId
                            ? { ...post, comments: [...(post.comments || []), res.data.data] }
                            : post
                    )
                );
                setCommentInputs((prev) => ({ ...prev, [postId]: "" }));
                setExpandedComments((prev) => ({ ...prev, [postId]: true }));
            }
        } catch {
            notify("Không thể gửi bình luận.");
        }
    };

    // Story Upload
    const handleStoryFileChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) {
            notify("Vui lòng chọn tệp ảnh cho khoảnh khắc.");
            return;
        }
        if (storyPreview) URL.revokeObjectURL(storyPreview);
        setStoryFile(file);
        setStoryPreview(URL.createObjectURL(file));
    };

    const handleCreateStory = async (e) => {
        e.preventDefault();
        if (!storyFile) {
            notify("Vui lòng chọn ảnh khoảnh khắc.");
            return;
        }
        setUploadingStory(true);
        try {
            const fd = new FormData();
            fd.append("media", storyFile);
            fd.append("userId", String(myUserId));
            if (activeGroupId) fd.append("groupId", String(activeGroupId));
            if (storyCaption.trim()) fd.append("caption", storyCaption.trim());

            const res = await axios.post(`${API_BASE}/api/stories`, fd, {
                headers: {
                    "Content-Type": "multipart/form-data",
                    ...authHeaders
                }
            });
            if (res.data?.success && res.data?.data) {
                setStories((prev) => [res.data.data, ...prev]);
                setShowCreateStoryModal(false);
                setStoryFile(null);
                if (storyPreview) URL.revokeObjectURL(storyPreview);
                setStoryPreview("");
                setStoryCaption("");
                notify("Đã đăng khoảnh khắc gia đình (hiển thị 24 giờ)!");
            }
        } catch (err) {
            notify(err.response?.data?.message || "Không thể đăng khoảnh khắc.");
        } finally {
            setUploadingStory(false);
        }
    };

    // Bạn bè & Người thân API
    const handleSearchFriends = async (queryText) => {
        setFriendSearchQuery(queryText);
        setSearchingFriends(true);
        try {
            const res = await axios.get(`${API_BASE}/api/friends/search`, {
                params: { q: queryText, userId: myUserId },
                headers: authHeaders
            });
            if (res.data?.success) {
                setFriendSearchResults(res.data.data || []);
            }
        } catch {
            // Bỏ qua lỗi tạm thời
        } finally {
            setSearchingFriends(false);
        }
    };

    const handleSendFriendRequest = async (addresseeId, name) => {
        try {
            const res = await axios.post(
                `${API_BASE}/api/friends/request`,
                { requesterId: myUserId, addresseeId },
                { headers: authHeaders }
            );
            if (res.data?.success) {
                setFriendSearchResults((prev) =>
                    prev.map((u) =>
                        u.user_id === addresseeId ? { ...u, friendshipStatus: "PendingSent" } : u
                    )
                );
                notify(`Đã gửi lời mời kết bạn tới ${name}!`);
            }
        } catch (err) {
            notify(err.response?.data?.message || "Không thể gửi lời mời kết bạn.");
        }
    };

    const handleRespondFriend = async (friendshipId, status) => {
        try {
            const res = await axios.put(
                `${API_BASE}/api/friends/respond`,
                { friendshipId, status, userId: myUserId },
                { headers: authHeaders }
            );
            if (res.data?.success) {
                notify(res.data.message);
                loadSocialData();
            }
        } catch (err) {
            notify(err.response?.data?.message || "Không thể xử lý lời mời kết bạn.");
        }
    };

    const navGroups = [
        {
            title: "TỔNG QUAN",
            items: [
                { label: "Trang chủ", icon: Home, badge: null, action: () => setActiveNav("Trang chủ") },
                {
                    label: "Bạn bè & Người thân",
                    icon: Users,
                    badge: pendingRequests.length > 0 ? String(pendingRequests.length) : null,
                    action: () => {
                        setActiveNav("Bạn bè & Người thân");
                        handleSearchFriends("");
                    }
                },
                { label: "Nhóm gia đình", icon: UsersRound, badge: null, action: () => navigate("/user/chat?tab=groups") },
                { label: "Bản đồ du lịch", icon: MapPin, badge: "NEW", action: () => setIsMapOpen(true) },
                { label: "Tin nhắn", icon: MessageSquare, badge: null, action: () => navigate("/user/chat") },
                { label: "Thông báo", icon: Bell, badge: null, action: () => notify("Xem thông báo nhắc nhở tài chính mới") }
            ]
        },
        {
            title: "QUẢN LÝ TÀI CHÍNH",
            items: [
                { label: "Quét hóa đơn AI", icon: ScanLine, badge: "HOT", action: () => navigate("/scanner") },
                { label: "Khoản chi tiêu", icon: Receipt, badge: null, action: () => navigate("/scanner") },
                { label: "Hạn mức ngân sách", icon: Wallet, badge: null, action: () => notify("Tính năng Ngân sách hàng tháng đang cập nhật") },
                { label: "Báo cáo tài chính", icon: PieChart, badge: null, action: () => notify("Báo cáo phân tích thu chi gia đình") }
            ]
        },
        {
            title: "CÁ NHÂN",
            items: [
                { label: "Hồ sơ cá nhân", icon: User, badge: null, action: () => navigate(`/user/profile/${myUserId}`) },
                { label: "Cài đặt tài khoản", icon: Settings, badge: null, action: () => notify("Cài đặt tùy chọn thông báo & giao diện") }
            ]
        }
    ];

    const monthlyExpenseTotal = useMemo(() => {
        const now = new Date();
        return transactions
            .filter((t) => {
                const d = new Date(t.TransactionDate);
                return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
            })
            .reduce((sum, t) => sum + Number(t.TotalAmount || 0), 0);
    }, [transactions]);

    return (
        <div className="family-home">
            {/* TOPBAR */}
            <header className="fh-topbar">
                <Link to="/user" className="fh-brand" aria-label="Về trang chủ">
                    <div className="fh-brand-icon">
                        <ShieldCheck size={22} className="text-white" />
                    </div>
                    <span className="fh-brand-text">
                        Family<span className="fh-brand-accent">Expense</span>
                    </span>
                    <span className="fh-role-pill">USER</span>
                </Link>

                <div className="fh-search">
                    <Search size={18} className="fh-search-icon" />
                    <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Tìm kiếm bài viết, thành viên, chi tiêu..."
                    />
                    {search && (
                        <button onClick={() => setSearch("")} aria-label="Xóa tìm kiếm" className="fh-clear-search">
                            <X size={15} />
                        </button>
                    )}
                </div>

                <div className="fh-top-actions">
                    <button
                        title="Quét hóa đơn AI"
                        onClick={() => navigate("/scanner")}
                        className="fh-quick-scan-btn"
                    >
                        <ScanLine size={16} />
                        <span>Quét Hóa Đơn AI</span>
                    </button>

                    <button title="Tin nhắn" onClick={() => navigate("/user/chat")} className="fh-action-btn">
                        <MessageSquare size={18} />
                    </button>

                    <button
                        title="Lời mời kết bạn"
                        onClick={() => {
                            setActiveNav("Bạn bè & Người thân");
                            setFriendTab("requests");
                        }}
                        className="fh-action-btn"
                    >
                        <Bell size={18} />
                        {pendingRequests.length > 0 && <i>{pendingRequests.length}</i>}
                    </button>

                    <div className="fh-theme-btn-wrap" title="Đổi giao diện">
                        <ThemeToggle variant="button" />
                    </div>

                    <div className="relative">
                        <button
                            className="fh-account"
                            onClick={() => setUserDropdown(!userDropdown)}
                            aria-label="Tài khoản cá nhân"
                        >
                            <span className="fh-avatar fh-avatar-small">{avatarLetter}</span>
                            <span className="fh-account-name">{displayName}</span>
                            <ChevronDown size={14} className="fh-account-chevron" />
                        </button>

                        {userDropdown && (
                            <div className="fh-dropdown-menu">
                                <div className="fh-dropdown-header">
                                    <div className="fh-avatar fh-avatar-small">{avatarLetter}</div>
                                    <div>
                                        <strong>{displayName}</strong>
                                        <p>{currentUser.email || "Thành viên gia đình"}</p>
                                    </div>
                                </div>
                                <div className="fh-dropdown-divider" />
                                <div style={{ padding: "8px 12px", display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "12px", fontWeight: "600" }}>
                                    <span style={{ color: "var(--fh-text)" }}>Giao diện</span>
                                    <ThemeToggle variant="switch" />
                                </div>
                                <div className="fh-dropdown-divider" />
                                <button onClick={() => { setUserDropdown(false); navigate("/scanner"); }}>
                                    <ScanLine size={15} /> Quét hóa đơn AI
                                </button>
                                <button onClick={() => { setUserDropdown(false); navigate(`/user/profile/${myUserId}`); }}>
                                    <User size={15} /> Hồ sơ cá nhân
                                </button>
                                <div className="fh-dropdown-divider" />
                                <button onClick={handleLogout} className="fh-logout-btn">
                                    <LogOut size={15} /> Đăng xuất
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </header>

            {/* MAIN THREE-COLUMN LAYOUT */}
            <div className="fh-layout">
                {/* 1. LEFT SIDEBAR */}
                <aside className="fh-sidebar">
                    <div
                        className="fh-profile-mini cursor-pointer"
                        onClick={() => navigate(`/user/profile/${myUserId}`)}
                    >
                        <div className="fh-avatar fh-avatar-large">{avatarLetter}</div>
                        <div className="fh-profile-copy">
                            <strong>{displayName}</strong>
                            <span>
                                <i className="fh-online-dot" /> Thành viên gia đình
                            </span>
                        </div>
                    </div>

                    <nav className="fh-navigation">
                        {navGroups.map((group) => (
                            <div className="fh-nav-group" key={group.title}>
                                <div className="fh-nav-heading">{group.title}</div>
                                {group.items.map((item) => {
                                    const IconComponent = item.icon;
                                    const isActive = activeNav === item.label;

                                    return (
                                        <button
                                            key={item.label}
                                            className={`fh-nav-item ${isActive ? "active" : ""}`}
                                            onClick={item.action}
                                        >
                                            <IconComponent size={18} className="fh-nav-icon" />
                                            <span>{item.label}</span>
                                            {item.badge && (
                                                <span className={`fh-nav-badge ${item.badge === "HOT" ? "badge-hot" : ""}`}>
                                                    {item.badge}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        ))}
                    </nav>

                    <div className="fh-sidebar-bottom">
                        <div className="fh-family-illustration">
                            <Sparkles size={28} className="text-amber-400 mx-auto" />
                        </div>
                        <h3>Quản lý chi tiêu gia đình<br />Thông minh & Tiết kiệm</h3>
                        <p>Theo dõi thu chi, chia sẻ khoảnh khắc và kết nối các thành viên.</p>
                        <button onClick={() => navigate("/scanner")} className="fh-sidebar-cta">
                            <ScanLine size={14} /> Thử Quét Hóa Đơn AI
                        </button>
                    </div>
                </aside>

                {/* 2. CENTER FEED / BẠN BÈ */}
                <main className="fh-feed">
                    {activeNav === "Bạn bè & Người thân" ? (
                        /* TRANG BẠN BÈ & NGƯỜI THÂN */
                        <section className="space-y-4">
                            <div className="fh-widget space-y-4" style={{ padding: "20px" }}>
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div>
                                        <h2 className="text-lg font-extrabold">Bạn bè & Người thân</h2>
                                        <p className="text-xs text-slate-400">
                                            Tìm kiếm thành viên mới, duyệt lời mời kết bạn và xem trang cá nhân.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setActiveNav("Trang chủ")}
                                        className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer"
                                    >
                                        ← Về Bảng tin
                                    </button>
                                </div>

                                {/* Tabs */}
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setFriendTab("friends")}
                                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                                            friendTab === "friends"
                                                ? "bg-indigo-600 text-white"
                                                : "bg-white/5 text-slate-300 hover:bg-white/10"
                                        }`}
                                    >
                                        Bạn bè hiện tại ({friends.length})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setFriendTab("requests")}
                                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                                            friendTab === "requests"
                                                ? "bg-indigo-600 text-white"
                                                : "bg-white/5 text-slate-300 hover:bg-white/10"
                                        }`}
                                    >
                                        Lời mời kết bạn
                                        {pendingRequests.length > 0 && (
                                            <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">
                                                {pendingRequests.length}
                                            </span>
                                        )}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setFriendTab("search");
                                            handleSearchFriends(friendSearchQuery);
                                        }}
                                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                                            friendTab === "search"
                                                ? "bg-indigo-600 text-white"
                                                : "bg-white/5 text-slate-300 hover:bg-white/10"
                                        }`}
                                    >
                                        Tìm bạn mới
                                    </button>
                                </div>

                                {/* Thanh tìm kiếm người dùng */}
                                <div className="flex items-center gap-2">
                                    <div className="flex-1 flex items-center gap-2 bg-slate-950/60 border border-white/10 rounded-xl px-3 py-2">
                                        <Search size={16} className="text-slate-400" />
                                        <input
                                            type="text"
                                            value={friendSearchQuery}
                                            onChange={(e) => {
                                                setFriendTab("search");
                                                handleSearchFriends(e.target.value);
                                            }}
                                            placeholder="Tìm theo tên hoặc email để thêm bạn bè..."
                                            className="w-full bg-transparent text-xs sm:text-sm outline-none"
                                        />
                                    </div>
                                </div>

                                {/* Tab 1: Danh sách bạn bè hiện tại */}
                                {friendTab === "friends" && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        {friends.length === 0 ? (
                                            <p className="col-span-full text-center text-xs text-slate-400 py-6">
                                                Bạn chưa kết bạn với thành viên nào. Hãy chuyển sang tab "Tìm bạn mới" để kết nối!
                                            </p>
                                        ) : (
                                            friends.map((f) => (
                                                <div
                                                    key={f.user_id}
                                                    onClick={() => navigate(`/user/profile/${f.user_id}`)}
                                                    className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 cursor-pointer transition"
                                                >
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div className="fh-avatar shrink-0">
                                                            {(f.full_name || "U").charAt(0).toUpperCase()}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <strong className="block text-sm truncate">{f.full_name}</strong>
                                                            <span className="block text-[11px] text-slate-400 truncate">{f.email}</span>
                                                        </div>
                                                    </div>
                                                    <span className="text-xs font-semibold text-indigo-400 shrink-0">
                                                        Xem hồ sơ →
                                                    </span>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                )}

                                {/* Tab 2: Lời mời kết bạn chờ duyệt */}
                                {friendTab === "requests" && (
                                    <div className="space-y-3">
                                        {pendingRequests.length === 0 ? (
                                            <p className="text-center text-xs text-slate-400 py-6">
                                                Hiện không có lời mời kết bạn nào đang chờ.
                                            </p>
                                        ) : (
                                            pendingRequests.map((reqItem) => (
                                                <div
                                                    key={reqItem.FriendshipID}
                                                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/5 border border-white/10"
                                                >
                                                    <div
                                                        className="flex items-center gap-3 cursor-pointer"
                                                        onClick={() => navigate(`/user/profile/${reqItem.user_id}`)}
                                                    >
                                                        <div className="fh-avatar">
                                                            {(reqItem.full_name || "U").charAt(0).toUpperCase()}
                                                        </div>
                                                        <div>
                                                            <strong className="block text-sm hover:underline">{reqItem.full_name}</strong>
                                                            <span className="text-[11px] text-slate-400">{reqItem.email}</span>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRespondFriend(reqItem.FriendshipID, "Accepted")}
                                                            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                                                        >
                                                            <Check size={14} /> Chấp nhận
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRespondFriend(reqItem.FriendshipID, "Declined")}
                                                            className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-red-500/20 text-slate-200 hover:text-red-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                                                        >
                                                            <XCircle size={14} /> Từ chối
                                                        </button>
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                )}

                                {/* Tab 3: Kết quả tìm kiếm người dùng */}
                                {friendTab === "search" && (
                                    <div className="space-y-2.5">
                                        {searchingFriends ? (
                                            <div className="flex items-center justify-center py-6 gap-2 text-xs text-slate-400">
                                                <Loader2 size={16} className="animate-spin" /> Đang tìm kiếm...
                                            </div>
                                        ) : friendSearchResults.length === 0 ? (
                                            <p className="text-center text-xs text-slate-400 py-6">
                                                Không tìm thấy người dùng phù hợp.
                                            </p>
                                        ) : (
                                            friendSearchResults.map((u) => (
                                                <div
                                                    key={u.user_id}
                                                    className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/5 border border-white/10"
                                                >
                                                    <div
                                                        className="flex items-center gap-3 cursor-pointer min-w-0"
                                                        onClick={() => navigate(`/user/profile/${u.user_id}`)}
                                                    >
                                                        <div className="fh-avatar shrink-0">
                                                            {(u.full_name || "U").charAt(0).toUpperCase()}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <strong className="block text-sm truncate hover:underline">{u.full_name}</strong>
                                                            <span className="block text-[11px] text-slate-400 truncate">{u.email}</span>
                                                        </div>
                                                    </div>

                                                    {u.friendshipStatus === "Accepted" ? (
                                                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 shrink-0">
                                                            <UserCheck size={14} /> Bạn bè
                                                        </span>
                                                    ) : u.friendshipStatus === "PendingSent" ? (
                                                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 shrink-0">
                                                            <Clock size={14} /> Đã gửi lời mời
                                                        </span>
                                                    ) : u.friendshipStatus === "PendingReceived" ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRespondFriend(u.friendshipId, "Accepted")}
                                                            className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold shrink-0 cursor-pointer"
                                                        >
                                                            Chấp nhận
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSendFriendRequest(u.user_id, u.full_name)}
                                                            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                                                        >
                                                            <UserPlus size={14} /> Thêm bạn bè
                                                        </button>
                                                    )}
                                                </div>
                                            ))
                                        )}
                                    </div>
                                )}
                            </div>
                        </section>
                    ) : (
                        /* BẢNG TIN GIA ĐÌNH CHÍNH */
                        <>
                            {/* Status Composer */}
                            <section className={`fh-composer ${showComposer ? "fh-composer-open" : ""}`}>
                                <form onSubmit={publishPost}>
                                    <div className="fh-compose-top">
                                        <div className="fh-avatar">{avatarLetter}</div>
                                        <div className="flex-1 space-y-1">
                                            {selectedFeeling && (
                                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300">
                                                    Đang cảm thấy {selectedFeeling}
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelectedFeeling("")}
                                                        className="ml-1 hover:text-white cursor-pointer"
                                                    >
                                                        ×
                                                    </button>
                                                </span>
                                            )}
                                            <textarea
                                                value={postText}
                                                onChange={(event) => setPostText(event.target.value)}
                                                onFocus={() => setShowComposer(true)}
                                                placeholder={`${displayName}, hôm nay bạn đang nghĩ gì cùng gia đình?`}
                                                rows={showComposer ? 3 : 1}
                                            />
                                        </div>
                                    </div>

                                    {selectedPreview && (
                                        <div className="fh-image-preview">
                                            {selectedFile?.type?.startsWith("video/") ? (
                                                <video src={selectedPreview} controls className="max-h-72 w-full rounded-xl" />
                                            ) : (
                                                <img src={selectedPreview} alt="Ảnh chuẩn bị đăng" />
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    URL.revokeObjectURL(selectedPreview);
                                                    setSelectedPreview("");
                                                    setSelectedFile(null);
                                                }}
                                                aria-label="Xóa ảnh"
                                            >
                                                <X size={16} />
                                            </button>
                                        </div>
                                    )}

                                    {selectedTransaction && (
                                        <div className="mx-3 mb-3 p-3 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-between gap-2 text-xs">
                                            <div className="flex items-center gap-2">
                                                <Receipt size={16} className="text-indigo-400 shrink-0" />
                                                <div>
                                                    <strong className="text-white block">{selectedTransaction.StoreName}</strong>
                                                    <span className="text-slate-300">
                                                        {selectedTransaction.Category} • {money(selectedTransaction.TotalAmount)}
                                                    </span>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setSelectedTransaction(null)}
                                                className="text-slate-400 hover:text-white cursor-pointer"
                                            >
                                                <X size={15} />
                                            </button>
                                        </div>
                                    )}

                                    {showFeelingPicker && (
                                        <div className="px-3 pb-3 flex flex-wrap gap-1.5">
                                            {FEELING_OPTIONS.map((feel) => (
                                                <button
                                                    key={feel}
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedFeeling(feel);
                                                        setShowFeelingPicker(false);
                                                        setShowComposer(true);
                                                    }}
                                                    className="px-2.5 py-1 rounded-full text-xs bg-white/10 hover:bg-indigo-500/30 text-slate-200 cursor-pointer transition"
                                                >
                                                    {feel}
                                                </button>
                                            ))}
                                        </div>
                                    )}

                                    {showComposer && (
                                        <div className="fh-image-url-box">
                                            <input
                                                className="fh-image-url"
                                                value={postImage}
                                                onChange={(event) => {
                                                    setPostImage(event.target.value);
                                                    setSelectedFile(null);
                                                    setSelectedPreview("");
                                                }}
                                                placeholder="Hoặc dán đường dẫn hình ảnh (https://...)"
                                            />
                                        </div>
                                    )}

                                    <div className="fh-compose-actions">
                                        <label className="fh-compose-tool fh-photo-tool">
                                            <ImageIcon size={17} />
                                            <span>Ảnh / Video</span>
                                            <input type="file" accept="image/*,video/*" onChange={handlePostFileChange} hidden />
                                        </label>

                                        <button
                                            type="button"
                                            className="fh-compose-tool"
                                            onClick={() => setShowReceiptPicker(true)}
                                        >
                                            <ScanLine size={16} className="text-indigo-400" />
                                            <span>Đính kèm Hóa đơn</span>
                                        </button>

                                        <button
                                            type="button"
                                            className="fh-compose-tool fh-feeling-tool"
                                            onClick={() => setShowFeelingPicker((p) => !p)}
                                        >
                                            <Smile size={17} />
                                            <span>Cảm xúc</span>
                                        </button>

                                        <button className="fh-primary-button" type="submit" disabled={publishingPost}>
                                            {publishingPost ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                                            <span>{publishingPost ? "Đang đăng..." : "Đăng bài"}</span>
                                        </button>
                                    </div>
                                </form>
                            </section>

                            {/* Moments / Stories */}
                            <section className="fh-stories">
                                <div className="fh-section-heading">
                                    <div className="flex items-center gap-2">
                                        <Sparkles size={16} className="text-indigo-400" />
                                        <h3>Khoảnh khắc gia đình</h3>
                                    </div>
                                    <button
                                        onClick={() => {
                                            if (stories.length > 0) setViewerStoryIndex(0);
                                            else setShowCreateStoryModal(true);
                                        }}
                                    >
                                        Xem tất cả →
                                    </button>
                                </div>

                                <div className="fh-story-list">
                                    <button
                                        className="fh-story fh-create-story"
                                        onClick={() => setShowCreateStoryModal(true)}
                                    >
                                        <div className="fh-story-photo fh-create-photo">
                                            <div className="fh-create-icon-wrap">
                                                <Plus size={20} className="text-white" />
                                            </div>
                                        </div>
                                        <strong>Tạo khoảnh khắc</strong>
                                    </button>

                                    {stories.map((story, idx) => (
                                        <button
                                            className="fh-story"
                                            key={story.id}
                                            onClick={() => setViewerStoryIndex(idx)}
                                        >
                                            <div
                                                className="fh-story-photo"
                                                style={{
                                                    backgroundImage: `linear-gradient(0deg, #0b0f19ee, transparent 65%), url(${resolveMediaUrl(story.mediaUrl)})`
                                                }}
                                            >
                                                <span className="fh-story-ring">
                                                    {(story.name || "U").charAt(0).toUpperCase()}
                                                </span>
                                                <strong>{story.name}</strong>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </section>

                            {/* Feed Header */}
                            <div className="fh-feed-title">
                                <div>
                                    <span className="fh-eyebrow">BẢNG TIN NỘI BỘ</span>
                                    <h2>{search ? `Kết quả tìm kiếm: "${search}"` : "Bảng tin gia đình"}</h2>
                                </div>
                                <button className="fh-sort-button" onClick={loadSocialData}>
                                    <Clock size={14} />
                                    <span>Mới nhất</span>
                                </button>
                            </div>

                            {loadingPosts ? (
                                <div className="fh-empty flex flex-col items-center gap-2">
                                    <Loader2 size={28} className="animate-spin text-indigo-400" />
                                    <p>Đang tải bảng tin gia đình...</p>
                                </div>
                            ) : visiblePosts.length === 0 ? (
                                <div className="fh-empty">
                                    <Search size={36} className="mx-auto text-indigo-400 mb-3" />
                                    <h3>Chưa có bài viết nào</h3>
                                    <p>Hãy chia sẻ khoảnh khắc hoặc hóa đơn đầu tiên cùng gia đình nhé!</p>
                                </div>
                            ) : (
                                visiblePosts.map((post) => (
                                    <article className="fh-post" key={post.id}>
                                        <div className="fh-post-header">
                                            <div
                                                className="fh-avatar cursor-pointer"
                                                onClick={() => navigate(`/user/profile/${post.userId}`)}
                                            >
                                                {(post.name || "U").charAt(0).toUpperCase()}
                                            </div>
                                            <div className="fh-post-author">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <strong
                                                        className="cursor-pointer hover:underline"
                                                        onClick={() => navigate(`/user/profile/${post.userId}`)}
                                                    >
                                                        {post.name}
                                                    </strong>
                                                    {post.feeling && (
                                                        <span className="text-xs text-indigo-400 font-medium">
                                                            đang cảm thấy {post.feeling}
                                                        </span>
                                                    )}
                                                </div>
                                                <span>
                                                    {new Date(post.createdAt).toLocaleString("vi-VN")} ·{" "}
                                                    <Globe size={11} className="inline ml-1 text-slate-400" /> Gia đình
                                                </span>
                                            </div>
                                            <button
                                                className="fh-more-button"
                                                onClick={() => navigate(`/user/profile/${post.userId}`)}
                                                aria-label="Xem trang cá nhân"
                                            >
                                                <MoreHorizontal size={18} />
                                            </button>
                                        </div>

                                        {post.text && <p className="fh-post-text">{post.text}</p>}

                                        {post.transaction && (
                                            <div className="mx-4 mb-3 p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-400/25 flex items-center justify-between gap-3">
                                                <div className="flex items-center gap-2.5">
                                                    <Receipt size={18} className="text-indigo-400 shrink-0" />
                                                    <div>
                                                        <strong className="text-xs sm:text-sm block">
                                                            {post.transaction.storeName}
                                                        </strong>
                                                        <span className="text-[11px] text-slate-400">
                                                            {post.transaction.category} •{" "}
                                                            {new Date(post.transaction.transactionDate).toLocaleDateString("vi-VN")}
                                                        </span>
                                                    </div>
                                                </div>
                                                <strong className="text-sm text-emerald-400 shrink-0">
                                                    {money(post.transaction.totalAmount)}
                                                </strong>
                                            </div>
                                        )}

                                        {post.image && (
                                            <div className="fh-post-image-wrap">
                                                {/\.(mp4|webm|mov)$/i.test(post.image) ? (
                                                    <video className="fh-post-image" src={resolveMediaUrl(post.image)} controls />
                                                ) : (
                                                    <img className="fh-post-image" src={resolveMediaUrl(post.image)} alt="Ảnh bài viết" loading="lazy" />
                                                )}
                                            </div>
                                        )}

                                        <div className="fh-post-stats">
                                            <span className="fh-reaction-icons">
                                                <Heart size={14} className="fill-rose-500 text-rose-500 inline" />
                                            </span>
                                            <span>{post.likes} lượt thích</span>
                                            <button
                                                className="fh-comment-toggle"
                                                onClick={() => setExpandedComments((previous) => ({
                                                    ...previous,
                                                    [post.id]: !previous[post.id]
                                                }))}
                                            >
                                                {(post.comments || []).length} bình luận
                                            </button>
                                        </div>

                                        <div className="fh-post-actions">
                                            <button
                                                className={post.liked ? "fh-liked" : ""}
                                                onClick={() => toggleLike(post.id)}
                                            >
                                                <Heart
                                                    size={18}
                                                    className={post.liked ? "fill-rose-500 text-rose-500" : "text-slate-400"}
                                                />
                                                <span>{post.liked ? "Đã thích" : "Thích"}</span>
                                            </button>

                                            <button
                                                onClick={() => setExpandedComments((previous) => ({
                                                    ...previous,
                                                    [post.id]: !previous[post.id]
                                                }))}
                                            >
                                                <MessageCircle size={18} className="text-slate-400" />
                                                <span>Bình luận</span>
                                            </button>

                                            <button
                                                onClick={() => {
                                                    if (navigator.share) {
                                                        navigator.share({ title: "FamilyExpense", text: post.text }).catch(() => {});
                                                    } else {
                                                        notify("Đã sao chép liên kết bài viết.");
                                                    }
                                                }}
                                            >
                                                <Share2 size={18} className="text-slate-400" />
                                                <span>Chia sẻ</span>
                                            </button>
                                        </div>

                                        {expandedComments[post.id] && (
                                            <div className="fh-comments">
                                                {(post.comments || []).map((comment) => (
                                                    <div className="fh-comment" key={comment.id}>
                                                        <div className="fh-comment-avatar">
                                                            {(comment.name || "U").charAt(0)}
                                                        </div>
                                                        <div className="fh-comment-body">
                                                            <strong>{comment.name}</strong>
                                                            <p>{comment.text}</p>
                                                        </div>
                                                    </div>
                                                ))}

                                                <form
                                                    className="fh-comment-form"
                                                    onSubmit={(event) => {
                                                        event.preventDefault();
                                                        addComment(post.id);
                                                    }}
                                                >
                                                    <div className="fh-avatar fh-avatar-tiny">{avatarLetter}</div>
                                                    <input
                                                        value={commentInputs[post.id] || ""}
                                                        onChange={(event) =>
                                                            setCommentInputs((previous) => ({
                                                                ...previous,
                                                                [post.id]: event.target.value
                                                            }))
                                                        }
                                                        placeholder="Viết bình luận cho cả nhà cùng xem..."
                                                    />
                                                    <button type="submit" aria-label="Gửi bình luận">
                                                        <Send size={14} />
                                                    </button>
                                                </form>
                                            </div>
                                        )}
                                    </article>
                                ))
                            )}
                        </>
                    )}
                </main>

                {/* 3. RIGHT SIDEBAR */}
                <aside className="fh-rightbar">
                    <section className="fh-widget fh-finance-widget">
                        <div className="fh-widget-heading">
                            <div className="fh-widget-icon">
                                <Receipt size={17} />
                            </div>
                            <h3>Tài chính gia đình</h3>
                            <span className="fh-period">Tháng này</span>
                        </div>

                        <div className="fh-finance-summary">
                            <div className="fh-donut">
                                <span>TỔNG</span>
                            </div>
                            <div>
                                <span className="fh-muted">Tổng chi tiêu tháng</span>
                                <strong className="fh-total-money">{money(monthlyExpenseTotal)}</strong>
                                <small>✦ Dữ liệu thực tế từ SQL Server ({transactions.length} hóa đơn)</small>
                            </div>
                        </div>

                        <button
                            className="fh-widget-link"
                            onClick={() => navigate("/scanner")}
                        >
                            <span>Quét hóa đơn thêm chi tiêu</span>
                            <ArrowUpRight size={14} />
                        </button>
                    </section>

                    <section className="fh-widget">
                        <div className="fh-widget-heading">
                            <div className="fh-widget-icon bg-pink-500/20 text-pink-400">
                                <Cake size={17} />
                            </div>
                            <h3>Sinh nhật sắp tới</h3>
                        </div>
                        {[
                            ["🌷", "Mai Hoa", "Sắp tới"],
                            ["🏕️", "Tuấn Anh", "Sắp tới"]
                        ].map(([avatar, name, date]) => (
                            <div className="fh-birthday-row" key={name}>
                                <div className="fh-avatar">{avatar}</div>
                                <div>
                                    <strong>{name}</strong>
                                    <span>🎂 {date}</span>
                                </div>
                            </div>
                        ))}
                    </section>

                    {/* Widget: Bạn bè & Thành viên gia đình thật */}
                    <section className="fh-widget">
                        <div className="fh-widget-heading">
                            <div className="fh-widget-icon bg-indigo-500/20 text-indigo-400">
                                <Users size={17} />
                            </div>
                            <h3>Bạn bè & Gia đình</h3>
                            <button
                                onClick={() => {
                                    setActiveNav("Bạn bè & Người thân");
                                    handleSearchFriends("");
                                }}
                            >
                                Tất cả →
                            </button>
                        </div>
                        {friends.length === 0 ? (
                            <p className="text-xs text-slate-400 py-2">
                                Chưa có bạn bè. Bấm "Tất cả →" để tìm và kết bạn!
                            </p>
                        ) : (
                            friends.slice(0, 6).map((friend) => (
                                <div
                                    className="fh-friend-row cursor-pointer"
                                    key={friend.user_id}
                                    onClick={() => navigate(`/user/profile/${friend.user_id}`)}
                                >
                                    <div className="fh-avatar fh-friend-avatar">
                                        {(friend.full_name || "U").charAt(0).toUpperCase()}
                                        <i className="fh-online-dot" />
                                    </div>
                                    <div className="fh-friend-info">
                                        <strong>{friend.full_name}</strong>
                                        <span>Bạn bè</span>
                                    </div>
                                    <span className="text-[11px] text-indigo-400 font-semibold">Hồ sơ</span>
                                </div>
                            ))
                        )}
                    </section>

                    <div className="fh-right-footer">
                        <span>Family Management System ✦</span>
                        <p>© 2026 Quản lý chi tiêu & Gắn kết gia đình.</p>
                    </div>
                </aside>
            </div>

            {/* MODAL ĐÍNH KÈM HÓA ĐƠN VÀO BÀI VIẾT */}
            {showReceiptPicker && (
                <div
                    onClick={() => setShowReceiptPicker(false)}
                    className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-lg rounded-3xl bg-slate-900 border border-white/15 p-5 space-y-4 text-white shadow-2xl"
                    >
                        <div className="flex items-center justify-between border-b border-white/10 pb-3">
                            <h3 className="font-bold text-base flex items-center gap-2">
                                <Receipt size={18} className="text-indigo-400" />
                                Chọn hóa đơn để đính kèm
                            </h3>
                            <button
                                type="button"
                                onClick={() => setShowReceiptPicker(false)}
                                className="text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {transactions.length === 0 ? (
                            <div className="text-center py-6 space-y-3">
                                <p className="text-xs text-slate-400">
                                    Chưa có hóa đơn nào trong SQL Server.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => navigate("/scanner")}
                                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                                >
                                    Quét hóa đơn ngay
                                </button>
                            </div>
                        ) : (
                            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                                {transactions.map((tx) => (
                                    <button
                                        key={tx.TransactionID}
                                        type="button"
                                        onClick={() => {
                                            setSelectedTransaction(tx);
                                            setShowReceiptPicker(false);
                                            setShowComposer(true);
                                        }}
                                        className="w-full text-left p-3 rounded-2xl bg-white/5 hover:bg-indigo-500/20 border border-white/10 flex items-center justify-between gap-3 transition cursor-pointer"
                                    >
                                        <div>
                                            <strong className="block text-sm text-white">{tx.StoreName}</strong>
                                            <span className="text-xs text-slate-400">
                                                {tx.Category} • {new Date(tx.TransactionDate).toLocaleDateString("vi-VN")}
                                            </span>
                                        </div>
                                        <strong className="text-sm text-emerald-400 shrink-0">
                                            {money(tx.TotalAmount)}
                                        </strong>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* MODAL TẠO STORY MỚI */}
            {showCreateStoryModal && (
                <div
                    onClick={() => setShowCreateStoryModal(false)}
                    className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
                >
                    <form
                        onClick={(e) => e.stopPropagation()}
                        onSubmit={handleCreateStory}
                        className="w-full max-w-md rounded-3xl bg-slate-900 border border-white/15 p-6 space-y-4 text-white shadow-2xl"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="font-bold text-base flex items-center gap-2">
                                <Sparkles size={18} className="text-indigo-400" />
                                Tạo khoảnh khắc gia đình (24h)
                            </h3>
                            <button
                                type="button"
                                onClick={() => setShowCreateStoryModal(false)}
                                className="text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <label className="block rounded-2xl border-2 border-dashed border-white/15 p-5 text-center cursor-pointer hover:border-indigo-400/60 transition">
                            {storyPreview ? (
                                <img src={storyPreview} alt="Preview story" className="max-h-64 mx-auto rounded-xl object-contain" />
                            ) : (
                                <div className="space-y-2 text-slate-400">
                                    <ImageIcon size={32} className="mx-auto text-indigo-400" />
                                    <p className="text-xs font-semibold text-white">Bấm để chọn ảnh khoảnh khắc</p>
                                    <p className="text-[11px]">Hỗ trợ JPG, PNG, WEBP (tối đa 10MB)</p>
                                </div>
                            )}
                            <input type="file" accept="image/*" onChange={handleStoryFileChange} hidden />
                        </label>

                        <input
                            type="text"
                            value={storyCaption}
                            onChange={(e) => setStoryCaption(e.target.value)}
                            placeholder="Thêm chú thích ngắn cho khoảnh khắc..."
                            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-xs sm:text-sm text-white outline-none focus:ring-2 focus:ring-indigo-500"
                        />

                        <button
                            type="submit"
                            disabled={uploadingStory || !storyFile}
                            className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 font-bold text-sm text-white disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                        >
                            {uploadingStory ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                            {uploadingStory ? "Đang tải lên..." : "Đăng khoảnh khắc"}
                        </button>
                    </form>
                </div>
            )}

            {/* TRÌNH XEM STORY TOÀN MÀN HÌNH (STORY VIEWER) */}
            {viewerStoryIndex !== null && stories[viewerStoryIndex] && (
                <div className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-xl flex flex-col items-center justify-center p-4">
                    {/* Thanh tiến trình các story */}
                    <div className="w-full max-w-md flex gap-1.5 mb-3">
                        {stories.map((st, idx) => (
                            <div key={st.id} className="flex-1 h-1 bg-white/20 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-white transition-all duration-100"
                                    style={{
                                        width:
                                            idx < viewerStoryIndex
                                                ? "100%"
                                                : idx === viewerStoryIndex
                                                    ? `${storyProgress}%`
                                                    : "0%"
                                    }}
                                />
                            </div>
                        ))}
                    </div>

                    {/* Header người đăng story */}
                    <div className="w-full max-w-md flex items-center justify-between mb-3 text-white">
                        <div
                            className="flex items-center gap-2.5 cursor-pointer"
                            onClick={() => {
                                const uid = stories[viewerStoryIndex].userId;
                                setViewerStoryIndex(null);
                                navigate(`/user/profile/${uid}`);
                            }}
                        >
                            <div className="w-9 h-9 rounded-full bg-indigo-600 flex items-center justify-center font-bold">
                                {(stories[viewerStoryIndex].name || "U").charAt(0).toUpperCase()}
                            </div>
                            <div>
                                <strong className="block text-sm">{stories[viewerStoryIndex].name}</strong>
                                <span className="text-[11px] text-slate-400">
                                    {new Date(stories[viewerStoryIndex].createdAt).toLocaleString("vi-VN")}
                                </span>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => setViewerStoryIndex(null)}
                            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                            aria-label="Đóng story"
                        >
                            <X size={18} />
                        </button>
                    </div>

                    {/* Ảnh Story + nút qua lại trái/phải */}
                    <div className="relative w-full max-w-md h-[70vh] rounded-3xl overflow-hidden bg-slate-900 border border-white/10 flex items-center justify-center">
                        <img
                            src={resolveMediaUrl(stories[viewerStoryIndex].mediaUrl)}
                            alt={stories[viewerStoryIndex].caption || "Khoảnh khắc gia đình"}
                            className="w-full h-full object-contain"
                        />

                        {stories[viewerStoryIndex].caption && (
                            <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/80 to-transparent text-center text-sm text-white">
                                {stories[viewerStoryIndex].caption}
                            </div>
                        )}

                        {viewerStoryIndex > 0 && (
                            <button
                                type="button"
                                onClick={() => setViewerStoryIndex((i) => i - 1)}
                                className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
                                aria-label="Story trước"
                            >
                                <ChevronLeft size={20} />
                            </button>
                        )}
                        {viewerStoryIndex < stories.length - 1 && (
                            <button
                                type="button"
                                onClick={() => setViewerStoryIndex((i) => i + 1)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
                                aria-label="Story tiếp theo"
                            >
                                <ChevronRight size={20} />
                            </button>
                        )}
                    </div>
                </div>
            )}

            <MiniChatWidget groupId={activeGroupId} />

            {isMapOpen && (
                <Suspense fallback={null}>
                    <GoogleMapExplorer
                        isOpen={isMapOpen}
                        onClose={() => setIsMapOpen(false)}
                        mode="preview"
                        groupId={activeGroupId}
                        userId={myUserId}
                    />
                </Suspense>
            )}

            {notice && (
                <div className="fh-toast" role="status">
                    <Sparkles size={16} className="text-amber-400 shrink-0" />
                    <span>{notice}</span>
                </div>
            )}
        </div>
    );
}
