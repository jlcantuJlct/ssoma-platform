"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ShieldCheck, CheckCircle, AlertTriangle, Loader2, User, Truck, Calendar, IdCard, X, Award, GraduationCap, XCircle } from "lucide-react";
import { toDisplayImageUrl } from "@/components/LicenciaInternaModal";
import { parseMtcFields } from "@/components/LicenciaCardGeneratorModal";
import type { ApprovedTrainingItem, RequirementStatus } from "@/lib/licenseRequirements";

export default function PublicLicenseCardPage() {
    const params = useParams();
    const dni = String(params?.dni || "");
    const [record, setRecord] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [zoomSrc, setZoomSrc] = useState<string | null>(null);

    useEffect(() => {
        if (!dni) return;
        fetch(`/api/licencia/${encodeURIComponent(dni)}`)
            .then((r) => r.json())
            .then((d) => {
                if (d.success && d.record) {
                    setRecord(d.record);
                } else {
                    setError(d.error || "Licencia interna no encontrada.");
                }
            })
            .catch(() => setError("No se pudo cargar la información de la licencia."))
            .finally(() => setLoading(false));
    }, [dni]);

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
                <Loader2 className="w-10 h-10 animate-spin text-indigo-600" />
            </div>
        );
    }

    if (error || !record) {
        return (
            <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-lg p-8 max-w-sm w-full text-center space-y-3 border border-slate-200">
                    <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto" />
                    <h1 className="text-lg font-black text-slate-800">Licencia no encontrada</h1>
                    <p className="text-sm text-slate-500">{error}</p>
                </div>
            </div>
        );
    }

    const isVigente = (record.estatus || "VIGENTE").toUpperCase() === "VIGENTE";
    const parsedMtc = parseMtcFields(record);
    const equipos = [record.equipo_1, record.equipo_2, record.equipo_3]
        .filter((e) => e && String(e).trim() !== "" && String(e).trim().toLowerCase() !== "x");
    const approvedTrainings: ApprovedTrainingItem[] = Array.isArray(record.approved_trainings)
        ? record.approved_trainings
        : [];
    const trainingRequirements: RequirementStatus[] = Array.isArray(record.training_requirements)
        ? record.training_requirements
        : [];
    const allRequirementsMet = Boolean(record.can_generate_license);

    const fotoSrc = toDisplayImageUrl(record.foto_url);
    const docs = [
        { src: toDisplayImageUrl(record.licencia_img_url), label: "Licencia (Anverso)" },
        { src: toDisplayImageUrl(record.licencia_img_url_2), label: "Licencia (Reverso)" },
        { src: toDisplayImageUrl(record.dni_img_url), label: "DNI (Anverso)" },
        { src: toDisplayImageUrl(record.dni_img_url_2), label: "DNI (Reverso)" },
    ].filter((d) => Boolean(d.src));

    return (
        <div className="min-h-screen bg-slate-100 py-6 px-4 flex justify-center items-start">
            <div className="max-w-md w-full bg-white rounded-3xl shadow-xl overflow-hidden border border-slate-200">
                {/* Header */}
                <div className="bg-indigo-700 text-white px-6 py-5 text-center">
                    <div className="inline-flex items-center gap-1.5 bg-white/15 px-3 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase mb-2">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        SCHOOL SSOMA · F-OP-022
                    </div>
                    <h1 className="text-xl font-black tracking-tight">LICENCIA INTERNA DIGITAL</h1>
                    <p className="text-xs text-indigo-100 mt-0.5">{record.workspace || "RED VIAL 6"}</p>
                </div>

                {/* Foto + Estado */}
                <div className="px-6 pt-6 pb-4 flex flex-col items-center text-center border-b border-slate-100">
                    {fotoSrc ? (
                        <img
                            src={fotoSrc}
                            alt={record.apellidos_nombres}
                            onClick={() => setZoomSrc(fotoSrc)}
                            className="w-36 h-36 rounded-2xl object-cover border-4 border-indigo-100 shadow-md cursor-zoom-in"
                        />
                    ) : (
                        <div className="w-36 h-36 rounded-2xl bg-slate-100 border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400">
                            <User className="w-12 h-12" />
                            <span className="text-xs mt-1">Sin foto</span>
                        </div>
                    )}

                    <h2 className="mt-4 text-lg font-black text-slate-900 leading-snug">
                        {record.apellidos_nombres}
                    </h2>
                    <p className="text-xs font-semibold text-slate-500 mt-0.5">
                        {record.cargo || "-"} · {record.empresa || "CASA"}
                    </p>

                    <div className="mt-3 flex flex-col items-center gap-1.5">
                        <span
                            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-wider ${
                                isVigente ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                            }`}
                        >
                            {isVigente ? <CheckCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                            {record.estatus || "VIGENTE"}
                        </span>
                        {isVigente && allRequirementsMet && (
                            <span className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-800 border border-indigo-200 px-3 py-1 rounded-full text-[11px] font-bold">
                                <Award className="w-3.5 h-3.5 text-indigo-600" />
                                Capacitaciones Obligatorias Aprobadas (4/4)
                            </span>
                        )}
                        {!allRequirementsMet && (
                            <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-800 border border-amber-200 px-3 py-1 rounded-full text-[11px] font-bold">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                                Capacitaciones pendientes ({trainingRequirements.filter((r) => r.completed).length}/4)
                            </span>
                        )}
                    </div>
                </div>

                {/* Datos principales */}
                <div className="p-6 space-y-4 text-sm">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                            <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                                <IdCard className="w-3 h-3" /> DNI
                            </span>
                            <p className="font-black text-slate-800 mt-0.5">{record.dni}</p>
                        </div>
                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                            <span className="text-[10px] font-bold uppercase text-slate-400">Categoría</span>
                            <p className="font-black text-indigo-700 mt-0.5">{record.categoria_licencia || "CONDUCTOR"}</p>
                        </div>
                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                            <span className="text-[10px] font-bold uppercase text-slate-400">N° / Categoría MTC</span>
                            <p className="font-bold text-slate-800 mt-0.5">
                                {parsedMtc.numeroLicenciaMtc ? `${parsedMtc.numeroLicenciaMtc} · ` : ""}
                                {parsedMtc.categoriaMtc || "-"}
                            </p>
                        </div>
                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                            <span className="text-[10px] font-bold uppercase text-slate-400">Actividad / Área</span>
                            <p className="font-bold text-slate-800 mt-0.5">{record.area || record.tipo_licencia_actividad || "-"}</p>
                        </div>
                    </div>

                    <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl p-3.5">
                        <p className="text-[11px] font-bold uppercase text-indigo-700 flex items-center gap-1.5 mb-2">
                            <Truck className="w-4 h-4" /> Vehículos / Equipos Autorizados
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                            {equipos.length > 0 ? (
                                equipos.map((eq, i) => (
                                    <span
                                        key={i}
                                        className="bg-white border border-indigo-200 text-indigo-900 px-3 py-1 rounded-lg text-xs font-bold"
                                    >
                                        {eq}
                                    </span>
                                ))
                            ) : (
                                <span className="text-xs text-slate-500">No especificado</span>
                            )}
                        </div>
                        {record.tipo_marca_vehiculo && (
                            <p className="text-xs text-indigo-900 mt-2 pt-2 border-t border-indigo-100">
                                <strong>Tipo / Marca del Vehículo:</strong> {record.tipo_marca_vehiculo}
                            </p>
                        )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                <Calendar className="w-3 h-3 inline mr-0.5" /> Emisión
                            </span>
                            <p className="font-bold text-slate-800 text-xs mt-1">{record.fecha_emision || "Pendiente"}</p>
                        </div>
                        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">Revalidación</span>
                            <p className="font-bold text-slate-800 text-xs mt-1">{record.fecha_revalidacion || "Pendiente"}</p>
                        </div>
                        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">Reval. MTC</span>
                            <p className="font-bold text-slate-800 text-xs mt-1">{record.fecha_revalidacion_mtc || "-"}</p>
                        </div>
                    </div>

                    {record.restricciones && (
                        <div className="text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-xl border border-slate-100">
                            <strong>Restricciones:</strong> {record.restricciones}
                        </div>
                    )}

                    {/* Requisitos de Capacitaciones Obligatorias */}
                    {trainingRequirements.length > 0 && (
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
                            <p className="text-[11px] font-bold uppercase text-slate-700 flex items-center gap-1.5">
                                <GraduationCap className="w-4 h-4 text-indigo-600" />
                                Capacitaciones Obligatorias para Licencia ({trainingRequirements.filter((r) => r.completed).length}/{trainingRequirements.length})
                            </p>
                            <div className="space-y-1.5">
                                {trainingRequirements.map((req) => (
                                    <div
                                        key={req.id}
                                        className={`flex items-start gap-2 p-2 rounded-lg border text-xs ${
                                            req.completed
                                                ? "bg-emerald-50/80 border-emerald-200 text-emerald-900"
                                                : "bg-rose-50/80 border-rose-200 text-rose-900"
                                        }`}
                                    >
                                        {req.completed ? (
                                            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                        ) : (
                                            <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                                        )}
                                        <div className="flex-1 min-w-0">
                                            <p className="font-bold leading-snug">{req.label}</p>
                                            <p className={`text-[11px] mt-0.5 ${req.completed ? "text-emerald-700" : "text-rose-700 font-semibold"}`}>
                                                {req.completed
                                                    ? `Aprobado · Nota: ${req.score ?? "-"} pts${req.date ? ` · ${req.date}` : ""}`
                                                    : "Pendiente de aprobación"}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Relación Completa de Capacitaciones Aprobadas */}
                    <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-3.5 space-y-2">
                        <p className="text-[11px] font-bold uppercase text-emerald-800 flex items-center gap-1.5">
                            <Award className="w-4 h-4 text-emerald-600" />
                            Relación de Capacitaciones Aprobadas ({approvedTrainings.length})
                        </p>
                        {approvedTrainings.length > 0 ? (
                            <ul className="space-y-1.5">
                                {approvedTrainings.map((t, idx) => (
                                    <li
                                        key={idx}
                                        className="bg-white border border-emerald-100 rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs"
                                    >
                                        <span className="font-semibold text-slate-800 leading-snug">{t.title}</span>
                                        <span className="text-[11px] font-bold text-emerald-700 whitespace-nowrap shrink-0">
                                            {t.score} pts{t.date ? ` · ${t.date}` : ""}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="text-xs text-slate-500">
                                No registra capacitaciones aprobadas aún en la plataforma.
                            </p>
                        )}
                    </div>

                    {docs.length > 0 && (
                        <div>
                            <p className="text-[11px] font-bold uppercase text-slate-500 mb-2">Documentos Adjuntos</p>
                            <div className="grid grid-cols-2 gap-2">
                                {docs.map((d) => (
                                    <div key={d.label} className="bg-slate-50 border border-slate-200 rounded-xl p-1.5">
                                        <p className="text-[10px] font-bold text-slate-500 mb-1 truncate">{d.label}</p>
                                        <img
                                            src={d.src}
                                            alt={d.label}
                                            onClick={() => setZoomSrc(d.src)}
                                            className="w-full h-20 object-cover rounded-lg cursor-zoom-in"
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {zoomSrc && (
                <div
                    className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
                    onClick={() => setZoomSrc(null)}
                >
                    <div className="relative max-w-3xl max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
                        <button
                            type="button"
                            onClick={() => setZoomSrc(null)}
                            className="absolute -top-3 -right-3 bg-white text-slate-800 p-1.5 rounded-full shadow-lg"
                        >
                            <X className="w-5 h-5" />
                        </button>
                        <img
                            src={zoomSrc}
                            alt="Ampliado"
                            className="max-w-full max-h-[85vh] rounded-xl object-contain bg-white"
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
