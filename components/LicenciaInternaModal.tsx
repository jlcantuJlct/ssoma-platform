"use client";

import { useState, useEffect, useRef } from "react";
import { X, Save, Loader2, ShieldCheck, CheckCircle, Camera, Upload, Trash2, QrCode, Download } from "lucide-react";

export const CONDUCTOR_EQUIPOS = [
    "Volquete",
    "Cisterna de agua",
    "Cisterna de combustible",
    "Camioneta",
    "Camión",
    "Imprimador",
    "Cama baja",
];

export const OPERADOR_EQUIPOS = [
    "Motoniveladora",
    "Rodillo",
    "Excavadora",
    "Retroexcavadora",
    "Cargador frontal",
    "Tractor",
    "Esparcidor",
    "Fresadora",
    "Micro pavimentadora",
    "Recicladora",
];

export const PUBLIC_LICENSE_BASE_URL = "https://ssoma-platform.vercel.app";

export function buildLicenseQrText(info: {
    apellidos_nombres?: string;
    dni?: string;
    fecha_emision?: string;
    fecha_revalidacion?: string;
    fecha_revalidacion_mtc?: string;
    clase_categoria_mtc?: string;
    categoria_licencia?: string;
    tipo_licencia_actividad?: string;
    equipo_1?: string;
    equipo_2?: string;
    equipo_3?: string;
    estatus?: string;
}): string {
    const cleanDni = String(info.dni || "").replace(/[^0-9]/g, "").trim();
    if (cleanDni) {
        if (typeof window !== "undefined" && window.location?.origin) {
            const host = window.location.hostname || "";
            const isLocal = host === "localhost" || host === "127.0.0.1" || host.startsWith("192.168.") || host.startsWith("10.");
            const baseUrl = isLocal ? PUBLIC_LICENSE_BASE_URL : window.location.origin;
            return `${baseUrl}/licencia/${cleanDni}`;
        }
        return `${PUBLIC_LICENSE_BASE_URL}/licencia/${cleanDni}`;
    }

    const equipos = [info.equipo_1, info.equipo_2, info.equipo_3]
        .filter((e) => e && e.trim() !== "" && e.trim().toLowerCase() !== "x")
        .join(", ");

    return [
        "LICENCIA INTERNA - SCHOOL SSOMA",
        `Nombre: ${info.apellidos_nombres || "-"}`,
        `DNI: ${info.dni || "-"}`,
        `Licencia / Clase: ${info.clase_categoria_mtc || "-"}`,
        `F. Emision: ${info.fecha_emision || "Pendiente"}`,
        `F. Revalidacion: ${info.fecha_revalidacion || "Pendiente"}`,
        ...(info.fecha_revalidacion_mtc ? [`Reval. MTC: ${info.fecha_revalidacion_mtc}`] : []),
        `Tipo: ${info.categoria_licencia || "CONDUCTOR"} (${info.tipo_licencia_actividad || "OPERACIONES"})`,
        `Vehiculos/Equipos: ${equipos || "-"}`,
        `Estatus: ${info.estatus || "VIGENTE"}`,
    ].join("\n");
}

export function toDisplayImageUrl(url?: string | null): string {
    if (!url) return "";
    if (url.startsWith("data:image/") || url.startsWith("/api/drive-image")) return url;
    const m1 = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (m1) return `/api/drive-image?id=${m1[1]}`;
    const m2 = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (m2 && url.includes("drive.google.com")) return `/api/drive-image?id=${m2[1]}`;
    return url;
}

export function getLicenseQrImageUrl(qrText: string, size = 240): string {
    return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(qrText)}`;
}

export function compressPhotoFile(file: File): Promise<string> {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (ev) => {
            const img = new Image();
            img.onload = () => {
                const maxDim = 1280;
                let w = img.width;
                let h = img.height;
                if (w > h && w > maxDim) {
                    h = Math.round((h * maxDim) / w);
                    w = maxDim;
                } else if (h >= w && h > maxDim) {
                    w = Math.round((w * maxDim) / h);
                    h = maxDim;
                }
                const canvas = document.createElement("canvas");
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext("2d");
                ctx?.drawImage(img, 0, 0, w, h);
                resolve(canvas.toDataURL("image/jpeg", 0.92));
            };
            img.onerror = () => resolve(String(ev.target?.result || ""));
            img.src = String(ev.target?.result || "");
        };
        reader.onerror = () => resolve("");
        reader.readAsDataURL(file);
    });
}

interface LicenciaInternaModalProps {
    isOpen: boolean;
    onClose: () => void;
    defaultName: string;
    defaultDni: string;
    defaultRole: string;
    existingRecord?: any | null;
    onSaved?: () => void;
}

function formatDateInputToPe(isoDate: string): string {
    if (!isoDate) return "";
    const parts = isoDate.split("-");
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatPeToDateInput(peDate: string): string {
    if (!peDate) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(peDate)) return peDate;
    const parts = peDate.split("/");
    if (parts.length === 3 && parts[2].length === 4) {
        return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
    }
    return "";
}

export default function LicenciaInternaModal({
    isOpen,
    onClose,
    defaultName,
    defaultDni,
    defaultRole,
    existingRecord = null,
    onSaved,
}: LicenciaInternaModalProps) {
    const cleanDefaultName = (defaultName || "").replace(/^\d+\s*-\s*/, "").trim().toUpperCase();

    const [apellidosNombres, setApellidosNombres] = useState(cleanDefaultName);
    const [dni, setDni] = useState(defaultDni || "");
    const [cargo, setCargo] = useState(defaultRole || "");
    const [empresa, setEmpresa] = useState("CASA");
    const [area, setArea] = useState(defaultRole || "Operaciones");
    const [numeroLicencia, setNumeroLicencia] = useState("");
    const [fechaEmision, setFechaEmision] = useState("");
    const [fechaRevalidacion, setFechaRevalidacion] = useState("");
    const [tipoActividad, setTipoActividad] = useState("OPERACIONES");
    const [categoriaLicencia, setCategoriaLicencia] = useState<"CONDUCTOR" | "OPERADOR">("CONDUCTOR");
    const [equipo1, setEquipo1] = useState(CONDUCTOR_EQUIPOS[0]);
    const [equipo2, setEquipo2] = useState("x");
    const [equipo3, setEquipo3] = useState("x");
    const [tipoMarcaVehiculo, setTipoMarcaVehiculo] = useState("Vehículo liviano");
    const [recordConductor, setRecordConductor] = useState("Limpio (Sin papeletas)");
    const [claseMtc, setClaseMtc] = useState("A-IIIc");
    const [fechaRevalidacionMtc, setFechaRevalidacionMtc] = useState("");
    const [restricciones, setRestricciones] = useState("S/R (No usa lentes)");
    const [estatus, setEstatus] = useState("VIGENTE");
    const [observaciones, setObservaciones] = useState("");

    // Photo & Camera State
    const [fotoUrl, setFotoUrl] = useState("");
    const [licenciaImgUrl, setLicenciaImgUrl] = useState("");
    const [licenciaImgUrl2, setLicenciaImgUrl2] = useState("");
    const [dniImgUrl, setDniImgUrl] = useState("");
    const [dniImgUrl2, setDniImgUrl2] = useState("");
    const [formError, setFormError] = useState("");
    const [zoomedSrc, setZoomedSrc] = useState<string | null>(null);
    const [cameraActive, setCameraActive] = useState(false);
    const [cameraError, setCameraError] = useState("");
    const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
    const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);

    // QR Preview State
    const [showQrPreview, setShowQrPreview] = useState(false);
    const [savedQrText, setSavedQrText] = useState("");

    const [saving, setSaving] = useState(false);
    const [savedOk, setSavedOk] = useState(false);

    const stopCamera = () => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
        }
        setCameraActive(false);
    };

    useEffect(() => {
        if (isOpen) {
            if (existingRecord) {
                setApellidosNombres(existingRecord.apellidos_nombres || (defaultName || "").replace(/^\d+\s*-\s*/, "").trim().toUpperCase());
                setDni(existingRecord.dni || defaultDni || "");
                setCargo(existingRecord.cargo || defaultRole || "");
                setEmpresa(existingRecord.empresa || "CASA");
                setArea(existingRecord.area || defaultRole || "Operaciones");
                setFechaEmision(formatPeToDateInput(existingRecord.fecha_emision || ""));
                setFechaRevalidacion(formatPeToDateInput(existingRecord.fecha_revalidacion || ""));
                setTipoActividad(existingRecord.tipo_licencia_actividad || "OPERACIONES");
                const cat = existingRecord.categoria_licencia === "OPERADOR" ? "OPERADOR" : "CONDUCTOR";
                setCategoriaLicencia(cat);
                const list = cat === "OPERADOR" ? OPERADOR_EQUIPOS : CONDUCTOR_EQUIPOS;
                setEquipo1(existingRecord.equipo_1 || list[0]);
                setEquipo2(existingRecord.equipo_2 || "x");
                setEquipo3(existingRecord.equipo_3 || "x");
                setTipoMarcaVehiculo(existingRecord.tipo_marca_vehiculo || "");
                setRecordConductor(existingRecord.record_conductor || "Limpio (Sin papeletas)");
                const rawMtc = existingRecord.clase_categoria_mtc || "A-IIIc";
                const licMatch = rawMtc.match(/^(.*?)\s*\(N°\s*(.+?)\)$/);
                if (licMatch) {
                    setClaseMtc(licMatch[1].trim() || "A-IIIc");
                    setNumeroLicencia(existingRecord.numero_licencia_mtc || licMatch[2].trim());
                } else {
                    setClaseMtc(rawMtc);
                    setNumeroLicencia(existingRecord.numero_licencia_mtc || "");
                }
                setFechaRevalidacionMtc(existingRecord.fecha_revalidacion_mtc || "");
                setRestricciones(existingRecord.restricciones || "S/R (No usa lentes)");
                setEstatus((existingRecord.estatus || "VIGENTE").toUpperCase());
                setObservaciones(existingRecord.observaciones || "");
                setFotoUrl(toDisplayImageUrl(existingRecord.foto_url || ""));
                setLicenciaImgUrl(toDisplayImageUrl(existingRecord.licencia_img_url || ""));
                setLicenciaImgUrl2(toDisplayImageUrl(existingRecord.licencia_img_url_2 || ""));
                setDniImgUrl(toDisplayImageUrl(existingRecord.dni_img_url || ""));
                setDniImgUrl2(toDisplayImageUrl(existingRecord.dni_img_url_2 || ""));
            } else {
                setApellidosNombres((defaultName || "").replace(/^\d+\s*-\s*/, "").trim().toUpperCase());
                setDni(defaultDni || "");
                setCargo(defaultRole || "");
                setArea(defaultRole || "Operaciones");
            }
            setSavedOk(false);
            setShowQrPreview(false);
            setCameraError("");
        } else {
            stopCamera();
        }
        return () => stopCamera();
    }, [isOpen, defaultName, defaultDni, defaultRole, existingRecord]);

    const attachStreamToVideo = (stream: MediaStream) => {
        if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => {});
        }
    };

    const startCamera = async (preferredDeviceId?: string) => {
        setCameraError("");
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
        }
        try {
            const videoConstraints: MediaTrackConstraints = preferredDeviceId
                ? { deviceId: { exact: preferredDeviceId }, width: { ideal: 640 }, height: { ideal: 480 } }
                : { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } };

            let stream = await navigator.mediaDevices.getUserMedia({
                video: videoConstraints,
                audio: false,
            });

            // Enumerate available cameras so user can switch if default is a virtual/phone-link camera
            const allDevices = await navigator.mediaDevices.enumerateDevices();
            const cams = allDevices.filter((d) => d.kind === "videoinput");
            setVideoDevices(cams);

            const currentTrack = stream.getVideoTracks()[0];
            const currentSettings = currentTrack?.getSettings();
            let activeId = currentSettings?.deviceId || preferredDeviceId || "";

            // If no specific camera was requested and the active one looks like a virtual/phone camera,
            // auto-switch to an integrated/USB webcam if available
            if (!preferredDeviceId && cams.length > 1) {
                const currentLabel = (currentTrack?.label || "").toLowerCase();
                const isVirtual =
                    currentLabel.includes("virtual") ||
                    currentLabel.includes("phone") ||
                    currentLabel.includes("link") ||
                    currentLabel.includes("obs") ||
                    currentLabel.includes("iriun") ||
                    currentLabel.includes("droid");
                if (isVirtual) {
                    const realCam = cams.find((c) => {
                        const lbl = (c.label || "").toLowerCase();
                        return (
                            !lbl.includes("virtual") &&
                            !lbl.includes("phone") &&
                            !lbl.includes("link") &&
                            !lbl.includes("obs") &&
                            !lbl.includes("iriun") &&
                            !lbl.includes("droid")
                        );
                    });
                    if (realCam && realCam.deviceId !== activeId) {
                        stream.getTracks().forEach((t) => t.stop());
                        stream = await navigator.mediaDevices.getUserMedia({
                            video: { deviceId: { exact: realCam.deviceId }, width: { ideal: 640 }, height: { ideal: 480 } },
                            audio: false,
                        });
                        activeId = realCam.deviceId;
                    }
                }
            }

            setSelectedDeviceId(activeId);
            streamRef.current = stream;
            setCameraActive(true);
            requestAnimationFrame(() => attachStreamToVideo(stream));
        } catch (err) {
            setCameraError("No se pudo acceder a la cámara. Verifica permisos o usa 'Subir Foto' para elegir una imagen.");
        }
    };

    useEffect(() => {
        if (cameraActive && streamRef.current && videoRef.current) {
            attachStreamToVideo(streamRef.current);
        }
    }, [cameraActive, selectedDeviceId]);

    const capturePhoto = () => {
        const video = videoRef.current;
        if (!video) return;
        const canvas = document.createElement("canvas");
        const size = 720;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        // Center-crop square HD portrait
        const vw = video.videoWidth || size;
        const vh = video.videoHeight || size;
        const minSide = Math.min(vw, vh);
        const sx = (vw - minSide) / 2;
        const sy = (vh - minSide) / 2;
        ctx.drawImage(video, sx, sy, minSide, minSide, 0, 0, size, size);
        setFotoUrl(canvas.toDataURL("image/jpeg", 0.92));
        stopCamera();
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const dataUrl = await compressPhotoFile(file);
        if (dataUrl) {
            setFotoUrl(dataUrl);
            stopCamera();
        }
    };

    const equipmentOptions = categoriaLicencia === "OPERADOR" ? OPERADOR_EQUIPOS : CONDUCTOR_EQUIPOS;

    const handleCategoryChange = (newCat: "CONDUCTOR" | "OPERADOR") => {
        setCategoriaLicencia(newCat);
        const list = newCat === "OPERADOR" ? OPERADOR_EQUIPOS : CONDUCTOR_EQUIPOS;
        setEquipo1(list[0]);
        setEquipo2("x");
        setEquipo3("x");
    };

    const currentMtcCombined = numeroLicencia.trim()
        ? `${claseMtc} (N° ${numeroLicencia.trim()})`
        : claseMtc;

    const currentQrText = buildLicenseQrText({
        apellidos_nombres: apellidosNombres.trim(),
        dni: dni.trim(),
        fecha_emision: fechaEmision ? formatDateInputToPe(fechaEmision) : "Pendiente",
        fecha_revalidacion: fechaRevalidacion ? formatDateInputToPe(fechaRevalidacion) : "Pendiente",
        fecha_revalidacion_mtc: fechaRevalidacionMtc ? formatDateInputToPe(fechaRevalidacionMtc) : "",
        clase_categoria_mtc: currentMtcCombined,
        categoria_licencia: categoriaLicencia,
        tipo_licencia_actividad: tipoActividad,
        equipo_1: equipo1,
        equipo_2: equipo2 || "x",
        equipo_3: equipo3 || "x",
        estatus,
    });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError("");

        if (!fotoUrl) {
            setFormError("La foto del titular es obligatoria. Toma o sube una foto antes de guardar.");
            return;
        }
        if (!licenciaImgUrl || !licenciaImgUrl2) {
            setFormError("Debes cargar las 2 imágenes de tu Licencia de Conducir (Anverso y Reverso).");
            return;
        }
        if (!dniImgUrl || !dniImgUrl2) {
            setFormError("Debes cargar las 2 imágenes de tu DNI (Anverso y Reverso).");
            return;
        }

        setSaving(true);
        try {
            const qrPayload = currentQrText;

            const isUpdating = Boolean(existingRecord?.id);
            const res = await fetch("/api/virtual-training/licencias-internas", {
                method: isUpdating ? "PUT" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...(isUpdating ? { id: existingRecord.id } : {}),
                    apellidos_nombres: apellidosNombres.trim(),
                    dni: dni.trim(),
                    cargo: cargo.trim(),
                    empresa: empresa.trim() || "CASA",
                    area: area.trim(),
                    fecha_emision: fechaEmision ? formatDateInputToPe(fechaEmision) : "Pendiente",
                    fecha_revalidacion: fechaRevalidacion ? formatDateInputToPe(fechaRevalidacion) : "Pendiente",
                    tipo_licencia_actividad: tipoActividad,
                    categoria_licencia: categoriaLicencia,
                    equipo_1: equipo1,
                    equipo_2: equipo2 || "x",
                    equipo_3: equipo3 || "x",
                    record_conductor: recordConductor,
                    clase_categoria_mtc: claseMtc,
                    numero_licencia_mtc: numeroLicencia.trim().toUpperCase(),
                    tipo_marca_vehiculo: tipoMarcaVehiculo.trim(),
                    fecha_revalidacion_mtc: fechaRevalidacionMtc
                        ? (/^\d{4}-\d{2}-\d{2}$/.test(fechaRevalidacionMtc.trim())
                            ? formatDateInputToPe(fechaRevalidacionMtc.trim())
                            : fechaRevalidacionMtc.trim())
                        : "",
                    restricciones,
                    estatus,
                    observaciones: observaciones.trim(),
                    foto_url: fotoUrl,
                    qr_data: qrPayload,
                    licencia_img_url: licenciaImgUrl,
                    licencia_img_url_2: licenciaImgUrl2,
                    dni_img_url: dniImgUrl,
                    dni_img_url_2: dniImgUrl2,
                }),
            });
            const data = await res.json();
            if (data.success) {
                setSavedQrText(qrPayload);
                setSavedOk(true);
                stopCamera();
                if (onSaved) onSaved();
            } else {
                alert("Error al guardar: " + (data.error || "Intente nuevamente"));
            }
        } catch (err) {
            console.error(err);
            alert("Ocurrió un error al registrar los datos de licencia.");
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 print:hidden">
            <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden">
                <div className="p-5 bg-indigo-700 text-white flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <ShieldCheck className="w-6 h-6" />
                        <div>
                            <h3 className="text-lg font-black leading-tight">
                                Datos de la Licencia Interna (F-OP-022)
                            </h3>
                            <p className="text-xs text-indigo-100">
                                Completa los datos, toma tu foto y genera tu código QR de habilitación.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            stopCamera();
                            onClose();
                        }}
                        className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {savedOk ? (
                    <div className="p-8 text-center space-y-5 overflow-y-auto">
                        <CheckCircle className="w-14 h-14 text-green-600 mx-auto" />
                        <div>
                            <h4 className="text-xl font-black text-slate-800">¡Datos registrados con éxito!</h4>
                            <p className="text-sm text-slate-600 mt-1">
                                Tu foto, datos y código QR ya fueron guardados en <strong>Control Licencia Interna (F-OP-022)</strong>.
                            </p>
                        </div>

                        <div className="inline-flex flex-col sm:flex-row items-center gap-6 bg-slate-50 border border-slate-200 rounded-2xl p-5">
                            {fotoUrl && (
                                <div className="flex flex-col items-center">
                                    <img
                                        src={fotoUrl}
                                        alt="Foto del titular"
                                        className="w-28 h-28 rounded-xl object-cover border-2 border-indigo-200 shadow-sm"
                                    />
                                    <span className="text-[11px] font-bold text-slate-500 mt-1.5">Foto de Licencia</span>
                                </div>
                            )}
                            <div className="flex flex-col items-center">
                                <img
                                    src={getLicenseQrImageUrl(savedQrText, 220)}
                                    alt="Código QR de Licencia"
                                    className="w-36 h-36 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm"
                                />
                                <a
                                    href={getLicenseQrImageUrl(savedQrText, 500)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    download={`QR_Licencia_${dni}.png`}
                                    className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:underline"
                                >
                                    <Download className="w-3.5 h-3.5" /> Descargar QR
                                </a>
                            </div>
                        </div>

                        <div>
                            <button
                                type="button"
                                onClick={onClose}
                                className="bg-indigo-600 text-white px-8 py-2.5 rounded-xl font-bold hover:bg-indigo-700"
                            >
                                Finalizar
                            </button>
                        </div>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
                        {/* Foto del Titular + Botón Generar QR */}
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                            <div className="flex items-center gap-4">
                                {fotoUrl ? (
                                    <div className="relative">
                                        <img
                                            src={fotoUrl}
                                            alt="Foto capturada"
                                            className="w-20 h-20 rounded-xl object-cover border-2 border-indigo-300 shadow-sm"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setFotoUrl("")}
                                            className="absolute -top-2 -right-2 bg-rose-600 text-white p-1 rounded-full hover:bg-rose-700 shadow"
                                            title="Quitar foto"
                                        >
                                            <Trash2 className="w-3 h-3" />
                                        </button>
                                    </div>
                                ) : (
                                    <div className="w-20 h-20 rounded-xl bg-indigo-50 border-2 border-dashed border-indigo-200 flex flex-col items-center justify-center text-indigo-400">
                                        <Camera className="w-6 h-6" />
                                        <span className="text-[10px] font-semibold mt-0.5">Sin foto</span>
                                    </div>
                                )}
                                <div>
                                    <p className="text-sm font-bold text-slate-800">Foto para Licencia Interna</p>
                                    <p className="text-xs text-slate-500 mb-2">Tómate una foto de frente o sube una imagen.</p>
                                    <div className="flex flex-wrap gap-2">
                                        <button
                                            type="button"
                                            onClick={() => (cameraActive ? stopCamera() : startCamera())}
                                            className="inline-flex items-center gap-1.5 bg-indigo-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-indigo-700"
                                        >
                                            <Camera className="w-3.5 h-3.5" />
                                            {cameraActive ? "Cerrar Cámara" : "Tomar Foto"}
                                        </button>
                                        <label className="inline-flex items-center gap-1.5 bg-white border border-slate-300 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-slate-100 cursor-pointer">
                                            <Upload className="w-3.5 h-3.5" />
                                            Subir Foto
                                            <input
                                                type="file"
                                                accept="image/*"
                                                capture="user"
                                                onChange={handleFileUpload}
                                                className="hidden"
                                            />
                                        </label>
                                    </div>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => setShowQrPreview((v) => !v)}
                                className="inline-flex items-center gap-1.5 bg-slate-900 text-white px-3.5 py-2 rounded-lg text-xs font-bold hover:bg-slate-800 shrink-0"
                            >
                                <QrCode className="w-4 h-4" />
                                {showQrPreview ? "Ocultar QR" : "Generar / Ver QR"}
                            </button>
                        </div>

                        {cameraError && (
                            <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                                {cameraError}
                            </p>
                        )}

                        {cameraActive && (
                            <div className="bg-slate-900 rounded-xl p-4 flex flex-col items-center gap-3">
                                {videoDevices.length > 1 && (
                                    <div className="w-full max-w-xs">
                                        <select
                                            value={selectedDeviceId}
                                            onChange={(e) => startCamera(e.target.value)}
                                            className="w-full bg-slate-800 text-white border border-slate-700 rounded-lg px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                                        >
                                            {videoDevices.map((dev, idx) => (
                                                <option key={dev.deviceId} value={dev.deviceId}>
                                                    {dev.label || `Cámara ${idx + 1}`}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                                <video
                                    ref={videoRef}
                                    autoPlay
                                    playsInline
                                    muted
                                    className="w-56 h-56 object-cover rounded-xl border-2 border-indigo-400 bg-black"
                                />
                                <button
                                    type="button"
                                    onClick={capturePhoto}
                                    className="bg-green-600 text-white px-5 py-2 rounded-lg text-sm font-bold hover:bg-green-700 flex items-center gap-2"
                                >
                                    <Camera className="w-4 h-4" /> Capturar Foto
                                </button>
                            </div>
                        )}

                        {showQrPreview && (
                            <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 flex flex-col sm:flex-row items-center gap-4">
                                <img
                                    src={getLicenseQrImageUrl(currentQrText, 180)}
                                    alt="Vista previa QR"
                                    className="w-32 h-32 rounded-lg border border-indigo-200 bg-white p-1 shrink-0"
                                />
                                <div className="text-xs text-slate-700 space-y-1 flex-1">
                                    <p className="font-bold text-indigo-900">Información incluida en el QR:</p>
                                    <pre className="whitespace-pre-wrap font-sans text-[11px] bg-white/80 p-2 rounded-lg border border-indigo-100">
                                        {currentQrText}
                                    </pre>
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                            <div className="sm:col-span-2">
                                <label className="block text-xs font-bold text-slate-700 mb-1">Apellidos y Nombres</label>
                                <input
                                    type="text"
                                    required
                                    value={apellidosNombres}
                                    onChange={(e) => setApellidosNombres(e.target.value)}
                                    className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">DNI</label>
                                <input
                                    type="text"
                                    required
                                    value={dni}
                                    onChange={(e) => setDni(e.target.value)}
                                    className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Cargo</label>
                                <input
                                    type="text"
                                    required
                                    value={cargo}
                                    onChange={(e) => setCargo(e.target.value)}
                                    className="w-full border border-slate-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Empresa</label>
                                <input
                                    type="text"
                                    required
                                    value={empresa}
                                    onChange={(e) => setEmpresa(e.target.value)}
                                    placeholder="CASA"
                                    className="w-full border border-slate-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Área / Puesto</label>
                                <input
                                    type="text"
                                    required
                                    value={area}
                                    onChange={(e) => setArea(e.target.value)}
                                    className="w-full border border-slate-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">N° de Licencia MTC *</label>
                                <input
                                    type="text"
                                    required
                                    value={numeroLicencia}
                                    onChange={(e) => setNumeroLicencia(e.target.value.toUpperCase())}
                                    placeholder="Ej: Q22196407"
                                    className="w-full border border-slate-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500 uppercase"
                                />
                            </div>
                            <div className="sm:col-span-2 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 flex items-center text-xs text-blue-900">
                                <span>
                                    <strong>Fechas de Emisión y Revalidación (CASA):</strong> Se generarán automáticamente con la fecha del día en que se emita la licencia interna (+1 año de vigencia).
                                </span>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Tipo de Actividad</label>
                                <select
                                    value={tipoActividad}
                                    onChange={(e) => setTipoActividad(e.target.value)}
                                    className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    <option value="OPERACIONES">OPERACIONES</option>
                                    <option value="TRANSPORTE DE PERSONAL">TRANSPORTE DE PERSONAL</option>
                                    <option value="MANTENIMIENTO">MANTENIMIENTO</option>
                                    <option value="ADMINISTRATIVO">ADMINISTRATIVO</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Categoría de Licencia Interna</label>
                                <select
                                    value={categoriaLicencia}
                                    onChange={(e) => handleCategoryChange(e.target.value as "CONDUCTOR" | "OPERADOR")}
                                    className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                                >
                                    <option value="CONDUCTOR">CONDUCTOR</option>
                                    <option value="OPERADOR">OPERADOR</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Clase y Categoría MTC</label>
                                <select
                                    value={claseMtc}
                                    onChange={(e) => setClaseMtc(e.target.value)}
                                    className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    <option value="A-I">A-I</option>
                                    <option value="A-IIa">A-IIa</option>
                                    <option value="A-IIb">A-IIb</option>
                                    <option value="A-IIIa">A-IIIa</option>
                                    <option value="A-IIIb">A-IIIb</option>
                                    <option value="A-IIIc">A-IIIc</option>
                                    <option value="A-IV">A-IV</option>
                                    <option value="A-IIIc y A-IV">A-IIIc y A-IV</option>
                                </select>
                            </div>
                        </div>

                        <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl p-3.5">
                            <p className="text-xs font-bold text-indigo-800 mb-2.5">
                                Equipos a conducir / operar ({categoriaLicencia === "OPERADOR" ? "Opciones de Operador" : "Opciones de Conductor"})
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Equipo 1 *</label>
                                    <select
                                        required
                                        value={equipo1}
                                        onChange={(e) => setEquipo1(e.target.value)}
                                        className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                    >
                                        {equipmentOptions.map((eq) => (
                                            <option key={eq} value={eq}>{eq}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Equipo 2 (Opcional)</label>
                                    <select
                                        value={equipo2}
                                        onChange={(e) => setEquipo2(e.target.value)}
                                        className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                    >
                                        <option value="x">Ninguno (x)</option>
                                        {equipmentOptions.map((eq) => (
                                            <option key={eq} value={eq}>{eq}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Equipo 3 (Opcional)</label>
                                    <select
                                        value={equipo3}
                                        onChange={(e) => setEquipo3(e.target.value)}
                                        className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                    >
                                        <option value="x">Ninguno (x)</option>
                                        {equipmentOptions.map((eq) => (
                                            <option key={eq} value={eq}>{eq}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div className="mt-3">
                                <label className="block text-xs font-bold text-slate-700 mb-1">Tipo o Marca del Vehículo *</label>
                                <select
                                    required
                                    value={tipoMarcaVehiculo}
                                    onChange={(e) => setTipoMarcaVehiculo(e.target.value)}
                                    className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    <option value="Vehículo liviano">Vehículo liviano</option>
                                    <option value="Vehículos / Equipo pesado">Vehículos / Equipo pesado</option>
                                </select>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Récord (¿Tiene papeletas?)</label>
                                <select
                                    value={recordConductor}
                                    onChange={(e) => setRecordConductor(e.target.value)}
                                    className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    <option value="Limpio (Sin papeletas)">No (Limpio)</option>
                                    <option value="Con papeletas">Sí (Con papeletas)</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Fecha Revalidación MTC *</label>
                                <input
                                    type="text"
                                    required
                                    value={fechaRevalidacionMtc}
                                    onChange={(e) => setFechaRevalidacionMtc(e.target.value)}
                                    placeholder="dd/mm/aaaa (Ej: 16/05/2030)"
                                    className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Restricciones (¿Usa lentes?)</label>
                                <select
                                    value={restricciones}
                                    onChange={(e) => setRestricciones(e.target.value)}
                                    className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    <option value="S/R (No usa lentes)">No (S/R)</option>
                                    <option value="Con lentes">Sí (Con lentes)</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Estatus</label>
                                <select
                                    value={estatus}
                                    onChange={(e) => setEstatus(e.target.value)}
                                    className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    <option value="VIGENTE">VIGENTE</option>
                                    <option value="VENCIDO">VENCIDO</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">Observaciones (Opcional)</label>
                            <input
                                type="text"
                                value={observaciones}
                                onChange={(e) => setObservaciones(e.target.value)}
                                placeholder="Alguna observación adicional..."
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>

                        {/* Adjuntar 2 Imágenes de Licencia de Conducir y 2 Imágenes de DNI (Obligatorio) */}
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
                            <p className="text-xs font-bold text-slate-800">
                                Documentos Obligatorios (2 imágenes por documento: Anverso y Reverso — se guardan en Google Drive)
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {[
                                    { label: "Licencia de Conducir — Foto 1 (Anverso) *", val: licenciaImgUrl, set: setLicenciaImgUrl },
                                    { label: "Licencia de Conducir — Foto 2 (Reverso) *", val: licenciaImgUrl2, set: setLicenciaImgUrl2 },
                                    { label: "DNI — Foto 1 (Anverso) *", val: dniImgUrl, set: setDniImgUrl },
                                    { label: "DNI — Foto 2 (Reverso) *", val: dniImgUrl2, set: setDniImgUrl2 },
                                ].map((item) => (
                                    <div key={item.label} className="flex items-center gap-3 bg-white border border-slate-200 rounded-lg p-2.5">
                                        {item.val ? (
                                            <div className="relative shrink-0">
                                                <img
                                                    src={item.val}
                                                    alt={item.label}
                                                    onClick={() => setZoomedSrc(item.val)}
                                                    className="w-16 h-12 rounded-lg object-cover border border-indigo-200 cursor-zoom-in"
                                                    title="Clic para ampliar"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => item.set("")}
                                                    className="absolute -top-1.5 -right-1.5 bg-rose-600 text-white p-0.5 rounded-full hover:bg-rose-700"
                                                    title="Quitar imagen"
                                                >
                                                    <Trash2 className="w-3 h-3" />
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="w-16 h-12 rounded-lg bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center text-slate-400 shrink-0 text-[10px]">
                                                Sin foto
                                            </div>
                                        )}
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[11px] font-bold text-slate-700 leading-tight">{item.label}</p>
                                            <label className="mt-1 inline-flex items-center gap-1 bg-indigo-50 border border-indigo-200 text-indigo-700 px-2.5 py-1 rounded-lg text-[11px] font-bold hover:bg-indigo-100 cursor-pointer">
                                                <Upload className="w-3 h-3" />
                                                {item.val ? "Cambiar" : "Cargar / Foto"}
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    capture="environment"
                                                    onChange={async (e) => {
                                                        const f = e.target.files?.[0];
                                                        if (!f) return;
                                                        const d = await compressPhotoFile(f);
                                                        if (d) item.set(d);
                                                    }}
                                                    className="hidden"
                                                />
                                            </label>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {formError && (
                            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-3.5 py-2.5 rounded-xl">
                                {formError}
                            </div>
                        )}

                        <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                            <button
                                type="button"
                                onClick={() => {
                                    stopCamera();
                                    onClose();
                                }}
                                className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100"
                            >
                                Omitir por ahora
                            </button>
                            <button
                                type="submit"
                                disabled={saving}
                                className="bg-indigo-600 text-white px-5 py-2.5 rounded-lg text-sm font-bold hover:bg-indigo-700 flex items-center gap-1.5 disabled:opacity-50"
                            >
                                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                Guardar y Generar QR
                            </button>
                        </div>
                    </form>
                )}
            </div>

            {zoomedSrc && (
                <div
                    className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4"
                    onClick={() => setZoomedSrc(null)}
                >
                    <div className="relative max-w-4xl max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
                        <button
                            type="button"
                            onClick={() => setZoomedSrc(null)}
                            className="absolute -top-3 -right-3 bg-white text-slate-800 p-1.5 rounded-full shadow-lg hover:bg-slate-100"
                        >
                            <X className="w-5 h-5" />
                        </button>
                        <img
                            src={zoomedSrc}
                            alt="Vista ampliada"
                            className="max-w-full max-h-[85vh] rounded-xl object-contain bg-white shadow-2xl"
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
