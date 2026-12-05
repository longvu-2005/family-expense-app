import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Html, Lightformer, Stars } from '@react-three/drei';
import {
    ArrowDown,
    ArrowLeft,
    ArrowRight,
    ArrowUp,
    Compass,
    Map as MapIcon,
    MapPin,
    Receipt,
    ScanLine,
    Zap
} from 'lucide-react';

const MAP_BOUNDARY = 27;

const BASE_LANDMARKS = [
    {
        id: 'home',
        name: 'Ngôi nhà Gia đình',
        category: 'Khác',
        description: 'Trung tâm sinh hoạt chung, nơi tổng hợp quỹ và kết nối các thành viên.',
        position: [0, 0, 10],
        color: '#6366f1',
        accent: '#a5b4fc',
        type: 'house'
    },
    {
        id: 'restaurant',
        name: 'Nhà hàng Ẩm thực',
        category: 'Ăn uống',
        description: 'Khu ẩm thực gia đình, quán ăn, cà phê và tiệc cuối tuần.',
        position: [-14, 0, -6],
        color: '#f97316',
        accent: '#fdba74',
        type: 'restaurant'
    },
    {
        id: 'hotel',
        name: 'Khách sạn / Homestay',
        category: 'Hóa đơn',
        description: 'Điểm lưu trú du lịch, resort nghỉ dưỡng và chi phí đặt phòng.',
        position: [15, 0, -8],
        color: '#eab308',
        accent: '#fde047',
        type: 'hotel'
    },
    {
        id: 'mall',
        name: 'Trung tâm Mua sắm',
        category: 'Mua sắm',
        description: 'Siêu thị, cửa hàng thời trang và mua sắm đồ dùng gia đình.',
        position: [14, 0, 10],
        color: '#3b82f6',
        accent: '#93c5fd',
        type: 'mall'
    },
    {
        id: 'park',
        name: 'Khu vui chơi / Công viên',
        category: 'Di chuyển',
        description: 'Công viên giải trí, điểm tham quan và chi phí di chuyển du lịch.',
        position: [-14, 0, 12],
        color: '#10b981',
        accent: '#6ee7b7',
        type: 'park'
    }
];

const formatVND = (amount) => `${Number(amount || 0).toLocaleString('vi-VN')} ₫`;

// Cây Low-poly trang trí
function LowPolyTree({ position, scale = 1 }) {
    return (
        <group position={position} scale={scale}>
            <mesh position={[0, 0.7, 0]} castShadow>
                <cylinderGeometry args={[0.18, 0.28, 1.4, 6]} />
                <meshStandardMaterial color="#78350f" roughness={0.9} />
            </mesh>
            <mesh position={[0, 1.9, 0]} castShadow>
                <coneGeometry args={[1.1, 1.8, 6]} />
                <meshStandardMaterial color="#059669" roughness={0.7} />
            </mesh>
            <mesh position={[0, 2.8, 0]} castShadow>
                <coneGeometry args={[0.8, 1.4, 6]} />
                <meshStandardMaterial color="#10b981" roughness={0.7} />
            </mesh>
        </group>
    );
}

// Đèn đường phát sáng
function StreetLamp({ position }) {
    return (
        <group position={position}>
            <mesh position={[0, 1.8, 0]} castShadow>
                <cylinderGeometry args={[0.07, 0.1, 3.6, 8]} />
                <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.4} />
            </mesh>
            <mesh position={[0, 3.65, 0]}>
                <sphereGeometry args={[0.24, 12, 12]} />
                <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={2} />
            </mesh>
        </group>
    );
}

// Vòng sáng Checkpoint phát tín hiệu dưới mặt đất
function CheckpointRing({ color, isActive }) {
    const ringRef = useRef(null);

    useFrame(({ clock }) => {
        if (!ringRef.current) return;
        const t = clock.getElapsedTime();
        const pulse = 1 + Math.sin(t * 3.2) * 0.08;
        ringRef.current.scale.set(pulse, pulse, 1);
        ringRef.current.rotation.z = t * 0.5;
    });

    return (
        <group position={[0, 0.05, 0]}>
            <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[2.3, 2.8, 32]} />
                <meshStandardMaterial
                    color={color}
                    emissive={color}
                    emissiveIntensity={isActive ? 2.4 : 1.1}
                    transparent
                    opacity={isActive ? 0.95 : 0.65}
                    side={THREE.DoubleSide}
                />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
                <circleGeometry args={[2.3, 32]} />
                <meshStandardMaterial
                    color={color}
                    transparent
                    opacity={isActive ? 0.25 : 0.09}
                    side={THREE.DoubleSide}
                />
            </mesh>
        </group>
    );
}

// Công trình Landmark Low-poly
function LandmarkBuilding({ landmark, isActive }) {
    const [x, y, z] = landmark.position;

    return (
        <group position={[x, y, z]}>
            {/* Checkpoint vòng sáng phía trước cửa */}
            <group position={[0, 0, 3.6]}>
                <CheckpointRing color={landmark.color} isActive={isActive} />
            </group>

            {/* Kiến trúc từng loại công trình */}
            {landmark.type === 'house' && (
                <group>
                    <mesh position={[0, 1.4, 0]} castShadow receiveShadow>
                        <boxGeometry args={[4, 2.8, 3.6]} />
                        <meshStandardMaterial color="#1e1b4b" roughness={0.6} />
                    </mesh>
                    <mesh position={[0, 3.55, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
                        <coneGeometry args={[3.4, 1.8, 4]} />
                        <meshStandardMaterial color={landmark.color} roughness={0.5} />
                    </mesh>
                    <mesh position={[0, 0.9, 1.82]}>
                        <boxGeometry args={[0.9, 1.8, 0.08]} />
                        <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.8} />
                    </mesh>
                </group>
            )}

            {landmark.type === 'restaurant' && (
                <group>
                    <mesh position={[0, 1.3, 0]} castShadow receiveShadow>
                        <boxGeometry args={[4.4, 2.6, 3.4]} />
                        <meshStandardMaterial color="#271710" roughness={0.6} />
                    </mesh>
                    <mesh position={[0, 2.75, 0.4]} castShadow>
                        <boxGeometry args={[4.8, 0.4, 4.2]} />
                        <meshStandardMaterial color={landmark.color} emissive={landmark.color} emissiveIntensity={0.4} />
                    </mesh>
                    <mesh position={[0, 1.3, 1.73]}>
                        <boxGeometry args={[3.2, 1.1, 0.08]} />
                        <meshStandardMaterial color="#fed7aa" emissive="#fb923c" emissiveIntensity={1.2} />
                    </mesh>
                </group>
            )}

            {landmark.type === 'hotel' && (
                <group>
                    <mesh position={[0, 3.2, 0]} castShadow receiveShadow>
                        <boxGeometry args={[3.8, 6.4, 3.4]} />
                        <meshStandardMaterial color="#1e293b" roughness={0.5} />
                    </mesh>
                    <mesh position={[0, 6.6, 0]}>
                        <boxGeometry args={[2.4, 0.5, 2.2]} />
                        <meshStandardMaterial color={landmark.color} emissive={landmark.color} emissiveIntensity={1.2} />
                    </mesh>
                    {[1.4, 2.8, 4.2, 5.4].map((wy) => (
                        <mesh key={wy} position={[0, wy, 1.72]}>
                            <boxGeometry args={[2.6, 0.45, 0.06]} />
                            <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={0.9} />
                        </mesh>
                    ))}
                </group>
            )}

            {landmark.type === 'mall' && (
                <group>
                    <mesh position={[0, 2, 0]} castShadow receiveShadow>
                        <boxGeometry args={[5.4, 4, 4]} />
                        <meshStandardMaterial color="#172554" roughness={0.4} metalness={0.3} />
                    </mesh>
                    <mesh position={[0, 2, 2.04]}>
                        <boxGeometry args={[4.2, 2.8, 0.08]} />
                        <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.8} transparent opacity={0.85} />
                    </mesh>
                    <mesh position={[0, 4.2, 0]}>
                        <boxGeometry args={[5.6, 0.3, 4.2]} />
                        <meshStandardMaterial color={landmark.color} emissive={landmark.color} emissiveIntensity={1.1} />
                    </mesh>
                </group>
            )}

            {landmark.type === 'park' && (
                <group>
                    <mesh position={[0, 0.25, 0]} receiveShadow>
                        <cylinderGeometry args={[3.2, 3.4, 0.5, 16]} />
                        <meshStandardMaterial color="#064e3b" roughness={0.8} />
                    </mesh>
                    <mesh position={[0, 3.2, 0]} castShadow>
                        <torusGeometry args={[1.8, 0.14, 8, 24]} />
                        <meshStandardMaterial color={landmark.color} emissive={landmark.color} emissiveIntensity={1.2} />
                    </mesh>
                    <LowPolyTree position={[-2.2, 0.4, -1.2]} scale={0.9} />
                    <LowPolyTree position={[2.2, 0.4, -1.2]} scale={0.85} />
                </group>
            )}

            {landmark.type === 'saved' && (
                <group>
                    <mesh position={[0, 1.6, 0]} castShadow>
                        <cylinderGeometry args={[0.35, 0.55, 3.2, 8]} />
                        <meshStandardMaterial color="#1e1b4b" metalness={0.4} roughness={0.4} />
                    </mesh>
                    <mesh position={[0, 3.8, 0]} castShadow>
                        <octahedronGeometry args={[0.85, 0]} />
                        <meshStandardMaterial color={landmark.color} emissive={landmark.color} emissiveIntensity={1.6} />
                    </mesh>
                </group>
            )}

            {/* Biển tên nổi 3D */}
            <Html position={[0, landmark.type === 'hotel' ? 7.8 : 5.2, 0]} center distanceFactor={18}>
                <div
                    className={`px-3 py-1.5 rounded-xl border backdrop-blur-md shadow-xl whitespace-nowrap text-xs font-bold transition-all pointer-events-none select-none ${
                        isActive
                            ? 'bg-indigo-600/95 border-white text-white scale-110'
                            : 'bg-slate-950/85 border-white/20 text-slate-100'
                    }`}
                >
                    {landmark.name}
                </div>
            </Html>
        </group>
    );
}

// Nhân vật 3D dễ thương + Controller + Third-Person Camera
function PlayerCharacter({
    playerName,
    keysRef,
    dpadRef,
    sprintRef,
    cameraYawRef,
    cameraPitchRef,
    landmarks,
    onZoneChange
}) {
    const groupRef = useRef(null);
    const leftArmRef = useRef(null);
    const rightArmRef = useRef(null);
    const leftLegRef = useRef(null);
    const rightLegRef = useRef(null);
    const bodyRef = useRef(null);

    const walkCycleRef = useRef(0);
    const activeZoneIdRef = useRef(null);
    const { camera } = useThree();

    const forwardVec = useMemo(() => new THREE.Vector3(), []);
    const rightVec = useMemo(() => new THREE.Vector3(), []);
    const moveVec = useMemo(() => new THREE.Vector3(), []);
    const desiredCamPos = useMemo(() => new THREE.Vector3(), []);
    const lookTarget = useMemo(() => new THREE.Vector3(), []);

    useFrame((_, delta) => {
        const player = groupRef.current;
        if (!player) return;

        const dt = Math.min(delta, 0.05);
        const keys = keysRef.current;
        const dpad = dpadRef.current;

        const moveForward =
            (keys['KeyW'] || keys['ArrowUp'] || dpad.up ? 1 : 0) -
            (keys['KeyS'] || keys['ArrowDown'] || dpad.down ? 1 : 0);
        const moveStrafe =
            (keys['KeyD'] || keys['ArrowRight'] || dpad.right ? 1 : 0) -
            (keys['KeyA'] || keys['ArrowLeft'] || dpad.left ? 1 : 0);

        const isSprinting = Boolean(keys['ShiftLeft'] || keys['ShiftRight'] || sprintRef.current);
        const speed = isSprinting ? 12.5 : 7.2;

        const yaw = cameraYawRef.current;
        forwardVec.set(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
        rightVec.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

        moveVec.set(0, 0, 0);
        moveVec.addScaledVector(forwardVec, moveForward);
        moveVec.addScaledVector(rightVec, moveStrafe);

        const isMoving = moveVec.lengthSq() > 0.001;

        if (isMoving) {
            moveVec.normalize();
            player.position.x = THREE.MathUtils.clamp(
                player.position.x + moveVec.x * speed * dt,
                -MAP_BOUNDARY,
                MAP_BOUNDARY
            );
            player.position.z = THREE.MathUtils.clamp(
                player.position.z + moveVec.z * speed * dt,
                -MAP_BOUNDARY,
                MAP_BOUNDARY
            );

            // Xoay nhân vật mượt theo hướng di chuyển
            const targetAngle = Math.atan2(moveVec.x, moveVec.z);
            let angleDiff = targetAngle - player.rotation.y;
            while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
            while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
            player.rotation.y += angleDiff * Math.min(1, dt * 12);

            // Animation lắc lư tay chân
            walkCycleRef.current += dt * (isSprinting ? 14 : 9);
            const swing = Math.sin(walkCycleRef.current) * 0.65;
            if (leftArmRef.current) leftArmRef.current.rotation.x = swing;
            if (rightArmRef.current) rightArmRef.current.rotation.x = -swing;
            if (leftLegRef.current) leftLegRef.current.rotation.x = -swing;
            if (rightLegRef.current) rightLegRef.current.rotation.x = swing;
            if (bodyRef.current) bodyRef.current.position.y = Math.abs(Math.cos(walkCycleRef.current)) * 0.08;
        } else {
            // Trở về tư thế đứng nghỉ mượt mà
            if (leftArmRef.current) leftArmRef.current.rotation.x *= 0.85;
            if (rightArmRef.current) rightArmRef.current.rotation.x *= 0.85;
            if (leftLegRef.current) leftLegRef.current.rotation.x *= 0.85;
            if (rightLegRef.current) rightLegRef.current.rotation.x *= 0.85;
            if (bodyRef.current) bodyRef.current.position.y *= 0.85;
        }

        // Camera góc nhìn thứ 3 bám theo lưng nhân vật
        const camDist = 9.5;
        const pitch = cameraPitchRef.current;
        desiredCamPos.set(
            player.position.x + Math.sin(yaw) * camDist * Math.cos(pitch),
            player.position.y + 3.2 + Math.sin(pitch) * camDist,
            player.position.z + Math.cos(yaw) * camDist * Math.cos(pitch)
        );
        camera.position.lerp(desiredCamPos, Math.min(1, dt * 7));
        lookTarget.set(player.position.x, player.position.y + 1.7, player.position.z);
        camera.lookAt(lookTarget);

        // Kiểm tra nhân vật đi vào vùng Checkpoint nào
        let matched = null;
        for (const lm of landmarks) {
            const cx = lm.position[0];
            const cz = lm.position[2] + 3.6;
            const dx = player.position.x - cx;
            const dz = player.position.z - cz;
            if (dx * dx + dz * dz <= 3.1 * 3.1) {
                matched = lm;
                break;
            }
        }

        const matchedId = matched ? matched.id : null;
        if (matchedId !== activeZoneIdRef.current) {
            activeZoneIdRef.current = matchedId;
            onZoneChange(matched);
        }
    });

    return (
        <group ref={groupRef} position={[0, 0, 18]}>
            <group ref={bodyRef}>
                {/* Tên người dùng trên đầu nhân vật */}
                <Html position={[0, 2.75, 0]} center distanceFactor={14}>
                    <div className="px-2.5 py-0.5 rounded-full bg-indigo-600/90 border border-white/40 text-white text-[11px] font-bold whitespace-nowrap shadow-lg pointer-events-none select-none">
                        {playerName}
                    </div>
                </Html>

                {/* Đầu */}
                <mesh position={[0, 1.85, 0]} castShadow>
                    <boxGeometry args={[0.62, 0.62, 0.62]} />
                    <meshStandardMaterial color="#fde68a" roughness={0.5} />
                </mesh>
                {/* Mũ / Tóc */}
                <mesh position={[0, 2.18, 0]} castShadow>
                    <boxGeometry args={[0.68, 0.2, 0.68]} />
                    <meshStandardMaterial color="#6366f1" roughness={0.4} />
                </mesh>
                {/* Mắt */}
                <mesh position={[-0.14, 1.88, 0.32]}>
                    <boxGeometry args={[0.09, 0.09, 0.04]} />
                    <meshStandardMaterial color="#0f172a" />
                </mesh>
                <mesh position={[0.14, 1.88, 0.32]}>
                    <boxGeometry args={[0.09, 0.09, 0.04]} />
                    <meshStandardMaterial color="#0f172a" />
                </mesh>

                {/* Thân */}
                <mesh position={[0, 1.15, 0]} castShadow>
                    <boxGeometry args={[0.68, 0.78, 0.42]} />
                    <meshStandardMaterial color="#4f46e5" roughness={0.5} />
                </mesh>

                {/* Tay trái & Tay phải */}
                <group ref={leftArmRef} position={[-0.48, 1.42, 0]}>
                    <mesh position={[0, -0.3, 0]} castShadow>
                        <boxGeometry args={[0.22, 0.66, 0.24]} />
                        <meshStandardMaterial color="#818cf8" roughness={0.5} />
                    </mesh>
                </group>
                <group ref={rightArmRef} position={[0.48, 1.42, 0]}>
                    <mesh position={[0, -0.3, 0]} castShadow>
                        <boxGeometry args={[0.22, 0.66, 0.24]} />
                        <meshStandardMaterial color="#818cf8" roughness={0.5} />
                    </mesh>
                </group>

                {/* Chân trái & Chân phải */}
                <group ref={leftLegRef} position={[-0.18, 0.72, 0]}>
                    <mesh position={[0, -0.36, 0]} castShadow>
                        <boxGeometry args={[0.25, 0.72, 0.28]} />
                        <meshStandardMaterial color="#1e293b" roughness={0.7} />
                    </mesh>
                </group>
                <group ref={rightLegRef} position={[0.18, 0.72, 0]}>
                    <mesh position={[0, -0.36, 0]} castShadow>
                        <boxGeometry args={[0.25, 0.72, 0.28]} />
                        <meshStandardMaterial color="#1e293b" roughness={0.7} />
                    </mesh>
                </group>
            </group>
        </group>
    );
}

// Dọn dẹp tài nguyên WebGL khi đóng
function WebGLCleanup() {
    const { gl, scene } = useThree();
    useEffect(() => {
        return () => {
            scene.traverse((obj) => {
                if (obj.geometry) obj.geometry.dispose();
                if (obj.material) {
                    if (Array.isArray(obj.material)) {
                        obj.material.forEach((m) => m.dispose());
                    } else {
                        obj.material.dispose();
                    }
                }
            });
            gl.dispose();
        };
    }, [gl, scene]);
    return null;
}

export default function TravelWorld3D({
    savedPlaces = [],
    transactions = [],
    playerName = 'Bạn',
    onSwitchTo2D,
    onSelectSavedPlace2D
}) {
    const navigate = useNavigate();

    const keysRef = useRef({});
    const dpadRef = useRef({ up: false, down: false, left: false, right: false });
    const sprintRef = useRef(false);
    const cameraYawRef = useRef(0);
    const cameraPitchRef = useRef(0.35);
    const dragRef = useRef({ active: false, lastX: 0, lastY: 0 });

    const [activeZone, setActiveZone] = useState(null);
    const [sprintActive, setSprintActive] = useState(false);

    // Kết hợp 5 địa điểm mặc định + các điểm đến từ SQL Server (SavedPlaces)
    const allLandmarks = useMemo(() => {
        const dynamicSaved = (savedPlaces || []).slice(0, 8).map((sp, idx) => {
            const angle = (idx / Math.max(1, Math.min(savedPlaces.length, 8))) * Math.PI * 2;
            const radius = 22;
            return {
                id: `saved-${sp.PlaceID}`,
                name: sp.PlaceName,
                category: 'Du lịch đã lưu',
                description: sp.Note || sp.Address || 'Địa điểm du lịch đã lưu của gia đình.',
                position: [Math.cos(angle) * radius, 0, Math.sin(angle) * radius],
                color: '#ec4899',
                accent: '#f9a8d4',
                type: 'saved',
                savedPlace: sp
            };
        });
        return [...BASE_LANDMARKS, ...dynamicSaved];
    }, [savedPlaces]);

    // Tính tổng chi tiêu của gia đình theo danh mục / địa điểm
    const zoneSpending = useMemo(() => {
        if (!activeZone) return { total: 0, count: 0 };
        const matchedTx = (transactions || []).filter((tx) => {
            if (activeZone.savedPlace) {
                return (
                    (tx.LocationName || '').toLowerCase().includes(activeZone.name.toLowerCase()) ||
                    (tx.StoreName || '').toLowerCase().includes(activeZone.name.toLowerCase())
                );
            }
            return (tx.Category || '').toLowerCase() === activeZone.category.toLowerCase();
        });
        return {
            total: matchedTx.reduce((sum, t) => sum + Number(t.TotalAmount || 0), 0),
            count: matchedTx.length
        };
    }, [activeZone, transactions]);

    // Lắng nghe phím W/A/S/D, mũi tên, Shift
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
                e.preventDefault();
            }
            keysRef.current[e.code] = true;
            if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
                setSprintActive(true);
            }
        };
        const handleKeyUp = (e) => {
            keysRef.current[e.code] = false;
            if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
                setSprintActive(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
        };
    }, []);

    // Kéo chuột xoay góc nhìn xung quanh nhân vật
    const handlePointerDown = (e) => {
        dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    };
    const handlePointerMove = (e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.lastX;
        const dy = e.clientY - dragRef.current.lastY;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        cameraYawRef.current -= dx * 0.006;
        cameraPitchRef.current = THREE.MathUtils.clamp(cameraPitchRef.current + dy * 0.004, 0.12, 0.95);
    };
    const handlePointerUp = () => {
        dragRef.current.active = false;
    };

    const setDpad = (dir, pressed) => {
        dpadRef.current[dir] = pressed;
    };

    return (
        <div
            className="relative w-full h-full min-h-[520px] bg-[#050816] overflow-hidden select-none"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
        >
            <Canvas shadows camera={{ fov: 52, near: 0.1, far: 140, position: [0, 6, 28] }}>
                <color attach="background" args={['#050816']} />
                <fog attach="fog" args={['#050816', 38, 90]} />

                <Stars radius={60} depth={40} count={2400} factor={3.2} saturation={0.35} fade speed={0.8} />

                <ambientLight intensity={0.48} color="#a5b4fc" />
                <directionalLight
                    position={[18, 28, 16]}
                    intensity={1.35}
                    castShadow
                    shadow-mapSize={[1024, 1024]}
                    color="#e0e7ff"
                />
                <pointLight position={[0, 12, 0]} intensity={0.7} color="#818cf8" />

                {/* Environment nội bộ không phụ thuộc CDN */}
                <Environment resolution={64}>
                    <Lightformer form="ring" intensity={1.5} color="#818cf8" position={[0, 12, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[20, 20, 1]} />
                    <Lightformer form="rect" intensity={1.2} color="#38bdf8" position={[15, 6, -15]} scale={[12, 6, 1]} />
                </Environment>

                {/* Mặt đất & lưới neon */}
                <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
                    <planeGeometry args={[64, 64]} />
                    <meshStandardMaterial color="#0b1120" roughness={0.92} />
                </mesh>
                <gridHelper args={[60, 30, '#312e81', '#1e293b']} position={[0, 0.015, 0]} />

                {/* Trục đường chữ thập */}
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
                    <planeGeometry args={[6, 56]} />
                    <meshStandardMaterial color="#172033" roughness={0.85} />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.022, 0]} receiveShadow>
                    <planeGeometry args={[56, 6]} />
                    <meshStandardMaterial color="#172033" roughness={0.85} />
                </mesh>

                {/* Hồ nước trang trí */}
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-6, 0.03, 18]}>
                    <circleGeometry args={[4.2, 24]} />
                    <meshStandardMaterial color="#0284c7" emissive="#0369a1" emissiveIntensity={0.4} roughness={0.15} metalness={0.6} />
                </mesh>

                {/* Cây xanh & Đèn đường */}
                <LowPolyTree position={[-5.5, 0, 5]} scale={1.1} />
                <LowPolyTree position={[5.5, 0, 5]} scale={0.95} />
                <LowPolyTree position={[-5.5, 0, -14]} scale={1.2} />
                <LowPolyTree position={[5.5, 0, -14]} scale={1.0} />
                <StreetLamp position={[-3.4, 0, 6]} />
                <StreetLamp position={[3.4, 0, 6]} />
                <StreetLamp position={[-3.4, 0, -6]} />
                <StreetLamp position={[3.4, 0, -6]} />

                {/* Các công trình Landmark & SavedPlaces */}
                {allLandmarks.map((lm) => (
                    <LandmarkBuilding
                        key={lm.id}
                        landmark={lm}
                        isActive={activeZone?.id === lm.id}
                    />
                ))}

                {/* Nhân vật nhập vai */}
                <PlayerCharacter
                    playerName={playerName}
                    keysRef={keysRef}
                    dpadRef={dpadRef}
                    sprintRef={sprintRef}
                    cameraYawRef={cameraYawRef}
                    cameraPitchRef={cameraPitchRef}
                    landmarks={allLandmarks}
                    onZoneChange={setActiveZone}
                />

                <WebGLCleanup />
            </Canvas>

            {/* HUD GÓC TRÊN TRÁI: Hướng dẫn điều khiển */}
            <div className="absolute top-3 left-3 z-20 max-w-xs bg-slate-950/85 backdrop-blur-md border border-white/15 rounded-2xl px-3.5 py-2.5 text-xs text-slate-200 space-y-1 pointer-events-none">
                <p className="font-bold text-indigo-300 flex items-center gap-1.5">
                    <Compass size={14} /> Điều khiển 3D Travel World
                </p>
                <p className="text-[11px] text-slate-300">
                    • <strong>W A S D</strong> hoặc <strong>Mũi tên</strong> để di chuyển
                </p>
                <p className="text-[11px] text-slate-300">
                    • Giữ <strong>Shift</strong> để chạy nhanh • Kéo chuột để xoay góc nhìn
                </p>
            </div>

            {/* HUD TƯƠNG TÁC KHI ĐẾN CHECKPOINT */}
            {activeZone && (
                <div className="absolute top-3 right-3 z-20 w-80 max-w-[calc(100%-24px)] bg-slate-950/90 backdrop-blur-xl border border-indigo-400/50 rounded-2xl p-4 shadow-2xl space-y-3">
                    <div className="flex items-start justify-between gap-2">
                        <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                                {activeZone.category}
                            </span>
                            <h3 className="text-base font-extrabold text-white flex items-center gap-1.5">
                                <MapPin size={16} className="text-indigo-400 shrink-0" />
                                {activeZone.name}
                            </h3>
                        </div>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">{activeZone.description}</p>

                    <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 flex items-center justify-between text-xs">
                        <span className="text-slate-400 flex items-center gap-1.5">
                            <Receipt size={14} className="text-emerald-400" />
                            Chi tiêu gia đình:
                        </span>
                        <strong className="text-emerald-300">
                            {formatVND(zoneSpending.total)} ({zoneSpending.count} GD)
                        </strong>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                        <button
                            type="button"
                            onClick={() => navigate('/scanner')}
                            className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                            <ScanLine size={14} />
                            Ghi nhận chi tiêu tại đây
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                if (activeZone.savedPlace && onSelectSavedPlace2D) {
                                    onSelectSavedPlace2D(activeZone.savedPlace);
                                } else if (onSwitchTo2D) {
                                    onSwitchTo2D();
                                }
                            }}
                            className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                            <MapIcon size={14} />
                            Bản đồ 2D
                        </button>
                    </div>
                </div>
            )}

            {/* CỤM PHÍM D-PAD ẢO TRÊN MÀN HÌNH (Chuột & Điện thoại) */}
            <div className="absolute bottom-4 left-4 z-20 flex items-end gap-3">
                <div className="grid grid-cols-3 gap-1.5 bg-slate-950/75 backdrop-blur-md p-2 rounded-2xl border border-white/15">
                    <div />
                    <button
                        type="button"
                        onPointerDown={(e) => { e.stopPropagation(); setDpad('up', true); }}
                        onPointerUp={() => setDpad('up', false)}
                        onPointerLeave={() => setDpad('up', false)}
                        className="w-10 h-10 rounded-xl bg-white/10 hover:bg-indigo-600 active:bg-indigo-500 text-white flex items-center justify-center cursor-pointer"
                        aria-label="Đi lên"
                    >
                        <ArrowUp size={18} />
                    </button>
                    <div />
                    <button
                        type="button"
                        onPointerDown={(e) => { e.stopPropagation(); setDpad('left', true); }}
                        onPointerUp={() => setDpad('left', false)}
                        onPointerLeave={() => setDpad('left', false)}
                        className="w-10 h-10 rounded-xl bg-white/10 hover:bg-indigo-600 active:bg-indigo-500 text-white flex items-center justify-center cursor-pointer"
                        aria-label="Sang trái"
                    >
                        <ArrowLeft size={18} />
                    </button>
                    <button
                        type="button"
                        onPointerDown={(e) => { e.stopPropagation(); setDpad('down', true); }}
                        onPointerUp={() => setDpad('down', false)}
                        onPointerLeave={() => setDpad('down', false)}
                        className="w-10 h-10 rounded-xl bg-white/10 hover:bg-indigo-600 active:bg-indigo-500 text-white flex items-center justify-center cursor-pointer"
                        aria-label="Đi xuống"
                    >
                        <ArrowDown size={18} />
                    </button>
                    <button
                        type="button"
                        onPointerDown={(e) => { e.stopPropagation(); setDpad('right', true); }}
                        onPointerUp={() => setDpad('right', false)}
                        onPointerLeave={() => setDpad('right', false)}
                        className="w-10 h-10 rounded-xl bg-white/10 hover:bg-indigo-600 active:bg-indigo-500 text-white flex items-center justify-center cursor-pointer"
                        aria-label="Sang phải"
                    >
                        <ArrowRight size={18} />
                    </button>
                </div>

                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        const next = !sprintActive;
                        sprintRef.current = next;
                        setSprintActive(next);
                    }}
                    className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                        sprintActive
                            ? 'bg-amber-500 text-slate-950 border-amber-300 shadow-lg shadow-amber-500/30'
                            : 'bg-slate-950/80 text-slate-200 border-white/15 hover:bg-white/10'
                    }`}
                >
                    <Zap size={14} />
                    Chạy nhanh
                </button>
            </div>
        </div>
    );
}
