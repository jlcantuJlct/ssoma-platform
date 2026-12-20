"use client";

import { useState, useRef, useEffect } from "react";
import { Camera, Upload, RotateCcw, CheckCircle, X, User, RefreshCw } from "lucide-react";

interface ParticipantPhotoCaptureProps {
    value: string;
    onChange: (dataUrl: string) => void;
    required?: boolean;
    compact?: boolean;
}

const VIRTUAL_CAMERA_REGEX = /phone\s*link|vínculo\s*móvil|vinculo\s*movil|virtual|obs|droidcam|iriun|epoccam|ivcam|snap\s*camera/i;

function compressImageToDataUrl(img: HTMLImageElement | HTMLVideoElement, maxSize = 400): string {
    const srcW = img instanceof HTMLVideoElement ? img.videoWidth : img.naturalWidth;
    const srcH = img instanceof HTMLVideoElement ? img.videoHeight : img.naturalHeight;
    if (!srcW || !srcH) return "";

    // Crop to centered square for a clean profile avatar
    const side = Math.min(srcW, srcH);
    const sx = (srcW - side) / 2;
    const sy = (srcH - side) / 2;
    const outSize = Math.min(side, maxSize);

    const canvas = document.createElement("canvas");
    canvas.width = outSize;
    canvas.height = outSize;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";

    ctx.drawImage(img, sx, sy, side, side, 0, 0, outSize, outSize);
    return canvas.toDataURL("image/jpeg", 0.82);
}

export default function ParticipantPhotoCapture({
    value,
    onChange,
    required = true,
    compact = false,
}: ParticipantPhotoCaptureProps) {
    const [cameraOpen, setCameraOpen] = useState(false);
    const [cameraError, setCameraError] = useState("");
    const [cameraReady, setCameraReady] = useState(false);
    const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
    const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
    const [activeStream, setActiveStream] = useState<MediaStream | null>(null);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const stopCurrentStream = () => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((track) => track.stop());
            streamRef.current = null;
        }
        setActiveStream(null);
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
    };

    const stopCamera = () => {
        stopCurrentStream();
        setCameraOpen(false);
        setCameraReady(false);
    };

    useEffect(() => {
        return () => {
            if (streamRef.current) {
                streamRef.current.getTracks().forEach((track) => track.stop());
            }
        };
    }, []);

    // Attach active stream reliably once <video> is mounted
    useEffect(() => {
        if (!cameraOpen || !activeStream || !videoRef.current) return;
        const videoEl = videoRef.current;
        videoEl.srcObject = activeStream;
        const handleLoaded = () => {
            videoEl.play().catch(() => {});
            setCameraReady(true);
        };
        if (videoEl.readyState >= 1) {
            handleLoaded();
        } else {
            videoEl.addEventListener("loadedmetadata", handleLoaded, { once: true });
        }
        return () => {
            videoEl.removeEventListener("loadedmetadata", handleLoaded);
        };
    }, [cameraOpen, activeStream]);

    const openStreamForDevice = async (deviceId?: string) => {
        stopCurrentStream();
        setCameraReady(false);
        const videoConstraints: MediaTrackConstraints = deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 640 }, height: { ideal: 640 } }
            : { facingMode: "user", width: { ideal: 640 }, height: { ideal: 640 } };

        const stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: false,
        });
        streamRef.current = stream;
        setActiveStream(stream);
        setCameraOpen(true);

        const activeTrack = stream.getVideoTracks()[0];
        const actualDeviceId = activeTrack?.getSettings?.().deviceId || deviceId || "";
        if (actualDeviceId) {
            setSelectedDeviceId(actualDeviceId);
        }
        return { stream, actualDeviceId };
    };

    const startCamera = async () => {
        setCameraError("");
        if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
            setCameraError(
                "Su navegador no permite abrir la cámara directamente. Use la opción 'Subir Foto'."
            );
            return;
        }
        try {
            // 1. Abrir cámara (esto solicita permiso y habilita labels en enumerateDevices)
            const { actualDeviceId } = await openStreamForDevice(selectedDeviceId || undefined);

            // 2. Listar todas las cámaras disponibles
            if (navigator.mediaDevices.enumerateDevices) {
                const devices = await navigator.mediaDevices.enumerateDevices();
                const cameras = devices.filter((d) => d.kind === "videoinput");
                setVideoDevices(cameras);

                // 3. Si el navegador eligió una cámara virtual (ej. Phone Link / Enlace Móvil desconectado)
                //    y existe una cámara física real, cambiar automáticamente a la cámara física.
                if (!selectedDeviceId && cameras.length > 1) {
                    const currentCam = cameras.find((c) => c.deviceId === actualDeviceId);
                    if (currentCam && VIRTUAL_CAMERA_REGEX.test(currentCam.label || "")) {
                        const physicalCam = cameras.find(
                            (c) => !VIRTUAL_CAMERA_REGEX.test(c.label || "")
                        );
                        if (physicalCam) {
                            await openStreamForDevice(physicalCam.deviceId);
                        }
                    }
                }
            }
        } catch (err: any) {
            console.error("Error accediendo a la cámara:", err);
            stopCamera();
            setCameraError(
                "No se pudo acceder a la cámara. Verifique los permisos o utilice el botón 'Subir Foto'."
            );
        }
    };

    const handleSwitchDevice = async (newDeviceId: string) => {
        setCameraError("");
        setSelectedDeviceId(newDeviceId);
        try {
            await openStreamForDevice(newDeviceId);
        } catch (err) {
            console.error("Error cambiando de cámara:", err);
            setCameraError("No se pudo abrir la cámara seleccionada. Pruebe otra cámara o use 'Subir Foto'.");
        }
    };

    const handleCycleCamera = () => {
        if (videoDevices.length < 2) return;
        const idx = videoDevices.findIndex((d) => d.deviceId === selectedDeviceId);
        const nextCam = videoDevices[(idx + 1) % videoDevices.length];
        if (nextCam) {
            handleSwitchDevice(nextCam.deviceId);
        }
    };

    const capturePhoto = () => {
        if (!videoRef.current) return;
        const dataUrl = compressImageToDataUrl(videoRef.current, 400);
        if (dataUrl) {
            onChange(dataUrl);
            stopCamera();
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setCameraError("");
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) {
            setCameraError("Seleccione un archivo de imagen válido (JPG, PNG, etc.).");
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            const img = new Image();
            img.onload = () => {
                const compressed = compressImageToDataUrl(img, 400);
                if (compressed) {
                    onChange(compressed);
                    if (cameraOpen) stopCamera();
                }
            };
            img.src = String(reader.result || "");
        };
        reader.readAsDataURL(file);
        e.target.value = "";
    };

    return (
        <div className="w-full">
            <div className="flex items-center justify-between mb-1.5">
                <label className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
                    <Camera className="w-4 h-4 text-indigo-600" />
                    Foto del Participante {required && <span className="text-rose-500">*</span>}
                </label>
                {value && !cameraOpen && (
                    <button
                        type="button"
                        onClick={() => onChange("")}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2 py-1 rounded-lg transition-colors cursor-pointer"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Cambiar
                    </button>
                )}
            </div>

            {!compact && (
                <p className="text-xs text-slate-500 mb-2.5">
                    Tómese una foto con la cámara de su celular o PC, o suba una foto desde su dispositivo. Esta foto aparecerá en su perfil de capacitación.
                </p>
            )}

            {cameraOpen ? (
                <div className="rounded-2xl border-2 border-indigo-300 bg-slate-900 overflow-hidden p-3 space-y-3">
                    {videoDevices.length > 1 && (
                        <div className="flex items-center gap-2">
                            <select
                                value={selectedDeviceId}
                                onChange={(e) => handleSwitchDevice(e.target.value)}
                                className="flex-1 bg-slate-800 text-white text-xs font-semibold px-3 py-2 rounded-xl border border-slate-700 outline-none focus:border-indigo-400"
                            >
                                {videoDevices.map((dev, idx) => (
                                    <option key={dev.deviceId || idx} value={dev.deviceId}>
                                        {dev.label || `Cámara ${idx + 1}`}
                                    </option>
                                ))}
                            </select>
                            <button
                                type="button"
                                onClick={handleCycleCamera}
                                title="Cambiar de cámara"
                                className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 px-2.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0"
                            >
                                <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    )}

                    <div className="relative aspect-square max-w-[260px] mx-auto rounded-xl overflow-hidden bg-black">
                        <video
                            ref={videoRef}
                            autoPlay
                            playsInline
                            muted
                            className="w-full h-full object-cover scale-x-[-1]"
                        />
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                            type="button"
                            onClick={capturePhoto}
                            disabled={!cameraReady}
                            className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                        >
                            <Camera className="w-4 h-4" />
                            Capturar Foto
                        </button>
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs sm:text-sm px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer"
                        >
                            <Upload className="w-4 h-4" />
                            Subir Foto
                        </button>
                        <button
                            type="button"
                            onClick={stopCamera}
                            className="inline-flex items-center gap-1.5 bg-slate-700 hover:bg-slate-600 text-white font-semibold text-xs sm:text-sm px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer"
                        >
                            <X className="w-4 h-4" />
                            Cancelar
                        </button>
                    </div>
                </div>
            ) : value ? (
                <div className="flex items-center gap-4 p-3.5 rounded-2xl border-2 border-emerald-200 bg-emerald-50/50">
                    <img
                        src={value}
                        alt="Foto del participante"
                        className="w-20 h-20 rounded-2xl object-cover border-2 border-emerald-400 shadow-sm shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 mb-1">
                            <CheckCircle className="w-4 h-4 shrink-0" />
                            Foto lista
                        </div>
                        <p className="text-xs text-slate-600">
                            Se guardará en su perfil para sus próximos ingresos.
                        </p>
                        <div className="flex flex-wrap gap-2 mt-2">
                            <button
                                type="button"
                                onClick={startCamera}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-white border border-indigo-200 hover:bg-indigo-50 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                            >
                                <Camera className="w-3.5 h-3.5" />
                                Tomar otra
                            </button>
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                            >
                                <Upload className="w-3.5 h-3.5" />
                                Subir otra
                            </button>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/80 p-4 flex flex-col items-center text-center gap-3">
                    <div className="w-16 h-16 rounded-full bg-indigo-100 text-indigo-500 flex items-center justify-center">
                        <User className="w-8 h-8" />
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
                        <button
                            type="button"
                            onClick={startCamera}
                            className="inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow-sm transition-colors cursor-pointer"
                        >
                            <Camera className="w-4 h-4" />
                            Tomar Foto (Cámara)
                        </button>
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors cursor-pointer"
                        >
                            <Upload className="w-4 h-4" />
                            Subir Foto
                        </button>
                    </div>
                </div>
            )}

            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
            />

            {cameraError && (
                <p className="mt-2 text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {cameraError}
                </p>
            )}
        </div>
    );
}
