import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import {
    ArrowLeft,
    Check,
    Clock,
    FileText,
    Globe,
    Heart,
    Image as ImageIcon,
    Loader2,
    MessageCircle,
    Receipt,
    Send,
    ShieldCheck,
    UserCheck,
    UserPlus,
    Users,
    X,
    XCircle,
    ZoomIn
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const resolveMediaUrl = (url) => {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
        return url;
    }
    return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
};

const formatMoney = (val) => `${Number(val || 0).toLocaleString('vi-VN')} ₫`;

export default function UserProfile() {
    const { userId } = useParams();
    const navigate = useNavigate();

    const auth = useMemo(() => {
        try {
            const token = localStorage.getItem('token') || '';
            const user = JSON.parse(localStorage.getItem('user') || '{}');
            return {
                token,
                myUserId: Number(user?.user_id || user?.id || 0),
                myName: user?.full_name || 'Bạn'
            };
        } catch {
            return { token: '', myUserId: 0, myName: 'Bạn' };
        }
    }, []);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [profileData, setProfileData] = useState(null);
    const [activeTab, setActiveTab] = useState('posts'); // 'posts' | 'photos'
    const [lightboxPhoto, setLightboxPhoto] = useState(null);
    const [actionLoading, setActionLoading] = useState(false);
    const [commentInputs, setCommentInputs] = useState({});

    const authHeaders = useMemo(
        () => (auth.token ? { Authorization: `Bearer ${auth.token}` } : {}),
        [auth.token]
    );

    const fetchProfile = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const res = await axios.get(`${API_BASE}/api/users/${userId}/profile`, {
                params: auth.myUserId ? { viewerId: auth.myUserId } : {},
                headers: authHeaders
            });
            if (res.data?.success) {
                setProfileData(res.data.data);
            } else {
                setError(res.data?.message || 'Không thể tải trang cá nhân.');
            }
        } catch (err) {
            setError(err.response?.data?.message || 'Không thể kết nối máy chủ để tải trang cá nhân.');
        } finally {
            setLoading(false);
        }
    }, [userId, auth.myUserId, authHeaders]);

    useEffect(() => {
        fetchProfile();
    }, [fetchProfile]);

    const handleSendFriendRequest = async () => {
        if (!profileData?.user?.user_id) return;
        setActionLoading(true);
        try {
            const res = await axios.post(
                `${API_BASE}/api/friends/request`,
                { addresseeId: profileData.user.user_id, requesterId: auth.myUserId },
                { headers: authHeaders }
            );
            if (res.data?.success) {
                setProfileData((prev) => ({
                    ...prev,
                    friendshipStatus: 'PendingSent',
                    friendshipId: res.data.data?.FriendshipID || prev.friendshipId
                }));
            }
        } catch (err) {
            setError(err.response?.data?.message || 'Không thể gửi lời mời kết bạn.');
        } finally {
            setActionLoading(false);
        }
    };

    const handleRespondRequest = async (status) => {
        if (!profileData?.friendshipId) return;
        setActionLoading(true);
        try {
            const res = await axios.put(
                `${API_BASE}/api/friends/respond`,
                { friendshipId: profileData.friendshipId, status, userId: auth.myUserId },
                { headers: authHeaders }
            );
            if (res.data?.success) {
                setProfileData((prev) => ({
                    ...prev,
                    friendshipStatus: status === 'Accepted' ? 'Accepted' : 'None',
                    friendsCount: status === 'Accepted' ? prev.friendsCount + 1 : prev.friendsCount
                }));
            }
        } catch (err) {
            setError(err.response?.data?.message || 'Không thể cập nhật trạng thái kết bạn.');
        } finally {
            setActionLoading(false);
        }
    };

    const handleToggleLike = async (postId) => {
        try {
            const res = await axios.post(
                `${API_BASE}/api/posts/${postId}/like`,
                { userId: auth.myUserId },
                { headers: authHeaders }
            );
            if (res.data?.success) {
                const { liked, likes } = res.data.data;
                setProfileData((prev) => ({
                    ...prev,
                    posts: prev.posts.map((p) => (p.id === postId ? { ...p, liked, likes } : p))
                }));
            }
        } catch {
            // Bỏ qua lỗi tạm thời
        }
    };

    const handleAddComment = async (postId) => {
        const text = (commentInputs[postId] || '').trim();
        if (!text) return;
        try {
            const res = await axios.post(
                `${API_BASE}/api/posts/${postId}/comment`,
                { userId: auth.myUserId, content: text },
                { headers: authHeaders }
            );
            if (res.data?.success) {
                setProfileData((prev) => ({
                    ...prev,
                    posts: prev.posts.map((p) =>
                        p.id === postId ? { ...p, comments: [...p.comments, res.data.data] } : p
                    )
                }));
                setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
            }
        } catch {
            // Bỏ qua lỗi tạm thời
        }
    };

    const targetUser = profileData?.user;
    const avatarChar = (targetUser?.full_name || 'U').trim().charAt(0).toUpperCase();

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 pb-16">
            {/* Top Navigation Bar */}
            <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur-xl border-b border-white/10">
                <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
                    <button
                        type="button"
                        onClick={() => navigate('/user')}
                        className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 px-3.5 py-2 rounded-xl transition cursor-pointer"
                    >
                        <ArrowLeft size={16} />
                        Quay lại Bảng tin
                    </button>
                    <Link to="/scanner" className="text-xs font-semibold text-slate-300 hover:text-indigo-300">
                        Quét Hóa Đơn AI →
                    </Link>
                </div>
            </header>

            <main className="max-w-5xl mx-auto px-4 pt-6 space-y-6">
                {loading && (
                    <div className="flex flex-col items-center justify-center py-24 gap-3 text-slate-400">
                        <Loader2 size={32} className="animate-spin text-indigo-400" />
                        <p className="text-sm">Đang tải trang cá nhân...</p>
                    </div>
                )}

                {!loading && error && (
                    <div className="bg-red-500/10 border border-red-500/30 text-red-200 p-5 rounded-2xl text-sm">
                        {error}
                    </div>
                )}

                {!loading && profileData && targetUser && (
                    <>
                        {/* Profile Cover & Header Card */}
                        <section className="rounded-3xl bg-slate-900/80 border border-white/10 overflow-hidden shadow-2xl">
                            <div className="h-36 sm:h-44 bg-gradient-to-r from-indigo-600/40 via-purple-600/40 to-blue-600/40 relative">
                                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.12),transparent_60%)]" />
                            </div>

                            <div className="px-6 pb-6 -mt-12 relative flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                                <div className="flex flex-col sm:flex-row sm:items-end gap-4">
                                    {targetUser.avatar_url ? (
                                        <img
                                            src={resolveMediaUrl(targetUser.avatar_url)}
                                            alt={targetUser.full_name}
                                            className="w-24 h-24 rounded-3xl object-cover border-4 border-slate-950 shadow-xl bg-slate-800"
                                        />
                                    ) : (
                                        <div className="w-24 h-24 rounded-3xl bg-gradient-to-tr from-indigo-600 to-violet-500 border-4 border-slate-950 shadow-xl flex items-center justify-center text-3xl font-black text-white">
                                            {avatarChar}
                                        </div>
                                    )}

                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h1 className="text-2xl font-extrabold text-white">
                                                {targetUser.full_name}
                                            </h1>
                                            <span
                                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                                                    Number(targetUser.role) === 1
                                                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                                        : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                                                }`}
                                            >
                                                <ShieldCheck size={13} />
                                                {Number(targetUser.role) === 1 ? 'Chủ hộ / Admin' : 'Thành viên gia đình'}
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-400">{targetUser.email}</p>
                                        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 pt-1">
                                            <span className="inline-flex items-center gap-1">
                                                <Users size={14} className="text-indigo-400" />
                                                <strong>{profileData.friendsCount}</strong> bạn bè
                                            </span>
                                            {profileData.mutualFriends?.length > 0 && (
                                                <span className="text-slate-400">
                                                    • {profileData.mutualFriends.length} bạn chung
                                                </span>
                                            )}
                                            <span>
                                                • <strong>{profileData.posts?.length || 0}</strong> bài viết
                                            </span>
                                            <span>
                                                • <strong>{profileData.photos?.length || 0}</strong> ảnh
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Friendship Status Action Button */}
                                <div className="flex flex-wrap items-center gap-2">
                                    {profileData.friendshipStatus === 'Accepted' && (
                                        <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-sm font-semibold">
                                            <UserCheck size={16} />
                                            Bạn bè
                                        </span>
                                    )}
                                    {profileData.friendshipStatus === 'None' && (
                                        <button
                                            type="button"
                                            disabled={actionLoading}
                                            onClick={handleSendFriendRequest}
                                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-lg shadow-indigo-600/30 transition cursor-pointer disabled:opacity-50"
                                        >
                                            <UserPlus size={16} />
                                            Thêm bạn bè
                                        </button>
                                    )}
                                    {profileData.friendshipStatus === 'PendingSent' && (
                                        <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 border border-white/10 text-sm font-semibold">
                                            <Clock size={16} />
                                            Đã gửi lời mời
                                        </span>
                                    )}
                                    {profileData.friendshipStatus === 'PendingReceived' && (
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                disabled={actionLoading}
                                                onClick={() => handleRespondRequest('Accepted')}
                                                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition cursor-pointer"
                                            >
                                                <Check size={16} />
                                                Chấp nhận
                                            </button>
                                            <button
                                                type="button"
                                                disabled={actionLoading}
                                                onClick={() => handleRespondRequest('Declined')}
                                                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-red-500/20 text-slate-200 hover:text-red-300 border border-white/10 text-sm font-semibold transition cursor-pointer"
                                            >
                                                <XCircle size={16} />
                                                Từ chối
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Profile Tabs */}
                            <div className="px-6 border-t border-white/10 flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('posts')}
                                    className={`inline-flex items-center gap-2 px-4 py-3.5 text-sm font-semibold border-b-2 transition cursor-pointer ${
                                        activeTab === 'posts'
                                            ? 'border-indigo-500 text-indigo-300'
                                            : 'border-transparent text-slate-400 hover:text-white'
                                    }`}
                                >
                                    <FileText size={16} />
                                    Bài viết ({profileData.posts?.length || 0})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('photos')}
                                    className={`inline-flex items-center gap-2 px-4 py-3.5 text-sm font-semibold border-b-2 transition cursor-pointer ${
                                        activeTab === 'photos'
                                            ? 'border-indigo-500 text-indigo-300'
                                            : 'border-transparent text-slate-400 hover:text-white'
                                    }`}
                                >
                                    <ImageIcon size={16} />
                                    Ảnh ({profileData.photos?.length || 0})
                                </button>
                            </div>
                        </section>

                        {/* TAB 1: BÀI VIẾT */}
                        {activeTab === 'posts' && (
                            <section className="space-y-4">
                                {profileData.posts?.length === 0 ? (
                                    <div className="rounded-2xl bg-slate-900/60 border border-white/10 p-10 text-center text-slate-400 text-sm">
                                        {targetUser.full_name} chưa đăng bài viết nào.
                                    </div>
                                ) : (
                                    profileData.posts.map((post) => (
                                        <article
                                            key={post.id}
                                            className="rounded-2xl bg-slate-900/80 border border-white/10 p-5 space-y-4"
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center font-bold text-white shrink-0">
                                                    {avatarChar}
                                                </div>
                                                <div>
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <strong className="text-white text-sm">{post.name}</strong>
                                                        {post.feeling && (
                                                            <span className="text-xs text-indigo-300">
                                                                đang cảm thấy {post.feeling}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className="text-xs text-slate-400 flex items-center gap-1">
                                                        {new Date(post.createdAt).toLocaleString('vi-VN')}
                                                        <Globe size={11} />
                                                    </span>
                                                </div>
                                            </div>

                                            {post.text && (
                                                <p className="text-sm text-slate-200 whitespace-pre-line">{post.text}</p>
                                            )}

                                            {post.transaction && (
                                                <div className="rounded-xl bg-indigo-500/10 border border-indigo-400/25 p-3.5 flex items-center justify-between gap-3">
                                                    <div className="flex items-center gap-2.5">
                                                        <Receipt size={18} className="text-indigo-400 shrink-0" />
                                                        <div>
                                                            <p className="text-xs font-bold text-white">
                                                                {post.transaction.storeName}
                                                            </p>
                                                            <p className="text-[11px] text-slate-400">
                                                                {post.transaction.category} •{' '}
                                                                {new Date(post.transaction.transactionDate).toLocaleDateString('vi-VN')}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <strong className="text-sm text-emerald-300 shrink-0">
                                                        {formatMoney(post.transaction.totalAmount)}
                                                    </strong>
                                                </div>
                                            )}

                                            {post.image && (
                                                <img
                                                    src={resolveMediaUrl(post.image)}
                                                    alt="Ảnh bài viết"
                                                    onClick={() => setLightboxPhoto({ url: post.image })}
                                                    className="w-full max-h-[420px] object-cover rounded-2xl border border-white/10 cursor-zoom-in"
                                                />
                                            )}

                                            <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs text-slate-400">
                                                <button
                                                    type="button"
                                                    onClick={() => handleToggleLike(post.id)}
                                                    className={`inline-flex items-center gap-1.5 font-semibold cursor-pointer ${
                                                        post.liked ? 'text-rose-400' : 'hover:text-white'
                                                    }`}
                                                >
                                                    <Heart size={15} className={post.liked ? 'fill-rose-500 text-rose-500' : ''} />
                                                    {post.likes} Thích
                                                </button>
                                                <span className="inline-flex items-center gap-1.5">
                                                    <MessageCircle size={15} />
                                                    {post.comments?.length || 0} Bình luận
                                                </span>
                                            </div>

                                            {/* Comments */}
                                            <div className="space-y-2 pt-1">
                                                {post.comments?.map((c) => (
                                                    <div key={c.id} className="bg-white/5 rounded-xl px-3 py-2 text-xs">
                                                        <strong className="text-indigo-300">{c.name}: </strong>
                                                        <span className="text-slate-200">{c.text}</span>
                                                    </div>
                                                ))}
                                                <form
                                                    onSubmit={(e) => {
                                                        e.preventDefault();
                                                        handleAddComment(post.id);
                                                    }}
                                                    className="flex items-center gap-2"
                                                >
                                                    <input
                                                        type="text"
                                                        value={commentInputs[post.id] || ''}
                                                        onChange={(e) =>
                                                            setCommentInputs((prev) => ({
                                                                ...prev,
                                                                [post.id]: e.target.value
                                                            }))
                                                        }
                                                        placeholder="Viết bình luận..."
                                                        className="flex-1 bg-slate-950/80 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                    />
                                                    <button
                                                        type="submit"
                                                        className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
                                                        aria-label="Gửi bình luận"
                                                    >
                                                        <Send size={13} />
                                                    </button>
                                                </form>
                                            </div>
                                        </article>
                                    ))
                                )}
                            </section>
                        )}

                        {/* TAB 2: ẢNH & LIGHTBOX */}
                        {activeTab === 'photos' && (
                            <section>
                                {profileData.photos?.length === 0 ? (
                                    <div className="rounded-2xl bg-slate-900/60 border border-white/10 p-10 text-center text-slate-400 text-sm">
                                        Chưa có hình ảnh nào được đăng.
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                                        {profileData.photos.map((photo) => (
                                            <button
                                                key={photo.id}
                                                type="button"
                                                onClick={() => setLightboxPhoto(photo)}
                                                className="group relative aspect-square rounded-2xl overflow-hidden bg-slate-900 border border-white/10 cursor-pointer"
                                            >
                                                <img
                                                    src={resolveMediaUrl(photo.url)}
                                                    alt={photo.caption || 'Ảnh thành viên'}
                                                    loading="lazy"
                                                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                                                />
                                                <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                                                    <ZoomIn size={24} className="text-white" />
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </section>
                        )}
                    </>
                )}
            </main>

            {/* LIGHTBOX PHÓNG TO ẢNH */}
            {lightboxPhoto && (
                <div
                    onClick={() => setLightboxPhoto(null)}
                    className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4"
                >
                    <button
                        type="button"
                        onClick={() => setLightboxPhoto(null)}
                        className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                        aria-label="Đóng ảnh"
                    >
                        <X size={20} />
                    </button>
                    <div onClick={(e) => e.stopPropagation()} className="max-w-4xl max-h-[88vh] flex flex-col items-center gap-3">
                        <img
                            src={resolveMediaUrl(lightboxPhoto.url)}
                            alt={lightboxPhoto.caption || 'Xem ảnh chi tiết'}
                            className="max-h-[80vh] max-w-full rounded-2xl object-contain shadow-2xl border border-white/10"
                        />
                        {lightboxPhoto.caption && (
                            <p className="text-sm text-slate-200 bg-slate-900/80 px-4 py-2 rounded-xl border border-white/10">
                                {lightboxPhoto.caption}
                            </p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
