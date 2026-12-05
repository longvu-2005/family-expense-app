import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import {
    MapContainer,
    Marker,
    Popup,
    TileLayer,
    useMap,
    useMapEvents
} from 'react-leaflet';
import {
    BookmarkPlus,
    Check,
    Compass,
    ExternalLink,
    Gamepad2,
    Loader2,
    LocateFixed,
    Map as MapIcon,
    MapPin,
    Navigation,
    Search,
    Trash2,
    X
} from 'lucide-react';
const TravelWorld3D = lazy(() => import('./TravelWorld3D'));

// Sửa lỗi mất icon Marker mặc định của Leaflet trong React / Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: markerIcon2x,
    iconUrl: markerIcon,
    shadowUrl: markerShadow
});

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const DEFAULT_CENTER = [10.776889, 106.700806]; // TP. Hồ Chí Minh

// Component điều khiển flyTo mượt mà và lắng nghe click trên bản đồ
function MapController({ targetCoords, onMapClick }) {
    const map = useMap();

    useEffect(() => {
        if (targetCoords && Number.isFinite(targetCoords[0]) && Number.isFinite(targetCoords[1])) {
            map.flyTo(targetCoords, 15, { duration: 1.2 });
        }
    }, [targetCoords, map]);

    useMapEvents({
        click(e) {
            if (onMapClick) {
                onMapClick(e.latlng.lat, e.latlng.lng);
            }
        }
    });

    return null;
}

export default function MapExplorer({
    isOpen = true,
    onClose,
    mode = 'preview', // 'preview' | 'picker'
    groupId: groupIdProp,
    userId: userIdProp,
    onSelectLocation,
    embedded = false
}) {
    const auth = useMemo(() => {
        try {
            const token = localStorage.getItem('token') || '';
            const user = JSON.parse(localStorage.getItem('user') || '{}');
            return {
                token,
                userId: Number(userIdProp || user?.user_id || user?.id || 1),
                fullName: user?.full_name || user?.name || 'Thành viên'
            };
        } catch {
            return { token: '', userId: Number(userIdProp || 1), fullName: 'Thành viên' };
        }
    }, [userIdProp]);

    const authHeaders = useMemo(
        () => (auth.token ? { Authorization: `Bearer ${auth.token}` } : {}),
        [auth.token]
    );

    const [searchText, setSearchText] = useState('');
    const [suggestions, setSuggestions] = useState([]);
    const [searching, setSearching] = useState(false);
    const [selectedPlace, setSelectedPlace] = useState(null);
    const [flyTarget, setFlyTarget] = useState(null);
    const [savedPlaces, setSavedPlaces] = useState([]);
    const [activeGroupId, setActiveGroupId] = useState(Number(groupIdProp || 1));
    const [placeNote, setPlaceNote] = useState('');
    const [savingPlace, setSavingPlace] = useState(false);
    const [locating, setLocating] = useState(false);
    const [feedback, setFeedback] = useState({ type: '', text: '' });
    const [viewMode, setViewMode] = useState('2d'); // '2d' | '3d'
    const [transactions, setTransactions] = useState([]);

    const searchTimerRef = useRef(null);

    const fetchSavedPlaces = useCallback(async (gId) => {
        if (!gId) return;
        try {
            const [placesRes, txRes] = await Promise.allSettled([
                axios.get(`${API_BASE}/api/places/${gId}`, { headers: authHeaders }),
                axios.get(`${API_BASE}/api/transactions`, {
                    params: { groupId: gId, userId: auth.userId },
                    headers: authHeaders
                })
            ]);
            if (placesRes.status === 'fulfilled' && placesRes.value.data?.success) {
                setSavedPlaces(placesRes.value.data.data || []);
            }
            if (txRes.status === 'fulfilled' && txRes.value.data?.success) {
                setTransactions(txRes.value.data.data || []);
            }
        } catch {
            // Bỏ qua nếu chưa kết nối DB
        }
    }, [authHeaders, auth.userId]);

    useEffect(() => {
        if (!isOpen) return;
        if (groupIdProp) {
            fetchSavedPlaces(Number(groupIdProp));
            return;
        }
        axios
            .get(`${API_BASE}/api/transactions/groups`, {
                params: { userId: auth.userId },
                headers: authHeaders
            })
            .then((res) => {
                const gId = res.data?.data?.[0]?.group_id || 1;
                setActiveGroupId(gId);
                fetchSavedPlaces(gId);
            })
            .catch(() => {
                fetchSavedPlaces(1);
            });
    }, [isOpen, groupIdProp, auth.userId, authHeaders, fetchSavedPlaces]);

    const focusPlace = (placeObj) => {
        setSelectedPlace(placeObj);
        setFlyTarget([placeObj.lat, placeObj.lng]);
        setSuggestions([]);
    };

    // Tìm kiếm địa điểm miễn phí qua OpenStreetMap Nominatim
    const searchNominatim = async (query) => {
        const clean = query.trim();
        if (!clean) {
            setSuggestions([]);
            return;
        }
        setSearching(true);
        try {
            const res = await axios.get('https://nominatim.openstreetmap.org/search', {
                params: {
                    q: clean,
                    format: 'json',
                    addressdetails: 1,
                    limit: 6,
                    'accept-language': 'vi'
                }
            });
            setSuggestions(Array.isArray(res.data) ? res.data : []);
        } catch {
            setFeedback({ type: 'error', text: 'Không thể tìm kiếm địa điểm lúc này. Vui lòng thử lại.' });
        } finally {
            setSearching(false);
        }
    };

    const handleSearchInput = (value) => {
        setSearchText(value);
        if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
        if (!value.trim()) {
            setSuggestions([]);
            return;
        }
        searchTimerRef.current = window.setTimeout(() => {
            searchNominatim(value);
        }, 400);
    };

    const handleSelectSuggestion = (item) => {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        const shortName = item.name || item.display_name?.split(',')[0] || 'Địa điểm đã chọn';
        setSearchText(shortName);
        setFeedback({ type: '', text: '' });
        focusPlace({
            name: shortName,
            address: item.display_name || '',
            lat,
            lng
        });
    };

    // Reverse Geocoding miễn phí qua Nominatim khi click lên bản đồ
    const reverseGeocode = async (lat, lng, fallbackTitle = 'Vị trí đã chọn') => {
        setFeedback({ type: '', text: '' });
        try {
            const res = await axios.get('https://nominatim.openstreetmap.org/reverse', {
                params: {
                    lat,
                    lon: lng,
                    format: 'json',
                    'accept-language': 'vi'
                }
            });
            const data = res.data;
            const shortName =
                fallbackTitle === 'Vị trí hiện tại của tôi'
                    ? fallbackTitle
                    : (data?.name || data?.display_name?.split(',')[0] || fallbackTitle);

            focusPlace({
                name: shortName,
                address: data?.display_name || `Tọa độ: ${lat.toFixed(6)}, ${lng.toFixed(6)}`,
                lat,
                lng
            });
        } catch {
            focusPlace({
                name: fallbackTitle,
                address: `Tọa độ: ${lat.toFixed(6)}, ${lng.toFixed(6)}`,
                lat,
                lng
            });
        }
    };

    const handleLocateMe = () => {
        if (!navigator.geolocation) {
            setFeedback({ type: 'error', text: 'Trình duyệt của bạn không hỗ trợ định vị GPS.' });
            return;
        }
        setLocating(true);
        setFeedback({ type: '', text: '' });
        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                await reverseGeocode(
                    pos.coords.latitude,
                    pos.coords.longitude,
                    'Vị trí hiện tại của tôi'
                );
                setLocating(false);
            },
            () => {
                setLocating(false);
                setFeedback({ type: 'error', text: 'Không thể lấy vị trí hiện tại. Vui lòng cấp quyền GPS trên trình duyệt.' });
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    };

    const handleSavePlace = async () => {
        if (!selectedPlace) return;
        setSavingPlace(true);
        setFeedback({ type: '', text: '' });
        try {
            const res = await axios.post(
                `${API_BASE}/api/places`,
                {
                    groupId: activeGroupId,
                    userId: auth.userId,
                    placeName: selectedPlace.name,
                    address: selectedPlace.address,
                    latitude: selectedPlace.lat,
                    longitude: selectedPlace.lng,
                    note: placeNote.trim()
                },
                { headers: authHeaders }
            );
            if (res.data?.success) {
                setPlaceNote('');
                setFeedback({ type: 'success', text: res.data.message || 'Đã lưu điểm đến vào lịch trình!' });
                fetchSavedPlaces(activeGroupId);
            }
        } catch (err) {
            setFeedback({
                type: 'error',
                text: err.response?.data?.message || 'Không thể lưu địa điểm vào SQL Server.'
            });
        } finally {
            setSavingPlace(false);
        }
    };

    const handleDeleteSavedPlace = async (placeId) => {
        try {
            await axios.delete(`${API_BASE}/api/places/${placeId}`, { headers: authHeaders });
            setSavedPlaces((prev) => prev.filter((p) => p.PlaceID !== placeId));
        } catch {
            // Bỏ qua lỗi tạm thời
        }
    };

    const handlePickForForm = () => {
        if (!selectedPlace || !onSelectLocation) return;
        onSelectLocation({
            locationName: selectedPlace.name,
            address: selectedPlace.address,
            latitude: Number(selectedPlace.lat.toFixed(7)),
            longitude: Number(selectedPlace.lng.toFixed(7))
        });
        if (onClose) onClose();
    };

    if (!isOpen) return null;

    const content = (
        <div className="w-full h-full flex flex-col bg-slate-950 text-slate-100 rounded-3xl border border-white/15 overflow-hidden shadow-2xl">
            {/* Header */}
            <div className="px-5 py-3.5 bg-slate-900/95 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white shadow-md">
                        <Compass size={19} />
                    </div>
                    <div>
                        <h2 className="text-sm sm:text-base font-bold text-white">
                            {mode === 'picker' ? 'Chọn vị trí trên Bản đồ' : 'Bản đồ Du lịch & Tìm kiếm Vị trí'}
                        </h2>
                        <p className="text-[11px] text-slate-400">
                            OpenStreetMap Dark Mode • Miễn phí 100%, không cần API Key
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {mode === 'preview' && (
                        <div className="inline-flex items-center p-1 rounded-xl bg-slate-950 border border-white/15">
                            <button
                                type="button"
                                onClick={() => setViewMode('2d')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                                    viewMode === '2d'
                                        ? 'bg-indigo-600 text-white shadow-sm'
                                        : 'text-slate-300 hover:text-white'
                                }`}
                            >
                                <MapIcon size={14} />
                                Bản đồ 2D
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode('3d')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                                    viewMode === '3d'
                                        ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                                        : 'text-slate-300 hover:text-white'
                                }`}
                            >
                                <Gamepad2 size={14} />
                                Bản đồ 3D
                            </button>
                        </div>
                    )}

                    {viewMode === '2d' && (
                        <button
                            type="button"
                            onClick={handleLocateMe}
                            disabled={locating}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/30 text-indigo-200 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                        >
                            {locating ? <Loader2 size={14} className="animate-spin" /> : <LocateFixed size={14} />}
                            Vị trí hiện tại của tôi
                        </button>
                    )}

                    {onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white transition cursor-pointer"
                            aria-label="Đóng bản đồ"
                        >
                            <X size={18} />
                        </button>
                    )}
                </div>
            </div>

            {/* Body */}
            {viewMode === '3d' && mode === 'preview' ? (
                <div className="flex-1 min-h-[480px]">
                    <Suspense
                        fallback={
                            <div className="w-full h-full min-h-[480px] flex flex-col items-center justify-center gap-3 bg-[#050816] text-slate-300">
                                <Loader2 size={32} className="animate-spin text-indigo-400" />
                                <span className="text-xs">Đang khởi tạo không gian 3D Travel World...</span>
                            </div>
                        }
                    >
                        <TravelWorld3D
                            savedPlaces={savedPlaces}
                            transactions={transactions}
                            playerName={auth.fullName}
                            onSwitchTo2D={() => setViewMode('2d')}
                            onSelectSavedPlace2D={(sp) => {
                                setViewMode('2d');
                                focusPlace({
                                    name: sp.PlaceName,
                                    address: sp.Address || '',
                                    lat: Number(sp.Latitude),
                                    lng: Number(sp.Longitude)
                                });
                            }}
                        />
                    </Suspense>
                </div>
            ) : (
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-[460px]">
                {/* Bản đồ Leaflet + OpenStreetMap gốc với Dark Mode CSS */}
                <div className="lg:col-span-8 relative min-h-[380px] leaflet-dark-map">
                    {/* Thanh tìm kiếm Nominatim */}
                    <div className="absolute top-3 left-14 right-3 z-[1000] max-w-md">
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                searchNominatim(searchText);
                            }}
                            className="flex items-center gap-2 bg-slate-950/95 backdrop-blur-xl border border-indigo-400/40 rounded-2xl px-3.5 py-2.5 shadow-2xl"
                        >
                            {searching ? (
                                <Loader2 size={16} className="text-indigo-400 animate-spin shrink-0" />
                            ) : (
                                <Search size={16} className="text-indigo-400 shrink-0" />
                            )}
                            <input
                                type="text"
                                value={searchText}
                                onChange={(e) => handleSearchInput(e.target.value)}
                                placeholder="Tìm địa điểm (VD: Đà Lạt, Hồ Gươm, Phú Quốc...)"
                                className="w-full bg-transparent text-xs sm:text-sm text-white placeholder-slate-400 outline-none"
                            />
                            {searchText && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearchText('');
                                        setSuggestions([]);
                                    }}
                                    className="text-slate-400 hover:text-white cursor-pointer"
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </form>

                        {suggestions.length > 0 && (
                            <div className="mt-1.5 rounded-2xl bg-slate-950/95 backdrop-blur-xl border border-white/15 shadow-2xl overflow-hidden max-h-64 overflow-y-auto">
                                {suggestions.map((item) => (
                                    <button
                                        key={item.place_id}
                                        type="button"
                                        onClick={() => handleSelectSuggestion(item)}
                                        className="w-full text-left px-3.5 py-2.5 hover:bg-indigo-500/20 border-b border-white/5 last:border-b-0 flex items-start gap-2.5 transition cursor-pointer"
                                    >
                                        <MapPin size={15} className="text-indigo-400 shrink-0 mt-0.5" />
                                        <span className="text-xs text-slate-200 line-clamp-2">
                                            {item.display_name}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <MapContainer
                        center={DEFAULT_CENTER}
                        zoom={12}
                        style={{ width: '100%', height: '100%', minHeight: '460px', background: '#020617' }}
                    >
                        <TileLayer
                            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                        />

                        <MapController
                            targetCoords={flyTarget}
                            onMapClick={(lat, lng) => reverseGeocode(lat, lng)}
                        />

                        {/* Ghim vị trí đang chọn */}
                        {selectedPlace && (
                            <Marker position={[selectedPlace.lat, selectedPlace.lng]}>
                                <Popup>
                                    <div className="text-slate-900 space-y-1 max-w-[220px]">
                                        <strong className="block text-sm font-bold">{selectedPlace.name}</strong>
                                        {selectedPlace.address && (
                                            <p className="text-xs text-slate-600 m-0">{selectedPlace.address}</p>
                                        )}
                                        <p className="text-[11px] font-mono text-indigo-700 m-0">
                                            {selectedPlace.lat.toFixed(5)}, {selectedPlace.lng.toFixed(5)}
                                        </p>
                                    </div>
                                </Popup>
                            </Marker>
                        )}

                        {/* Các ghim đã lưu của nhóm */}
                        {savedPlaces.map((sp) => (
                            <Marker
                                key={sp.PlaceID}
                                position={[Number(sp.Latitude), Number(sp.Longitude)]}
                                eventHandlers={{
                                    click: () =>
                                        focusPlace({
                                            name: sp.PlaceName,
                                            address: sp.Address || '',
                                            lat: Number(sp.Latitude),
                                            lng: Number(sp.Longitude)
                                        })
                                }}
                            >
                                <Popup>
                                    <div className="text-slate-900 space-y-1 max-w-[200px]">
                                        <strong className="block text-sm font-bold">{sp.PlaceName}</strong>
                                        {sp.Address && <p className="text-xs text-slate-600 m-0">{sp.Address}</p>}
                                        {sp.Note && <p className="text-xs text-indigo-700 m-0">📝 {sp.Note}</p>}
                                    </div>
                                </Popup>
                            </Marker>
                        ))}
                    </MapContainer>
                </div>

                {/* Panel bên phải: Thẻ xem trước & Danh sách điểm đến đã lưu */}
                <aside className="lg:col-span-4 bg-slate-900/95 border-t lg:border-t-0 lg:border-l border-white/10 p-4 flex flex-col gap-4 overflow-y-auto max-h-[600px]">
                    {feedback.text && (
                        <div
                            className={`text-xs px-3 py-2.5 rounded-xl border ${
                                feedback.type === 'success'
                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                    : 'bg-red-500/15 border-red-500/30 text-red-300'
                            }`}
                        >
                            {feedback.text}
                        </div>
                    )}

                    {/* Preview Card */}
                    {selectedPlace ? (
                        <div className="rounded-2xl bg-slate-950/80 border border-white/10 space-y-3 p-3.5">
                            <div className="space-y-1">
                                <h3 className="text-sm font-bold text-white flex items-start gap-2">
                                    <MapPin size={16} className="text-indigo-400 shrink-0 mt-0.5" />
                                    <span>{selectedPlace.name}</span>
                                </h3>
                                {selectedPlace.address && (
                                    <p className="text-xs text-slate-300 leading-relaxed">{selectedPlace.address}</p>
                                )}
                                <p className="text-[11px] font-mono text-indigo-300">
                                    Lat: {selectedPlace.lat.toFixed(6)} • Lng: {selectedPlace.lng.toFixed(6)}
                                </p>
                            </div>

                            <a
                                href={`https://www.google.com/maps/dir/?api=1&destination=${selectedPlace.lat},${selectedPlace.lng}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition"
                            >
                                <Navigation size={14} className="text-sky-400" />
                                Mở chỉ đường trên Google Maps
                                <ExternalLink size={12} />
                            </a>

                            {mode === 'picker' && onSelectLocation ? (
                                <button
                                    type="button"
                                    onClick={handlePickForForm}
                                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                    <Check size={15} />
                                    Gắn vị trí cho hóa đơn
                                </button>
                            ) : (
                                <div className="space-y-2 pt-1 border-t border-white/10">
                                    <input
                                        type="text"
                                        value={placeNote}
                                        onChange={(e) => setPlaceNote(e.target.value)}
                                        placeholder="Ghi chú lịch trình (VD: Ăn tối ngày 2)..."
                                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-white outline-none focus:ring-1 focus:ring-indigo-500"
                                    />
                                    <button
                                        type="button"
                                        disabled={savingPlace}
                                        onClick={handleSavePlace}
                                        className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                                    >
                                        {savingPlace ? <Loader2 size={14} className="animate-spin" /> : <BookmarkPlus size={15} />}
                                        Lưu điểm đến
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="rounded-2xl bg-slate-950/60 border border-dashed border-white/15 p-5 text-center space-y-2">
                            <MapPin size={24} className="mx-auto text-indigo-400" />
                            <p className="text-xs font-semibold text-white">Chưa chọn địa điểm</p>
                            <p className="text-[11px] text-slate-400">
                                Gõ tên địa điểm vào ô tìm kiếm (Đà Lạt, Hồ Gươm, Phú Quốc...) hoặc bấm trực tiếp lên bản đồ.
                            </p>
                        </div>
                    )}

                    {/* Danh sách điểm đến đã lưu */}
                    <div className="space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            Điểm đến đã lưu ({savedPlaces.length})
                        </h4>
                        {savedPlaces.length === 0 ? (
                            <p className="text-[11px] text-slate-500 italic">
                                Chưa có điểm đến nào được lưu trong nhóm.
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {savedPlaces.map((sp) => (
                                    <div
                                        key={sp.PlaceID}
                                        className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-start justify-between gap-2 transition"
                                    >
                                        <button
                                            type="button"
                                            onClick={() =>
                                                focusPlace({
                                                    name: sp.PlaceName,
                                                    address: sp.Address || '',
                                                    lat: Number(sp.Latitude),
                                                    lng: Number(sp.Longitude)
                                                })
                                            }
                                            className="text-left flex-1 min-w-0 cursor-pointer"
                                        >
                                            <strong className="block text-xs text-white truncate">{sp.PlaceName}</strong>
                                            {sp.Address && (
                                                <span className="block text-[11px] text-slate-400 truncate">{sp.Address}</span>
                                            )}
                                            {sp.Note && (
                                                <span className="block text-[11px] text-indigo-300 mt-0.5">📝 {sp.Note}</span>
                                            )}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteSavedPlace(sp.PlaceID)}
                                            className="text-slate-500 hover:text-red-400 p-1 cursor-pointer"
                                            title="Xóa địa điểm"
                                        >
                                            <Trash2 size={13} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </aside>
            </div>
            )}
        </div>
    );

    if (embedded) return content;

    return (
        <div
            onClick={onClose}
            className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-6xl h-[88vh] flex flex-col"
            >
                {content}
            </div>
        </div>
    );
}
