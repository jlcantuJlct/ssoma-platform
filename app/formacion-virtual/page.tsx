"use client";

import { useState, useEffect, useRef } from "react";
import VoiceDictation from "@/components/VoiceDictation";
import { useRouter } from "next/navigation";
import { BookOpen, UserCheck, ShieldAlert, ChevronRight, Loader2, IdCard, Briefcase, PenTool, Eraser, Phone, Mail, ShieldCheck, CheckCircle, QrCode, Download, FileCheck2, Lock, Users, UserPlus } from "lucide-react";
import LicenciaInternaModal, { buildLicenseQrText, getLicenseQrImageUrl, toDisplayImageUrl } from "@/components/LicenciaInternaModal";
import {
    DATA_CONSENT_CHECKBOX_LABEL,
    DATA_CONSENT_FULL_TEXT,
    DATA_CONSENT_PARAGRAPHS,
    DATA_CONSENT_SUBTITLE,
    DATA_CONSENT_TITLE,
    DATA_CONSENT_VERSION,
    formatConsentDateTime,
} from "@/lib/dataConsent";
import { generateConsentPdfBlob } from "@/lib/generateConsentPdf";

export default function FormacionVirtualLogin() {
    const router = useRouter();
    const [name, setName] = useState("");
    const [dni, setDni] = useState("");
    const [role, setRole] = useState("Conductor operador");
    const [phone, setPhone] = useState("");
    const [email, setEmail] = useState("");
    const [isValidated, setIsValidated] = useState(false);
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");
    
    const [trainings, setTrainings] = useState<any[]>([]);
    const [failedTrainings, setFailedTrainings] = useState<any[]>([]);
    const [passedTrainingIds, setPassedTrainingIds] = useState<number[]>([]);
    const [existingLicense, setExistingLicense] = useState<any>(null);
    const [showLicenseModal, setShowLicenseModal] = useState(false);

    const [isFetchingName, setIsFetchingName] = useState(false);

    // Declaración Jurada / Consentimiento de Datos Personales (solo se pide una vez por DNI)
    const [consentChecked, setConsentChecked] = useState(false);
    const [consentAccepted, setConsentAccepted] = useState(false);
    const [consentAcceptedAt, setConsentAcceptedAt] = useState<string>("");
    const [consentAlreadyOnFile, setConsentAlreadyOnFile] = useState(false);
    const [showConsentReviewModal, setShowConsentReviewModal] = useState(false);

    // Paso inicial: Tipo de Personal + verificación de DNI para saber si ya aceptó antes
    const [personnelType, setPersonnelType] = useState<'casa' | 'nuevo' | null>(null);
    const [dniStepCompleted, setDniStepCompleted] = useState(false);
    const [checkingConsent, setCheckingConsent] = useState(false);
    const [identifyError, setIdentifyError] = useState("");

    // Signature Pad State
    const signatureCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [hasSignature, setHasSignature] = useState(false);

    const getCanvasCoordinates = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
        const canvas = signatureCanvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        if ('touches' in e && e.touches.length > 0) {
            return {
                x: (e.touches[0].clientX - rect.left) * scaleX,
                y: (e.touches[0].clientY - rect.top) * scaleY,
            };
        }
        const mouseEvent = e as React.MouseEvent<HTMLCanvasElement>;
        return {
            x: (mouseEvent.clientX - rect.left) * scaleX,
            y: (mouseEvent.clientY - rect.top) * scaleY,
        };
    };

    const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
        const canvas = signatureCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const { x, y } = getCanvasCoordinates(e);
        ctx.lineWidth = 2.5;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = "#0f172a";
        ctx.beginPath();
        ctx.moveTo(x, y);
        setIsDrawing(true);
        setHasSignature(true);
    };

    const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
        if (!isDrawing) return;
        const canvas = signatureCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const { x, y } = getCanvasCoordinates(e);
        ctx.lineTo(x, y);
        ctx.stroke();
    };

    const stopDrawing = () => {
        if (!isDrawing) return;
        setIsDrawing(false);
        const canvas = signatureCanvasRef.current;
        const ctx = canvas?.getContext("2d");
        ctx?.closePath();
    };

    const clearSignature = () => {
        const canvas = signatureCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setHasSignature(false);
    };

    useEffect(() => {
        const fetchNameByDni = async () => {
            if (dni.length === 8) {
                setIsFetchingName(true);
                try {
                    const res = await fetch(`/api/sctr-names/find-by-dni?dni=${dni}`);
                    const data = await res.json();
                    if (data.success && data.name) {
                        setName(data.name);
                    }
                } catch (error) {
                    console.error("Error fetching name:", error);
                }
                setIsFetchingName(false);
            }
        };
        fetchNameByDni();
    }, [dni]);

    const handleIdentifyContinue = async (e: React.FormEvent) => {
        e.preventDefault();
        setIdentifyError("");
        if (!personnelType) {
            setIdentifyError("Seleccione si es Personal de Casa o Personal Nuevo / Reingreso.");
            return;
        }
        if (dni.trim().length !== 8) {
            setIdentifyError("Ingrese un número de DNI válido de 8 dígitos.");
            return;
        }
        setCheckingConsent(true);
        try {
            const res = await fetch(`/api/virtual-training/registrations?checkConsentDni=${encodeURIComponent(dni.trim())}`);
            const data = await res.json();
            if (data.success && data.hasConsent && data.consent) {
                setConsentAccepted(true);
                setConsentChecked(true);
                setConsentAlreadyOnFile(true);
                setConsentAcceptedAt(data.consent.consent_accepted_at || data.consent.created_at || "");
            } else {
                setConsentAccepted(false);
                setConsentChecked(false);
                setConsentAlreadyOnFile(false);
                setConsentAcceptedAt("");
            }
            setDniStepCompleted(true);
        } catch (err) {
            console.error("Error verificando consentimiento previo:", err);
            setConsentAccepted(false);
            setConsentAlreadyOnFile(false);
            setDniStepCompleted(true);
        } finally {
            setCheckingConsent(false);
        }
    };

    const handleAcceptConsent = () => {
        if (!consentChecked) return;
        const nowIso = new Date().toISOString();
        setConsentAcceptedAt(nowIso);
        setConsentAccepted(true);
    };

    const handleValidate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!consentAccepted) {
            setErrorMsg("Debe aceptar la Declaración Jurada de uso de datos personales antes de ingresar.");
            return;
        }
        if (!phone.trim() || phone.trim().length < 9) {
            setErrorMsg("Por favor, ingrese un número de celular válido (mínimo 9 dígitos).");
            return;
        }
        if (!hasSignature) {
            setErrorMsg("Por favor, ingrese su firma igual que el DNI antes de continuar.");
            return;
        }
        setLoading(true);
        setErrorMsg("");
        try {
            const res = await fetch("/api/virtual-training/validate-user", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ fullName: name, dni, personnelType: personnelType || 'casa' })
            });
            const data = await res.json();
            
            if (data.success && data.valid) {
                const signatureDataUrl = signatureCanvasRef.current?.toDataURL("image/png") || "";
                const upperName = name.toUpperCase().trim();
                const finalConsentAt = consentAcceptedAt || new Date().toISOString();

                // Registrar ingreso del trabajador (con firma y declaración jurada) para F-SIG-056 y respaldo de datos
                try {
                    const regRes = await fetch("/api/virtual-training/registrations", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            userName: upperName,
                            userDni: dni,
                            userPosition: role,
                            userPhone: phone.trim(),
                            userEmail: email.trim(),
                            userSignature: signatureDataUrl,
                            consentAccepted: true,
                            consentAcceptedAt: finalConsentAt,
                            consentVersion: DATA_CONSENT_VERSION,
                            consentText: DATA_CONSENT_FULL_TEXT,
                            personnelType: personnelType || 'casa',
                        })
                    });
                    const regData = await regRes.json();
                    if (regData.success && regData.id) {
                        sessionStorage.setItem("vt_registration_id", String(regData.id));
                        // Subir PDF a Google Drive SOLO la primera vez que el participante acepta (si ya tenía constancia en Drive, no duplicar)
                        const needsDriveUpload = !consentAlreadyOnFile && !regData.alreadyConsented && !regData.consentDriveUrl;
                        if (needsDriveUpload) {
                            try {
                                const { blob, filename } = generateConsentPdfBlob({
                                    id: regData.id,
                                    user_name: upperName,
                                    user_dni: dni,
                                    user_position: role,
                                    user_phone: phone.trim(),
                                    user_email: email.trim(),
                                    user_signature: signatureDataUrl,
                                    consent_accepted: 1,
                                    consent_accepted_at: finalConsentAt,
                                    consent_version: DATA_CONSENT_VERSION,
                                    consent_text: DATA_CONSENT_FULL_TEXT,
                                    created_at: finalConsentAt,
                                });
                                const fd = new FormData();
                                fd.append("file", new File([blob], filename, { type: "application/pdf" }));
                                fd.append("registrationId", String(regData.id));
                                fd.append("userDni", dni);
                                fd.append("userName", upperName);
                                await fetch("/api/virtual-training/upload-consent", {
                                    method: "POST",
                                    body: fd,
                                });
                            } catch (pdfErr) {
                                console.error("Error generando/subiendo PDF de declaración jurada:", pdfErr);
                            }
                        }
                    }
                } catch (regErr) {
                    console.error("Error registrando asistencia F-SIG-056:", regErr);
                }

                setIsValidated(true);
                sessionStorage.setItem("vt_user_name", upperName);
                sessionStorage.setItem("vt_user_dni", dni);
                sessionStorage.setItem("vt_user_role", role);
                sessionStorage.setItem("vt_user_phone", phone.trim());
                if (email.trim()) {
                    sessionStorage.setItem("vt_user_email", email.trim());
                } else {
                    sessionStorage.removeItem("vt_user_email");
                }
                if (signatureDataUrl) {
                    sessionStorage.setItem("vt_user_signature", signatureDataUrl);
                }
                fetchTrainings(upperName, role, dni);
            } else {
                setErrorMsg(data.error || "No autorizado");
            }
        } catch (err) {
            setErrorMsg("Ocurrió un error al validar.");
        }
        setLoading(false);
    };

    const fetchExistingLicense = async (userDni: string) => {
        if (!userDni) return;
        try {
            const resLic = await fetch("/api/virtual-training/licencias-internas");
            const dataLic = await resLic.json();
            if (dataLic.success && Array.isArray(dataLic.records)) {
                const match = dataLic.records.find(
                    (rec: any) => String(rec.dni || "").trim() === String(userDni).trim()
                );
                setExistingLicense(match || null);
            }
        } catch (err) {
            console.error("Error fetching existing license:", err);
        }
    };

    const fetchTrainings = async (validatedName: string, selectedRole: string, validatedDni?: string) => {
        try {
            const res = await fetch("/api/virtual-training");
            const data = await res.json();
            
            const targetDni = validatedDni || dni;
            // Traer resultados del usuario por DNI (y respaldo por nombre) para detectar aprobados y desaprobados
            const resResults = await fetch(
                targetDni
                    ? `/api/virtual-training/results?userDni=${encodeURIComponent(targetDni)}`
                    : `/api/virtual-training/results?userName=${encodeURIComponent(validatedName)}`
            );
            const dataResults = await resResults.json();
            
            if (targetDni) {
                fetchExistingLicense(targetDni);
            }

            if (data.success) {
                const activeTrainings = data.trainings.filter((t: any) => {
                    if (!t.is_active) return false;
                    if (!t.category || t.category === 'Todos') return true;
                    return t.category.includes('Todos') || t.category.includes(selectedRole);
                });
                setTrainings(activeTrainings);
                
                if (dataResults.success && dataResults.results) {
                    const failedList: any[] = [];
                    const passedIds: number[] = [];
                    activeTrainings.forEach((t: any) => {
                        const userAttempts = dataResults.results.filter((r: any) => r.training_id === t.id);
                        if (userAttempts.length > 0) {
                            const hasPassed = userAttempts.some(
                                (a: any) => a.passed === true || a.passed === 1 || a.passed === '1'
                            );
                            if (hasPassed) {
                                passedIds.push(t.id);
                            } else {
                                failedList.push(t);
                            }
                        }
                    });
                    // También verificar si aprobó cualquier capacitación en general
                    dataResults.results.forEach((r: any) => {
                        if ((r.passed === true || r.passed === 1 || r.passed === '1') && !passedIds.includes(r.training_id)) {
                            passedIds.push(r.training_id);
                        }
                    });
                    setPassedTrainingIds(passedIds);
                    setFailedTrainings(failedList);
                }
            }
        } catch (error) {
            console.error(error);
        }
    };

    if (!isValidated && !dniStepCompleted) {
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
                <div className="max-w-lg w-full bg-white rounded-2xl shadow-xl overflow-hidden border border-slate-200">
                    <div className="bg-indigo-700 p-6 sm:p-7 text-center">
                        <div className="bg-white/20 w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-3">
                            <BookOpen className="text-white w-7 h-7" />
                        </div>
                        <p className="text-indigo-200 text-[11px] font-bold uppercase tracking-widest mb-1">
                            SCHOOL SSOMA — Plataforma de Capacitación
                        </p>
                        <h1 className="text-xl font-black text-white">
                            Identificación del Participante
                        </h1>
                        <p className="text-indigo-100 text-xs mt-1.5">
                            Seleccione su tipo de ingreso e ingrese su DNI para continuar.
                        </p>
                    </div>

                    <form onSubmit={handleIdentifyContinue} className="p-6 sm:p-7 space-y-4">
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                                1. Tipo de Personal
                            </label>
                            <div className="grid grid-cols-1 gap-3">
                                <button
                                    type="button"
                                    onClick={() => { setIdentifyError(""); setPersonnelType('casa'); }}
                                    className={`w-full text-left p-4 rounded-2xl border-2 transition-all flex items-start gap-3.5 cursor-pointer ${
                                        personnelType === 'casa'
                                            ? 'border-indigo-600 bg-indigo-50/70 shadow-sm'
                                            : 'border-slate-200 hover:border-indigo-300'
                                    }`}
                                >
                                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                        personnelType === 'casa' ? 'bg-indigo-600 text-white' : 'bg-indigo-100 text-indigo-700'
                                    }`}>
                                        <Users className="w-5 h-5" />
                                    </div>
                                    <div className="flex-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <h2 className="text-sm sm:text-base font-black text-slate-800">
                                                Personal de Casa
                                            </h2>
                                            {personnelType === 'casa' && <CheckCircle className="w-5 h-5 text-indigo-600 shrink-0" />}
                                        </div>
                                        <p className="text-xs text-slate-600 mt-0.5">
                                            Personal activo que figura en la relación oficial del <strong>SCTR</strong>.
                                        </p>
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => { setIdentifyError(""); setPersonnelType('nuevo'); }}
                                    className={`w-full text-left p-4 rounded-2xl border-2 transition-all flex items-start gap-3.5 cursor-pointer ${
                                        personnelType === 'nuevo'
                                            ? 'border-emerald-600 bg-emerald-50/70 shadow-sm'
                                            : 'border-slate-200 hover:border-emerald-300'
                                    }`}
                                >
                                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                        personnelType === 'nuevo' ? 'bg-emerald-600 text-white' : 'bg-emerald-100 text-emerald-700'
                                    }`}>
                                        <UserPlus className="w-5 h-5" />
                                    </div>
                                    <div className="flex-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <h2 className="text-sm sm:text-base font-black text-slate-800">
                                                Personal Nuevo (Nuevo Ingreso o Reingreso)
                                            </h2>
                                            {personnelType === 'nuevo' && <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />}
                                        </div>
                                        <p className="text-xs text-slate-600 mt-0.5">
                                            Personal de nuevo ingreso o reingreso que <strong>aún no figura en el SCTR</strong>.
                                        </p>
                                    </div>
                                </button>
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                                2. Número de DNI
                            </label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <IdCard className="h-5 w-5 text-slate-400" />
                                </div>
                                <input
                                    type="text"
                                    required
                                    value={dni}
                                    onChange={(e) => {
                                        setIdentifyError("");
                                        setDni(e.target.value.replace(/[^0-9]/g, ''));
                                    }}
                                    maxLength={8}
                                    className="block w-full pl-10 pr-20 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 outline-none font-semibold"
                                    placeholder="Ej: 72345678"
                                />
                                <div className="absolute right-2 top-1/2 -translate-y-1/2">
                                    <VoiceDictation
                                        onResult={(text) => setDni(text.replace(/[^0-9]/g, ''))}
                                        onClear={() => setDni('')}
                                    />
                                </div>
                            </div>
                        </div>

                        {identifyError && (
                            <div className="bg-red-50 text-red-700 p-3 rounded-lg flex items-start text-xs font-semibold">
                                <ShieldAlert className="w-4 h-4 mr-2 shrink-0 mt-0.5" />
                                {identifyError}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={checkingConsent}
                            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
                        >
                            {checkingConsent ? (
                                <>
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                    <span>Verificando...</span>
                                </>
                            ) : (
                                <>
                                    <span>Continuar</span>
                                    <ChevronRight className="w-5 h-5" />
                                </>
                            )}
                        </button>
                    </form>
                </div>
            </div>
        );
    }

    if (!isValidated && !consentAccepted) {
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
                <div className="max-w-lg w-full bg-white rounded-2xl shadow-xl overflow-hidden border border-slate-200">
                    <div className="bg-indigo-700 p-6 sm:p-7 text-center">
                        <div className="bg-white/20 w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-3">
                            <FileCheck2 className="text-white w-7 h-7" />
                        </div>
                        <p className="text-indigo-200 text-[11px] font-bold uppercase tracking-widest mb-1">
                            {DATA_CONSENT_SUBTITLE}
                        </p>
                        <h1 className="text-lg sm:text-xl font-black text-white leading-snug">
                            Declaración Jurada de Uso de Datos Personales
                        </h1>
                        <p className="text-indigo-100 text-xs mt-2">
                            Esta autorización se solicita una única vez. Léala y acéptela para ingresar a la plataforma.
                        </p>
                    </div>

                    <div className="p-6 sm:p-7">
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-4">
                            <div className="flex items-center gap-2 text-indigo-800 font-bold text-xs uppercase tracking-wide mb-2.5">
                                <Lock className="w-4 h-4 shrink-0" />
                                <span>{DATA_CONSENT_TITLE}</span>
                            </div>
                            <div className="space-y-3 text-xs sm:text-sm text-slate-700 leading-relaxed max-h-60 overflow-y-auto pr-1">
                                {DATA_CONSENT_PARAGRAPHS.map((paragraph, idx) => (
                                    <p key={idx}>{paragraph}</p>
                                ))}
                            </div>
                            <div className="mt-3 pt-3 border-t border-slate-200 flex flex-wrap gap-1.5">
                                {['DNI', 'Apellidos y Nombres', 'Puesto / Área', 'Celular', 'Correo Electrónico', 'Firma Digital'].map((item) => (
                                    <span
                                        key={item}
                                        className="text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100 px-2 py-0.5 rounded-full"
                                    >
                                        {item}
                                    </span>
                                ))}
                            </div>
                        </div>

                        <label className="flex items-start gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition-colors bg-emerald-50/50 border-emerald-200 hover:border-emerald-400">
                            <input
                                type="checkbox"
                                checked={consentChecked}
                                onChange={(e) => setConsentChecked(e.target.checked)}
                                className="mt-0.5 w-5 h-5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500 shrink-0 cursor-pointer"
                            />
                            <span className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug select-none">
                                {DATA_CONSENT_CHECKBOX_LABEL}
                            </span>
                        </label>

                        <button
                            type="button"
                            onClick={handleAcceptConsent}
                            disabled={!consentChecked}
                            className={`w-full mt-5 font-bold py-3.5 px-4 rounded-xl transition-all flex items-center justify-center gap-2 text-sm sm:text-base ${
                                consentChecked
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md cursor-pointer'
                                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                            }`}
                        >
                            <CheckCircle className="w-5 h-5" />
                            <span>Yo Acepto — Ingresar al Portal</span>
                        </button>

                        <p className="text-[11px] text-center text-slate-400 mt-3">
                            Al hacer clic en &ldquo;Yo Acepto&rdquo;, su consentimiento quedará registrado con fecha y hora exacta ({DATA_CONSENT_VERSION}).
                        </p>
                    </div>
                </div>
            </div>
        );
    }

    if (!isValidated) {
        const consentDt = formatConsentDateTime(consentAcceptedAt);
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
                <div className="max-w-md w-full bg-white rounded-2xl shadow-xl overflow-hidden border border-slate-100">
                    <div className="bg-indigo-700 p-8 text-center">
                        <div className="bg-white/20 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                            <BookOpen className="text-white w-8 h-8" />
                        </div>
                        <h1 className="text-2xl font-black text-white">SCHOOL SSOMA</h1>
                        <p className="text-indigo-100 text-sm mt-2">Plataforma de Capacitación</p>
                    </div>
                    
                    <div className="p-8">
                        <div className="mb-3 bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between gap-2">
                            <div className="flex items-start gap-2 min-w-0">
                                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                <div className="text-xs text-emerald-900 leading-tight">
                                    <p className="font-bold">
                                        {consentAlreadyOnFile
                                            ? 'Declaración Jurada ya registrada'
                                            : 'Declaración Jurada: YO ACEPTO'}
                                    </p>
                                    <p className="text-[11px] text-emerald-700 mt-0.5">
                                        {consentDt.full}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowConsentReviewModal(true)}
                                className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 underline shrink-0"
                            >
                                Ver texto
                            </button>
                        </div>

                        <div className={`mb-5 rounded-xl px-3 py-2.5 border flex items-center justify-between gap-2 text-xs ${
                            personnelType === 'nuevo'
                                ? 'bg-amber-50 border-amber-200 text-amber-900'
                                : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                        }`}>
                            <div className="flex items-center gap-2 min-w-0">
                                {personnelType === 'nuevo' ? (
                                    <UserPlus className="w-4 h-4 text-amber-600 shrink-0" />
                                ) : (
                                    <Users className="w-4 h-4 text-indigo-600 shrink-0" />
                                )}
                                <span className="font-bold truncate">
                                    {personnelType === 'nuevo'
                                        ? 'Personal Nuevo (Nuevo Ingreso / Reingreso)'
                                        : 'Personal de Casa (Activo SCTR)'}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => { setDniStepCompleted(false); setErrorMsg(""); }}
                                className="text-[11px] font-bold underline shrink-0"
                            >
                                Cambiar
                            </button>
                        </div>

                        <form onSubmit={handleValidate}>
                            <label className="block text-sm font-bold text-slate-700 mb-2">Número de DNI</label>
                            <div className="relative mb-4">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <IdCard className="h-5 w-5 text-slate-400" />
                                </div>
                                <input name="dni" 
                                    type="text" 
                                    required
                                    value={dni}
                                    onChange={e => setDni(e.target.value.replace(/[^0-9]/g, ''))}
                                    maxLength={8}
                                    className="block w-full pl-10 pr-20 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 outline-none"
                                    placeholder="Ej: 72345678"
                                />
                                <div className="absolute right-2 top-1/2 -translate-y-1/2">
                                    <VoiceDictation 
                                        onResult={(text) => setDni(text.replace(/[^0-9]/g, ''))} 
                                        onClear={() => setDni('')}
                                    />
                                </div>
                            </div>

                            <label className="block text-sm font-bold text-slate-700 mb-2">Apellidos y Nombres</label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    {isFetchingName ? <Loader2 className="h-5 w-5 text-indigo-500 animate-spin" /> : <UserCheck className="h-5 w-5 text-slate-400" />}
                                </div>
                                <input name="name" 
                                    type="text" 
                                    required
                                    value={name}
                                    onChange={e => setName(e.target.value)}
                                    className="block w-full pl-10 pr-20 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 outline-none uppercase"
                                    placeholder={isFetchingName ? "Buscando nombre..." : "Ej: PEREZ GOMEZ JUAN"}
                                    disabled={isFetchingName}
                                />
                                <div className="absolute right-2 top-1/2 -translate-y-1/2">
                                    <VoiceDictation 
                                        onResult={(text) => setName(name ? name + ' ' + text : text)} 
                                        onClear={() => setName('')}
                                    />
                                </div>
                            </div>
                            <p className="text-xs text-slate-500 mt-2 mb-4">
                                {personnelType === 'nuevo'
                                    ? 'Ingrese sus apellidos y nombres completos según su DNI (Nuevo Ingreso / Reingreso — no requiere SCTR).'
                                    : 'Debe coincidir con la lista oficial (SCTR).'}
                            </p>

                            <label className="block text-sm font-bold text-slate-700 mb-2">Seleccione su Puesto / Área</label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Briefcase className="h-5 w-5 text-slate-400" />
                                </div>
                                <select name="role" 
                                    required
                                    value={role}
                                    onChange={e => setRole(e.target.value)}
                                    className="block w-full pl-10 pr-3 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 outline-none bg-white appearance-none"
                                >
                                    <option value="Conductor operador">Conductor operador</option>
                                    <option value="Trabajador administrativo">Trabajador administrativo</option>
                                    <option value="Trabajador de obras de arte">Trabajador de obras de arte</option>
                                    <option value="Trabajador de Planta de concreto">Trabajador de Planta de concreto</option>
                                    <option value="Trabajador de planta de asfalto">Trabajador de planta de asfalto</option>
                                    <option value="Trabajador de Planta agregados">Trabajador de Planta agregados</option>
                                    <option value="Trabajador de equipos">Trabajador de equipos</option>
                                    <option value="Trabajador de maestranza">Trabajador de maestranza</option>
                                    <option value="Trabajador de almacen">Trabajador de almacen</option>
                                    <option value="Trabajador de laboratorio">Trabajador de laboratorio</option>
                                    <option value="Trabajador de mantenimiento de campamento">Trabajador de mantenimiento de campamento</option>
                                    <option value="Trabajador de SSOMA">Trabajador de SSOMA</option>
                                    <option value="Sub comite">Sub comite</option>
                                    <option value="Brigadistas">Brigadistas</option>
                                </select>
                            </div>

                            <label className="block text-sm font-bold text-slate-700 mt-4 mb-2">Número de Celular</label>
                            <div className="relative mb-4">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Phone className="h-5 w-5 text-slate-400" />
                                </div>
                                <input
                                    name="phone"
                                    type="tel"
                                    required
                                    value={phone}
                                    onChange={e => setPhone(e.target.value.replace(/[^0-9]/g, ''))}
                                    maxLength={15}
                                    className="block w-full pl-10 pr-20 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 outline-none"
                                    placeholder="Ej: 987654321"
                                />
                                <div className="absolute right-2 top-1/2 -translate-y-1/2">
                                    <VoiceDictation
                                        onResult={(text) => setPhone(text.replace(/[^0-9]/g, ''))}
                                        onClear={() => setPhone('')}
                                    />
                                </div>
                            </div>

                            <label className="block text-sm font-bold text-slate-700 mb-2">
                                Correo Electrónico <span className="text-xs font-normal text-slate-400">(Opcional)</span>
                            </label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Mail className="h-5 w-5 text-slate-400" />
                                </div>
                                <input
                                    name="email"
                                    type="email"
                                    value={email}
                                    onChange={e => setEmail(e.target.value)}
                                    className="block w-full pl-10 pr-3 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 outline-none"
                                    placeholder="Ej: correo@ejemplo.com"
                                />
                            </div>

                            <div className="mt-5">
                                <div className="flex items-center justify-between mb-1">
                                    <label className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
                                        <PenTool className="w-4 h-4 text-indigo-600" />
                                        Firma
                                    </label>
                                    <button
                                        type="button"
                                        onClick={clearSignature}
                                        className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2 py-1 rounded-lg transition-colors"
                                    >
                                        <Eraser className="w-3.5 h-3.5" />
                                        Limpiar
                                    </button>
                                </div>
                                <p className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-lg px-3 py-1.5 mb-2">
                                    Firmar igual que el DNI
                                </p>
                                <div className="relative border-2 border-dashed border-slate-300 rounded-xl bg-slate-50/70 overflow-hidden hover:border-indigo-400 transition-colors">
                                    <canvas
                                        ref={signatureCanvasRef}
                                        width={600}
                                        height={200}
                                        onMouseDown={startDrawing}
                                        onMouseMove={draw}
                                        onMouseUp={stopDrawing}
                                        onMouseLeave={stopDrawing}
                                        onTouchStart={startDrawing}
                                        onTouchMove={draw}
                                        onTouchEnd={stopDrawing}
                                        className="w-full h-36 cursor-crosshair touch-none block"
                                    />
                                    {!hasSignature && (
                                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                                            <span className="text-xs text-slate-400 select-none">
                                                Firme aquí con el dedo o mouse
                                            </span>
                                        </div>
                                    )}
                                    <div className="pointer-events-none absolute bottom-5 left-6 right-6 border-b border-slate-300/80" />
                                </div>
                            </div>
                            
                            {errorMsg && (
                                <div className="mt-4 bg-red-50 text-red-700 p-3 rounded-lg flex items-start text-sm">
                                    <ShieldAlert className="w-5 h-5 mr-2 shrink-0" />
                                    {errorMsg}
                                </div>
                            )}

                            <button 
                                type="submit" 
                                disabled={loading}
                                className="w-full mt-6 bg-indigo-600 text-white font-bold py-3.5 rounded-xl hover:bg-indigo-700 transition-colors flex items-center justify-center"
                            >
                                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Ingresar a Capacitación'}
                            </button>
                        </form>
                    </div>
                </div>

                {showConsentReviewModal && (
                    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                        <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
                            <div className="bg-indigo-700 px-5 py-4 text-white">
                                <h3 className="font-black text-base">Declaración Jurada Aceptada</h3>
                                <p className="text-xs text-indigo-100 mt-0.5">
                                    Aceptada el {consentDt.fecha} a las {consentDt.hora} ({DATA_CONSENT_VERSION})
                                </p>
                            </div>
                            <div className="p-5 space-y-3 text-xs sm:text-sm text-slate-700 leading-relaxed max-h-[60vh] overflow-y-auto">
                                {DATA_CONSENT_PARAGRAPHS.map((p, idx) => (
                                    <p key={idx}>{p}</p>
                                ))}
                                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
                                    ✓ {DATA_CONSENT_CHECKBOX_LABEL}
                                </div>
                            </div>
                            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
                                <button
                                    type="button"
                                    onClick={() => setShowConsentReviewModal(false)}
                                    className="bg-indigo-600 text-white font-bold px-4 py-2 rounded-lg text-xs hover:bg-indigo-700"
                                >
                                    Cerrar
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50 p-4 md:p-8">
            <div className="max-w-5xl mx-auto">
                <div className="flex justify-between items-center mb-8">
                    <div>
                        <h1 className="text-3xl font-black text-slate-800">Cursos Disponibles</h1>
                        <p className="text-slate-500 mt-1">Bienvenido, {name.toUpperCase()}</p>
                    </div>
                    <button 
                        onClick={() => { setIsValidated(false); setHasSignature(false); setConsentAccepted(false); setConsentChecked(false); setConsentAcceptedAt(""); setConsentAlreadyOnFile(false); setPersonnelType(null); setDniStepCompleted(false); sessionStorage.removeItem("vt_user_name"); sessionStorage.removeItem("vt_user_signature"); sessionStorage.removeItem("vt_registration_id"); sessionStorage.removeItem("vt_user_phone"); sessionStorage.removeItem("vt_user_email"); setFailedTrainings([]); }}
                        className="text-sm font-bold text-red-600 hover:bg-red-50 px-4 py-2 rounded-lg"
                    >
                        Cerrar Sesión
                    </button>
                </div>

                {(passedTrainingIds.length > 0 || existingLicense) && (
                    <div className="mb-8 bg-white border-2 border-indigo-200 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                            {existingLicense?.foto_url ? (
                                <img
                                    src={toDisplayImageUrl(existingLicense.foto_url)}
                                    alt="Foto licencia"
                                    className="w-14 h-14 rounded-xl object-cover border-2 border-indigo-200 shrink-0"
                                />
                            ) : (
                                <div className="w-12 h-12 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                                    <ShieldCheck className="w-7 h-7" />
                                </div>
                            )}
                            <div>
                                <h3 className="font-black text-slate-800 text-base">
                                    {existingLicense
                                        ? "Tu Licencia Interna (F-OP-022) está registrada"
                                        : "¡Ya tienes una evaluación aprobada!"}
                                </h3>
                                <p className="text-xs text-slate-600 mt-0.5">
                                    {existingLicense
                                        ? `Estatus: ${existingLicense.estatus || "VIGENTE"} | Revalidación: ${existingLicense.fecha_revalidacion || "Pendiente"}. Puedes actualizar fechas, foto, licencia o DNI si renovaste.`
                                        : "Puedes completar tus datos de licencia, foto, imágenes de licencia/DNI y generar tu QR sin repetir el examen."}
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {existingLicense && (
                                <a
                                    href={getLicenseQrImageUrl(existingLicense.qr_data || buildLicenseQrText(existingLicense), 500)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    download={`QR_Licencia_${dni}.png`}
                                    className="inline-flex items-center gap-1.5 bg-slate-900 text-white px-4 py-2.5 rounded-xl text-xs font-bold hover:bg-slate-800"
                                >
                                    <QrCode className="w-4 h-4" /> Ver / Descargar QR
                                </a>
                            )}
                            <button
                                onClick={() => setShowLicenseModal(true)}
                                className="inline-flex items-center gap-1.5 bg-violet-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold hover:bg-violet-700 shadow-sm"
                            >
                                <ShieldCheck className="w-4 h-4" />
                                {existingLicense ? "Actualizar / Renovar Licencia" : "Completar Datos de la Licencia"}
                            </button>
                        </div>
                    </div>
                )}

                {failedTrainings.length > 0 && (
                    <div className="mb-8 bg-red-600 text-white p-6 rounded-2xl shadow-lg border border-red-700 flex items-start animate-pulse">
                        <ShieldAlert className="w-10 h-10 mr-4 shrink-0" />
                        <div>
                            <h3 className="font-black text-xl mb-1">¡Atención! Rendimiento Bajo</h3>
                            <p className="text-red-100 font-medium">
                                Debes realizar la evaluación otra vez por bajo rendimiento en los siguientes cursos:
                            </p>
                            <ul className="list-disc ml-5 mt-2 text-white font-bold">
                                {failedTrainings.map(ft => (
                                    <li key={ft.id}>{ft.title}</li>
                                ))}
                            </ul>
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {trainings.map(t => (
                        <div key={t.id} className="bg-white rounded-2xl shadow-sm hover:shadow-xl transition-all border border-slate-100 overflow-hidden flex flex-col">
                            <div className="h-32 bg-indigo-100 flex items-center justify-center p-4">
                                <BookOpen className="w-12 h-12 text-indigo-300" />
                            </div>
                            <div className="p-6 flex-1 flex flex-col">
                                <div className="flex items-start justify-between gap-2 mb-2">
                                    <h2 className="text-lg font-bold text-slate-800 leading-tight">{t.title}</h2>
                                    {passedTrainingIds.includes(t.id) && (
                                        <span className="inline-flex items-center gap-1 bg-green-100 text-green-700 text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0">
                                            <CheckCircle className="w-3.5 h-3.5" /> Aprobado
                                        </span>
                                    )}
                                </div>
                                <p className="text-sm text-slate-500 mb-6 flex-1">Capacitación virtual obligatoria. Al finalizar el video, deberás rendir una evaluación.</p>
                                
                                <button 
                                    onClick={async () => {
                                        const regId = sessionStorage.getItem("vt_registration_id");
                                        if (regId) {
                                            try {
                                                await fetch("/api/virtual-training/registrations", {
                                                    method: "PATCH",
                                                    headers: { "Content-Type": "application/json" },
                                                    body: JSON.stringify({
                                                        id: Number(regId),
                                                        trainingId: t.id,
                                                        trainingTitle: t.title
                                                    })
                                                });
                                            } catch (err) {
                                                console.error("Error actualizando curso en registro:", err);
                                            }
                                        }
                                        router.push(`/formacion-virtual/${t.id}/watch`);
                                    }}
                                    className="w-full bg-slate-900 text-white font-bold py-3 rounded-xl hover:bg-indigo-600 transition-colors flex justify-between items-center px-5"
                                >
                                    <span>Iniciar Curso</span>
                                    <ChevronRight className="w-5 h-5" />
                                </button>
                            </div>
                        </div>
                    ))}
                    {trainings.length === 0 && (
                        <div className="col-span-full py-12 text-center text-slate-500 bg-white rounded-2xl border border-slate-200">
                            No hay cursos activos en este momento.
                        </div>
                    )}
                </div>
            </div>

            <LicenciaInternaModal
                isOpen={showLicenseModal}
                onClose={() => setShowLicenseModal(false)}
                defaultName={name}
                defaultDni={dni}
                defaultRole={role}
                existingRecord={existingLicense}
                onSaved={() => fetchExistingLicense(dni)}
            />
        </div>
    );
}
