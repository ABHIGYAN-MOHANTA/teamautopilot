"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, Battery, Gauge, Radio } from "lucide-react";
import * as THREE from "three";

type Telemetry = {
  acc: { x: number; y: number; z: number };
  gyro: { x: number; y: number; z: number };
  stabilizer: { roll: number; pitch: number; yaw: number };
  range: { zrange: number };
  stateEstimate: { z: number; vz: number };
  pm: { vbat: number };
};

type AccPoint = { time: number; x: number; y: number; z: number };
type GyroPoint = { time: number; x: number; y: number; z: number };
type AltitudePoint = { time: number; z: number; vz: number };

const toNumber = (value: unknown): number => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

const asRecord = (value: unknown): Record<string, unknown> => {
  if (value != null && typeof value === "object") return value as Record<string, unknown>;
  return {};
};

const getProp = (value: unknown, key: string): unknown => {
  const obj = asRecord(value);
  return obj[key];
};

const sanitizeTelemetry = (raw: unknown): Telemetry => {
  const acc = asRecord(getProp(raw, "acc"));
  const gyro = asRecord(getProp(raw, "gyro"));
  const stabilizer = asRecord(getProp(raw, "stabilizer"));
  const range = asRecord(getProp(raw, "range"));
  const stateEstimate = asRecord(getProp(raw, "stateEstimate"));
  const pm = asRecord(getProp(raw, "pm"));

  return {
    acc: {
      x: toNumber(acc["x"]),
      y: toNumber(acc["y"]),
      z: toNumber(acc["z"]),
    },
    gyro: {
      x: toNumber(gyro["x"]),
      y: toNumber(gyro["y"]),
      z: toNumber(gyro["z"]),
    },
    stabilizer: {
      roll: toNumber(stabilizer["roll"]),
      pitch: toNumber(stabilizer["pitch"]),
      yaw: toNumber(stabilizer["yaw"]),
    },
    range: {
      zrange: toNumber(range["zrange"]),
    },
    stateEstimate: {
      z: toNumber(stateEstimate["z"]),
      vz: toNumber(stateEstimate["vz"]),
    },
    pm: {
      vbat: toNumber(pm["vbat"]),
    },
  };
};

const DroneTelemetryDashboard = () => {
  const [telemetry, setTelemetry] = useState<Telemetry>({
    acc: { x: 0, y: 0, z: 0 },
    gyro: { x: 0, y: 0, z: 0 },
    stabilizer: { roll: 0, pitch: 0, yaw: 0 },
    range: { zrange: 0 },
    stateEstimate: { z: 0, vz: 0 },
    pm: { vbat: 0 },
  });

  const [isConnected, setIsConnected] = useState(false);

  const [accHistory, setAccHistory] = useState<AccPoint[]>([]);
  const [gyroHistory, setGyroHistory] = useState<GyroPoint[]>([]);
  const [altitudeHistory, setAltitudeHistory] = useState<AltitudePoint[]>([]);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const droneRef = useRef<THREE.Group | null>(null);
  const animationRef = useRef<number | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const isDragging = useRef(false);
  const previousMousePosition = useRef({ x: 0, y: 0 });
  const cameraAngle = useRef({ theta: Math.PI / 4, phi: Math.PI / 6 });
  const cameraDistance = useRef(5);

  // Initialize Three.js scene
  useEffect(() => {
    if (!mountRef.current) return;

    const mountEl = mountRef.current;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0a0f);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      75,
      mountEl.clientWidth / mountEl.clientHeight,
      0.1,
      1000,
    );
    camera.position.set(3, 2, 3);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(mountEl.clientWidth, mountEl.clientHeight);
    mountEl.appendChild(renderer.domElement);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(5, 10, 5);
    scene.add(directionalLight);

    // Create drone model
    const droneGroup = new THREE.Group();

    // Body
    const bodyGeometry = new THREE.BoxGeometry(0.3, 0.1, 0.3);
    const bodyMaterial = new THREE.MeshPhongMaterial({ color: 0x2196f3 });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    droneGroup.add(body);

    // Arms and propellers
    const armPositions: Array<[number, number, number]> = [
      [0.4, 0, 0.4],
      [-0.4, 0, 0.4],
      [0.4, 0, -0.4],
      [-0.4, 0, -0.4],
    ];

    armPositions.forEach((pos) => {
      const armGeometry = new THREE.CylinderGeometry(0.02, 0.02, 0.5);
      const armMaterial = new THREE.MeshPhongMaterial({ color: 0x424242 });
      const arm = new THREE.Mesh(armGeometry, armMaterial);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(pos[0] / 2, pos[1], pos[2] / 2);
      droneGroup.add(arm);

      const propGeometry = new THREE.CylinderGeometry(0.15, 0.15, 0.02);
      const propMaterial = new THREE.MeshPhongMaterial({
        color: 0xff5722,
        transparent: true,
        opacity: 0.7,
      });
      const propeller = new THREE.Mesh(propGeometry, propMaterial);
      propeller.position.set(pos[0], 0.1, pos[2]);
      droneGroup.add(propeller);
    });

    droneRef.current = droneGroup;
    scene.add(droneGroup);

    // Grid
    const gridHelper = new THREE.GridHelper(10, 10, 0x444444, 0x222222);
    scene.add(gridHelper);

    // Mouse controls for camera rotation
    const handleMouseDown = (e: MouseEvent) => {
      isDragging.current = true;
      previousMousePosition.current = { x: e.clientX, y: e.clientY };
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging.current) return;

      const deltaX = e.clientX - previousMousePosition.current.x;
      const deltaY = e.clientY - previousMousePosition.current.y;

      cameraAngle.current.theta -= deltaX * 0.01;
      cameraAngle.current.phi -= deltaY * 0.01;

      // Limit vertical rotation
      cameraAngle.current.phi = Math.max(
        0.1,
        Math.min(Math.PI - 0.1, cameraAngle.current.phi),
      );

      previousMousePosition.current = { x: e.clientX, y: e.clientY };
    };

    const handleMouseUp = () => {
      isDragging.current = false;
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      cameraDistance.current += e.deltaY * 0.01;
      cameraDistance.current = Math.max(2, Math.min(15, cameraDistance.current));
    };

    const canvas = renderer.domElement;
    canvas.addEventListener("mousedown", handleMouseDown);
    canvas.addEventListener("mousemove", handleMouseMove);
    canvas.addEventListener("mouseup", handleMouseUp);
    canvas.addEventListener("mouseleave", handleMouseUp);
    canvas.addEventListener("wheel", handleWheel, { passive: false });

    // Animation loop
    const animate = () => {
      animationRef.current = requestAnimationFrame(animate);

      // Update camera position based on spherical coordinates
      const x =
        cameraDistance.current *
        Math.sin(cameraAngle.current.phi) *
        Math.cos(cameraAngle.current.theta);
      const y = cameraDistance.current * Math.cos(cameraAngle.current.phi);
      const z =
        cameraDistance.current *
        Math.sin(cameraAngle.current.phi) *
        Math.sin(cameraAngle.current.theta);

      camera.position.set(x, y, z);
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
    };
    animate();

    // Handle resize
    const handleResize = () => {
      if (!mountEl.isConnected) return;
      camera.aspect = mountEl.clientWidth / mountEl.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mountEl.clientWidth, mountEl.clientHeight);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      if (animationRef.current != null) cancelAnimationFrame(animationRef.current);
      if (canvas) {
        canvas.removeEventListener("mousedown", handleMouseDown);
        canvas.removeEventListener("mousemove", handleMouseMove);
        canvas.removeEventListener("mouseup", handleMouseUp);
        canvas.removeEventListener("mouseleave", handleMouseUp);
        canvas.removeEventListener("wheel", handleWheel);
      }
      if (renderer.domElement && mountEl.contains(renderer.domElement)) {
        mountEl.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, []);

  // Update drone position and rotation
  useEffect(() => {
    if (droneRef.current) {
      const { stabilizer, acc, stateEstimate } = telemetry;

      droneRef.current.rotation.x = (stabilizer.pitch * Math.PI) / 180;
      droneRef.current.rotation.y = (stabilizer.yaw * Math.PI) / 180;
      droneRef.current.rotation.z = (stabilizer.roll * Math.PI) / 180;

      droneRef.current.position.y = stateEstimate.z * 5;
      droneRef.current.position.x += acc.x * 0.0001;
      droneRef.current.position.z += acc.y * 0.0001;
    }
  }, [telemetry]);

  // Mock WebSocket connection
  useEffect(() => {
    const url = "http://172.30.32.236:8000/telemetry";

    let inFlight = false;
    const controller = new AbortController();

    const pollOnce = async () => {
      if (inFlight) return;
      inFlight = true;

      try {
        const res = await fetch(url, {
          method: "GET",
          signal: controller.signal,
          cache: "no-store",
        });

        if (!res.ok) {
          setIsConnected(false);
          return;
        }

        const parsed = await res.json();
        const raw = parsed?.telemetry ?? parsed?.data ?? parsed;
        if (!raw || typeof raw !== "object") {
          setIsConnected(false);
          return;
        }

        const data = sanitizeTelemetry(raw);

        const now = Date.now();
        setIsConnected(true);
        setTelemetry(data);

        setAccHistory((prev) => [...prev, { time: now, ...data.acc }].slice(-50));
        setGyroHistory((prev) => [...prev, { time: now, ...data.gyro }].slice(-50));
        setAltitudeHistory((prev) => [...prev, { time: now, z: data.stateEstimate.z, vz: data.stateEstimate.vz }].slice(-50));
      } catch {
        setIsConnected(false);
      } finally {
        inFlight = false;
      }
    };

    void pollOnce();
    const interval = window.setInterval(pollOnce, 200);

    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, []);

  const getBatteryColor = (voltage: number) => {
    if (voltage > 3.7) return "text-green-500";
    if (voltage > 3.5) return "text-yellow-500";
    return "text-red-500";
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
            Team 1 - Autopilot Dashboard [Section 29]
          </h1>
          <div
            className={`flex items-center gap-2 px-4 py-2 rounded-lg border ${
              isConnected
                ? "bg-green-500/20 border-green-500/50"
                : "bg-red-500/20 border-red-500/50"
            }`}
          >
            <Radio
              className={`w-5 h-5 ${isConnected ? "text-green-500 animate-pulse" : "text-red-500"}`}
            />
            <span className={`${isConnected ? "text-green-500" : "text-red-500"} font-semibold`}>
              {isConnected ? "Connected" : "Disconnected"}
            </span>
          </div>
        </div>

        {/* Status Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-slate-800/50 backdrop-blur border border-slate-700 rounded-xl p-4">
            <div className="flex items-center gap-3 mb-2">
              <Battery className={`w-6 h-6 ${getBatteryColor(telemetry.pm.vbat)}`} />
              <span className="text-slate-400">Battery</span>
            </div>
            <div className={`text-3xl font-bold ${getBatteryColor(telemetry.pm.vbat)}`}>
              {telemetry.pm.vbat.toFixed(2)}V
            </div>
          </div>

          <div className="bg-slate-800/50 backdrop-blur border border-slate-700 rounded-xl p-4">
            <div className="flex items-center gap-3 mb-2">
              <Gauge className="w-6 h-6 text-blue-400" />
              <span className="text-slate-400">Altitude</span>
            </div>
            <div className="text-3xl font-bold text-blue-400">
              {telemetry.stateEstimate.z.toFixed(2)}m
            </div>
          </div>

          <div className="bg-slate-800/50 backdrop-blur border border-slate-700 rounded-xl p-4">
            <div className="flex items-center gap-3 mb-2">
              <Activity className="w-6 h-6 text-purple-400" />
              <span className="text-slate-400">Vertical Speed</span>
            </div>
            <div className="text-3xl font-bold text-purple-400">
              {telemetry.stateEstimate.vz.toFixed(3)}m/s
            </div>
          </div>

          <div className="bg-slate-800/50 backdrop-blur border border-slate-700 rounded-xl p-4">
            <div className="flex items-center gap-3 mb-2">
              <Activity className="w-6 h-6 text-orange-400" />
              <span className="text-slate-400">Range</span>
            </div>
            <div className="text-3xl font-bold text-orange-400">
              {(telemetry.range.zrange / 10.0).toFixed(1)}cm
            </div>
          </div>
        </div>

        {/* 3D Visualization */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          <div className="bg-slate-800/50 backdrop-blur border border-slate-700 rounded-xl p-6">
            <h2 className="text-xl font-semibold mb-4">3D Drone Visualization</h2>
            <div
              ref={mountRef}
              className="w-full h-80 rounded-lg overflow-hidden cursor-grab active:cursor-grabbing"
            />
            <div className="text-center text-slate-400 text-sm mt-2">Drag to rotate • Scroll to zoom</div>
            <div className="grid grid-cols-3 gap-4 mt-4">
              <div className="text-center">
                <div className="text-slate-400 text-sm">Roll</div>
                <div className="text-xl font-bold text-cyan-400">{telemetry.stabilizer.roll.toFixed(1)}°</div>
              </div>
              <div className="text-center">
                <div className="text-slate-400 text-sm">Pitch</div>
                <div className="text-xl font-bold text-cyan-400">{telemetry.stabilizer.pitch.toFixed(1)}°</div>
              </div>
              <div className="text-center">
                <div className="text-slate-400 text-sm">Yaw</div>
                <div className="text-xl font-bold text-cyan-400">{telemetry.stabilizer.yaw.toFixed(1)}°</div>
              </div>
            </div>
          </div>

          <div className="bg-slate-800/50 backdrop-blur border border-slate-700 rounded-xl p-6">
            <h2 className="text-xl font-semibold mb-4">Altitude & Velocity</h2>
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={altitudeHistory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                <XAxis dataKey="time" hide />
                <YAxis stroke="#9CA3AF" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#1e293b",
                    border: "1px solid #475569",
                    borderRadius: "8px",
                  }}
                  labelStyle={{ color: "#e2e8f0" }}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="z"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  name="Altitude (m)"
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="vz"
                  stroke="#a855f7"
                  strokeWidth={2}
                  name="Velocity (m/s)"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-slate-800/50 backdrop-blur border border-slate-700 rounded-xl p-6">
            <h2 className="text-xl font-semibold mb-4">Accelerometer Data</h2>
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={accHistory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                <XAxis dataKey="time" hide />
                <YAxis stroke="#9ca3af" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#1e293b",
                    border: "1px solid #475569",
                    borderRadius: "8px",
                  }}
                  labelStyle={{ color: "#e2e8f0" }}
                />
                <Legend />
                <Line type="monotone" dataKey="x" stroke="#ef4444" strokeWidth={2} name="X-axis" dot={false} />
                <Line type="monotone" dataKey="y" stroke="#10b981" strokeWidth={2} name="Y-axis" dot={false} />
                <Line type="monotone" dataKey="z" stroke="#3b82f6" strokeWidth={2} name="Z-axis" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-slate-800/50 backdrop-blur border border-slate-700 rounded-xl p-6">
            <h2 className="text-xl font-semibold mb-4">Gyroscope Data</h2>
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={gyroHistory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                <XAxis dataKey="time" hide />
                <YAxis stroke="#9ca3af" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#1e293b",
                    border: "1px solid #475569",
                    borderRadius: "8px",
                  }}
                  labelStyle={{ color: "#e2e8f0" }}
                />
                <Legend />
                <Line type="monotone" dataKey="x" stroke="#f59e0b" strokeWidth={2} name="X-axis" dot={false} />
                <Line type="monotone" dataKey="y" stroke="#8b5cf6" strokeWidth={2} name="Y-axis" dot={false} />
                <Line type="monotone" dataKey="z" stroke="#ec4899" strokeWidth={2} name="Z-axis" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

export default function Home() {
  return <DroneTelemetryDashboard />;
}
