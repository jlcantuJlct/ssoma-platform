"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Printer, ChevronLeft, CheckCircle, XCircle, RotateCcw, MessageCircle, Mail, FileText, ShieldCheck } from "lucide-react";
import { generatePrOp010Pdf, isConduccionSeguraTraining } from "@/lib/generatePrOp010Pdf";
import LicenciaInternaModal from "@/components/LicenciaInternaModal";

export default function QuizResultPage({ params }: { params: { id: string } }) {
    const router = useRouter();
    const [result, setResult] = useState<any>(null);
    const [userName, setUserName] = useState("");
    const [userDni, setUserDni] = useState("");
    const [userRole, setUserRole] = useState("");
    const [userPhone, setUserPhone] = useState("");
    const [userEmail, setUserEmail] = useState("");
    const [userSignature, setUserSignature] = useState("");
    const [trainingTitle, setTrainingTitle] = useState("");
    const [exportingPdf, setExportingPdf] = useState(false);
    const [showLicenseModal, setShowLicenseModal] = useState(false);

    useEffect(() => {
        const name = sessionStorage.getItem("vt_user_name");
        const dni = sessionStorage.getItem("vt_user_dni");
        const role = sessionStorage.getItem("vt_user_role") || "";
        const phone = sessionStorage.getItem("vt_user_phone") || "";
        const email = sessionStorage.getItem("vt_user_email") || "";
        const signature = sessionStorage.getItem("vt_user_signature") || "";
        if (!name || !dni) {
            router.push("/formacion-virtual");
            return;
        }
        setUserName(`${dni} - ${name}`);
        setUserDni(dni);
        setUserRole(role);
        setUserPhone(phone);
        setUserEmail(email);
        setUserSignature(signature);

        const saved = sessionStorage.getItem(`vt_last_result_${params.id}`);
        if (saved) {
            setResult(JSON.parse(saved));
        } else {
            router.push(`/formacion-virtual/${params.id}/watch`);
        }

        fetch(`/api/virtual-training/${params.id}`)
            .then((r) => r.json())
            .then((d) => {
                if (d.success && d.training?.title) {
                    setTrainingTitle(d.training.title);
                }
            })
            .catch(() => {});
    }, [params.id]);

    const handlePrint = () => {
        window.print();
    };

    const handleExportPrOp010 = async () => {
        if (!result) return;
        setExportingPdf(true);
        try {
            let logoDataUrl: string | null = null;
            let ssomaSignatureDataUrl: string | null = null;
            try {
                const logoRes = await fetch('/api/virtual-training/result-detail?logoOnly=1');
                const logoJson = await logoRes.json();
                if (logoJson.success) {
                    logoDataUrl = logoJson.logoDataUrl || null;
                    ssomaSignatureDataUrl = logoJson.ssomaSignatureDataUrl || null;
                }
            } catch (e) {}

            generatePrOp010Pdf(
                {
                    training_title: trainingTitle,
                    user_name: userName,
                    user_dni: userDni,
                    user_position: userRole,
                    user_signature: userSignature,
                    workspace: 'RED VIAL 6',
                    score: result.score,
                    passed: result.passed,
                    created_at: new Date().toISOString(),
                    questions: (result.questions || []).map((q: any) => ({
                        ...q,
                        selectedOptionId: result.answers?.[q.id] ?? null,
                    })),
                },
                logoDataUrl,
                ssomaSignatureDataUrl
            );
        } finally {
            setExportingPdf(false);
        }
    };

    const buildResultSummary = () => {
        const fecha = new Date().toLocaleDateString('es-PE');
        const totalQuestions = result?.questions?.length || 10;
        const correctCount = (result?.questions || []).filter((q: any) => {
            const selectedId = result.answers?.[q.id];
            const correctOpt = q.options?.find((o: any) => o.is_correct === true || o.is_correct == 1);
            return selectedId != null && correctOpt && selectedId == correctOpt.id;
        }).length;

        return { fecha, totalQuestions, correctCount };
    };

    const handleShareWhatsApp = () => {
        if (!result) return;
        const { fecha, totalQuestions, correctCount } = buildResultSummary();

        const lines = [
            `*CONSTANCIA DE EVALUACIÓN - SCHOOL SSOMA*`,
            `👤 *Participante:* ${userName}`,
            ...(userRole ? [`💼 *Puesto / Área:* ${userRole}`] : []),
            `📅 *Fecha:* ${fecha}`,
            `📊 *Nota obtenida:* ${result.score} / 20 (${correctCount}/${totalQuestions} correctas)`,
            `${result.passed ? '✅' : '❌'} *Estado:* ${result.passed ? 'APROBADO (SATISFACTORIO)' : 'DESAPROBADO (REQUIERE REINTENTO)'}`,
        ];

        const cleanDigits = userPhone.replace(/[^0-9]/g, '');
        const waPhone = cleanDigits.length === 9 ? `51${cleanDigits}` : cleanDigits;
        const whatsappUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
        window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
        if (result.passed) {
            setShowLicenseModal(true);
        }
    };

    const handleShareEmail = () => {
        if (!result) return;
        const { fecha, totalQuestions, correctCount } = buildResultSummary();

        const subject = `Constancia de Evaluación SCHOOL SSOMA - ${userName}`;
        const bodyLines = [
            `CONSTANCIA DE EVALUACIÓN - SCHOOL SSOMA`,
            ``,
            `Participante: ${userName}`,
            ...(userRole ? [`Puesto / Área: ${userRole}`] : []),
            ...(userPhone ? [`Celular: ${userPhone}`] : []),
            `Fecha: ${fecha}`,
            `Nota obtenida: ${result.score} / 20 (${correctCount}/${totalQuestions} correctas)`,
            `Estado: ${result.passed ? 'APROBADO (SATISFACTORIO)' : 'DESAPROBADO (REQUIERE REINTENTO)'}`,
        ];

        const mailtoUrl = `mailto:${encodeURIComponent(userEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyLines.join('\n'))}`;
        window.location.href = mailtoUrl;
        if (result.passed) {
            setShowLicenseModal(true);
        }
    };

    if (!result) return null;

    return (
        <div className="min-h-screen bg-slate-50 flex flex-col">
            {/* Header (no imprimible) */}
            <header className="bg-white p-4 shadow-sm flex justify-between items-center print:hidden border-b border-slate-200">
                <button onClick={() => router.push("/formacion-virtual")} className="flex items-center text-slate-500 hover:text-slate-800 font-medium">
                    <ChevronLeft className="w-5 h-5 mr-1" /> Volver al Inicio
                </button>
                <div className="flex flex-wrap gap-3">
                    {!result.passed && (
                        <button 
                            onClick={() => router.push(`/formacion-virtual/${params.id}/watch`)}
                            className="flex items-center bg-amber-500 text-white px-4 py-2 rounded-lg font-bold hover:bg-amber-600 transition-colors"
                        >
                            <RotateCcw className="w-4 h-4 mr-2" /> Reintentar
                        </button>
                    )}
                    <button 
                        onClick={handleShareWhatsApp}
                        className="flex items-center bg-emerald-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-emerald-700 transition-colors"
                    >
                        <MessageCircle className="w-4 h-4 mr-2" /> Compartir por WhatsApp
                    </button>
                    <button 
                        onClick={handleShareEmail}
                        className="flex items-center bg-sky-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-sky-700 transition-colors"
                    >
                        <Mail className="w-4 h-4 mr-2" /> Enviar por Correo
                    </button>
                    <button
                        onClick={() => result.passed && setShowLicenseModal(true)}
                        disabled={!result.passed}
                        title={result.passed ? "Registrar datos, foto y QR de licencia interna" : "Se activa al aprobar el examen"}
                        className={`flex items-center px-4 py-2 rounded-lg font-bold transition-colors ${
                            result.passed
                                ? "bg-violet-600 text-white hover:bg-violet-700"
                                : "bg-slate-200 text-slate-400 cursor-not-allowed"
                        }`}
                    >
                        <ShieldCheck className="w-4 h-4 mr-2" /> Datos de la Licencia
                    </button>
                    {isConduccionSeguraTraining(trainingTitle) && (
                        <button
                            onClick={handleExportPrOp010}
                            disabled={exportingPdf}
                            className="flex items-center bg-rose-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-rose-700 transition-colors disabled:opacity-50"
                        >
                            <FileText className="w-4 h-4 mr-2" /> {exportingPdf ? 'Generando...' : 'PDF PR-OP-010'}
                        </button>
                    )}
                    <button 
                        onClick={handlePrint}
                        className="flex items-center bg-indigo-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-indigo-700 transition-colors"
                    >
                        <Printer className="w-4 h-4 mr-2" /> Imprimir Constancia
                    </button>
                </div>
            </header>

            <main className="flex-1 p-4 md:p-8 print:p-0 print:bg-white bg-slate-50">
                <div className="max-w-3xl mx-auto space-y-6">
                    
                    {!result.passed && (
                        <div className="bg-red-50 border-2 border-red-200 rounded-2xl p-6 flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-4 shadow-sm print:hidden">
                            <XCircle className="w-12 h-12 text-red-500 shrink-0" />
                            <div className="flex-1">
                                <h2 className="text-xl font-black text-red-800 mb-1">El rendimiento es bajo</h2>
                                <p className="text-red-600 font-medium text-sm">Por favor, revisa en qué preguntas te equivocaste en la parte inferior y vuelve a rendir la evaluación para aprobar el curso.</p>
                            </div>
                            <button 
                                onClick={() => router.push(`/formacion-virtual/${params.id}/watch`)}
                                className="bg-red-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-red-700 transition-colors shrink-0 shadow-md flex items-center"
                            >
                                <RotateCcw className="w-5 h-5 mr-2" /> Rendir de Nuevo
                            </button>
                        </div>
                    )}

                    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 print:shadow-none print:border-none print:max-w-none print:w-full overflow-hidden">
                    
                    {/* Banner de Resultado */}
                    <div className={`p-8 text-center text-white ${result.passed ? 'bg-green-600' : 'bg-red-600'} print:bg-white print:text-black print:border-b-2 print:border-slate-800`}>
                        {result.passed ? (
                            <CheckCircle className="w-16 h-16 mx-auto mb-4 print:text-green-600" />
                        ) : (
                            <XCircle className="w-16 h-16 mx-auto mb-4 print:text-red-600" />
                        )}
                        <h1 className="text-3xl font-black uppercase mb-2">
                            {result.passed ? 'Aprobado' : 'Desaprobado'}
                        </h1>
                        <p className="text-lg opacity-90 print:opacity-100">Evaluación de Capacitación SSOMA</p>
                    </div>

                    {/* Datos del Participante */}
                    <div className="p-8 border-b border-slate-100">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <p className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-1">Participante</p>
                                <p className="text-xl font-bold text-slate-800">{userName}</p>
                            </div>
                            <div>
                                <p className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-1">Nota Obtenida</p>
                                <p className="text-3xl font-black text-slate-800">
                                    {result.score} <span className="text-base text-slate-400 font-medium">/ 20</span>
                                </p>
                            </div>
                            <div>
                                <p className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-1">Fecha</p>
                                <p className="text-lg font-bold text-slate-800">{new Date().toLocaleDateString('es-PE')}</p>
                            </div>
                            <div>
                                <p className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-1">Estado</p>
                                <p className={`text-lg font-bold ${result.passed ? 'text-green-600' : 'text-red-600'}`}>
                                    {result.passed ? 'SATISFACTORIO' : 'NO SATISFACTORIO (REQUIERE REINTENTO)'}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Detalle de Respuestas */}
                    <div className="p-8 bg-slate-50 print:bg-white">
                        <h2 className="text-lg font-bold text-slate-800 mb-6 uppercase tracking-wider border-b border-slate-200 pb-2">Detalle de Respuestas Marcadas</h2>
                        <div className="space-y-6">
                            {result.questions.map((q: any, i: number) => {
                                const selectedOptionId = result.answers[q.id];
                                const selectedOption = q.options.find((o: any) => o.id == selectedOptionId);
                                const correctOption = q.options.find((o: any) => o.is_correct === true || o.is_correct == 1);
                                const isCorrect = Boolean(selectedOption && correctOption && selectedOption.id == correctOption.id);
                                const isWrong = !isCorrect;
                                
                                return (
                                    <div key={q.id} className={`bg-white p-5 rounded-xl border-2 print:border-none print:p-0 print:mb-4 print:break-inside-avoid ${isWrong ? 'border-red-200 bg-red-50/20' : 'border-green-200 bg-green-50/10'}`}>
                                        <div className="flex items-start justify-between gap-3 mb-3">
                                            <div className="font-bold text-slate-800 flex items-start">
                                                <span className="mr-2 text-indigo-600">{i + 1}.</span>
                                                <span>{q.question_text}</span>
                                            </div>
                                            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${isWrong ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                                                {isWrong ? (
                                                    <>
                                                        <XCircle className="w-3.5 h-3.5" />
                                                        Incorrecta
                                                    </>
                                                ) : (
                                                    <>
                                                        <CheckCircle className="w-3.5 h-3.5" />
                                                        Correcta
                                                    </>
                                                )}
                                            </span>
                                        </div>
                                        <div className="pl-6 space-y-2">
                                            <div className="flex items-start text-sm gap-2">
                                                <span className={`font-bold w-28 shrink-0 uppercase text-xs tracking-wider pt-1 ${isWrong ? 'text-red-600' : 'text-green-700'}`}>
                                                    Tu Respuesta:
                                                </span>
                                                <span className={`font-medium px-3 py-1 rounded-md print:bg-transparent print:p-0 ${isWrong ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>
                                                    {selectedOption ? selectedOption.option_text : "No respondida"}
                                                </span>
                                            </div>
                                            {isWrong && correctOption && (
                                                <div className="flex items-start text-sm gap-2">
                                                    <span className="font-bold text-green-700 w-28 shrink-0 uppercase text-xs tracking-wider pt-1">
                                                        Correcta:
                                                    </span>
                                                    <span className="font-semibold bg-green-100 text-green-900 px-3 py-1 rounded-md border border-green-200 print:bg-transparent print:border-none print:p-0">
                                                        {correctOption.option_text}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Firma (Solo visible en impresión) */}
                    <div className="hidden print:block mt-16 pt-12">
                        <div className="flex justify-around">
                            <div className="text-center">
                                <div className="border-t border-black w-48 mx-auto pt-2 font-bold text-sm">Firma del Participante</div>
                            </div>
                            <div className="text-center">
                                <div className="border-t border-black w-48 mx-auto pt-2 font-bold text-sm">Firma del Supervisor SSOMA</div>
                            </div>
                        </div>
                    </div>

                    </div>
                </div>
            </main>

            <LicenciaInternaModal
                isOpen={showLicenseModal}
                onClose={() => setShowLicenseModal(false)}
                defaultName={userName}
                defaultDni={userDni}
                defaultRole={userRole}
            />
        </div>
    );
}
