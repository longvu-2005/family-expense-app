import React, { Suspense, lazy, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import {
    ArrowLeft,
    Camera,
    Check,
    CheckCircle2,
    Clock,
    DollarSign,
    AlertCircle,
    Loader2,
    Plus,
    Receipt,
    RefreshCw,
    ScanLine,
    ShieldCheck,
    Sparkles,
    Store,
    Tag,
    Trash2,
    Upload,
    Users,
    XCircle,
    ZoomIn,
    ZoomOut,
    Calendar,
    ListChecks,
    MapPin
} from 'lucide-react';
const GoogleMapExplorer = lazy(() => import('../components/MapExplorer'));

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const CATEGORIES = [
    'Ăn uống',
    'Mua sắm',
    'Hóa đơn',
    'Di chuyển',
    'Y tế',
    'Khác'
];

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

const getTodayLocalISO = () => {
    const now = new Date();
    const offsetMs = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
};

const readStoredAuth = () => {
    try {
        const token = localStorage.getItem('token') || '';
        const user = JSON.parse(localStorage.getItem('user') || '{}');
        const role = Number(localStorage.getItem('role') || user?.role || 2);
        return {
            token,
            user,
            userId: Number(user?.user_id || user?.id || 0),
            role: [1, 2].includes(role) ? role : 2
        };
    } catch {
        return { token: '', user: {}, userId: 0, role: 2 };
    }
};

export default function ReceiptScanner() {
    // Trạng thái 3 bước: 'upload' | 'processing' | 'review'
    const [step, setStep] = useState('upload');
    const [selectedFile, setSelectedFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState('');
    const [isDragging, setIsDragging] = useState(false);
    const [zoomed, setZoomed] = useState(false);

    // Dữ liệu form ở bước Review & Confirm
    const [formData, setFormData] = useState({
        storeName: '',
        totalAmount: '',
        transactionDate: getTodayLocalISO(),
        category: 'Khác',
        receiptImageUrl: '',
        items: [],
        locationName: '',
        latitude: null,
        longitude: null
    });
    const [showMapPicker, setShowMapPicker] = useState(false);

    // Thông tin nhóm & người dùng
    const [auth] = useState(() => readStoredAuth());
    const [groups, setGroups] = useState([]);
    const [selectedGroupId, setSelectedGroupId] = useState('1');
    const [manualUserId, setManualUserId] = useState(() => (auth.userId ? String(auth.userId) : '1'));

    // Giao dịch đã lưu & trạng thái phản hồi
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [saveSuccess, setSaveSuccess] = useState(null);
    const [transactions, setTransactions] = useState([]);
    const [loadingTx, setLoadingTx] = useState(false);
    const [approvingId, setApprovingId] = useState(null);

    const fileInputRef = useRef(null);
    const cameraInputRef = useRef(null);

    // Giải phóng ObjectURL tránh rò rỉ bộ nhớ
    useEffect(() => {
        return () => {
            if (previewUrl) {
                URL.revokeObjectURL(previewUrl);
            }
        };
    }, [previewUrl]);

    const authHeaders = useMemo(
        () => (auth.token ? { Authorization: `Bearer ${auth.token}` } : {}),
        [auth.token]
    );

    const fetchGroupsAndTransactions = useCallback(async (groupIdOverride) => {
        setLoadingTx(true);
        try {
            const groupRes = await axios.get(`${API_BASE}/api/transactions/groups`, {
                params: auth.userId ? { userId: auth.userId } : {},
                headers: authHeaders
            });

            let activeGroupId = groupIdOverride || selectedGroupId;
            if (groupRes.data?.success && Array.isArray(groupRes.data.data) && groupRes.data.data.length > 0) {
                setGroups(groupRes.data.data);
                if (!groupIdOverride) {
                    activeGroupId = String(groupRes.data.data[0].group_id);
                    setSelectedGroupId(activeGroupId);
                }
            }

            const txRes = await axios.get(`${API_BASE}/api/transactions`, {
                params: {
                    ...(activeGroupId ? { groupId: activeGroupId } : {}),
                    ...(auth.userId ? { userId: auth.userId } : {}),
                    role: auth.role
                },
                headers: authHeaders
            });

            if (txRes.data?.success && Array.isArray(txRes.data.data)) {
                setTransactions(txRes.data.data);
            }
        } catch {
            // Không chặn trải nghiệm quét hóa đơn nếu chưa bật SQL Server
        } finally {
            setLoadingTx(false);
        }
    }, [auth.userId, auth.role, authHeaders, selectedGroupId]);

    useEffect(() => {
        let active = true;
        const loadInitialData = async () => {
            try {
                const groupRes = await axios.get(`${API_BASE}/api/transactions/groups`, {
                    params: auth.userId ? { userId: auth.userId } : {},
                    headers: authHeaders
                });

                if (!active) return;

                let activeGroupId = '1';
                if (groupRes.data?.success && Array.isArray(groupRes.data.data) && groupRes.data.data.length > 0) {
                    setGroups(groupRes.data.data);
                    activeGroupId = String(groupRes.data.data[0].group_id);
                    setSelectedGroupId(activeGroupId);
                }

                const txRes = await axios.get(`${API_BASE}/api/transactions`, {
                    params: {
                        groupId: activeGroupId,
                        ...(auth.userId ? { userId: auth.userId } : {}),
                        role: auth.role
                    },
                    headers: authHeaders
                });

                if (active && txRes.data?.success && Array.isArray(txRes.data.data)) {
                    setTransactions(txRes.data.data);
                }
            } catch {
                // Không chặn trải nghiệm quét hóa đơn nếu chưa bật SQL Server
            }
        };

        loadInitialData();
        return () => {
            active = false;
        };
    }, [auth.userId, auth.role, authHeaders]);

    const validateAndSetFile = (file) => {
        if (!file) return;
        setError('');
        setSaveSuccess(null);

        if (!file.type || !file.type.startsWith('image/')) {
            setError('Định dạng tệp không hợp lệ. Vui lòng chọn tệp hình ảnh (JPG, PNG, WEBP, HEIC).');
            return;
        }

        if (file.size > MAX_FILE_SIZE_BYTES) {
            setError('Dung lượng ảnh vượt quá 10MB. Vui lòng chọn ảnh nhẹ hơn.');
            return;
        }

        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
        }

        setSelectedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
    };

    const handleFileInputChange = (e) => {
        const file = e.target.files?.[0];
        validateAndSetFile(file);
        e.target.value = '';
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        setIsDragging(false);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        validateAndSetFile(file);
    };

    const handleClearFile = () => {
        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
        }
        setSelectedFile(null);
        setPreviewUrl('');
        setError('');
        setSaveSuccess(null);
        setStep('upload');
    };

    // Bước 2: Gửi ảnh lên POST /api/receipts/scan
    const handleScanReceipt = async () => {
        if (!selectedFile) {
            setError('Vui lòng chọn hoặc chụp ảnh hóa đơn trước khi quét.');
            return;
        }

        setError('');
        setSaveSuccess(null);
        setStep('processing');

        try {
            const payload = new FormData();
            payload.append('receipt', selectedFile);

            const response = await axios.post(`${API_BASE}/api/receipts/scan`, payload, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                    ...authHeaders
                },
                timeout: 60000
            });

            if (!response.data?.success || !response.data?.data) {
                throw new Error(response.data?.message || 'Không thể bóc tách dữ liệu từ hóa đơn.');
            }

            const scanned = response.data.data;
            setFormData({
                storeName: scanned.storeName || 'Không xác định',
                totalAmount: scanned.totalAmount !== undefined && scanned.totalAmount !== null
                    ? String(scanned.totalAmount)
                    : '0',
                transactionDate: scanned.transactionDate || getTodayLocalISO(),
                category: CATEGORIES.includes(scanned.category) ? scanned.category : 'Khác',
                receiptImageUrl: scanned.receiptImageUrl || '',
                items: Array.isArray(scanned.items) ? scanned.items : []
            });
            setStep('review');
        } catch (err) {
            console.error('Lỗi quét hóa đơn:', err);
            const serverMsg = err.response?.data?.message;
            setError(
                serverMsg ||
                (err.code === 'ECONNABORTED'
                    ? 'Quá thời gian xử lý AI. Vui lòng thử lại với ảnh rõ hơn.'
                    : 'Không thể kết nối tới Backend hoặc AI không đọc được hóa đơn. Vui lòng kiểm tra lại!')
            );
            setStep('upload');
        }
    };

    // Cập nhật các trường form ở bước Review
    const handleFieldChange = (field, value) => {
        setFormData((prev) => ({ ...prev, [field]: value }));
    };

    const handleItemChange = (index, field, value) => {
        setFormData((prev) => {
            const updated = [...prev.items];
            updated[index] = {
                ...updated[index],
                [field]: field === 'name' ? value : Number(value || 0)
            };
            return { ...prev, items: updated };
        });
    };

    const handleAddItem = () => {
        setFormData((prev) => ({
            ...prev,
            items: [...prev.items, { name: '', quantity: 1, price: 0 }]
        }));
    };

    const handleRemoveItem = (index) => {
        setFormData((prev) => ({
            ...prev,
            items: prev.items.filter((_, idx) => idx !== index)
        }));
    };

    // Bước 3: Xác nhận & Lưu chi tiêu -> POST /api/transactions
    const handleConfirmSave = async (e) => {
        e.preventDefault();
        setError('');

        if (!formData.storeName.trim()) {
            setError('Vui lòng nhập Tên cửa hàng / đơn vị bán.');
            return;
        }

        const numericAmount = Number(formData.totalAmount);
        if (!Number.isFinite(numericAmount) || numericAmount < 0) {
            setError('Tổng tiền không hợp lệ. Vui lòng nhập số tiền lớn hơn hoặc bằng 0.');
            return;
        }

        const groupIdNum = Number(selectedGroupId);
        const userIdNum = Number(auth.userId || manualUserId);

        if (!groupIdNum || groupIdNum <= 0) {
            setError('Vui lòng chọn hoặc nhập mã Nhóm gia đình (GroupID) hợp lệ.');
            return;
        }

        if (!userIdNum || userIdNum <= 0) {
            setError('Không xác định được UserID. Vui lòng đăng nhập hoặc nhập UserID hợp lệ.');
            return;
        }

        setSaving(true);
        try {
            const payload = {
                groupId: groupIdNum,
                userId: userIdNum,
                storeName: formData.storeName.trim(),
                totalAmount: numericAmount,
                transactionDate: formData.transactionDate,
                category: formData.category,
                receiptImageUrl: formData.receiptImageUrl,
                items: formData.items.filter((it) => it.name && it.name.trim()),
                locationName: formData.locationName || null,
                latitude: formData.latitude,
                longitude: formData.longitude
            };

            const res = await axios.post(`${API_BASE}/api/transactions`, payload, {
                headers: authHeaders
            });

            if (!res.data?.success) {
                throw new Error(res.data?.message || 'Lưu giao dịch thất bại.');
            }

            setSaveSuccess({
                message: res.data.message || 'Đã lưu chi tiêu vào nhóm thành công!',
                transaction: res.data.data
            });

            fetchGroupsAndTransactions(String(groupIdNum));
        } catch (err) {
            console.error('Lỗi lưu giao dịch:', err);
            setError(
                err.response?.data?.message ||
                'Không thể lưu giao dịch vào SQL Server. Vui lòng kiểm tra kết nối Database!'
            );
        } finally {
            setSaving(false);
        }
    };

    const handleApproveStatus = async (transactionId, status) => {
        if (auth.role !== 1) return;
        setApprovingId(transactionId);
        setError('');
        try {
            const res = await axios.patch(
                `${API_BASE}/api/transactions/${transactionId}/status`,
                { status },
                { headers: authHeaders }
            );
            if (res.data?.success) {
                setTransactions((prev) =>
                    prev.map((tx) =>
                        tx.TransactionID === transactionId ? { ...tx, Status: status } : tx
                    )
                );
            }
        } catch (err) {
            setError(err.response?.data?.message || 'Không thể cập nhật trạng thái duyệt hóa đơn.');
        } finally {
            setApprovingId(null);
        }
    };

    const backLink = auth.token
        ? (auth.role === 1 ? '/admin' : '/user')
        : '/';

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950/90 to-slate-950 text-slate-100 py-8 px-4 sm:px-6">
            <div className="max-w-6xl mx-auto space-y-6">
                {/* Header */}
                <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-900/70 backdrop-blur-xl border border-white/10 rounded-2xl px-5 py-4 shadow-xl">
                    <div className="flex items-center gap-3">
                        <Link
                            to={backLink}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 px-3.5 py-2 rounded-xl transition"
                        >
                            <ArrowLeft size={16} />
                            Quay lại
                        </Link>
                        <div>
                            <h1 className="text-lg sm:text-xl font-bold flex items-center gap-2 text-white">
                                <Sparkles size={20} className="text-indigo-400" />
                                Quét Hóa Đơn Thông Minh Bằng AI
                            </h1>
                            <p className="text-xs text-slate-400">
                                Tự động trích xuất cửa hàng, tổng tiền, ngày và danh mục bằng Gemini 3.5 Flash Lite
                            </p>
                        </div>
                    </div>

                    {/* Quyền người dùng & Bước hiện tại */}
                    <div className="flex flex-wrap items-center gap-2">
                        {auth.token ? (
                            <span
                                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full border ${
                                    auth.role === 1
                                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                }`}
                            >
                                <ShieldCheck size={14} />
                                {auth.role === 1
                                    ? `Chủ hộ (Admin) • ${auth.user?.full_name || 'Quản trị'}`
                                    : `Thành viên • ${auth.user?.full_name || 'Người dùng'}`}
                            </span>
                        ) : (
                            <Link
                                to="/login"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 hover:bg-indigo-500/25 transition"
                            >
                                Đăng nhập để đồng bộ nhóm
                            </Link>
                        )}
                    </div>
                </header>

                {/* Thanh tiến trình 3 trạng thái */}
                <div className="grid grid-cols-3 gap-3 bg-slate-900/60 border border-white/10 rounded-2xl p-3">
                    {[
                        { key: 'upload', label: '1. Tải ảnh hóa đơn', icon: Upload },
                        { key: 'processing', label: '2. AI đang đọc', icon: ScanLine },
                        { key: 'review', label: '3. Kiểm tra & Lưu', icon: CheckCircle2 }
                    ].map(({ key, label, icon: Icon }) => {
                        const isActive = step === key;
                        const isDone =
                            (key === 'upload' && step !== 'upload') ||
                            (key === 'processing' && step === 'review') ||
                            (key === 'review' && Boolean(saveSuccess));
                        return (
                            <div
                                key={key}
                                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition ${
                                    isActive
                                        ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                                        : isDone
                                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                            : 'text-slate-400 bg-white/5'
                                }`}
                            >
                                <Icon size={16} />
                                <span className="truncate">{label}</span>
                            </div>
                        );
                    })}
                </div>

                {/* Thông báo lỗi toàn cục */}
                {error && (
                    <div
                        role="alert"
                        className="bg-red-500/10 border border-red-500/30 text-red-200 px-4 py-3.5 rounded-2xl flex items-start gap-3 text-sm"
                    >
                        <AlertCircle size={18} className="text-red-400 shrink-0 mt-0.5" />
                        <div className="flex-1">{error}</div>
                    </div>
                )}

                {/* Thông báo lưu thành công */}
                {saveSuccess && (
                    <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                            <CheckCircle2 size={22} className="text-emerald-400 shrink-0 mt-0.5" />
                            <div>
                                <h3 className="font-bold text-emerald-300">{saveSuccess.message}</h3>
                                <p className="text-xs text-emerald-200/80 mt-1">
                                    Mã giao dịch #{saveSuccess.transaction?.TransactionID} •{' '}
                                    {saveSuccess.transaction?.StoreName} •{' '}
                                    {Number(saveSuccess.transaction?.TotalAmount || 0).toLocaleString('vi-VN')} ₫ •{' '}
                                    Trạng thái: <strong>{saveSuccess.transaction?.Status === 'Approved' ? 'Đã duyệt' : 'Chờ Chủ hộ duyệt'}</strong>
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={handleClearFile}
                            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm transition cursor-pointer shrink-0"
                        >
                            <Plus size={16} />
                            Quét hóa đơn mới
                        </button>
                    </div>
                )}

                {/* MAIN CARD: 3 TRẠNG THÁI */}
                <div className="bg-slate-900/80 backdrop-blur-xl border border-white/10 rounded-3xl p-5 sm:p-8 shadow-2xl">
                    {/* ===================================================== */}
                    {/* TRẠNG THÁI 1: UPLOAD                                  */}
                    {/* ===================================================== */}
                    {step === 'upload' && (
                        <div className="max-w-2xl mx-auto space-y-6">
                            {/* Khu vực Kéo Thả (Drag & Drop) */}
                            <div
                                onDragOver={handleDragOver}
                                onDragLeave={handleDragLeave}
                                onDrop={handleDrop}
                                className={`relative rounded-2xl border-2 border-dashed p-6 sm:p-10 text-center transition-all ${
                                    isDragging
                                        ? 'border-indigo-400 bg-indigo-500/15 scale-[1.01]'
                                        : 'border-white/15 bg-slate-950/50 hover:border-indigo-400/60'
                                }`}
                            >
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    onChange={handleFileInputChange}
                                    className="hidden"
                                />
                                <input
                                    ref={cameraInputRef}
                                    type="file"
                                    accept="image/*"
                                    capture="environment"
                                    onChange={handleFileInputChange}
                                    className="hidden"
                                />

                                {!previewUrl ? (
                                    <div className="space-y-4">
                                        <div className="w-16 h-16 mx-auto rounded-2xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-indigo-400">
                                            <Upload size={28} />
                                        </div>
                                        <div>
                                            <p className="text-base sm:text-lg font-bold text-white">
                                                Kéo & thả ảnh hóa đơn vào đây
                                            </p>
                                            <p className="text-xs sm:text-sm text-slate-400 mt-1">
                                                Hỗ trợ JPG, PNG, WEBP, HEIC (tối đa 10MB)
                                            </p>
                                        </div>

                                        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                                            <button
                                                type="button"
                                                onClick={() => fileInputRef.current?.click()}
                                                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition cursor-pointer"
                                            >
                                                <Upload size={16} />
                                                Chọn ảnh từ thiết bị
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => cameraInputRef.current?.click()}
                                                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 border border-white/15 text-sm font-semibold transition cursor-pointer"
                                            >
                                                <Camera size={16} />
                                                Chụp ảnh hóa đơn
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        <div className="relative inline-block">
                                            <img
                                                src={previewUrl}
                                                alt="Xem trước hóa đơn"
                                                className="max-h-80 mx-auto rounded-2xl border border-white/15 shadow-lg object-contain bg-slate-950"
                                            />
                                            <button
                                                type="button"
                                                onClick={handleClearFile}
                                                title="Xóa ảnh"
                                                className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center shadow-lg transition cursor-pointer"
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </div>

                                        <div className="text-xs text-slate-400">
                                            <strong className="text-slate-200">{selectedFile?.name}</strong> •{' '}
                                            {((selectedFile?.size || 0) / 1024).toFixed(1)} KB
                                        </div>

                                        <div className="flex flex-wrap items-center justify-center gap-2.5">
                                            <button
                                                type="button"
                                                onClick={() => fileInputRef.current?.click()}
                                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 transition cursor-pointer"
                                            >
                                                <RefreshCw size={14} />
                                                Đổi ảnh khác
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => cameraInputRef.current?.click()}
                                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 transition cursor-pointer"
                                            >
                                                <Camera size={14} />
                                                Chụp lại
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Nút Quét Hóa Đơn */}
                            <button
                                type="button"
                                onClick={handleScanReceipt}
                                disabled={!selectedFile}
                                className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-sm sm:text-base shadow-lg shadow-indigo-600/30 transition flex items-center justify-center gap-2.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                                <Sparkles size={19} />
                                Quét hóa đơn bằng AI
                            </button>
                        </div>
                    )}

                    {/* ===================================================== */}
                    {/* TRẠNG THÁI 2: PROCESSING                              */}
                    {/* ===================================================== */}
                    {step === 'processing' && (
                        <div className="max-w-xl mx-auto py-8 text-center space-y-6">
                            <div className="relative max-w-xs mx-auto rounded-2xl overflow-hidden border border-indigo-500/40 shadow-2xl shadow-indigo-500/20 bg-slate-950">
                                {previewUrl && (
                                    <img
                                        src={previewUrl}
                                        alt="Đang quét hóa đơn"
                                        className="w-full max-h-72 object-contain opacity-65"
                                    />
                                )}
                                {/* Hiệu ứng tia quét AI */}
                                <div className="absolute inset-0 bg-gradient-to-b from-indigo-500/20 via-transparent to-violet-500/20 animate-pulse" />
                                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex flex-col items-center justify-center gap-3 p-4 bg-slate-950/70 backdrop-blur-sm border-y border-indigo-400/30">
                                    <Loader2 size={36} className="animate-spin text-indigo-400" />
                                    <span className="text-sm font-bold text-white tracking-wide">
                                        AI đang đọc dữ liệu hóa đơn...
                                    </span>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <p className="text-sm text-indigo-200 font-medium">
                                    Đang trích xuất Tên cửa hàng, Tổng tiền, Ngày giao dịch & Danh mục...
                                </p>
                                <p className="text-xs text-slate-400">
                                    Quá trình này thường mất khoảng 2 - 5 giây. Vui lòng giữ nguyên trang.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* ===================================================== */}
                    {/* TRẠNG THÁI 3: REVIEW & CONFIRM (2 CỘT TRÊN DESKTOP)   */}
                    {/* ===================================================== */}
                    {step === 'review' && (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                            {/* Cột trái: Ảnh hóa đơn gốc đối chiếu */}
                            <div className="lg:col-span-5 space-y-3">
                                <div className="flex items-center justify-between">
                                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                                        <Receipt size={16} className="text-indigo-400" />
                                        Ảnh hóa đơn gốc
                                    </h2>
                                    <button
                                        type="button"
                                        onClick={() => setZoomed((z) => !z)}
                                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300 hover:text-white bg-white/5 hover:bg-white/10 px-2.5 py-1.5 rounded-lg border border-white/10 transition cursor-pointer"
                                    >
                                        {zoomed ? <ZoomOut size={14} /> : <ZoomIn size={14} />}
                                        {zoomed ? 'Thu nhỏ' : 'Phóng to'}
                                    </button>
                                </div>

                                <div className="rounded-2xl bg-slate-950/90 border border-white/10 p-3 overflow-auto max-h-[560px]">
                                    <img
                                        src={
                                            previewUrl ||
                                            (formData.receiptImageUrl ? `${API_BASE}${formData.receiptImageUrl}` : '')
                                        }
                                        alt="Hóa đơn gốc để đối chiếu"
                                        className={`mx-auto rounded-xl object-contain transition-transform duration-200 ${
                                            zoomed ? 'w-[140%] max-w-none cursor-zoom-out' : 'w-full max-h-[500px] cursor-zoom-in'
                                        }`}
                                        onClick={() => setZoomed((z) => !z)}
                                    />
                                </div>

                                <button
                                    type="button"
                                    onClick={handleClearFile}
                                    className="w-full py-2.5 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs sm:text-sm font-semibold text-slate-300 flex items-center justify-center gap-2 transition cursor-pointer"
                                >
                                    <RefreshCw size={15} />
                                    Tải / Quét hóa đơn khác
                                </button>
                            </div>

                            {/* Cột phải: Form dữ liệu AI điền sẵn cho phép chỉnh sửa */}
                            <form onSubmit={handleConfirmSave} className="lg:col-span-7 space-y-5">
                                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                                    <div>
                                        <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                                            <Sparkles size={18} className="text-emerald-400" />
                                            Kiểm tra & Xác nhận thông tin
                                        </h2>
                                        <p className="text-xs text-slate-400">
                                            Vui lòng đối chiếu với ảnh bên trái và chỉnh sửa nếu AI nhận diện chưa chính xác.
                                        </p>
                                    </div>
                                </div>

                                {/* Nhóm gia đình & UserID */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                                            <Users size={14} className="text-indigo-400" />
                                            Nhóm gia đình (GroupID)
                                        </label>
                                        {groups.length > 0 ? (
                                            <select
                                                value={selectedGroupId}
                                                onChange={(e) => setSelectedGroupId(e.target.value)}
                                                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                            >
                                                {groups.map((g) => (
                                                    <option key={g.group_id} value={g.group_id}>
                                                        {g.group_name} (ID #{g.group_id})
                                                    </option>
                                                ))}
                                            </select>
                                        ) : (
                                            <input
                                                type="number"
                                                min="1"
                                                required
                                                value={selectedGroupId}
                                                onChange={(e) => setSelectedGroupId(e.target.value)}
                                                placeholder="Nhập GroupID (VD: 1)"
                                                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                            />
                                        )}
                                    </div>

                                    {!auth.userId && (
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                                                Mã người dùng (UserID)
                                            </label>
                                            <input
                                                type="number"
                                                min="1"
                                                required
                                                value={manualUserId}
                                                onChange={(e) => setManualUserId(e.target.value)}
                                                placeholder="Nhập UserID (VD: 1)"
                                                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                            />
                                        </div>
                                    )}
                                </div>

                                {/* Tên cửa hàng */}
                                <div>
                                    <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                                        <Store size={14} className="text-indigo-400" />
                                        Tên cửa hàng / Đơn vị bán
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={formData.storeName}
                                        onChange={(e) => handleFieldChange('storeName', e.target.value)}
                                        placeholder="VD: Siêu thị WinMart+, Highlands Coffee..."
                                        className="w-full px-4 py-2.5 rounded-xl bg-slate-950/80 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>

                                {/* Tổng tiền + Ngày giao dịch */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                                            <DollarSign size={14} className="text-emerald-400" />
                                            Tổng tiền thanh toán (VNĐ)
                                        </label>
                                        <input
                                            type="number"
                                            min="0"
                                            step="1"
                                            required
                                            value={formData.totalAmount}
                                            onChange={(e) => handleFieldChange('totalAmount', e.target.value)}
                                            className="w-full px-4 py-2.5 rounded-xl bg-slate-950/80 border border-white/15 text-sm font-bold text-emerald-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                        />
                                        <p className="text-[11px] text-slate-400 mt-1">
                                            Hiển thị: <strong className="text-slate-200">{Number(formData.totalAmount || 0).toLocaleString('vi-VN')} ₫</strong>
                                        </p>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                                            <Calendar size={14} className="text-sky-400" />
                                            Ngày giao dịch
                                        </label>
                                        <input
                                            type="date"
                                            required
                                            value={formData.transactionDate}
                                            onChange={(e) => handleFieldChange('transactionDate', e.target.value)}
                                            className="w-full px-4 py-2.5 rounded-xl bg-slate-950/80 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                        />
                                    </div>
                                </div>

                                {/* Danh mục */}
                                <div>
                                    <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                                        <Tag size={14} className="text-violet-400" />
                                        Danh mục chi tiêu
                                    </label>
                                    <select
                                        value={formData.category}
                                        onChange={(e) => handleFieldChange('category', e.target.value)}
                                        className="w-full px-4 py-2.5 rounded-xl bg-slate-950/80 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    >
                                        {CATEGORIES.map((cat) => (
                                            <option key={cat} value={cat}>
                                                {cat}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {/* Gắn vị trí trên Google Maps */}
                                <div className="bg-slate-950/60 border border-white/10 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-start gap-2.5">
                                        <MapPin size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                                        <div>
                                            <p className="text-xs font-semibold text-white">
                                                {formData.locationName ? formData.locationName : 'Chưa gắn vị trí bản đồ (tùy chọn)'}
                                            </p>
                                            {formData.latitude && formData.longitude && (
                                                <p className="text-[11px] text-slate-400 font-mono">
                                                    {Number(formData.latitude).toFixed(5)}, {Number(formData.longitude).toFixed(5)}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setShowMapPicker(true)}
                                        className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-300 text-xs font-semibold transition cursor-pointer shrink-0"
                                    >
                                        {formData.locationName ? 'Đổi vị trí' : 'Chọn trên Google Maps'}
                                    </button>
                                </div>

                                {/* Chi tiết các món hàng (nếu AI đọc được hoặc muốn thêm) */}
                                <div className="bg-slate-950/60 border border-white/10 rounded-2xl p-4 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                                            <ListChecks size={15} className="text-indigo-400" />
                                            Chi tiết món hàng ({formData.items.length})
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handleAddItem}
                                            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-300 hover:text-white px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 transition cursor-pointer"
                                        >
                                            <Plus size={13} />
                                            Thêm món
                                        </button>
                                    </div>

                                    {formData.items.length === 0 ? (
                                        <p className="text-xs text-slate-500 italic">
                                            Chưa có dòng món hàng chi tiết (không bắt buộc).
                                        </p>
                                    ) : (
                                        <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                                            {formData.items.map((item, idx) => (
                                                <div
                                                    key={idx}
                                                    className="grid grid-cols-12 gap-2 items-center bg-white/5 p-2 rounded-xl"
                                                >
                                                    <input
                                                        type="text"
                                                        value={item.name}
                                                        onChange={(e) => handleItemChange(idx, 'name', e.target.value)}
                                                        placeholder="Tên món hàng"
                                                        className="col-span-6 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                    />
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        value={item.quantity ?? 1}
                                                        onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                                                        placeholder="SL"
                                                        className="col-span-2 px-2 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs text-center text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                    />
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        value={item.price ?? 0}
                                                        onChange={(e) => handleItemChange(idx, 'price', e.target.value)}
                                                        placeholder="Thành tiền"
                                                        className="col-span-3 px-2 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs text-right text-emerald-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveItem(idx)}
                                                        className="col-span-1 flex items-center justify-center text-slate-400 hover:text-red-400 cursor-pointer"
                                                        title="Xóa dòng"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Nút Xác nhận & Lưu chi tiêu */}
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-sm sm:text-base shadow-lg shadow-emerald-500/25 transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                                >
                                    {saving ? (
                                        <>
                                            <Loader2 size={18} className="animate-spin" />
                                            Đang lưu vào cơ sở dữ liệu...
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle2 size={19} />
                                            Xác nhận & Lưu chi tiêu
                                        </>
                                    )}
                                </button>
                            </form>
                        </div>
                    )}
                </div>

                {/* Danh sách hóa đơn đã lưu trong nhóm (Role 1 có nút Duyệt) */}
                <section className="bg-slate-900/70 backdrop-blur-xl border border-white/10 rounded-3xl p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-base font-bold text-white flex items-center gap-2">
                                <Receipt size={18} className="text-indigo-400" />
                                Lịch sử hóa đơn nhóm
                            </h2>
                            <p className="text-xs text-slate-400">
                                {auth.role === 1
                                    ? 'Với vai trò Chủ hộ (Role = 1), bạn có thể xem và duyệt tất cả hóa đơn trong nhóm.'
                                    : 'Các hóa đơn bạn và thành viên đã quét đóng góp vào quỹ nhóm.'}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => fetchGroupsAndTransactions(selectedGroupId)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 transition cursor-pointer"
                        >
                            <RefreshCw size={13} className={loadingTx ? 'animate-spin' : ''} />
                            Làm mới
                        </button>
                    </div>

                    {transactions.length === 0 ? (
                        <div className="text-center py-8 text-xs sm:text-sm text-slate-500 border border-dashed border-white/10 rounded-2xl">
                            Chưa có giao dịch nào được lưu trong nhóm (hoặc chưa kết nối SQL Server).
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs sm:text-sm">
                                <thead>
                                    <tr className="border-b border-white/10 text-slate-400 text-xs uppercase">
                                        <th className="py-3 px-3">Cửa hàng</th>
                                        <th className="py-3 px-3">Danh mục</th>
                                        <th className="py-3 px-3">Ngày</th>
                                        <th className="py-3 px-3">Người tạo</th>
                                        <th className="py-3 px-3 text-right">Số tiền</th>
                                        <th className="py-3 px-3 text-center">Trạng thái</th>
                                        {auth.role === 1 && <th className="py-3 px-3 text-right">Duyệt</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                    {transactions.map((tx) => (
                                        <tr key={tx.TransactionID} className="hover:bg-white/5 transition">
                                            <td className="py-3 px-3 font-semibold text-white">
                                                {tx.StoreName}
                                            </td>
                                            <td className="py-3 px-3 text-slate-300">{tx.Category}</td>
                                            <td className="py-3 px-3 text-slate-400">
                                                {tx.TransactionDate
                                                    ? new Date(tx.TransactionDate).toLocaleDateString('vi-VN')
                                                    : '-'}
                                            </td>
                                            <td className="py-3 px-3 text-slate-300">
                                                {tx.CreatedByName || `User #${tx.UserID}`}
                                            </td>
                                            <td className="py-3 px-3 text-right font-bold text-indigo-300">
                                                {Number(tx.TotalAmount || 0).toLocaleString('vi-VN')} ₫
                                            </td>
                                            <td className="py-3 px-3 text-center">
                                                <span
                                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                                                        tx.Status === 'Approved'
                                                            ? 'bg-emerald-500/15 text-emerald-300'
                                                            : tx.Status === 'Rejected'
                                                                ? 'bg-red-500/15 text-red-300'
                                                                : 'bg-amber-500/15 text-amber-300'
                                                    }`}
                                                >
                                                    {tx.Status === 'Approved' ? (
                                                        <><Check size={12} /> Đã duyệt</>
                                                    ) : tx.Status === 'Rejected' ? (
                                                        <><XCircle size={12} /> Từ chối</>
                                                    ) : (
                                                        <><Clock size={12} /> Chờ duyệt</>
                                                    )}
                                                </span>
                                            </td>
                                            {auth.role === 1 && (
                                                <td className="py-3 px-3 text-right">
                                                    {tx.Status === 'Pending' && (
                                                        <div className="inline-flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                disabled={approvingId === tx.TransactionID}
                                                                onClick={() => handleApproveStatus(tx.TransactionID, 'Approved')}
                                                                className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-xs font-semibold transition cursor-pointer"
                                                            >
                                                                Duyệt
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={approvingId === tx.TransactionID}
                                                                onClick={() => handleApproveStatus(tx.TransactionID, 'Rejected')}
                                                                className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-semibold transition cursor-pointer"
                                                            >
                                                                Từ chối
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </div>

            {showMapPicker && (
                <Suspense fallback={null}>
                    <GoogleMapExplorer
                        isOpen={showMapPicker}
                        onClose={() => setShowMapPicker(false)}
                        mode="picker"
                        groupId={Number(selectedGroupId || 1)}
                        userId={Number(auth.userId || manualUserId || 1)}
                        onSelectLocation={(loc) => {
                            setFormData((prev) => ({
                                ...prev,
                                locationName: loc.locationName || loc.address,
                                latitude: loc.latitude,
                                longitude: loc.longitude
                            }));
                        }}
                    />
                </Suspense>
            )}
        </div>
    );
}
