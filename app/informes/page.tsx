"use client";

import { useState, useEffect } from 'react';
import { useAuth, USER_LIST } from '@/lib/auth';
import { FileText, Plus, Trash2, Calendar, User, MapPin, Upload, Folder, X, ShieldCheck, DownloadCloud, CheckCircle2, ClipboardCheck } from 'lucide-react';
import SearchableSelect from '@/components/SearchableSelect';
import { uploadEvidence } from '@/lib/uploadClient';
import { SSOMA_LOCATIONS } from '@/lib/locations';
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { generateFilename, canDeleteRecord } from "@/lib/utils";
import { exportTableToPDF, exportRecordToPDF } from "@/lib/pdfExport";
import PreviewCarouselModal from "@/components/PreviewCarouselModal";
import BatchDownloadZip from "@/components/BatchDownloadZip";

const MONTHS = [
    "ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO",
    "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"
];

const AUDIT_TYPES = [
    "Auditoría del Sistema de Gestión",
    "Auditoría Interna ISO 45001 / ISO 14001",
    "Auditoría Externa ISO 45001 / ISO 14001",
    "Auditoría de Ley N° 29783 (SST)",
    "Revisión por la Dirección (SIG)"
];

export default function AuditoriaSistemaGestionPage() {
    const { user } = useAuth();
    const [records, setRecords] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [isAdding, setIsAdding] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });
    const [uploadedFiles, setUploadedFiles] = useState<string[]>([]);
    const [externalLink, setExternalLink] = useState('');
    const [viewingEvidence, setViewingEvidence] = useState<any>(null);

    // Filters
    const [filterMonth, setFilterMonth] = useState('');
    const [filterLocation, setFilterLocation] = useState('');

    // Form state
    const [formData, setFormData] = useState({
        date: '',
        month: '',
        auditType: AUDIT_TYPES[0],
        responsable: 'Usuario SSOMA',
        zona: SSOMA_LOCATIONS[0],
        description: '',
    });

    useEffect(() => {
        const now = new Date();
        const currentMonthIndex = now.getMonth();
        setFormData(prev => ({
            ...prev,
            date: now.toISOString().split('T')[0],
            month: MONTHS[currentMonthIndex],
            responsable: user?.name || 'Usuario SSOMA'
        }));
        fetchData();
    }, [user?.name]);

    const fetchData = async () => {
        setLoading(true);
        try {
            const recRes = await fetch('/api/informes-records?_t=' + Date.now(), { cache: 'no-store' });
            const recData = await recRes.json();
            if (recData.success && Array.isArray(recData.records)) {
                setRecords(recData.records);
            }
        } catch (error) {
            console.error('Error fetching Auditoría SIG data:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleDateChange = (newDate: string) => {
        let syncedMonth = formData.month;
        if (newDate && /^\d{4}-\d{2}-\d{2}$/.test(newDate)) {
            const monthIdx = parseInt(newDate.split('-')[1], 10) - 1;
            if (monthIdx >= 0 && monthIdx < 12) {
                syncedMonth = MONTHS[monthIdx];
            }
        }
        setFormData(prev => ({ ...prev, date: newDate, month: syncedMonth }));
    };

    const handleSave = async () => {
        if (!formData.month || !formData.date || uploadedFiles.length === 0) {
            alert('Por favor seleccione la fecha, el mes y cargue el informe de auditoría (PDF o enlace).');
            return;
        }

        setIsSaving(true);
        try {
            const newRecord = {
                date: formData.date,
                month: formData.month,
                auditType: formData.auditType || AUDIT_TYPES[0],
                description: formData.description,
                responsable: formData.responsable,
                zona: formData.zona,
                fileUrls: uploadedFiles,
            };

            const res = await fetch('/api/informes-records', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ records: [newRecord] })
            });

            if (res.ok) {
                setIsAdding(false);
                setFormData(prev => ({
                    ...prev,
                    description: '',
                }));
                setUploadedFiles([]);
                setExternalLink('');
                await fetchData();
                alert(`✅ Informe de Auditoría registrado para ${formData.month}.\n\nSe enlazó automáticamente como EJECUTADO en el Programa Anual (OBJ 09).`);
            } else {
                const err = await res.json().catch(() => ({}));
                alert(err.error || 'Error al guardar el informe de auditoría.');
            }
        } catch (error) {
            console.error('Error saving audit record:', error);
            alert('Ocurrió un error al registrar la auditoría.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (id: any) => {
        const record = records.find(r => r.id === id);
        if (!canDeleteRecord(id, user?.role || 'user', record?.date)) {
            alert('⏱️ No se puede eliminar este registro.\nLos usuarios solo pueden eliminar documentos dentro de las primeras 24 horas de su ingreso.\nContacte al administrador si necesita realizar esta acción.');
            return;
        }
        if (!confirm('¿Estás seguro de eliminar este informe de auditoría?\n\nEsto también actualizará el estado ejecutado en el Programa Anual (OBJ 09).')) return;

        try {
            const res = await fetch(`/api/informes-records?id=${encodeURIComponent(String(id))}`, {
                method: 'DELETE',
            });
            if (res.ok) {
                fetchData();
            }
        } catch (error) {
            console.error('Error deleting record:', error);
        }
    };

    const filteredRecords = records.filter(
        r => (!filterMonth || r.month === filterMonth) && (!filterLocation || r.zona === filterLocation)
    );

    return (
        <div className="min-h-screen bg-slate-950 text-slate-200 p-4 md:p-8">
            <div className="max-w-7xl mx-auto space-y-8">

                {/* Header */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-900/50 p-6 rounded-3xl border border-slate-800 shadow-2xl backdrop-blur-xl">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <div className="p-3 bg-violet-500/10 rounded-2xl border border-violet-500/20">
                                <ShieldCheck className="text-violet-400" size={26} />
                            </div>
                            <div>
                                <h1 className="text-2xl md:text-4xl font-black text-white tracking-tighter">
                                    Auditoría del Sistema de Gestión
                                </h1>
                                <p className="text-xs text-violet-400 font-bold uppercase tracking-widest">
                                    ISO 45001 / ISO 14001 · Registro de Informes de Auditoría
                                </p>
                            </div>
                        </div>
                        <div className="inline-flex items-center gap-2 mt-2 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-300 font-semibold">
                            <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                            Enlazado al Programa Anual (OBJ 09): al cargar el informe se marca automáticamente como ejecutado en el mes correspondiente.
                        </div>
                    </div>
                    <button
                        onClick={() => setIsAdding(!isAdding)}
                        className="flex items-center gap-2 bg-violet-600 hover:bg-violet-500 text-white px-6 py-3 rounded-2xl font-bold transition-all shadow-lg shadow-violet-600/20 active:scale-95 shrink-0"
                    >
                        {isAdding ? <X size={20} /> : <Plus size={20} />}
                        {isAdding ? 'Cancelar' : 'Cargar Informe de Auditoría'}
                    </button>
                </div>

                {/* Form Section */}
                {isAdding && (
                    <Card className="bg-slate-900 border-slate-800 shadow-2xl animate-in fade-in slide-in-from-top-4 duration-300 overflow-hidden rounded-3xl">
                        <CardHeader className="border-b border-slate-800 bg-slate-800/30">
                            <CardTitle className="text-sm font-black text-white uppercase tracking-widest flex items-center gap-2">
                                <Upload size={18} className="text-violet-400" />
                                Registrar Informe de Auditoría del Sistema de Gestión
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1">Fecha de Auditoría</label>
                                    <div className="relative">
                                        <Calendar className="absolute left-3 top-3 text-slate-500" size={16} />
                                        <input name="formData_date"
                                            type="date"
                                            value={formData.date}
                                            onChange={(e) => handleDateChange(e.target.value)}
                                            className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-xs text-white focus:border-violet-500 outline-none transition-all"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1">Mes de Ejecución (Programa Anual)</label>
                                    <SearchableSelect name="formData_month"
                                        options={MONTHS}
                                        value={formData.month}
                                        onChange={(val) => setFormData({ ...formData, month: val })}
                                        placeholder="Seleccione el mes..."
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1">Tipo de Auditoría / Norma</label>
                                    <div className="relative group">
                                        <ClipboardCheck className="absolute left-3 top-3 text-violet-500/60" size={16} />
                                        <select name="formData_auditType"
                                            value={formData.auditType}
                                            onChange={(e) => setFormData({ ...formData, auditType: e.target.value })}
                                            className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-xs text-white focus:border-violet-500 outline-none"
                                        >
                                            {AUDIT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                                        </select>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1">Responsable / Auditor</label>
                                    <div className="relative group">
                                        <User className="absolute left-3 top-3 text-violet-500/50" size={16} />
                                        <select name="formData_responsable"
                                            value={formData.responsable}
                                            onChange={(e) => setFormData({ ...formData, responsable: e.target.value })}
                                            className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-xs text-white focus:border-violet-500 outline-none"
                                        >
                                            <option value="">Seleccionar Responsable...</option>
                                            {USER_LIST.map(u => <option key={u.name} value={u.name}>{u.name}</option>)}
                                        </select>
                                    </div>
                                </div>

                                <div className="space-y-2 lg:col-span-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1">Ubicación / Proyecto</label>
                                    <div className="relative group">
                                        <MapPin className="absolute left-3 top-3 text-violet-500/50" size={16} />
                                        <select name="formData_zona"
                                            value={formData.zona}
                                            onChange={(e) => setFormData({ ...formData, zona: e.target.value })}
                                            className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-xs text-white focus:border-violet-500 outline-none"
                                        >
                                            <option value="">Seleccionar Lugar...</option>
                                            {SSOMA_LOCATIONS.map(l => <option key={l} value={l}>{l}</option>)}
                                        </select>
                                    </div>
                                </div>

                                <div className="md:col-span-3 space-y-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1">
                                        Informe de Auditoría (Arrastra PDF o haz clic para subir)
                                    </label>
                                    <div
                                        onDragOver={(e) => { e.preventDefault(); if (!isUploading) setIsDragging(true); }}
                                        onDragLeave={() => setIsDragging(false)}
                                        onDrop={async (e) => {
                                            e.preventDefault();
                                            setIsDragging(false);
                                            if (isUploading) return;

                                            const files = Array.from(e.dataTransfer.files);
                                            if (files.length === 0) return;

                                            setIsUploading(true);
                                            setUploadProgress({ current: 0, total: files.length });
                                            try {
                                                let count = 0;
                                                for (const file of files) {
                                                    count++;
                                                    setUploadProgress({ current: count, total: files.length });
                                                    const url = await uploadEvidence(
                                                        file, 'Auditoria_SIG', `AUDITORIA_SIG_${formData.month}`, formData.date, formData.responsable, 'AUDITORIA_SIG', 'SEGURIDAD', formData.zona, 'DOCS'
                                                    );
                                                    setUploadedFiles(prev => [...prev, url]);
                                                }
                                            } catch (err: any) {
                                                alert(`Error al subir: ${err.message}`);
                                            } finally {
                                                setIsUploading(false);
                                            }
                                        }}
                                        className={`relative border-2 border-dashed rounded-3xl p-10 transition-all flex flex-col items-center justify-center gap-3 cursor-pointer group ${
                                            isUploading ? 'border-amber-500 bg-amber-500/5' :
                                            isDragging ? 'border-violet-500 bg-violet-500/10' :
                                            uploadedFiles.length > 0 ? 'border-violet-500/30 bg-violet-500/5' : 'border-slate-800 hover:border-slate-700'
                                        }`}
                                    >
                                        <input name="input_80470"
                                            type="file" multiple disabled={isUploading}
                                            onChange={async (e) => {
                                                const files = Array.from(e.target.files || []);
                                                if (files.length === 0) return;

                                                setIsUploading(true);
                                                setUploadProgress({ current: 0, total: files.length });
                                                try {
                                                    let count = 0;
                                                    for (const file of files) {
                                                        count++;
                                                        setUploadProgress({ current: count, total: files.length });
                                                        const url = await uploadEvidence(
                                                            file, 'Auditoria_SIG', `AUDITORIA_SIG_${formData.month}`, formData.date, formData.responsable, 'AUDITORIA_SIG', 'SEGURIDAD', formData.zona, 'DOCS'
                                                        );
                                                        setUploadedFiles(prev => [...prev, url]);
                                                    }
                                                } catch (err: any) {
                                                    alert(`Error al subir: ${err.message}`);
                                                } finally {
                                                    setIsUploading(false);
                                                }
                                            }}
                                            className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-wait"
                                        />
                                        <div className={`p-4 rounded-2xl ${isUploading ? 'bg-amber-500 text-white animate-pulse' : 'bg-slate-800 text-slate-400 group-hover:text-violet-400'}`}>
                                            {isUploading ? <div className="w-8 h-8 border-4 border-white/30 border-t-white rounded-full animate-spin" /> : <Upload size={32} />}
                                        </div>
                                        <div className="text-center">
                                            <p className="text-xs font-black uppercase text-white">
                                                {isUploading ? `SUBIENDO... ${uploadProgress.total > 1 ? `(${uploadProgress.current}/${uploadProgress.total})` : ''}` : 'ARRASTRA EL INFORME DE AUDITORÍA O HAZ CLIC AQUÍ'}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Preview files */}
                                    {uploadedFiles.length > 0 && (
                                        <div className="flex flex-wrap gap-2 pt-4">
                                            {uploadedFiles.map((url, idx) => (
                                                <div key={idx} className="bg-slate-950 px-3 py-2 rounded-2xl border border-slate-800 flex items-center gap-3">
                                                    <FileText size={14} className="text-violet-400" />
                                                    <span className="text-[10px] font-bold text-slate-300">
                                                        {url.startsWith('http') && !url.includes('blob.vercel') && !url.includes('drive.google') ? 'Enlace Externo' : `Informe #${idx + 1}`}
                                                    </span>
                                                    <button onClick={() => setUploadedFiles(prev => prev.filter((_, i) => i !== idx))} className="text-slate-600 hover:text-red-400" type="button">
                                                        <X size={14} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="md:col-span-3">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1">Enlace Externo del Informe (Opcional - Drive / SharePoint / OneDrive)</label>
                                    <div className="flex gap-2 mt-2">
                                        <input name="externalLink"
                                            type="url"
                                            value={externalLink}
                                            onChange={(e) => setExternalLink(e.target.value)}
                                            placeholder="https://drive.google.com/... (o enlace al informe de auditoría)"
                                            className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:border-amber-500 outline-none"
                                        />
                                        <button
                                            onClick={() => {
                                                if (externalLink) {
                                                    setUploadedFiles(prev => [...prev, externalLink]);
                                                    setExternalLink('');
                                                }
                                            }}
                                            className="bg-slate-800 hover:bg-amber-600 text-white px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all whitespace-nowrap"
                                            type="button"
                                        >
                                            Añadir Enlace
                                        </button>
                                    </div>
                                </div>

                                <div className="md:col-span-3">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1">Resumen / Hallazgos / Conclusiones de Auditoría</label>
                                    <textarea name="formData_description"
                                        value={formData.description}
                                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                        placeholder="Ej. Auditoría Interna ISO 45001 / 14001 ejecutada conforme al programa anual. Hallazgos cerrados / observaciones..."
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:border-violet-500 outline-none h-20 resize-none mt-2"
                                    />
                                </div>

                                <div className="md:col-span-3 flex justify-end pt-4">
                                    <button
                                        disabled={isSaving || isUploading}
                                        onClick={handleSave}
                                        className="bg-violet-600 hover:bg-violet-500 disabled:bg-slate-800 text-white px-10 py-3 rounded-2xl font-black text-xs uppercase tracking-widest transition-all"
                                    >
                                        {isSaving ? 'Guardando...' : 'Registrar Informe de Auditoría'}
                                    </button>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* List Section */}
                <div className="space-y-6">
                    <div className="flex flex-col md:flex-row md:items-center justify-between mb-2 gap-4">
                        <h2 className="text-sm font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 px-2">
                            <Folder size={18} className="text-violet-500" />
                            Informes de Auditoría Registrados
                        </h2>
                        <div className="flex items-center gap-2">
                            <div className="text-[10px] font-mono text-slate-500 bg-slate-950 px-3 py-1 rounded-full border border-slate-800">
                                {filteredRecords.length} {filteredRecords.length === 1 ? 'AUDITORÍA' : 'AUDITORÍAS'}
                            </div>
                            <BatchDownloadZip
                                records={filteredRecords}
                                getUrls={(r) => r.fileUrls || []}
                                getFilename={(r, i, total) => {
                                    const ext = r.fileUrls[i].toLowerCase().includes('pdf') ? 'pdf' : 'jpg';
                                    return generateFilename('Auditoria_SIG', r.date, r.responsable, ext, 'auditoria_sig', r.zona, 'SEGURIDAD').replace(/\.[^/.]+$/, "") + (total > 1 ? `_parte${i + 1}` : "") + `.${ext}`;
                                }}
                                zipName={`Auditoria_SIG_${filterMonth || 'Todos'}.zip`}
                                className="bg-slate-800 hover:bg-violet-600 disabled:bg-slate-900 text-white px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 transition-all border border-slate-700"
                            />
                            <button
                                onClick={() => {
                                    const cols = [
                                        { header: 'Fecha', dataKey: 'date' },
                                        { header: 'Mes', dataKey: 'month' },
                                        { header: 'Tipo de Auditoría', dataKey: 'auditType' },
                                        { header: 'Responsable', dataKey: 'responsable' },
                                        { header: 'Zona', dataKey: 'zona' },
                                        { header: 'Resumen / Hallazgos', dataKey: 'description' }
                                    ];
                                    exportTableToPDF('Auditoría del Sistema de Gestión', cols, filteredRecords, 'Auditoria_Sistema_Gestion.pdf');
                                }}
                                disabled={filteredRecords.length === 0}
                                className="bg-slate-800 hover:bg-violet-600 disabled:bg-slate-900 text-white px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 transition-all border border-slate-700"
                            >
                                <FileText size={14} /> Descargar PDF
                            </button>
                        </div>
                    </div>

                    {/* FILTERS */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6 bg-slate-800/30 p-4 rounded-2xl border border-slate-800/50 items-end">
                        <div className="space-y-1">
                            <div className="flex justify-between items-center px-1">
                                <label className="text-[9px] font-black text-slate-500 uppercase">Filtrar por Mes</label>
                                {filterMonth && (
                                    <button onClick={() => setFilterMonth('')} className="text-[9px] text-red-400 hover:text-red-300 transition-colors">
                                        <X size={10} />
                                    </button>
                                )}
                            </div>
                            <select name="filterMonth"
                                value={filterMonth}
                                onChange={e => setFilterMonth(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-[10px] text-white focus:border-violet-500 outline-none appearance-none"
                            >
                                <option value="">Todos los meses...</option>
                                {MONTHS.map(m => <option key={m} value={m}>{m}</option>)}
                            </select>
                        </div>
                        <div className="space-y-1">
                            <div className="flex justify-between items-center px-1">
                                <label className="text-[9px] font-black text-slate-500 uppercase">Filtrar por Lugar</label>
                                {filterLocation && (
                                    <button onClick={() => setFilterLocation('')} className="text-[9px] text-red-400 hover:text-red-300 transition-colors">
                                        <X size={10} />
                                    </button>
                                )}
                            </div>
                            <select name="filterLocation"
                                value={filterLocation}
                                onChange={e => setFilterLocation(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-[10px] text-white focus:border-violet-500 outline-none appearance-none"
                            >
                                <option value="">Todos los lugares...</option>
                                {SSOMA_LOCATIONS.map(l => <option key={l} value={l}>{l}</option>)}
                            </select>
                        </div>
                        <div className="space-y-1 flex flex-col justify-end h-[53px]">
                            <button
                                onClick={() => { setFilterMonth(''); setFilterLocation(''); }}
                                className={`w-full h-[33px] rounded-lg text-[10px] font-bold uppercase transition-all border flex items-center justify-center gap-2 active:scale-95 ${
                                    (filterMonth || filterLocation)
                                        ? 'bg-red-500/10 hover:bg-red-500/20 text-red-400 border-red-500/20 shadow-lg shadow-red-950/20'
                                        : 'bg-slate-800/50 text-slate-500 border-slate-800 cursor-not-allowed opacity-50'
                                }`}
                                disabled={!(filterMonth || filterLocation)}
                            >
                                <X size={14} strokeWidth={3} /> Limpiar Filtros
                            </button>
                        </div>
                    </div>

                    {loading ? (
                        <div className="flex justify-center py-20">
                            <div className="w-10 h-10 border-4 border-violet-500/20 border-t-violet-500 rounded-full animate-spin" />
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {filteredRecords.length === 0 ? (
                                <div className="col-span-full text-center py-10 text-slate-500 text-xs font-bold uppercase tracking-widest">
                                    No hay informes de auditoría registrados aún
                                </div>
                            ) : filteredRecords.map(rec => (
                                <Card key={rec.id} className="bg-slate-950 border-slate-800 hover:border-violet-500/30 transition-all">
                                    <div className="p-4">
                                        <div className="flex justify-between items-start mb-3">
                                            <div className="flex items-center gap-2">
                                                <div className="w-8 h-8 rounded-lg bg-violet-500/10 text-violet-400 font-black flex items-center justify-center text-xs shrink-0">
                                                    <ShieldCheck size={16} />
                                                </div>
                                                <div>
                                                    <h3 className="font-bold text-white text-sm">AUDITORÍA — {rec.month}</h3>
                                                    <p className="text-[10px] text-slate-400 flex items-center gap-1">
                                                        <Calendar size={10} /> {rec.date}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex gap-1">
                                                <button
                                                    onClick={() => setViewingEvidence(rec)}
                                                    className="p-1.5 bg-slate-800 hover:bg-violet-500/20 text-slate-400 hover:text-violet-400 rounded-lg transition-all"
                                                    title="Ver Informe de Auditoría"
                                                >
                                                    <FileText size={14} />
                                                </button>
                                                <button
                                                    onClick={() => exportRecordToPDF('Informe de Auditoría del Sistema de Gestión', rec, `Auditoria_SIG_${rec.id}.pdf`)}
                                                    className="p-1.5 bg-slate-800 hover:bg-orange-500/20 text-slate-400 hover:text-orange-400 rounded-lg transition-all"
                                                    title="Descargar Ficha PDF"
                                                >
                                                    <DownloadCloud size={14} />
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(rec.id)}
                                                    className="p-1.5 bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-400 rounded-lg transition-all"
                                                    title="Eliminar"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </div>

                                        <div className="mb-3 flex flex-wrap items-center gap-1.5">
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-500/10 border border-violet-500/20 text-[10px] font-bold text-violet-300">
                                                {rec.auditType || AUDIT_TYPES[0]}
                                            </span>
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-bold text-emerald-300">
                                                <CheckCircle2 size={10} /> Enlazado a OBJ 09
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-2 gap-3 mb-2">
                                            <div>
                                                <p className="text-[9px] font-black text-slate-600 uppercase">Responsable</p>
                                                <p className="text-[10px] text-slate-300 truncate">{rec.responsable}</p>
                                            </div>
                                            <div>
                                                <p className="text-[9px] font-black text-slate-600 uppercase">Zona</p>
                                                <p className="text-[10px] text-slate-300 truncate">{rec.zona}</p>
                                            </div>
                                        </div>
                                        {rec.description && (
                                            <div className="pt-2 border-t border-slate-800/50">
                                                <p className="text-[9px] font-black text-slate-600 uppercase mb-1">Resumen / Hallazgos</p>
                                                <p className="text-[10px] text-slate-400 line-clamp-2">{rec.description}</p>
                                            </div>
                                        )}
                                    </div>
                                </Card>
                            ))}
                        </div>
                    )}
                </div>

            </div>
            {viewingEvidence && (
                <PreviewCarouselModal
                    isOpen={!!viewingEvidence}
                    onClose={() => setViewingEvidence(null)}
                    fileUrls={viewingEvidence.fileUrls || []}
                    title={`Informe de Auditoría SIG - ${viewingEvidence.month}`}
                    recordId={viewingEvidence.id}
                    tableName="informes-records"
                    onUpdateUrls={async (newUrls) => {
                        const updatedRecord = { ...viewingEvidence, fileUrls: newUrls };
                        const updatedRecords = records.map(r =>
                            r.id === viewingEvidence.id ? updatedRecord : r
                        );
                        setRecords(updatedRecords);
                        setViewingEvidence(updatedRecord);
                        await fetch('/api/informes-records', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ records: [updatedRecord] })
                        });
                    }}
                />
            )}
        </div>
    );
}
