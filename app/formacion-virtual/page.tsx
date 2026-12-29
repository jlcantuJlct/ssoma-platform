"use client";

import { useState, useEffect, useRef } from "react";
import VoiceDictation from "@/components/VoiceDictation";
import ParticipantPhotoCapture from "@/components/ParticipantPhotoCapture";
import { useRouter } from "next/navigation";
import {
    BookOpen,
    UserCheck,
    ShieldAlert,
    ChevronRight,
    ChevronLeft,
    Loader2,
    IdCard,
    Briefcase,
    PenTool,
    Eraser,
    Phone,
    Mail,
    ShieldCheck,
    CheckCircle,
    QrCode,
    FileCheck2,
    Lock,
    Users,
    UserPlus,
    Camera,
    Clock,
    Award,
    LogOut,
    X,
} from "lucide-react";
import LicenciaInternaModal, {
    buildLicenseQrText,
    getLicenseQrImageUrl,
    toDisplayImageUrl,
} from "@/components/LicenciaInternaModal";
import {
    evaluateWorkerLicenseTrainings,
    isConductorOrOperador,
    REQUIRED_LICENSE_TRAININGS,
    normalizeText,
} from "@/lib/licenseRequirements";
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

type LoginStep = "dni" | "personnel_type" | "consent" | "register" | "photo_only";

interface CompletedCourseItem {
    id: number;
    title: string;
    score?: number;
    completedAt?: string;
    isActive: boolean;
}

export default function FormacionVirtualLogin() {
    const router = useRouter();
    const [name, setName] = useState("");
    const [dni, setDni] = useState("");
    const [role, setRole] = useState("Conductor operador");
    const [phone, setPhone] = useState("");
    const [email, setEmail] = useState("");
    const [userPhoto, setUserPhoto] = useState("");
    const [isValidated, setIsValidated] = useState(false);
    const [loading, setLoading] = useState(false);
    const [loadingTrainings, setLoadingTrainings] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");

    const [trainings, setTrainings] = useState<any[]>([]);
    const [allActiveTrainings, setAllActiveTrainings] = useState<any[]>([]);
    const [wantsLicenseCourses, setWantsLicenseCourses] = useState<boolean>(false);
    const [failedTrainings, setFailedTrainings] = useState<any[]>([]);
    const [passedTrainingIds, setPassedTrainingIds] = useState<number[]>([]);
    const [completedCourses, setCompletedCourses] = useState<CompletedCourseItem[]>([]);
    const [existingLicense, setExistingLicense] = useState<any>(null);
    const [showLicenseModal, setShowLicenseModal] = useState(false);
    const [showUpdatePhotoModal, setShowUpdatePhotoModal] = useState(false);
    const [tempPhoto, setTempPhoto] = useState("");
    const [savingPhoto, setSavingPhoto] = useState(false);

    const [isFetchingName, setIsFetchingName] = useState(false);

    // Declaración Jurada / Consentimiento de Datos Personales (solo se pide una vez por DNI)
    const [consentChecked, setConsentChecked] = useState(false);
    const [consentAccepted, setConsentAccepted] = useState(false);
    const [consentAcceptedAt, setConsentAcceptedAt] = useState<string>("");
    const [consentAlreadyOnFile, setConsentAlreadyOnFile] = useState(false);
    const [showConsentReviewModal, setShowConsentReviewModal] = useState(false);

    // Flujo de ingreso: DNI primero -> si ya existe perfil entra directo; si es nuevo pasa por Tipo -> Consentimiento -> Registro
    const [loginStep, setLoginStep] = useState<LoginStep>("dni");
    const [personnelType, setPersonnelType] = useState<"casa" | "nuevo" | "visita" | null>(null);
    const [checkingDni, setCheckingDni] = useState(false);
    const [identifyError, setIdentifyError] = useState("");
    const [returningProfile, setReturningProfile] = useState<any>(null);

    // Signature Pad State
    const signatureCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [hasSignature, setHasSignature] = useState(false);

    // Restaurar sesión activa si el participante regresa de ver un curso / resultado
    useEffect(() => {
        try {
            const savedDni = sessionStorage.getItem("vt_user_dni");
            const savedName = sessionStorage.getItem("vt_user_name");
            const savedRole = sessionStorage.getItem("vt_user_role") || "Conductor operador";
            const savedPhone = sessionStorage.getItem("vt_user_phone") || "";
            const savedEmail = sessionStorage.getItem("vt_user_email") || "";
            const savedPhoto = sessionStorage.getItem("vt_user_photo") || "";

            if (savedDni && savedName) {
                setDni(savedDni);
                setName(savedName);
                setRole(savedRole);
                setPhone(savedPhone);
                setEmail(savedEmail);
                setUserPhoto(savedPhoto);
                setIsValidated(true);
                fetchTrainings(savedName, savedRole, savedDni);
            }
        } catch (err) {
            console.error("Error restaurando sesión:", err);
        }
    }, []);

    const getCanvasCoordinates = (
        e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
    ) => {
        const canvas = signatureCanvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        if ("touches" in e && e.touches.length > 0) {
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

    const startDrawing = (
        e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
    ) => {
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

    const draw = (
        e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
    ) => {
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
            if (dni.length === 8 && !isValidated && loginStep !== "photo_only") {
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
    }, [dni, isValidated, loginStep]);

    const fetchExistingLicense = async (userDni: string) => {
        if (!userDni) return null;
        try {
            const resLic = await fetch("/api/virtual-training/licencias-internas");
            const dataLic = await resLic.json();
            if (dataLic.success && Array.isArray(dataLic.records)) {
                const match = dataLic.records.find(
                    (rec: any) => String(rec.dni || "").trim() === String(userDni).trim()
                );
                setExistingLicense(match || null);
                return match || null;
            }
        } catch (err) {
            console.error("Error fetching existing license:", err);
        }
        return null;
    };

    const fetchTrainings = async (
        validatedName: string,
        selectedRole: string,
        validatedDni?: string
    ) => {
        setLoadingTrainings(true);
        try {
            const targetDni = validatedDni || dni;
            const [res, resResults] = await Promise.all([
                fetch("/api/virtual-training"),
                fetch(
                    targetDni
                        ? `/api/virtual-training/results?userDni=${encodeURIComponent(targetDni)}`
                        : `/api/virtual-training/results?userName=${encodeURIComponent(validatedName)}`
                ),
            ]);

            const [data, dataResults] = await Promise.all([res.json(), resResults.json()]);

            if (targetDni) {
                fetchExistingLicense(targetDni);
            }

            const allTrainings = data.success && Array.isArray(data.trainings) ? data.trainings : [];
            const onlyActive = allTrainings.filter((t: any) => Boolean(t.is_active));
            setAllActiveTrainings(onlyActive);

            // Verificar si este usuario activó el acceso a cursos de Licencia Interna
            let storedWantsLic = false;
            try {
                if (targetDni) {
                    storedWantsLic =
                        localStorage.getItem(`vt_wants_license_${targetDni}`) === "1" ||
                        sessionStorage.getItem(`vt_wants_license_${targetDni}`) === "1";
                }
            } catch {}
            setWantsLicenseCourses(storedWantsLic);

            const isLicenseCourse = (t: any) => {
                const nt = normalizeText(t.title);
                const nc = normalizeText(t.category);
                return (
                    REQUIRED_LICENSE_TRAININGS.some((req) => req.matches(nt)) ||
                    nc.includes("conductor") ||
                    nc.includes("operador")
                );
            };

            const activeTrainings = onlyActive.filter((t: any) => {
                if (!t.category || t.category === "Todos") return true;
                if (t.category.includes("Todos") || t.category.includes(selectedRole)) return true;
                if (storedWantsLic && isLicenseCourse(t)) return true;
                return false;
            });
            setTrainings(activeTrainings);

            const resultsList =
                dataResults.success && Array.isArray(dataResults.results) ? dataResults.results : [];

            const failedList: any[] = [];
            const passedIds: number[] = [];
            const completedMap = new Map<number, CompletedCourseItem>();

            // Identificar cursos aprobados a partir de los resultados
            resultsList.forEach((r: any) => {
                const isPassed = r.passed === true || r.passed === 1 || r.passed === "1";
                if (isPassed) {
                    const tid = Number(r.training_id);
                    if (!passedIds.includes(tid)) {
                        passedIds.push(tid);
                    }
                    const matchingTraining = allTrainings.find((t: any) => Number(t.id) === tid);
                    const existingEntry = completedMap.get(tid);
                    if (!existingEntry) {
                        completedMap.set(tid, {
                            id: tid,
                            title: matchingTraining?.title || r.training_title || `Curso #${tid}`,
                            score: typeof r.score === "number" ? r.score : Number(r.score) || undefined,
                            completedAt: r.created_at || "",
                            isActive: Boolean(matchingTraining?.is_active),
                        });
                    }
                }
            });

            // Identificar cursos activos desaprobados (sin ningún intento aprobado)
            activeTrainings.forEach((t: any) => {
                const tid = Number(t.id);
                if (!passedIds.includes(tid)) {
                    const userAttempts = resultsList.filter((r: any) => Number(r.training_id) === tid);
                    if (userAttempts.length > 0) {
                        failedList.push(t);
                    }
                }
            });

            setPassedTrainingIds(passedIds);
            setFailedTrainings(failedList);
            setCompletedCourses(Array.from(completedMap.values()));
        } catch (error) {
            console.error("Error cargando capacitaciones:", error);
        } finally {
            setLoadingTrainings(false);
        }
    };

    const completeReturningLogin = async (profile: any, photoToUse: string) => {
        const upperName = String(profile.user_name || name).toUpperCase().trim();
        const cleanDni = String(profile.user_dni || dni).trim();
        const savedRole = profile.user_position || role || "Conductor operador";
        const savedPhone = profile.user_phone || phone || "";
        const savedEmail = profile.user_email || email || "";
        const savedSignature = profile.user_signature || "";
        const savedPersonnelType = profile.personnel_type === "nuevo" ? "nuevo" : "casa";

        // Registrar el nuevo ingreso para trazabilidad F-SIG-056 reutilizando los datos guardados
        try {
            const regRes = await fetch("/api/virtual-training/registrations", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    userName: upperName,
                    userDni: cleanDni,
                    userPosition: savedRole,
                    userPhone: savedPhone,
                    userEmail: savedEmail,
                    userSignature: savedSignature,
                    userPhoto: photoToUse,
                    consentAccepted: true,
                    consentAcceptedAt: profile.consent_accepted_at || new Date().toISOString(),
                    consentVersion: DATA_CONSENT_VERSION,
                    consentText: DATA_CONSENT_FULL_TEXT,
                    personnelType: savedPersonnelType,
                }),
            });
            const regData = await regRes.json();
            if (regData.success && regData.id) {
                sessionStorage.setItem("vt_registration_id", String(regData.id));
            }
        } catch (err) {
            console.error("Error registrando reingreso:", err);
        }

        setName(upperName);
        setDni(cleanDni);
        setRole(savedRole);
        setPhone(savedPhone);
        setEmail(savedEmail);
        setUserPhoto(photoToUse);

        sessionStorage.setItem("vt_user_name", upperName);
        sessionStorage.setItem("vt_user_dni", cleanDni);
        sessionStorage.setItem("vt_user_role", savedRole);
        sessionStorage.setItem("vt_user_phone", savedPhone);
        if (savedEmail) {
            sessionStorage.setItem("vt_user_email", savedEmail);
        } else {
            sessionStorage.removeItem("vt_user_email");
        }
        if (savedSignature) {
            sessionStorage.setItem("vt_user_signature", savedSignature);
        }
        if (photoToUse) {
            sessionStorage.setItem("vt_user_photo", photoToUse);
        } else {
            sessionStorage.removeItem("vt_user_photo");
        }

        setIsValidated(true);
        fetchTrainings(upperName, savedRole, cleanDni);
    };

    // Paso 1: Verificar DNI (si ya registró sus datos antes, ingresa directo solo con DNI)
    const handleDniContinue = async (e: React.FormEvent) => {
        e.preventDefault();
        setIdentifyError("");
        const cleanDni = dni.trim();
        if (cleanDni.length !== 8) {
            setIdentifyError("Ingrese un número de DNI válido de 8 dígitos.");
            return;
        }
        setCheckingDni(true);
        try {
            const res = await fetch(
                `/api/virtual-training/registrations?checkConsentDni=${encodeURIComponent(cleanDni)}`
            );
            const data = await res.json();

            if (data.success && data.hasProfile && data.profile) {
                const prof = data.profile;
                setReturningProfile(prof);
                setName(prof.user_name || "");
                setRole(prof.user_position || "Conductor operador");
                setPhone(prof.user_phone || "");
                setEmail(prof.user_email || "");
                setPersonnelType(prof.personnel_type === "nuevo" ? "nuevo" : "casa");
                setConsentAccepted(true);
                setConsentChecked(true);
                setConsentAlreadyOnFile(true);
                setConsentAcceptedAt(prof.consent_accepted_at || "");

                if (prof.user_photo && String(prof.user_photo).trim()) {
                    await completeReturningLogin(prof, prof.user_photo);
                } else {
                    // Usuario registrado antes de agregar la foto: pedir solo su foto una única vez
                    setUserPhoto("");
                    setLoginStep("photo_only");
                }
                return;
            }

            // Primera vez (sin perfil completo previo): continuar al registro inicial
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

            // Si tiene algún dato parcial guardado, precargarlo
            if (data.success && data.profile) {
                if (data.profile.user_name && !name) setName(data.profile.user_name);
                if (data.profile.user_position) setRole(data.profile.user_position);
                if (data.profile.user_phone) setPhone(data.profile.user_phone);
                if (data.profile.user_email) setEmail(data.profile.user_email);
                if (data.profile.user_photo) setUserPhoto(data.profile.user_photo);
            }

            setLoginStep("personnel_type");
        } catch (err) {
            console.error("Error verificando DNI:", err);
            setConsentAccepted(false);
            setConsentAlreadyOnFile(false);
            setLoginStep("personnel_type");
        } finally {
            setCheckingDni(false);
        }
    };

    const handlePersonnelTypeContinue = (e: React.FormEvent) => {
        e.preventDefault();
        setIdentifyError("");
        if (!personnelType) {
            setIdentifyError("Seleccione si es Personal de Casa, Personal Nuevo o Personal de Trabajos Especializados / Visita.");
            return;
        }
        if (consentAccepted) {
            setLoginStep("register");
        } else {
            setLoginStep("consent");
        }
    };

    const handleAcceptConsent = () => {
        if (!consentChecked) return;
        const nowIso = new Date().toISOString();
        setConsentAcceptedAt(nowIso);
        setConsentAccepted(true);
        setLoginStep("register");
    };

    const handlePhotoOnlySubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg("");
        if (!userPhoto) {
            setErrorMsg("Por favor, tómese una foto o suba una imagen antes de continuar.");
            return;
        }
        setLoading(true);
        try {
            // Guardar la foto en todos los registros previos de este DNI
            await fetch("/api/virtual-training/registrations", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    userDni: dni.trim(),
                    userPhoto,
                }),
            });
            await completeReturningLogin(returningProfile || { user_name: name, user_dni: dni, user_position: role, user_phone: phone, user_email: email }, userPhoto);
        } catch (err) {
            console.error("Error guardando foto:", err);
            setErrorMsg("No se pudo guardar su foto. Intente nuevamente.");
        } finally {
            setLoading(false);
        }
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
        if (!userPhoto) {
            setErrorMsg("Por favor, tómese una foto con la cámara o suba una foto antes de continuar.");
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
                body: JSON.stringify({ fullName: name, dni, personnelType: personnelType || "casa" }),
            });
            const data = await res.json();

            if (data.success && data.valid) {
                const signatureDataUrl = signatureCanvasRef.current?.toDataURL("image/png") || "";
                const upperName = name.toUpperCase().trim();
                const finalConsentAt = consentAcceptedAt || new Date().toISOString();

                // Registrar ingreso del trabajador (con foto, firma y declaración jurada) para F-SIG-056 y respaldo de datos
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
                            userPhoto,
                            consentAccepted: true,
                            consentAcceptedAt: finalConsentAt,
                            consentVersion: DATA_CONSENT_VERSION,
                            consentText: DATA_CONSENT_FULL_TEXT,
                            personnelType: personnelType || "casa",
                        }),
                    });
                    const regData = await regRes.json();
                    if (regData.success && regData.id) {
                        sessionStorage.setItem("vt_registration_id", String(regData.id));
                        // Subir PDF a Google Drive SOLO la primera vez que el participante acepta
                        const needsDriveUpload =
                            !consentAlreadyOnFile && !regData.alreadyConsented && !regData.consentDriveUrl;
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
                if (userPhoto) {
                    sessionStorage.setItem("vt_user_photo", userPhoto);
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

    const handleSaveUpdatedPhoto = async () => {
        if (!tempPhoto) return;
        setSavingPhoto(true);
        try {
            const regId = sessionStorage.getItem("vt_registration_id");
            await fetch("/api/virtual-training/registrations", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id: regId ? Number(regId) : undefined,
                    userDni: dni,
                    userPhoto: tempPhoto,
                }),
            });
            setUserPhoto(tempPhoto);
            sessionStorage.setItem("vt_user_photo", tempPhoto);
            setShowUpdatePhotoModal(false);
        } catch (err) {
            console.error("Error actualizando foto:", err);
        } finally {
            setSavingPhoto(false);
        }
    };

    const handleLogout = () => {
        setIsValidated(false);
        setHasSignature(false);
        setConsentAccepted(false);
        setConsentChecked(false);
        setConsentAcceptedAt("");
        setConsentAlreadyOnFile(false);
        setPersonnelType(null);
        setLoginStep("dni");
        setReturningProfile(null);
        setDni("");
        setName("");
        setPhone("");
        setEmail("");
        setUserPhoto("");
        setTrainings([]);
        setFailedTrainings([]);
        setPassedTrainingIds([]);
        setCompletedCourses([]);
        setExistingLicense(null);
        setErrorMsg("");
        setIdentifyError("");
        sessionStorage.removeItem("vt_user_name");
        sessionStorage.removeItem("vt_user_dni");
        sessionStorage.removeItem("vt_user_role");
        sessionStorage.removeItem("vt_user_signature");
        sessionStorage.removeItem("vt_user_photo");
        sessionStorage.removeItem("vt_registration_id");
        sessionStorage.removeItem("vt_user_phone");
        sessionStorage.removeItem("vt_user_email");
    };

    // ==================== PANTALLA 1: INGRESO SOLO CON DNI ====================
    if (!isValidated && loginStep === "dni") {
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
                <div className="max-w-md w-full bg-white rounded-2xl shadow-xl overflow-hidden border border-slate-200">
                    <div className="bg-indigo-700 p-7 text-center">
                        <div className="bg-white/20 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-3">
                            <BookOpen className="text-white w-8 h-8" />
                        </div>
                        <p className="text-indigo-200 text-[11px] font-bold uppercase tracking-widest mb-1">
                            SCHOOL SSOMA — Plataforma de Capacitación
                        </p>
                        <h1 className="text-xl font-black text-white">Portal de Formación</h1>
                        <p className="text-indigo-100 text-xs mt-1.5">
                            Ingrese su número de DNI para acceder a sus capacitaciones.
                        </p>
                    </div>

                    <form onSubmit={handleDniContinue} className="p-6 sm:p-7 space-y-5">
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                                Número de DNI
                            </label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                    <IdCard className="h-5 w-5 text-slate-400" />
                                </div>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    required
                                    autoFocus
                                    value={dni}
                                    onChange={(e) => {
                                        setIdentifyError("");
                                        setDni(e.target.value.replace(/[^0-9]/g, ""));
                                    }}
                                    maxLength={8}
                                    className="block w-full pl-11 pr-20 py-3.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 outline-none font-bold text-lg tracking-wider"
                                    placeholder="Ej: 72345678"
                                />
                                <div className="absolute right-2 top-1/2 -translate-y-1/2">
                                    <VoiceDictation
                                        onResult={(text) => setDni(text.replace(/[^0-9]/g, ""))}
                                        onClear={() => setDni("")}
                                    />
                                </div>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-2">
                                Si ya se registró anteriormente, ingresará directamente solo con su DNI. Si es su primera vez, registrará sus datos por única vez.
                            </p>
                        </div>

                        {identifyError && (
                            <div className="bg-red-50 text-red-700 p-3 rounded-lg flex items-start text-xs font-semibold">
                                <ShieldAlert className="w-4 h-4 mr-2 shrink-0 mt-0.5" />
                                {identifyError}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={checkingDni}
                            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-sm disabled:opacity-60 cursor-pointer"
                        >
                            {checkingDni ? (
                                <>
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                    <span>Verificando DNI...</span>
                                </>
                            ) : (
                                <>
                                    <span>Ingresar</span>
                                    <ChevronRight className="w-5 h-5" />
                                </>
                            )}
                        </button>
                    </form>
                </div>
            </div>
        );
    }

    // ==================== PANTALLA 1B: FOTO ÚNICA PARA USUARIO YA REGISTRADO SIN FOTO ====================
    if (!isValidated && loginStep === "photo_only") {
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
                <div className="max-w-md w-full bg-white rounded-2xl shadow-xl overflow-hidden border border-slate-200">
                    <div className="bg-indigo-700 p-6 text-center">
                        <div className="bg-white/20 w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-3">
                            <Camera className="text-white w-7 h-7" />
                        </div>
                        <p className="text-indigo-200 text-[11px] font-bold uppercase tracking-widest mb-1">
                            Actualización Única de Perfil
                        </p>
                        <h1 className="text-lg font-black text-white">Agrega tu Foto de Perfil</h1>
                        <p className="text-indigo-100 text-xs mt-1">
                            Bienvenido, <span className="font-bold">{name.toUpperCase()}</span> (DNI: {dni})
                        </p>
                    </div>

                    <form onSubmit={handlePhotoOnlySubmit} className="p-6 space-y-5">
                        <ParticipantPhotoCapture value={userPhoto} onChange={setUserPhoto} required />

                        {errorMsg && (
                            <div className="bg-red-50 text-red-700 p-3 rounded-lg flex items-start text-xs font-semibold">
                                <ShieldAlert className="w-4 h-4 mr-2 shrink-0 mt-0.5" />
                                {errorMsg}
                            </div>
                        )}

                        <div className="flex flex-col gap-2.5">
                            <button
                                type="submit"
                                disabled={loading || !userPhoto}
                                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="w-5 h-5 animate-spin" />
                                        <span>Guardando...</span>
                                    </>
                                ) : (
                                    <>
                                        <span>Guardar Foto e Ingresar</span>
                                        <ChevronRight className="w-5 h-5" />
                                    </>
                                )}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setErrorMsg("");
                                    setLoginStep("dni");
                                }}
                                className="w-full text-xs font-semibold text-slate-500 hover:text-slate-700 py-2"
                            >
                                Cambiar de DNI
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        );
    }

    // ==================== PANTALLA 2: TIPO DE PERSONAL (SOLO PRIMER INGRESO) ====================
    if (!isValidated && loginStep === "personnel_type") {
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
                <div className="max-w-lg w-full bg-white rounded-2xl shadow-xl overflow-hidden border border-slate-200">
                    <div className="bg-indigo-700 p-6 sm:p-7 text-center">
                        <div className="bg-white/20 w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-3">
                            <UserPlus className="text-white w-7 h-7" />
                        </div>
                        <p className="text-indigo-200 text-[11px] font-bold uppercase tracking-widest mb-1">
                            Registro por Primera Vez — DNI: {dni}
                        </p>
                        <h1 className="text-xl font-black text-white">Tipo de Personal</h1>
                        <p className="text-indigo-100 text-xs mt-1.5">
                            Seleccione su tipo de ingreso para completar su registro único.
                        </p>
                    </div>

                    <form onSubmit={handlePersonnelTypeContinue} className="p-6 sm:p-7 space-y-4">
                        <div className="grid grid-cols-1 gap-3">
                            <button
                                type="button"
                                onClick={() => {
                                    setIdentifyError("");
                                    setPersonnelType("casa");
                                }}
                                className={`w-full text-left p-4 rounded-2xl border-2 transition-all flex items-start gap-3.5 cursor-pointer ${
                                    personnelType === "casa"
                                        ? "border-indigo-600 bg-indigo-50/70 shadow-sm"
                                        : "border-slate-200 hover:border-indigo-300"
                                }`}
                            >
                                <div
                                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                        personnelType === "casa"
                                            ? "bg-indigo-600 text-white"
                                            : "bg-indigo-100 text-indigo-700"
                                    }`}
                                >
                                    <Users className="w-5 h-5" />
                                </div>
                                <div className="flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <h2 className="text-sm sm:text-base font-black text-slate-800">
                                            Personal de Casa
                                        </h2>
                                        {personnelType === "casa" && (
                                            <CheckCircle className="w-5 h-5 text-indigo-600 shrink-0" />
                                        )}
                                    </div>
                                    <p className="text-xs text-slate-600 mt-0.5">
                                        Personal activo que figura en la relación oficial del{" "}
                                        <strong>SCTR</strong>.
                                    </p>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    setIdentifyError("");
                                    setPersonnelType("nuevo");
                                }}
                                className={`w-full text-left p-4 rounded-2xl border-2 transition-all flex items-start gap-3.5 cursor-pointer ${
                                    personnelType === "nuevo"
                                        ? "border-emerald-600 bg-emerald-50/70 shadow-sm"
                                        : "border-slate-200 hover:border-emerald-300"
                                }`}
                            >
                                <div
                                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                        personnelType === "nuevo"
                                            ? "bg-emerald-600 text-white"
                                            : "bg-emerald-100 text-emerald-700"
                                    }`}
                                >
                                    <UserPlus className="w-5 h-5" />
                                </div>
                                <div className="flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <h2 className="text-sm sm:text-base font-black text-slate-800">
                                            Personal Nuevo (Nuevo Ingreso o Reingreso)
                                        </h2>
                                        {personnelType === "nuevo" && (
                                            <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                                        )}
                                    </div>
                                    <p className="text-xs text-slate-600 mt-0.5">
                                        Personal de nuevo ingreso o reingreso que{" "}
                                        <strong>aún no figura en el SCTR</strong>.
                                    </p>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    setIdentifyError("");
                                    setPersonnelType("visita");
                                    setRole("Personal de trabajos especializados o visita");
                                }}
                                className={`w-full text-left p-4 rounded-2xl border-2 transition-all flex items-start gap-3.5 cursor-pointer ${
                                    personnelType === "visita"
                                        ? "border-sky-600 bg-sky-50/70 shadow-sm"
                                        : "border-slate-200 hover:border-sky-300"
                                }`}
                            >
                                <div
                                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                        personnelType === "visita"
                                            ? "bg-sky-600 text-white"
                                            : "bg-sky-100 text-sky-700"
                                    }`}
                                >
                                    <Briefcase className="w-5 h-5" />
                                </div>
                                <div className="flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <h2 className="text-sm sm:text-base font-black text-slate-800">
                                            Personal de Trabajos Especializados o Visita
                                        </h2>
                                        {personnelType === "visita" && (
                                            <CheckCircle className="w-5 h-5 text-sky-600 shrink-0" />
                                        )}
                                    </div>
                                    <p className="text-xs text-slate-600 mt-0.5">
                                        Personal externo para{" "}
                                        <strong>trabajos especializados o visita temporal</strong>.
                                    </p>
                                </div>
                            </button>
                        </div>

                        {identifyError && (
                            <div className="bg-red-50 text-red-700 p-3 rounded-lg flex items-start text-xs font-semibold">
                                <ShieldAlert className="w-4 h-4 mr-2 shrink-0 mt-0.5" />
                                {identifyError}
                            </div>
                        )}

                        <div className="flex items-center gap-2.5 pt-1">
                            <button
                                type="button"
                                onClick={() => {
                                    setIdentifyError("");
                                    setLoginStep("dni");
                                }}
                                className="px-4 py-3.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-sm hover:bg-slate-100 transition-colors flex items-center gap-1 cursor-pointer"
                            >
                                <ChevronLeft className="w-4 h-4" />
                                Atrás
                            </button>
                            <button
                                type="submit"
                                className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                            >
                                <span>Continuar</span>
                                <ChevronRight className="w-5 h-5" />
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        );
    }

    // ==================== PANTALLA 3: DECLARACIÓN JURADA (SOLO PRIMER INGRESO) ====================
    if (!isValidated && loginStep === "consent") {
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
                                {[
                                    "DNI",
                                    "Apellidos y Nombres",
                                    "Puesto / Área",
                                    "Celular",
                                    "Correo Electrónico",
                                    "Fotografía",
                                    "Firma Digital",
                                ].map((item) => (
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
                                    ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-md cursor-pointer"
                                    : "bg-slate-200 text-slate-400 cursor-not-allowed"
                            }`}
                        >
                            <CheckCircle className="w-5 h-5" />
                            <span>Yo Acepto — Continuar al Registro</span>
                        </button>

                        <p className="text-[11px] text-center text-slate-400 mt-3">
                            Al hacer clic en &ldquo;Yo Acepto&rdquo;, su consentimiento quedará registrado con fecha y hora exacta ({DATA_CONSENT_VERSION}).
                        </p>
                    </div>
                </div>
            </div>
        );
    }

    // ==================== PANTALLA 4: REGISTRO COMPLETO (SOLO PRIMER INGRESO) ====================
    if (!isValidated) {
        const consentDt = formatConsentDateTime(consentAcceptedAt);
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
                <div className="max-w-md w-full bg-white rounded-2xl shadow-xl overflow-hidden border border-slate-100">
                    <div className="bg-indigo-700 p-7 text-center">
                        <div className="bg-white/20 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-3">
                            <BookOpen className="text-white w-8 h-8" />
                        </div>
                        <h1 className="text-2xl font-black text-white">SCHOOL SSOMA</h1>
                        <p className="text-indigo-100 text-sm mt-1">
                            Registro Único del Participante
                        </p>
                    </div>

                    <div className="p-6 sm:p-8">
                        <div className="mb-3 bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between gap-2">
                            <div className="flex items-start gap-2 min-w-0">
                                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                <div className="text-xs text-emerald-900 leading-tight">
                                    <p className="font-bold">
                                        {consentAlreadyOnFile
                                            ? "Declaración Jurada ya registrada"
                                            : "Declaración Jurada: YO ACEPTO"}
                                    </p>
                                    <p className="text-[11px] text-emerald-700 mt-0.5">{consentDt.full}</p>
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

                        <div
                            className={`mb-5 rounded-xl px-3 py-2.5 border flex items-center justify-between gap-2 text-xs ${
                                personnelType === "nuevo"
                                    ? "bg-amber-50 border-amber-200 text-amber-900"
                                    : personnelType === "visita"
                                        ? "bg-sky-50 border-sky-200 text-sky-900"
                                        : "bg-indigo-50 border-indigo-200 text-indigo-900"
                            }`}
                        >
                            <div className="flex items-center gap-2 min-w-0">
                                {personnelType === "nuevo" ? (
                                    <UserPlus className="w-4 h-4 text-amber-600 shrink-0" />
                                ) : personnelType === "visita" ? (
                                    <Briefcase className="w-4 h-4 text-sky-600 shrink-0" />
                                ) : (
                                    <Users className="w-4 h-4 text-indigo-600 shrink-0" />
                                )}
                                <span className="font-bold truncate">
                                    {personnelType === "nuevo"
                                        ? "Personal Nuevo (Nuevo Ingreso / Reingreso)"
                                        : personnelType === "visita"
                                            ? "Personal de Trabajos Especializados o Visita"
                                            : "Personal de Casa (Activo SCTR)"}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setLoginStep("personnel_type");
                                    setErrorMsg("");
                                }}
                                className="text-[11px] font-bold underline shrink-0"
                            >
                                Cambiar
                            </button>
                        </div>

                        <form onSubmit={handleValidate}>
                            <label className="block text-sm font-bold text-slate-700 mb-2">
                                Número de DNI
                            </label>
                            <div className="relative mb-4">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <IdCard className="h-5 w-5 text-slate-400" />
                                </div>
                                <input
                                    name="dni"
                                    type="text"
                                    required
                                    value={dni}
                                    onChange={(e) => setDni(e.target.value.replace(/[^0-9]/g, ""))}
                                    maxLength={8}
                                    className="block w-full pl-10 pr-20 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 outline-none"
                                    placeholder="Ej: 72345678"
                                />
                                <div className="absolute right-2 top-1/2 -translate-y-1/2">
                                    <VoiceDictation
                                        onResult={(text) => setDni(text.replace(/[^0-9]/g, ""))}
                                        onClear={() => setDni("")}
                                    />
                                </div>
                            </div>

                            <label className="block text-sm font-bold text-slate-700 mb-2">
                                Apellidos y Nombres
                            </label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    {isFetchingName ? (
                                        <Loader2 className="h-5 w-5 text-indigo-500 animate-spin" />
                                    ) : (
                                        <UserCheck className="h-5 w-5 text-slate-400" />
                                    )}
                                </div>
                                <input
                                    name="name"
                                    type="text"
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="block w-full pl-10 pr-20 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 outline-none uppercase"
                                    placeholder={
                                        isFetchingName ? "Buscando nombre..." : "Ej: PEREZ GOMEZ JUAN"
                                    }
                                    disabled={isFetchingName}
                                />
                                <div className="absolute right-2 top-1/2 -translate-y-1/2">
                                    <VoiceDictation
                                        onResult={(text) => setName(name ? name + " " + text : text)}
                                        onClear={() => setName("")}
                                    />
                                </div>
                            </div>
                            <p className="text-xs text-slate-500 mt-2 mb-4">
                                {personnelType === "nuevo"
                                    ? "Ingrese sus apellidos y nombres completos según su DNI (Nuevo Ingreso / Reingreso — no requiere SCTR)."
                                    : personnelType === "visita"
                                        ? "Ingrese sus apellidos y nombres completos según su DNI (Trabajos Especializados o Visita — no requiere SCTR de CASA)."
                                        : "Debe coincidir con la lista oficial (SCTR)."}
                            </p>

                            <label className="block text-sm font-bold text-slate-700 mb-2">
                                Seleccione su Puesto / Área
                            </label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Briefcase className="h-5 w-5 text-slate-400" />
                                </div>
                                <select
                                    name="role"
                                    required
                                    value={role}
                                    onChange={(e) => setRole(e.target.value)}
                                    className="block w-full pl-10 pr-3 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 outline-none bg-white appearance-none"
                                >
                                    <option value="Conductor operador">Conductor operador</option>
                                    <option value="Trabajador administrativo">Trabajador administrativo</option>
                                    <option value="Trabajador de obras de arte">Trabajador de obras de arte</option>
                                    <option value="Trabajador de Planta de concreto">
                                        Trabajador de Planta de concreto
                                    </option>
                                    <option value="Trabajador de planta de asfalto">
                                        Trabajador de planta de asfalto
                                    </option>
                                    <option value="Trabajador de Planta agregados">
                                        Trabajador de Planta agregados
                                    </option>
                                    <option value="Trabajador de equipos">Trabajador de equipos</option>
                                    <option value="Trabajador de maestranza">Trabajador de maestranza</option>
                                    <option value="Trabajador de almacen">Trabajador de almacen</option>
                                    <option value="Trabajador de laboratorio">Trabajador de laboratorio</option>
                                    <option value="Trabajador de mantenimiento de campamento">
                                        Trabajador de mantenimiento de campamento
                                    </option>
                                    <option value="Trabajador de SSOMA">Trabajador de SSOMA</option>
                                    <option value="Sub comite">Sub comite</option>
                                    <option value="Brigadistas">Brigadistas</option>
                                    <option value="Personal de trabajos especializados o visita">
                                        Personal de trabajos especializados o visita
                                    </option>
                                </select>
                            </div>

                            <label className="block text-sm font-bold text-slate-700 mt-4 mb-2">
                                Número de Celular
                            </label>
                            <div className="relative mb-4">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Phone className="h-5 w-5 text-slate-400" />
                                </div>
                                <input
                                    name="phone"
                                    type="tel"
                                    required
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ""))}
                                    maxLength={15}
                                    className="block w-full pl-10 pr-20 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 outline-none"
                                    placeholder="Ej: 987654321"
                                />
                                <div className="absolute right-2 top-1/2 -translate-y-1/2">
                                    <VoiceDictation
                                        onResult={(text) => setPhone(text.replace(/[^0-9]/g, ""))}
                                        onClear={() => setPhone("")}
                                    />
                                </div>
                            </div>

                            <label className="block text-sm font-bold text-slate-700 mb-2">
                                Correo Electrónico{" "}
                                <span className="text-xs font-normal text-slate-400">(Opcional)</span>
                            </label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Mail className="h-5 w-5 text-slate-400" />
                                </div>
                                <input
                                    name="email"
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="block w-full pl-10 pr-3 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 outline-none"
                                    placeholder="Ej: correo@ejemplo.com"
                                />
                            </div>

                            {/* Foto del Participante (Cámara o Subir Archivo) */}
                            <div className="mt-5">
                                <ParticipantPhotoCapture
                                    value={userPhoto}
                                    onChange={setUserPhoto}
                                    required
                                />
                            </div>

                            {/* Firma Digital */}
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
                                className="w-full mt-6 bg-indigo-600 text-white font-bold py-3.5 rounded-xl hover:bg-indigo-700 transition-colors flex items-center justify-center cursor-pointer"
                            >
                                {loading ? (
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                ) : (
                                    "Ingresar a Capacitación"
                                )}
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

    // ==================== PORTAL DE FORMACIÓN (USUARIO AUTENTICADO) ====================
    const handleToggleLicenseCourses = () => {
        const next = !wantsLicenseCourses;
        setWantsLicenseCourses(next);
        try {
            if (dni) {
                localStorage.setItem(`vt_wants_license_${dni}`, next ? "1" : "0");
                sessionStorage.setItem(`vt_wants_license_${dni}`, next ? "1" : "0");
            }
        } catch {}

        const isLicenseCourse = (t: any) => {
            const nt = normalizeText(t.title);
            const nc = normalizeText(t.category);
            return (
                REQUIRED_LICENSE_TRAININGS.some((req) => req.matches(nt)) ||
                nc.includes("conductor") ||
                nc.includes("operador")
            );
        };

        const updated = allActiveTrainings.filter((t: any) => {
            if (!t.category || t.category === "Todos") return true;
            if (t.category.includes("Todos") || t.category.includes(role)) return true;
            if (next && isLicenseCourse(t)) return true;
            return false;
        });
        setTrainings(updated);
    };

    const pendingTrainings = trainings.filter(
        (t) => !passedTrainingIds.includes(Number(t.id))
    );
    const displayPhoto =
        userPhoto || (existingLicense?.foto_url ? toDisplayImageUrl(existingLicense.foto_url) : "");
    const initials = name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0] || "")
        .join("")
        .toUpperCase();

    const startCourse = async (trainingId: number, trainingTitle: string) => {
        const regId = sessionStorage.getItem("vt_registration_id");
        if (regId) {
            try {
                await fetch("/api/virtual-training/registrations", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        id: Number(regId),
                        trainingId,
                        trainingTitle,
                    }),
                });
            } catch (err) {
                console.error("Error actualizando curso en registro:", err);
            }
        }
        router.push(`/formacion-virtual/${trainingId}/watch`);
    };

    return (
        <div className="min-h-screen bg-slate-50 p-4 md:p-8">
            <div className="max-w-5xl mx-auto">
                {/* Encabezado superior con Foto, Nombre, DNI y Cerrar Sesión */}
                <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 sm:p-5 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                        <div className="relative shrink-0">
                            {displayPhoto ? (
                                <img
                                    src={displayPhoto}
                                    alt={name}
                                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-indigo-200 shadow-sm"
                                />
                            ) : (
                                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-indigo-100 text-indigo-700 font-black text-xl flex items-center justify-center border-2 border-indigo-200">
                                    {initials || "U"}
                                </div>
                            )}
                            <button
                                type="button"
                                onClick={() => {
                                    setTempPhoto(userPhoto || "");
                                    setShowUpdatePhotoModal(true);
                                }}
                                title="Cambiar foto de perfil"
                                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center shadow-md border-2 border-white transition-colors cursor-pointer"
                            >
                                <Camera className="w-3.5 h-3.5" />
                            </button>
                        </div>

                        <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                                Portal de Formación — SCHOOL SSOMA
                            </p>
                            <h1 className="text-lg sm:text-2xl font-black text-slate-800 truncate">
                                {name.toUpperCase()}
                            </h1>
                            <div className="flex flex-wrap items-center gap-2 mt-1">
                                <span className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-700 text-xs font-bold px-2.5 py-1 rounded-lg border border-slate-200">
                                    <IdCard className="w-3.5 h-3.5 text-indigo-600" />
                                    DNI: {dni}
                                </span>
                                {role && (
                                    <span className="inline-flex items-center gap-1.5 bg-indigo-50 text-indigo-700 text-xs font-semibold px-2.5 py-1 rounded-lg border border-indigo-100">
                                        <Briefcase className="w-3.5 h-3.5" />
                                        {role}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!isConductorOrOperador(role) && (
                            <button
                                type="button"
                                onClick={handleToggleLicenseCourses}
                                className={`inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                                    wantsLicenseCourses
                                        ? "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100"
                                        : "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100"
                                }`}
                                title="Habilitar los cursos de conducción segura para tramitar Licencia Interna"
                            >
                                <ShieldCheck className="w-4 h-4" />
                                {wantsLicenseCourses ? "Cursos de Licencia Activos ✓" : "Cursos para Licencia Interna"}
                            </button>
                        )}
                        <button
                            onClick={handleLogout}
                            className="inline-flex items-center justify-center gap-2 text-sm font-bold text-red-600 hover:bg-red-50 border border-red-200 px-4 py-2.5 rounded-xl transition-colors shrink-0 cursor-pointer"
                        >
                            <LogOut className="w-4 h-4" />
                            Cerrar Sesión
                        </button>
                    </div>
                </div>

                {/* Estado de Carga: "Espere un momento..." */}
                {loadingTrainings ? (
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm py-20 px-6 flex flex-col items-center justify-center text-center">
                        <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                            <Loader2 className="w-9 h-9 animate-spin" />
                        </div>
                        <h2 className="text-xl sm:text-2xl font-black text-slate-800">
                            Espere un momento...
                        </h2>
                        <p className="text-sm text-slate-500 mt-1.5 max-w-md">
                            Estamos cargando sus cursos pendientes y sus cursos desarrollados.
                        </p>
                    </div>
                ) : (
                    <>
                        {/* Banner de Licencia Interna (F-OP-022): solo para conductores/operadores o personal que activó cursos de licencia */}
                        {(() => {
                            const isDriver =
                                wantsLicenseCourses ||
                                isConductorOrOperador(
                                    role,
                                    completedCourses.map((c) => c.title)
                                );
                            if (!isDriver && !existingLicense) return null;

                            const licenseEval = evaluateWorkerLicenseTrainings(
                                { dni, apellidos_nombres: name },
                                completedCourses.map((c) => ({
                                    training_id: c.id,
                                    training_title: c.title,
                                    score: c.score,
                                    passed: true,
                                    created_at: c.date,
                                    user_dni: dni,
                                    user_name: name,
                                }))
                            );
                            const completedReqCount = licenseEval.requirements.filter((r) => r.completed).length;

                            if (licenseEval.can_generate_license || existingLicense) {
                                return (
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
                                                        : "¡Completaste las 4 capacitaciones obligatorias!"}
                                                </h3>
                                                <p className="text-xs text-slate-600 mt-0.5">
                                                    {existingLicense
                                                        ? `Estatus: ${existingLicense.estatus || "VIGENTE"} | Revalidación: ${existingLicense.fecha_revalidacion || "Pendiente"}. Puedes actualizar fechas, foto, licencia o DNI si renovaste.`
                                                        : "Ya puedes completar tus datos de licencia interna, foto, imágenes de licencia/DNI y generar tu código QR."}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                                            {existingLicense && (
                                                <a
                                                    href={getLicenseQrImageUrl(
                                                        existingLicense.qr_data || buildLicenseQrText(existingLicense),
                                                        500
                                                    )}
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
                                                className="inline-flex items-center gap-1.5 bg-violet-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold hover:bg-violet-700 shadow-sm cursor-pointer"
                                            >
                                                <ShieldCheck className="w-4 h-4" />
                                                {existingLicense
                                                    ? "Actualizar / Renovar Licencia"
                                                    : "Completar Datos de la Licencia"}
                                            </button>
                                        </div>
                                    </div>
                                );
                            }

                            if (completedReqCount > 0) {
                                return (
                                    <div className="mb-8 bg-amber-50 border border-amber-200 rounded-2xl p-4 shadow-sm">
                                        <p className="text-xs font-black text-amber-900 uppercase tracking-wide">
                                            Requisitos para Licencia Interna ({completedReqCount}/4 capacitaciones aprobadas)
                                        </p>
                                        <p className="text-xs text-amber-800 mt-1">
                                            Al aprobar las 4 capacitaciones obligatorias se habilitará el formulario para llenar tus datos de licencia. Pendientes:
                                        </p>
                                        <ul className="list-disc pl-5 mt-1.5 text-xs font-semibold text-amber-900 space-y-0.5">
                                            {licenseEval.missing_trainings.map((m, idx) => (
                                                <li key={idx}>{m}</li>
                                            ))}
                                        </ul>
                                    </div>
                                );
                            }

                            return null;
                        })()}

                        {/* Alerta de Cursos Desaprobados */}
                        {failedTrainings.length > 0 && (
                            <div className="mb-8 bg-red-600 text-white p-6 rounded-2xl shadow-lg border border-red-700 flex items-start">
                                <ShieldAlert className="w-10 h-10 mr-4 shrink-0" />
                                <div>
                                    <h3 className="font-black text-xl mb-1">¡Atención! Rendimiento Bajo</h3>
                                    <p className="text-red-100 font-medium text-sm">
                                        Debes realizar la evaluación otra vez por bajo rendimiento en los siguientes cursos:
                                    </p>
                                    <ul className="list-disc ml-5 mt-2 text-white font-bold text-sm">
                                        {failedTrainings.map((ft) => (
                                            <li key={ft.id}>{ft.title}</li>
                                        ))}
                                    </ul>
                                </div>
                            </div>
                        )}

                        {/* ==================== SECCIÓN 1: CURSOS PENDIENTES ==================== */}
                        {pendingTrainings.length > 0 ? (
                            <section className="mb-10">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                                            <Clock className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h2 className="text-xl font-black text-slate-800">
                                                Cursos Pendientes
                                            </h2>
                                            <p className="text-xs text-slate-500">
                                                Capacitaciones obligatorias que debes completar.
                                            </p>
                                        </div>
                                    </div>
                                    <span className="bg-amber-100 text-amber-800 text-xs font-black px-3 py-1 rounded-full">
                                        {pendingTrainings.length}{" "}
                                        {pendingTrainings.length === 1 ? "pendiente" : "pendientes"}
                                    </span>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {pendingTrainings.map((t) => {
                                        const isFailed = failedTrainings.some(
                                            (ft) => Number(ft.id) === Number(t.id)
                                        );
                                        return (
                                            <div
                                                key={t.id}
                                                className={`bg-white rounded-2xl shadow-sm hover:shadow-xl transition-all border overflow-hidden flex flex-col ${
                                                    isFailed ? "border-red-300" : "border-slate-200"
                                                }`}
                                            >
                                                <div
                                                    className={`h-32 flex items-center justify-center p-4 ${
                                                        isFailed ? "bg-red-50" : "bg-indigo-100"
                                                    }`}
                                                >
                                                    <BookOpen
                                                        className={`w-12 h-12 ${
                                                            isFailed ? "text-red-400" : "text-indigo-400"
                                                        }`}
                                                    />
                                                </div>
                                                <div className="p-6 flex-1 flex flex-col">
                                                    <div className="flex items-start justify-between gap-2 mb-2">
                                                        <h3 className="text-lg font-bold text-slate-800 leading-tight">
                                                            {t.title}
                                                        </h3>
                                                        {isFailed ? (
                                                            <span className="inline-flex items-center gap-1 bg-red-100 text-red-700 text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0">
                                                                Reintentar
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-700 text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0">
                                                                Pendiente
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-sm text-slate-500 mb-6 flex-1">
                                                        Capacitación virtual obligatoria. Al finalizar el video, deberás rendir una evaluación.
                                                    </p>

                                                    <button
                                                        onClick={() => startCourse(t.id, t.title)}
                                                        className={`w-full text-white font-bold py-3 rounded-xl transition-colors flex justify-between items-center px-5 cursor-pointer ${
                                                            isFailed
                                                                ? "bg-red-600 hover:bg-red-700"
                                                                : "bg-slate-900 hover:bg-indigo-600"
                                                        }`}
                                                    >
                                                        <span>
                                                            {isFailed ? "Volver a Rendir" : "Iniciar Curso"}
                                                        </span>
                                                        <ChevronRight className="w-5 h-5" />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>
                        ) : (
                            /* Página / Estado cuando NO tiene cursos pendientes */
                            <section className="mb-10">
                                <div className="bg-white rounded-2xl border-2 border-emerald-200 shadow-sm py-14 px-6 text-center flex flex-col items-center justify-center">
                                    <div className="w-20 h-20 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-4">
                                        <CheckCircle className="w-11 h-11" />
                                    </div>
                                    <h2 className="text-2xl sm:text-3xl font-black text-slate-800">
                                        No tiene cursos pendientes
                                    </h2>
                                    <p className="text-sm sm:text-base text-slate-500 mt-2 max-w-lg">
                                        ¡Excelente! Usted se encuentra al día y no tiene capacitaciones pendientes por llevar en este momento.
                                    </p>
                                </div>
                            </section>
                        )}

                        {/* ==================== SECCIÓN 2: CURSOS DESARROLLADOS ==================== */}
                        {completedCourses.length > 0 && (
                            <section>
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                                            <Award className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h2 className="text-xl font-black text-slate-800">
                                                Cursos Desarrollados
                                            </h2>
                                            <p className="text-xs text-slate-500">
                                                Historial de capacitaciones que ya completaste y aprobaste.
                                            </p>
                                        </div>
                                    </div>
                                    <span className="bg-emerald-100 text-emerald-800 text-xs font-black px-3 py-1 rounded-full">
                                        {completedCourses.length}{" "}
                                        {completedCourses.length === 1 ? "desarrollado" : "desarrollados"}
                                    </span>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                                    {completedCourses.map((course) => {
                                        const dateLabel = course.completedAt
                                            ? new Date(course.completedAt).toLocaleDateString("es-PE", {
                                                  day: "2-digit",
                                                  month: "2-digit",
                                                  year: "numeric",
                                              })
                                            : "";
                                        return (
                                            <div
                                                key={course.id}
                                                className="bg-white rounded-2xl border border-emerald-200 shadow-sm p-5 flex flex-col justify-between gap-4"
                                            >
                                                <div>
                                                    <div className="flex items-center justify-between gap-2 mb-3">
                                                        <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-700 text-xs font-bold px-2.5 py-1 rounded-full">
                                                            <CheckCircle className="w-3.5 h-3.5" />
                                                            Desarrollado
                                                        </span>
                                                        {typeof course.score === "number" && (
                                                            <span className="text-xs font-black text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
                                                                Nota: {course.score}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <h3 className="text-base font-bold text-slate-800 leading-snug">
                                                        {course.title}
                                                    </h3>
                                                    {dateLabel && (
                                                        <p className="text-xs text-slate-500 mt-1.5">
                                                            Completado el {dateLabel}
                                                        </p>
                                                    )}
                                                </div>

                                                {course.isActive && (
                                                    <button
                                                        type="button"
                                                        onClick={() => startCourse(course.id, course.title)}
                                                        className="w-full text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 py-2.5 px-4 rounded-xl transition-colors flex items-center justify-between cursor-pointer"
                                                    >
                                                        <span>Repasar Curso</span>
                                                        <ChevronRight className="w-4 h-4" />
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>
                        )}
                    </>
                )}
            </div>

            {/* Modal para actualizar foto desde el encabezado */}
            {showUpdatePhotoModal && (
                <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
                        <div className="bg-indigo-700 px-5 py-4 text-white flex items-center justify-between">
                            <div>
                                <h3 className="font-black text-base">Actualizar Foto de Perfil</h3>
                                <p className="text-xs text-indigo-100">
                                    Tómese una nueva foto o suba una imagen.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowUpdatePhotoModal(false)}
                                className="p-1.5 rounded-lg hover:bg-white/20 transition-colors cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="p-5 space-y-4">
                            <ParticipantPhotoCapture
                                value={tempPhoto}
                                onChange={setTempPhoto}
                                compact
                            />
                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setShowUpdatePhotoModal(false)}
                                    className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-100 cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSaveUpdatedPhoto}
                                    disabled={!tempPhoto || savingPhoto}
                                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                                >
                                    {savingPhoto ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            Guardando...
                                        </>
                                    ) : (
                                        "Guardar Foto"
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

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
