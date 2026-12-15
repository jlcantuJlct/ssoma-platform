"use client";

import { useState, useEffect, useRef } from "react";
import VoiceDictation from "@/components/VoiceDictation";
import { useRouter } from "next/navigation";
import { BookOpen, UserCheck, ShieldAlert, ChevronRight, Loader2, IdCard, Briefcase, PenTool, Eraser, Phone, Mail, ShieldCheck, CheckCircle, QrCode, Download } from "lucide-react";
import LicenciaInternaModal, { buildLicenseQrText, getLicenseQrImageUrl, toDisplayImageUrl } from "@/components/LicenciaInternaModal";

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

    const handleValidate = async (e: React.FormEvent) => {
        e.preventDefault();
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
                body: JSON.stringify({ fullName: name, dni })
            });
            const data = await res.json();
            
            if (data.success && data.valid) {
                const signatureDataUrl = signatureCanvasRef.current?.toDataURL("image/png") || "";
                const upperName = name.toUpperCase().trim();

                // Registrar ingreso del trabajador (con firma) para el formato F-SIG-056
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
                            userSignature: signatureDataUrl
                        })
                    });
                    const regData = await regRes.json();
                    if (regData.success && regData.id) {
                        sessionStorage.setItem("vt_registration_id", String(regData.id));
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

    if (!isValidated) {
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
                            <p className="text-xs text-slate-500 mt-2 mb-4">Debe coincidir con la lista oficial (SCTR).</p>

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
                        onClick={() => { setIsValidated(false); setHasSignature(false); sessionStorage.removeItem("vt_user_name"); sessionStorage.removeItem("vt_user_signature"); sessionStorage.removeItem("vt_registration_id"); sessionStorage.removeItem("vt_user_phone"); sessionStorage.removeItem("vt_user_email"); setFailedTrainings([]); }}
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
