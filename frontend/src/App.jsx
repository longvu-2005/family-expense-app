import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';

import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import AdminRoute from './components/AdminRoute';
import UserRoute from './components/UserRoute';
import { ThemeProvider } from './context/ThemeContext';

// Code-splitting (Lazy Load) các trang nặng (3D, Bản đồ, Biểu đồ Dashboard)
const ReceiptScanner = lazy(() => import('./pages/ReceiptScanner'));
const AdminDashboard = lazy(() => import('./pages/pagesAdmin/AdminDashboard'));
const UserHome = lazy(() => import('./pages/pagesUser/UserHome'));
const UserProfile = lazy(() => import('./pages/pagesUser/UserProfile'));
const ChatPage = lazy(() => import('./pages/pagesUser/ChatPage'));

function RouteLoader() {
    return (
        <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center">
            <div className="flex flex-col items-center gap-3">
                <div className="w-9 h-9 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
                <span className="text-xs font-medium text-slate-400">Đang tải giao diện...</span>
            </div>
        </div>
    );
}

export default function App() {
    return (
        <ThemeProvider>
            <Router>
                <Suspense fallback={<RouteLoader />}>
                    <Routes>
                        {/* Trang chủ */}
                        <Route path="/" element={<Home />} />

                        {/* Quét hóa đơn */}
                        <Route path="/scanner" element={<ReceiptScanner />} />

                        {/* Xác thực người dùng */}
                        <Route path="/login" element={<Login />} />
                        <Route path="/register" element={<Register />} />
                        <Route path="/forgot-password" element={<ForgotPassword />} />

                        {/* TRANG CHAT & NHẮN TIN (Cả User và Admin đều dùng được) */}
                        <Route path="/chat" element={<ChatPage />} />
                        <Route path="/user/chat" element={<ChatPage />} />

                        {/* TRANG DÀNH CHO USER (Chỉ tài khoản có role = 2 mới truy cập được) */}
                        <Route
                            path="/user"
                            element={
                                <UserRoute>
                                    <UserHome />
                                </UserRoute>
                            }
                        />
                        <Route
                            path="/user/profile/:userId"
                            element={
                                <UserRoute>
                                    <UserProfile />
                                </UserRoute>
                            }
                        />
                        <Route
                            path="/user/*"
                            element={
                                <UserRoute>
                                    <UserHome />
                                </UserRoute>
                            }
                        />

                        {/* TRANG QUẢN TRỊ ADMIN (Chỉ tài khoản có role = 1 mới truy cập được) */}
                        <Route
                            path="/admin/*"
                            element={
                                <AdminRoute>
                                    <AdminDashboard />
                                </AdminRoute>
                            }
                        />

                        {/* Đường dẫn sau khi login chuyển sang user home */}
                        <Route path="/dashboard" element={<Navigate to="/user" replace />} />

                        {/* Đường dẫn mặc định fallback về trang chủ */}
                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                </Suspense>
            </Router>
        </ThemeProvider>
    );
}
