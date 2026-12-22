"use client";

import { useState, useEffect } from "react";
import { Plus, Download, Edit, Trash, Search, Loader2, Save, X, ShieldCheck, Camera, QrCode, User, CreditCard, AlertTriangle, CheckCircle2, XCircle, GraduationCap } from "lucide-react";
import { CONDUCTOR_EQUIPOS, OPERADOR_EQUIPOS, buildLicenseQrText, getLicenseQrImageUrl, compressPhotoFile, toDisplayImageUrl } from "./LicenciaInternaModal";
import type { ApprovedTrainingItem, RequirementStatus } from "@/lib/licenseRequirements";
import LicenciaCardGeneratorModal, {
    LicenciaGlobalConfig,
    DEFAULT_LICENCIA_GLOBAL_CONFIG,
    TIPO_VEHICULO_OPTIONS,
    addOneYearPe,
    parseMtcFields,
} from "./LicenciaCardGeneratorModal";

interface LicenciaRecord {
    id?: number;
    apellidos_nombres: string;
    dni: string;
    cargo: string;
    empresa: string;
    area: string;
    fecha_emision: string;
    fecha_revalidacion: string;
    tipo_licencia_actividad: string;
    categoria_licencia: string;
    equipo_1: string;
    equipo_2: string;
    equipo_3: string;
    record_conductor: string;
    clase_categoria_mtc: string;
    numero_licencia_mtc?: string;
    tipo_marca_vehiculo?: string;
    fecha_revalidacion_mtc: string;
    restricciones: string;
    estatus: string;
    observaciones: string;
    foto_url?: string;
    qr_data?: string;
    licencia_img_url?: string;
    licencia_img_url_2?: string;
    dni_img_url?: string;
    dni_img_url_2?: string;
    approved_trainings?: ApprovedTrainingItem[];
    training_requirements?: RequirementStatus[];
    missing_trainings?: string[];
    can_generate_license?: boolean;
}

const EMPTY_FORM: LicenciaRecord = {
    apellidos_nombres: "",
    dni: "",
    cargo: "",
    empresa: "CASA",
    area: "MT",
    fecha_emision: "Pendiente",
    fecha_revalidacion: "Pendiente",
    tipo_licencia_actividad: "OPERACIONES",
    categoria_licencia: "CONDUCTOR",
    equipo_1: "",
    equipo_2: "x",
    equipo_3: "x",
    record_conductor: "Limpio (Sin papeletas)",
    clase_categoria_mtc: "",
    numero_licencia_mtc: "",
    tipo_marca_vehiculo: "",
    fecha_revalidacion_mtc: "",
    restricciones: "S/R",
    estatus: "VIGENTE",
    observaciones: "",
    foto_url: "",
    qr_data: "",
    licencia_img_url: "",
    licencia_img_url_2: "",
    dni_img_url: "",
    dni_img_url_2: "",
};

const DEFAULT_GLOBAL_CONFIG: LicenciaGlobalConfig = DEFAULT_LICENCIA_GLOBAL_CONFIG;

export default function LicenciaInternaManager() {
    const [records, setRecords] = useState<LicenciaRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [search, setSearch] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [form, setForm] = useState<LicenciaRecord>(EMPTY_FORM);
    const [lookingUpDni, setLookingUpDni] = useState(false);
    const [qrModalRecord, setQrModalRecord] = useState<LicenciaRecord | null>(null);
    const [licenseCardRecord, setLicenseCardRecord] = useState<LicenciaRecord | null>(null);
    const [missingModalRecord, setMissingModalRecord] = useState<LicenciaRecord | null>(null);
    const [globalConfig, setGlobalConfig] = useState<LicenciaGlobalConfig>(DEFAULT_GLOBAL_CONFIG);
    const [zoomedImage, setZoomedImage] = useState<{ src: string; title: string } | null>(null);

    useEffect(() => {
        fetchRecords();
        fetchGlobalConfig();
    }, []);

    const fetchGlobalConfig = async () => {
        try {
            const res = await fetch("/api/virtual-training/licencias-config");
            const data = await res.json();
            if (data.success && data.config) {
                setGlobalConfig(data.config);
            }
        } catch (err) {
            console.error("Error fetching licencia config:", err);
        }
    };

    const fetchRecords = async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/virtual-training/licencias-internas");
            const data = await res.json();
            if (data.success) {
                setRecords(data.records || []);
            }
        } catch (err) {
            console.error("Error fetching licencias:", err);
        } finally {
            setLoading(false);
        }
    };

    const handleDniChange = async (value: string) => {
        const clean = value.replace(/[^0-9]/g, "");
        setForm((prev) => ({ ...prev, dni: clean }));
        if (clean.length === 8 && !form.apellidos_nombres) {
            setLookingUpDni(true);
            try {
                const res = await fetch(`/api/sctr-names/find-by-dni?dni=${clean}`);
                const data = await res.json();
                if (data.success && data.name) {
                    setForm((prev) => ({ ...prev, apellidos_nombres: data.name }));
                }
            } catch (e) {}
            setLookingUpDni(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.apellidos_nombres.trim() || !form.dni.trim()) {
            alert("Apellidos y Nombres y DNI son obligatorios.");
            return;
        }
        setSaving(true);
        try {
            const method = editingId ? "PUT" : "POST";
            const generatedQr = buildLicenseQrText(form);
            const payload = editingId
                ? { ...form, qr_data: generatedQr, id: editingId }
                : { ...form, qr_data: generatedQr };
            const res = await fetch("/api/virtual-training/licencias-internas", {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await res.json();
            if (data.success) {
                setForm(EMPTY_FORM);
                setEditingId(null);
                setShowForm(false);
                fetchRecords();
            } else {
                alert("Error: " + (data.error || "No se pudo guardar"));
            }
        } catch (err) {
            console.error(err);
            alert("Ocurrió un error al guardar el registro.");
        } finally {
            setSaving(false);
        }
    };

    const handleEdit = (rec: LicenciaRecord) => {
        const parsedMtc = parseMtcFields(rec);
        setForm({
            apellidos_nombres: rec.apellidos_nombres || "",
            dni: rec.dni || "",
            cargo: rec.cargo || "",
            empresa: rec.empresa || "CASA",
            area: rec.area || "",
            fecha_emision: rec.fecha_emision || "Pendiente",
            fecha_revalidacion: rec.fecha_revalidacion || "Pendiente",
            tipo_licencia_actividad: rec.tipo_licencia_actividad || "OPERACIONES",
            categoria_licencia: rec.categoria_licencia || "CONDUCTOR",
            equipo_1: rec.equipo_1 || "",
            equipo_2: rec.equipo_2 || "x",
            equipo_3: rec.equipo_3 || "x",
            record_conductor: rec.record_conductor || "",
            clase_categoria_mtc: parsedMtc.categoriaMtc || "",
            numero_licencia_mtc: parsedMtc.numeroLicenciaMtc || "",
            tipo_marca_vehiculo: rec.tipo_marca_vehiculo || "",
            fecha_revalidacion_mtc: rec.fecha_revalidacion_mtc || "",
            restricciones: rec.restricciones || "S/R",
            estatus: rec.estatus || "VIGENTE",
            observaciones: rec.observaciones || "",
            foto_url: rec.foto_url || "",
            qr_data: rec.qr_data || "",
            licencia_img_url: rec.licencia_img_url || "",
            licencia_img_url_2: rec.licencia_img_url_2 || "",
            dni_img_url: rec.dni_img_url || "",
            dni_img_url_2: rec.dni_img_url_2 || "",
        });
        setEditingId(rec.id || null);
        setShowForm(true);
    };

    const handleDelete = async (id?: number) => {
        if (!id) return;
        if (!window.confirm("¿Seguro que deseas eliminar este registro de licencia interna?")) return;
        try {
            const res = await fetch(`/api/virtual-training/licencias-internas?id=${id}`, {
                method: "DELETE",
            });
            const data = await res.json();
            if (data.success) {
                fetchRecords();
            } else {
                alert("Error: " + data.error);
            }
        } catch (err) {
            console.error(err);
        }
    };

    const handleExportFop022 = async () => {
        setExporting(true);
        try {
            const res = await fetch("/api/virtual-training/export-fop022");
            if (!res.ok) {
                const err = await res.json().catch(() => ({ error: "Error al exportar F-OP-022" }));
                alert(err.error || "Error al exportar F-OP-022");
                return;
            }
            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `F-OP-022_Control_Licencia_Interna_${new Date().toISOString().slice(0, 10)}.xlsx`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            console.error(err);
            alert("Ocurrió un error al descargar el archivo F-OP-022.");
        } finally {
            setExporting(false);
        }
    };

    const filtered = records.filter((r) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
            (r.apellidos_nombres || "").toLowerCase().includes(q) ||
            (r.dni || "").toLowerCase().includes(q) ||
            (r.cargo || "").toLowerCase().includes(q) ||
            (r.equipo_1 || "").toLowerCase().includes(q) ||
            (r.estatus || "").toLowerCase().includes(q)
        );
    });

    return (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden p-6">
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-6">
                <div>
                    <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                        <ShieldCheck className="w-6 h-6 text-indigo-600" />
                        Control y Seguimiento de Licencia Interna — F-OP-022
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                        Registra conductores y operadores habilitados y expórtalos directamente a la plantilla oficial F-OP-022 (.xlsx).
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            if (showForm && !editingId) {
                                setShowForm(false);
                            } else {
                                setForm(EMPTY_FORM);
                                setEditingId(null);
                                setShowForm(true);
                            }
                        }}
                        className="bg-indigo-600 text-white px-4 py-2.5 rounded-lg font-bold hover:bg-indigo-700 flex items-center text-sm shadow-sm"
                    >
                        <Plus className="w-4 h-4 mr-1.5" />
                        Nuevo Registro
                    </button>
                    <button
                        type="button"
                        onClick={handleExportFop022}
                        disabled={exporting}
                        className="bg-green-600 text-white px-4 py-2.5 rounded-lg font-bold hover:bg-green-700 flex items-center text-sm shadow-sm disabled:opacity-50"
                    >
                        {exporting ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Download className="w-4 h-4 mr-1.5" />}
                        Exportar F-OP-022 (.xlsx)
                    </button>
                </div>
            </div>

            {showForm && (
                <form onSubmit={handleSubmit} className="mb-6 bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                        <h3 className="font-bold text-slate-800">
                            {editingId ? "Editar Registro de Licencia Interna" : "Nuevo Registro de Licencia Interna"}
                        </h3>
                        <button
                            type="button"
                            onClick={() => {
                                setShowForm(false);
                                setEditingId(null);
                                setForm(EMPTY_FORM);
                            }}
                            className="p-1 text-slate-500 hover:bg-slate-200 rounded"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">DNI *</label>
                            <div className="relative">
                                <input
                                    type="text"
                                    required
                                    maxLength={8}
                                    value={form.dni}
                                    onChange={(e) => handleDniChange(e.target.value)}
                                    placeholder="Ej: 44061256"
                                    className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                                {lookingUpDni && <Loader2 className="w-4 h-4 animate-spin text-indigo-500 absolute right-2.5 top-2.5" />}
                            </div>
                        </div>

                        <div className="sm:col-span-2">
                            <label className="block text-xs font-bold text-slate-600 mb-1">Apellidos y Nombres *</label>
                            <input
                                type="text"
                                required
                                value={form.apellidos_nombres}
                                onChange={(e) => setForm({ ...form, apellidos_nombres: e.target.value })}
                                placeholder="Ej: Navarro Muños Jose Luis"
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Cargo</label>
                            <input
                                type="text"
                                value={form.cargo}
                                onChange={(e) => setForm({ ...form, cargo: e.target.value })}
                                placeholder="Ej: Operador de volquete"
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Empresa</label>
                            <input
                                type="text"
                                value={form.empresa}
                                onChange={(e) => setForm({ ...form, empresa: e.target.value })}
                                placeholder="Ej: CASA"
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Área</label>
                            <input
                                type="text"
                                value={form.area}
                                onChange={(e) => setForm({ ...form, area: e.target.value })}
                                placeholder="Ej: MT / Producción"
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">F. Emisión (CASA)</label>
                            <input
                                type="text"
                                value={form.fecha_emision}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    const autoRev = addOneYearPe(val);
                                    setForm((prev) => ({
                                        ...prev,
                                        fecha_emision: val,
                                        ...(autoRev ? { fecha_revalidacion: autoRev } : {}),
                                    }));
                                }}
                                placeholder="Se asigna al imprimir (o dd/mm/aaaa)"
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">F. Revalidación CASA (+1 año)</label>
                            <input
                                type="text"
                                value={form.fecha_revalidacion}
                                onChange={(e) => setForm({ ...form, fecha_revalidacion: e.target.value })}
                                placeholder="Se asigna al imprimir (o dd/mm/aaaa)"
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Tipo de Licencia por Actividad</label>
                            <select
                                value={form.tipo_licencia_actividad}
                                onChange={(e) => setForm({ ...form, tipo_licencia_actividad: e.target.value })}
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                                <option value="OPERACIONES">OPERACIONES</option>
                                <option value="TRANSPORTE DE PERSONAL">TRANSPORTE DE PERSONAL</option>
                                <option value="MANTENIMIENTO">MANTENIMIENTO</option>
                                <option value="ADMINISTRATIVO">ADMINISTRATIVO</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Categoría de Tipo de Licencia</label>
                            <select
                                value={form.categoria_licencia}
                                onChange={(e) => {
                                    const newCat = e.target.value;
                                    const list = newCat === "OPERADOR" ? OPERADOR_EQUIPOS : CONDUCTOR_EQUIPOS;
                                    setForm({
                                        ...form,
                                        categoria_licencia: newCat,
                                        equipo_1: list[0],
                                        equipo_2: "x",
                                        equipo_3: "x",
                                    });
                                }}
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                                <option value="CONDUCTOR">CONDUCTOR</option>
                                <option value="OPERADOR">OPERADOR</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Equipo 1</label>
                            <select
                                value={form.equipo_1}
                                onChange={(e) => setForm({ ...form, equipo_1: e.target.value })}
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                                <option value="">-- Seleccionar --</option>
                                {(form.categoria_licencia === "OPERADOR" ? OPERADOR_EQUIPOS : CONDUCTOR_EQUIPOS).map((eq) => (
                                    <option key={eq} value={eq}>{eq}</option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Equipo 2</label>
                            <select
                                value={form.equipo_2}
                                onChange={(e) => setForm({ ...form, equipo_2: e.target.value })}
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                                <option value="x">Ninguno (x)</option>
                                {(form.categoria_licencia === "OPERADOR" ? OPERADOR_EQUIPOS : CONDUCTOR_EQUIPOS).map((eq) => (
                                    <option key={eq} value={eq}>{eq}</option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Equipo 3</label>
                            <select
                                value={form.equipo_3}
                                onChange={(e) => setForm({ ...form, equipo_3: e.target.value })}
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                                <option value="x">Ninguno (x)</option>
                                {(form.categoria_licencia === "OPERADOR" ? OPERADOR_EQUIPOS : CONDUCTOR_EQUIPOS).map((eq) => (
                                    <option key={eq} value={eq}>{eq}</option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Récord (¿Tiene papeletas?)</label>
                            <select
                                value={form.record_conductor}
                                onChange={(e) => setForm({ ...form, record_conductor: e.target.value })}
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                                <option value="Limpio (Sin papeletas)">No (Limpio)</option>
                                <option value="Con papeletas">Sí (Con papeletas)</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">N° Licencia MTC</label>
                            <input
                                type="text"
                                value={form.numero_licencia_mtc || ""}
                                onChange={(e) => setForm({ ...form, numero_licencia_mtc: e.target.value.toUpperCase() })}
                                placeholder="Ej: Q44061256"
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500 uppercase"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Clase y Categoría MTC</label>
                            <input
                                type="text"
                                value={form.clase_categoria_mtc}
                                onChange={(e) => setForm({ ...form, clase_categoria_mtc: e.target.value })}
                                placeholder="Ej: A-IIIc / A-IIb / A-I"
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Tipo o Marca del Vehículo</label>
                            <select
                                value={form.tipo_marca_vehiculo || ""}
                                onChange={(e) => setForm({ ...form, tipo_marca_vehiculo: e.target.value })}
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                                <option value="">-- Seleccionar --</option>
                                {TIPO_VEHICULO_OPTIONS.map((opt) => (
                                    <option key={opt} value={opt}>{opt}</option>
                                ))}
                                {form.tipo_marca_vehiculo && !TIPO_VEHICULO_OPTIONS.includes(form.tipo_marca_vehiculo) && (
                                    <option value={form.tipo_marca_vehiculo}>{form.tipo_marca_vehiculo}</option>
                                )}
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Fecha Revalidación MTC</label>
                            <input
                                type="text"
                                value={form.fecha_revalidacion_mtc}
                                onChange={(e) => setForm({ ...form, fecha_revalidacion_mtc: e.target.value })}
                                placeholder="Ej: 16/05/2030"
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Restricciones</label>
                            <input
                                type="text"
                                value={form.restricciones}
                                onChange={(e) => setForm({ ...form, restricciones: e.target.value })}
                                placeholder="Ej: S/R o Con lentes"
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Estatus</label>
                            <select
                                value={form.estatus}
                                onChange={(e) => setForm({ ...form, estatus: e.target.value })}
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                                <option value="VIGENTE">VIGENTE</option>
                                <option value="PENDIENTE">PENDIENTE</option>
                                <option value="VENCIDO">VENCIDO</option>
                                <option value="SUSPENDIDO">SUSPENDIDO</option>
                            </select>
                        </div>

                        <div className="sm:col-span-2">
                            <label className="block text-xs font-bold text-slate-600 mb-1">Observaciones</label>
                            <input
                                type="text"
                                value={form.observaciones}
                                onChange={(e) => setForm({ ...form, observaciones: e.target.value })}
                                placeholder="Observaciones adicionales..."
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>

                        <div className="sm:col-span-2 flex items-center gap-3">
                            {form.foto_url ? (
                                <img
                                    src={form.foto_url}
                                    alt="Foto"
                                    className="w-12 h-12 rounded-lg object-cover border border-indigo-200"
                                />
                            ) : (
                                <div className="w-12 h-12 rounded-lg bg-slate-200 flex items-center justify-center text-slate-400">
                                    <Camera className="w-5 h-5" />
                                </div>
                            )}
                            <div>
                                <label className="block text-xs font-bold text-slate-600 mb-1">Foto para Licencia</label>
                                <label className="inline-flex items-center gap-1.5 bg-white border border-slate-300 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-slate-100 cursor-pointer">
                                    <Camera className="w-3.5 h-3.5" />
                                    {form.foto_url ? "Cambiar Foto" : "Tomar / Subir Foto"}
                                    <input
                                        type="file"
                                        accept="image/*"
                                        capture="user"
                                        onChange={async (e) => {
                                            const file = e.target.files?.[0];
                                            if (!file) return;
                                            const dataUrl = await compressPhotoFile(file);
                                            if (dataUrl) setForm((prev) => ({ ...prev, foto_url: dataUrl }));
                                        }}
                                        className="hidden"
                                    />
                                </label>
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => {
                                setShowForm(false);
                                setEditingId(null);
                                setForm(EMPTY_FORM);
                            }}
                            className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-200"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="bg-indigo-600 text-white px-5 py-2 rounded-lg text-sm font-bold hover:bg-indigo-700 flex items-center gap-1.5 disabled:opacity-50"
                        >
                            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                            {editingId ? "Guardar Cambios" : "Registrar"}
                        </button>
                    </div>
                </form>
            )}

            <div className="flex flex-col sm:flex-row justify-between items-center gap-3 mb-4">
                <div className="relative w-full sm:w-80">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar por DNI, nombre, cargo o equipo..."
                        className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                </div>
                <span className="text-xs font-semibold text-slate-500">
                    Total registros: <strong className="text-slate-800">{filtered.length}</strong>
                </span>
            </div>

            {loading ? (
                <div className="flex justify-center py-10">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                </div>
            ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="min-w-[1720px] w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-100 text-slate-700 text-[10px] uppercase tracking-wide">
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap w-10">ID</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap min-w-[175px]">Apellidos y Nombres</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap">DNI</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap min-w-[130px]">Cargo</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap">Empresa</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap">Área</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap">F. Emisión (CASA)</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap">F. Reval. (CASA)</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap">Tipo Actividad</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap">Categoría</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap min-w-[140px]">Equipos (1/2/3)</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap">Récord</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap">N° Licencia MTC</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap">Clase y Categoría de Licencia MTC</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap">Fecha Revalidación MTC</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap">Restricciones</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap">Estatus</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap min-w-[140px]">Observaciones</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap min-w-[60px]">Foto</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap min-w-[64px]">QR</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap min-w-[175px]">Licencia / DNI</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap min-w-[135px] text-center">Generación de Licencia</th>
                                <th className="px-2.5 py-2.5 font-bold border-b whitespace-nowrap text-right min-w-[76px]">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="text-[11px]">
                            {filtered.map((r, idx) => {
                                const statusUpper = (r.estatus || "").toUpperCase();
                                const statusClass =
                                    statusUpper === "VIGENTE"
                                        ? "bg-green-100 text-green-700"
                                        : statusUpper === "PENDIENTE"
                                        ? "bg-amber-100 text-amber-700"
                                        : "bg-red-100 text-red-700";
                                const rowQrText = buildLicenseQrText(r);
                                const fotoDisplay = toDisplayImageUrl(r.foto_url);
                                const docThumbs = [
                                    { src: toDisplayImageUrl(r.licencia_img_url), title: `Licencia 1 — ${r.apellidos_nombres}` },
                                    { src: toDisplayImageUrl(r.licencia_img_url_2), title: `Licencia 2 — ${r.apellidos_nombres}` },
                                    { src: toDisplayImageUrl(r.dni_img_url), title: `DNI 1 — ${r.apellidos_nombres}` },
                                    { src: toDisplayImageUrl(r.dni_img_url_2), title: `DNI 2 — ${r.apellidos_nombres}` },
                                ].filter((d) => Boolean(d.src));
                                return (
                                    <tr
                                        key={r.id || idx}
                                        className={`border-b border-slate-200/80 transition-colors ${
                                            idx % 2 === 0
                                                ? "bg-sky-50 hover:bg-sky-100/80"
                                                : "bg-white hover:bg-sky-50/70"
                                        }`}
                                    >
                                        <td className="px-2.5 py-2.5 font-bold text-slate-500">{idx + 1}</td>
                                        <td className="px-2.5 py-2.5 font-semibold text-slate-800 whitespace-nowrap">{r.apellidos_nombres}</td>
                                        <td className="px-2.5 py-2.5 text-slate-700 whitespace-nowrap">{r.dni}</td>
                                        <td className="px-2.5 py-2.5 text-slate-600 whitespace-nowrap">{r.cargo || "-"}</td>
                                        <td className="px-2.5 py-2.5 text-slate-600 whitespace-nowrap">{r.empresa || "-"}</td>
                                        <td className="px-2.5 py-2.5 text-slate-600 whitespace-nowrap">{r.area || "-"}</td>
                                        <td className="px-2.5 py-2.5 text-slate-600 whitespace-nowrap">{r.fecha_emision || "-"}</td>
                                        <td className="px-2.5 py-2.5 text-slate-600 whitespace-nowrap">{r.fecha_revalidacion || "-"}</td>
                                        <td className="px-2.5 py-2.5 text-slate-600 whitespace-nowrap">{r.tipo_licencia_actividad || "-"}</td>
                                        <td className="px-2.5 py-2.5 text-slate-600 whitespace-nowrap">{r.categoria_licencia || "-"}</td>
                                        <td className="px-2.5 py-2.5 text-slate-600 whitespace-nowrap">
                                            {[r.equipo_1, r.equipo_2, r.equipo_3].filter((v) => v && v !== "x").join(" / ") || "-"}
                                        </td>
                                        <td className="px-2.5 py-2.5 text-slate-600 whitespace-nowrap">{r.record_conductor || "-"}</td>
                                        <td className="px-2.5 py-2.5 font-semibold text-slate-700 whitespace-nowrap">{parseMtcFields(r).numeroLicenciaMtc || "-"}</td>
                                        <td className="px-2.5 py-2.5 font-semibold text-slate-700 whitespace-nowrap">{parseMtcFields(r).categoriaMtc || "-"}</td>
                                        <td className="px-2.5 py-2.5 text-slate-600 whitespace-nowrap">{r.fecha_revalidacion_mtc || "-"}</td>
                                        <td className="px-2.5 py-2.5 text-slate-600 whitespace-nowrap">{r.restricciones || "-"}</td>
                                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                                            <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${statusClass}`}>
                                                {r.estatus || "VIGENTE"}
                                            </span>
                                        </td>
                                        <td className="px-2.5 py-2.5 text-slate-600 max-w-[180px] truncate" title={r.observaciones || ""}>
                                            {r.observaciones || "-"}
                                        </td>
                                        <td className="px-2.5 py-2 whitespace-nowrap">
                                            {fotoDisplay ? (
                                                <img
                                                    src={fotoDisplay}
                                                    alt={r.apellidos_nombres}
                                                    onClick={() => setZoomedImage({ src: fotoDisplay, title: `Foto — ${r.apellidos_nombres}` })}
                                                    className="w-10 h-10 min-w-[40px] shrink-0 rounded-lg object-cover border border-indigo-200 cursor-zoom-in hover:scale-105 transition-transform"
                                                    title="Clic para ampliar foto"
                                                />
                                            ) : (
                                                <div className="w-10 h-10 min-w-[40px] shrink-0 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
                                                    <User className="w-4 h-4" />
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-2.5 py-2 whitespace-nowrap">
                                            <button
                                                type="button"
                                                onClick={() => setQrModalRecord(r)}
                                                className="inline-flex items-center justify-center p-1 rounded-lg border border-slate-200 bg-white hover:border-indigo-400 hover:bg-indigo-50 transition-colors shrink-0"
                                                title="Ver carné completo y QR"
                                            >
                                                <img
                                                    src={getLicenseQrImageUrl(rowQrText, 80)}
                                                    alt="QR"
                                                    className="w-10 h-10 min-w-[40px] shrink-0 block"
                                                />
                                            </button>
                                        </td>
                                        <td className="px-2.5 py-2 whitespace-nowrap">
                                            {docThumbs.length > 0 ? (
                                                <div className="flex items-center gap-1.5">
                                                    {docThumbs.map((doc, dIdx) => (
                                                        <img
                                                            key={dIdx}
                                                            src={doc.src}
                                                            alt={doc.title}
                                                            onClick={() => setZoomedImage({ src: doc.src, title: doc.title })}
                                                            className="w-10 h-8 min-w-[40px] shrink-0 rounded object-cover border border-slate-300 cursor-zoom-in hover:scale-110 transition-transform"
                                                            title={`Clic para ampliar: ${doc.title}`}
                                                        />
                                                    ))}
                                                </div>
                                            ) : (
                                                <span className="text-[10px] text-slate-400">Sin adjuntos</span>
                                            )}
                                        </td>
                                        <td className="px-2.5 py-2 whitespace-nowrap text-center">
                                            {r.can_generate_license ? (
                                                <button
                                                    type="button"
                                                    onClick={() => setLicenseCardRecord(r)}
                                                    className="inline-flex items-center gap-1.5 bg-[#002060] hover:bg-blue-900 text-white px-2.5 py-1.5 rounded-lg text-[11px] font-bold shadow-sm transition-colors"
                                                    title="Visualizar, completar e imprimir licencia (5.5 × 9.0 cm)"
                                                >
                                                    <CreditCard className="w-3.5 h-3.5 text-amber-300" />
                                                    Ver / Imprimir
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => setMissingModalRecord(r)}
                                                    className="inline-flex items-center gap-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors"
                                                    title={`Capacitaciones faltantes:\n• ${(r.missing_trainings || []).join("\n• ")}`}
                                                >
                                                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                                    Faltan {(r.missing_trainings || []).length} cap.
                                                </button>
                                            )}
                                        </td>
                                        <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                                            <div className="inline-flex gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => handleEdit(r)}
                                                    className="p-1.5 text-amber-600 hover:bg-amber-50 rounded"
                                                    title="Editar"
                                                >
                                                    <Edit className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(r.id)}
                                                    className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                                                    title="Eliminar"
                                                >
                                                    <Trash className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                            {filtered.length === 0 && (
                                <tr>
                                    <td colSpan={23} className="p-8 text-center text-slate-500 text-xs">
                                        No hay registros de licencia interna aún. Haz clic en <strong>Nuevo Registro</strong> para agregar el primero.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}

            {/* Modal de Vista de Foto + QR de Licencia Interna */}
            {qrModalRecord && (
                <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden">
                        <div className="p-4 bg-indigo-700 text-white flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <QrCode className="w-5 h-5" />
                                <h3 className="font-bold text-sm">Licencia Interna — Foto y Código QR</h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setQrModalRecord(null)}
                                className="p-1 hover:bg-white/20 rounded-lg"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="p-5 space-y-4 text-center">
                            <div className="flex items-center justify-center gap-5">
                                {qrModalRecord.foto_url ? (
                                    <img
                                        src={toDisplayImageUrl(qrModalRecord.foto_url)}
                                        alt={qrModalRecord.apellidos_nombres}
                                        onClick={() => setZoomedImage({ src: toDisplayImageUrl(qrModalRecord.foto_url), title: `Foto — ${qrModalRecord.apellidos_nombres}` })}
                                        className="w-28 h-28 rounded-xl object-cover border-2 border-indigo-200 shadow-sm cursor-zoom-in"
                                    />
                                ) : (
                                    <div className="w-28 h-28 rounded-xl bg-slate-100 border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400">
                                        <User className="w-8 h-8" />
                                        <span className="text-[10px] mt-1">Sin foto</span>
                                    </div>
                                )}
                                <img
                                    src={getLicenseQrImageUrl(buildLicenseQrText(qrModalRecord), 240)}
                                    alt="Código QR"
                                    className="w-32 h-32 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm"
                                />
                            </div>
                            <div className="text-left bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700 space-y-1">
                                <p className="font-black text-slate-900 text-sm">{qrModalRecord.apellidos_nombres}</p>
                                <p><strong>DNI:</strong> {qrModalRecord.dni} | <strong>Estatus:</strong> {qrModalRecord.estatus}</p>
                                <p><strong>Tipo:</strong> {qrModalRecord.categoria_licencia} ({qrModalRecord.tipo_licencia_actividad})</p>
                                <p><strong>Licencia MTC:</strong> {qrModalRecord.clase_categoria_mtc || "-"} | <strong>Reval. MTC:</strong> {qrModalRecord.fecha_revalidacion_mtc || "-"}</p>
                                <p><strong>F. Emisión:</strong> {qrModalRecord.fecha_emision || "-"} | <strong>F. Revalidación:</strong> {qrModalRecord.fecha_revalidacion || "-"}</p>
                                <p>
                                    <strong>Equipos Autorizados:</strong>{" "}
                                    {[qrModalRecord.equipo_1, qrModalRecord.equipo_2, qrModalRecord.equipo_3]
                                        .filter((v) => v && v !== "x")
                                        .join(", ") || "-"}
                                </p>
                            </div>

                            {/* Capacitaciones Obligatorias y Aprobadas */}
                            <div className="text-left bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-2">
                                <p className="font-bold text-slate-800 flex items-center gap-1.5">
                                    <GraduationCap className="w-4 h-4 text-indigo-600" />
                                    Capacitaciones Obligatorias ({(qrModalRecord.training_requirements || []).filter((q) => q.completed).length}/4)
                                </p>
                                <div className="space-y-1">
                                    {(qrModalRecord.training_requirements || []).map((req) => (
                                        <div key={req.id} className="flex items-start gap-1.5 text-[11px]">
                                            {req.completed ? (
                                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                            ) : (
                                                <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                                            )}
                                            <span className={req.completed ? "text-slate-700 font-medium" : "text-rose-700 font-semibold"}>
                                                {req.label}
                                                {req.completed && req.score !== undefined ? ` (${req.score} pts${req.date ? ` · ${req.date}` : ""})` : " — Pendiente"}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                                {(qrModalRecord.approved_trainings || []).length > 0 && (
                                    <div className="pt-1.5 border-t border-slate-200">
                                        <p className="text-[10px] font-bold uppercase text-slate-500 mb-1">
                                            Todas las capacitaciones aprobadas ({qrModalRecord.approved_trainings?.length})
                                        </p>
                                        <div className="flex flex-wrap gap-1">
                                            {qrModalRecord.approved_trainings?.map((t, idx) => (
                                                <span
                                                    key={idx}
                                                    className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-semibold"
                                                >
                                                    {t.title} ({t.score} pts)
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                            {(qrModalRecord.licencia_img_url || qrModalRecord.licencia_img_url_2 || qrModalRecord.dni_img_url || qrModalRecord.dni_img_url_2) && (
                                <div className="grid grid-cols-2 gap-2.5 text-left">
                                    {[
                                        { src: toDisplayImageUrl(qrModalRecord.licencia_img_url), label: "Licencia (Anverso)" },
                                        { src: toDisplayImageUrl(qrModalRecord.licencia_img_url_2), label: "Licencia (Reverso)" },
                                        { src: toDisplayImageUrl(qrModalRecord.dni_img_url), label: "DNI (Anverso)" },
                                        { src: toDisplayImageUrl(qrModalRecord.dni_img_url_2), label: "DNI (Reverso)" },
                                    ]
                                        .filter((item) => Boolean(item.src))
                                        .map((item) => (
                                            <div key={item.label} className="bg-slate-50 border border-slate-200 rounded-xl p-2">
                                                <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">{item.label}</p>
                                                <img
                                                    src={item.src}
                                                    alt={item.label}
                                                    onClick={() => setZoomedImage({ src: item.src!, title: `${item.label} — ${qrModalRecord.apellidos_nombres}` })}
                                                    className="w-full h-24 object-cover rounded-lg border border-slate-200 cursor-zoom-in hover:opacity-90"
                                                    title="Clic para ampliar"
                                                />
                                            </div>
                                        ))}
                                </div>
                            )}
                            <div className="flex flex-wrap justify-center gap-2">
                                <a
                                    href={`/licencia/${qrModalRecord.dni}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 bg-emerald-600 text-white px-4 py-2 rounded-lg text-xs font-bold hover:bg-emerald-700"
                                >
                                    <ShieldCheck className="w-3.5 h-3.5" /> Abrir Carné Digital
                                </a>
                                <a
                                    href={getLicenseQrImageUrl(buildLicenseQrText(qrModalRecord), 500)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    download={`QR_Licencia_${qrModalRecord.dni}.png`}
                                    className="inline-flex items-center gap-1.5 bg-indigo-600 text-white px-4 py-2 rounded-lg text-xs font-bold hover:bg-indigo-700"
                                >
                                    <Download className="w-3.5 h-3.5" /> Descargar QR
                                </a>
                                <button
                                    type="button"
                                    onClick={() => setQrModalRecord(null)}
                                    className="px-4 py-2 rounded-lg text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200"
                                >
                                    Cerrar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal de Capacitaciones Faltantes para Generar Licencia */}
            {missingModalRecord && (
                <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden">
                        <div className="p-4 bg-amber-600 text-white flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <AlertTriangle className="w-5 h-5" />
                                <div>
                                    <h3 className="font-bold text-sm leading-tight">
                                        No se puede generar la licencia aún
                                    </h3>
                                    <p className="text-[11px] text-amber-100">
                                        {missingModalRecord.apellidos_nombres} · DNI: {missingModalRecord.dni}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setMissingModalRecord(null)}
                                className="p-1 hover:bg-white/20 rounded-lg"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-5 space-y-4">
                            <p className="text-xs text-slate-600">
                                Para habilitar la generación e impresión de la Licencia Interna, el trabajador debe tener aprobadas como mínimo las siguientes <strong>4 capacitaciones obligatorias</strong>:
                            </p>

                            <div className="space-y-2">
                                {(missingModalRecord.training_requirements || []).map((req) => (
                                    <div
                                        key={req.id}
                                        className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                                            req.completed
                                                ? "bg-emerald-50 border-emerald-200"
                                                : "bg-rose-50 border-rose-200"
                                        }`}
                                    >
                                        {req.completed ? (
                                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                        ) : (
                                            <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                                        )}
                                        <div className="text-xs">
                                            <p className={`font-bold ${req.completed ? "text-emerald-900" : "text-rose-900"}`}>
                                                {req.label}
                                            </p>
                                            {req.completed ? (
                                                <p className="text-[11px] text-emerald-700 mt-0.5">
                                                    Aprobado ({req.score} pts{req.date ? ` · ${req.date}` : ""})
                                                </p>
                                            ) : (
                                                <p className="text-[11px] text-rose-700 font-semibold mt-0.5">
                                                    Falta aprobar esta capacitación
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {(missingModalRecord.approved_trainings || []).length > 0 && (
                                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                                    <p className="text-[11px] font-bold text-slate-600 uppercase mb-1.5">
                                        Capacitaciones aprobadas registradas ({missingModalRecord.approved_trainings?.length})
                                    </p>
                                    <ul className="space-y-1 text-xs text-slate-700">
                                        {missingModalRecord.approved_trainings?.map((t, i) => (
                                            <li key={i} className="flex items-center justify-between gap-2">
                                                <span className="truncate">• {t.title}</span>
                                                <span className="text-[11px] font-semibold text-emerald-700 shrink-0">
                                                    {t.score} pts {t.date ? `(${t.date})` : ""}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            <div className="flex justify-end">
                                <button
                                    type="button"
                                    onClick={() => setMissingModalRecord(null)}
                                    className="px-4 py-2 rounded-lg text-xs font-bold bg-slate-800 text-white hover:bg-slate-900"
                                >
                                    Entendido
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Generador de Licencia Interna Imprimible (5.5 x 9.0 cm) */}
            {licenseCardRecord && (
                <LicenciaCardGeneratorModal
                    record={licenseCardRecord}
                    globalConfig={globalConfig}
                    onClose={() => setLicenseCardRecord(null)}
                    onRecordUpdated={() => {
                        fetchRecords();
                    }}
                    onConfigUpdated={(newCfg) => setGlobalConfig(newCfg)}
                />
            )}

            {/* Lightbox de Zoom en Pantalla Completa al hacer clic en cualquier imagen */}
            {zoomedImage && (
                <div
                    className="fixed inset-0 z-[70] bg-black/85 flex items-center justify-center p-4"
                    onClick={() => setZoomedImage(null)}
                >
                    <div
                        className="relative max-w-4xl w-full flex flex-col items-center gap-3"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="w-full flex items-center justify-between text-white px-2">
                            <p className="font-bold text-sm">{zoomedImage.title}</p>
                            <div className="flex items-center gap-2">
                                <a
                                    href={zoomedImage.src}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold"
                                >
                                    <Download className="w-3.5 h-3.5" /> Abrir original
                                </a>
                                <button
                                    type="button"
                                    onClick={() => setZoomedImage(null)}
                                    className="p-1.5 bg-white/20 hover:bg-white/30 rounded-lg text-white"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>
                        <img
                            src={zoomedImage.src}
                            alt={zoomedImage.title}
                            className="max-w-full max-h-[82vh] rounded-xl object-contain bg-white shadow-2xl"
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
