"use client";

import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { FileText, Plus, Trash2, Calendar, MapPin, Upload, X, Archive, ArrowDownCircle, Download, DownloadCloud, Edit2 } from 'lucide-react';
import { SSOMA_LOCATIONS } from '@/lib/locations';
import { Card } from "@/components/ui/card";
import { getDriveViewerUrl, getDriveDownloadUrl, handleBulkDownload } from "@/lib/utils";
import { uploadEvidence } from '@/lib/uploadClient';
import { exportTableToPDF, exportRecordToPDF } from '@/lib/pdfExport';

const CERTIFICATE_GROUPS = {
    "Disposición Final": [
        "Certificado de Disposición de RRSS",
        "Certificado de Disposición de Baños",
        "Certificado de Disposición de Pozos Sépticos"
    ],
    "Transporte": [
        "Certificado de Transporte de RRSS",
        "Certificado de Transporte de Baños",
        "Certificado de Transporte de Pozos Sépticos"
    ]
};

const normalizeText = (text: string) =>
    (text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

interface CertificateColumn {
    id: string;
    title: string;
    subtitle: string;
    accentBorder: string;
    badgeClass: string;
    iconBg: string;
    match: (docType: string) => boolean;
}

const CERTIFICATE_COLUMNS: CertificateColumn[] = [
    {
        id: 'transporte-banos',
        title: 'Certificado de Transporte de Baños',
        subtitle: 'Transporte',
        accentBorder: 'border-t-sky-500',
        badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
        iconBg: 'bg-sky-500/10 text-sky-400',
        match: (docType: string) => {
            const n = normalizeText(docType);
            return n.includes('transporte') && n.includes('bano');
        }
    },
    {
        id: 'transporte-residuos',
        title: 'Certificado de Transporte de Residuos',
        subtitle: 'Transporte',
        accentBorder: 'border-t-amber-500',
        badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
        iconBg: 'bg-amber-500/10 text-amber-400',
        match: (docType: string) => {
            const n = normalizeText(docType);
            return n.includes('transporte') && (n.includes('rrss') || n.includes('residuo'));
        }
    },
    {
        id: 'transporte-aguas-pozo',
        title: 'Certificado de Transporte de Aguas Residuales de Pozo Séptico',
        subtitle: 'Transporte',
        accentBorder: 'border-t-cyan-500',
        badgeClass: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
        iconBg: 'bg-cyan-500/10 text-cyan-400',
        match: (docType: string) => {
            const n = normalizeText(docType);
            return n.includes('transporte') && (n.includes('pozo') || n.includes('agua'));
        }
    },
    {
        id: 'disposicion-banos',
        title: 'Certificado de Disposición de Baños',
        subtitle: 'Disposición Final',
        accentBorder: 'border-t-emerald-500',
        badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
        iconBg: 'bg-emerald-500/10 text-emerald-400',
        match: (docType: string) => {
            const n = normalizeText(docType);
            return n.includes('disposicion') && n.includes('bano');
        }
    },
    {
        id: 'disposicion-residuos',
        title: 'Certificado de Disposición de Residuos',
        subtitle: 'Disposición Final',
        accentBorder: 'border-t-violet-500',
        badgeClass: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
        iconBg: 'bg-violet-500/10 text-violet-400',
        match: (docType: string) => {
            const n = normalizeText(docType);
            return n.includes('disposicion') && (n.includes('rrss') || n.includes('residuo'));
        }
    },
    {
        id: 'disposicion-aguas-pozo',
        title: 'Certificado de Disposición de Aguas de Pozo Séptico',
        subtitle: 'Disposición Final',
        accentBorder: 'border-t-teal-500',
        badgeClass: 'bg-teal-500/15 text-teal-400 border-teal-500/30',
        iconBg: 'bg-teal-500/10 text-teal-400',
        match: (docType: string) => {
            const n = normalizeText(docType);
            return !n.includes('transporte') && (n.includes('disposicion') || n.includes('inspeccion') || n.includes('agua')) && n.includes('pozo');
        }
    }
];

export default function GestionResiduosPage() {
    const { user } = useAuth();
    const [records, setRecords] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [isAdding, setIsAdding] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });
    const [isDownloading, setIsDownloading] = useState(false);
    const [downloadMsg, setDownloadMsg] = useState('');
    const [uploadedFiles, setUploadedFiles] = useState<string[]>([]);
    const [editingId, setEditingId] = useState<number | null>(null);
    
    // Filters
    const [filterDocType, setFilterDocType] = useState('');
    const [filterDate, setFilterDate] = useState('');
    const [filterLocation, setFilterLocation] = useState('');

    // Form state
    const [selectedZones, setSelectedZones] = useState<string[]>([]);
    const [formData, setFormData] = useState({
        date: '',
        documentType: '',
        responsable: 'Usuario SSOMA',
        description: '',
    });

    useEffect(() => {
        setFormData(prev => ({
            ...prev,
            date: new Date().toISOString().split('T')[0],
            responsable: user?.name || 'Usuario SSOMA'
        }));
        fetchData();
    }, [user?.name]);

    const fetchData = async () => {
        setLoading(true);
        try {
            const recRes = await fetch('/api/residuos-certificados');
            const recData = await recRes.json();
            if (recData.success && Array.isArray(recData.records)) {
                // Map legacy 'certType' to 'documentType' for compatibility if needed
                const normalized = recData.records.map((r: any) => ({
                    ...r,
                    documentType: r.cert_type || r.certType || r.documentType || 'Desconocido'
                }));
                const sorted = normalized.sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());
                setRecords(sorted);
            }
        } catch (error) {
            console.error('Error fetching records:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        if (!formData.documentType || uploadedFiles.length === 0) {
            alert('Por favor seleccione el tipo de documento y cargue el archivo correspondiente.');
            return;
        }

        setIsSaving(true);
        try {
            const newRecord = {
                id: editingId || Date.now(),
                date: formData.date,
                documentType: formData.documentType,
                certType: formData.documentType, // Keep legacy certType field sync
                description: formData.description,
                responsable: formData.responsable,
                zona: selectedZones.join(', '),
                fileUrls: uploadedFiles,
            };

            const action = editingId ? 'UPDATE' : 'CREATE';
            
            const res = await fetch('/api/residuos-certificados', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action, record: newRecord })
            });

            if (res.ok) {
                const data = await res.json();
                if (data.success) {
                    setIsAdding(false);
                    setEditingId(null);
                    setFormData({
                        ...formData,
                        documentType: '',
                        description: '',
                    });
                    setSelectedZones([]);
                    setUploadedFiles([]);
                    fetchData();
                    alert(`Documento ${editingId ? 'actualizado' : 'registrado'} correctamente.`);
                } else {
                    alert(`Error al guardar: ${data.error || 'Error desconocido'}`);
                }
            } else {
                alert(`Error al comunicar con el servidor.`);
            }
        } catch (error: any) {
            alert(`Error al guardar registro: ${error.message}`);
            console.error('Error saving record:', error);
        } finally {
            setIsSaving(false);
        }
    };

    const handleEdit = (rec: any) => {
        setIsAdding(true);
        setEditingId(rec.id);
        setFormData({
            date: rec.date || new Date().toISOString().split('T')[0],
            documentType: rec.documentType || '',
            description: rec.description || '',
            responsable: rec.responsable || user?.name || 'Usuario SSOMA'
        });
        setSelectedZones(rec.zona ? rec.zona.split(',').map((z: string) => z.trim()) : []);
        setUploadedFiles(rec.fileUrls || []);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const cancelEdit = () => {
        setEditingId(null);
        setIsAdding(false);
        setFormData({
            date: new Date().toISOString().split('T')[0],
            documentType: '',
            description: '',
            responsable: user?.name || 'Usuario SSOMA'
        });
        setSelectedZones([]);
        setUploadedFiles([]);
    };

    const handleDelete = async (id: any) => {
        const record = records.find(r => r.id === id);
        if (!canDeleteRecord(id, user?.role || 'user', record?.date)) {
            alert('⏱️ No se puede eliminar este registro.\nLos usuarios solo pueden eliminar documentos dentro de las primeras 24 horas de su ingreso.\nContacte al administrador si necesita realizar esta acción.');
            return;
        }
        if (!confirm('¿Está seguro de eliminar este documento? Esta acción no se puede deshacer.')) {
            return;
        }

        try {
            const res = await fetch('/api/residuos-certificados', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'DELETE', id })
            });
            const data = await res.json();

            if (res.ok && data.success) {
                setRecords(prev => prev.filter(r => r.id !== id));
            } else {
                alert(`Error al eliminar: ${data.error || 'Error desconocido'}`);
            }
        } catch (error) {
            console.error('Error deleting record:', error);
        }
    };

    const handleFileUpload = async (e: any) => {
        const fileList = e.target?.files || e.dataTransfer?.files || [];
        const files = Array.from(fileList) as File[];
        if (files.length === 0) return;

        setIsUploading(true);
        setUploadProgress({ current: 0, total: files.length });
        const newUploadedUrls: string[] = [];

        try {
            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                setUploadProgress({ current: i + 1, total: files.length });
                const url = await uploadEvidence(
                    file,
                    'Certificados_Residuos',
                    formData.documentType.replace(/[^A-Za-z0-9]/g, '_') || 'DOC',
                    formData.date,
                    formData.responsable,
                    'RESIDUOS',
                    'MEDIO_AMBIENTE',
                    selectedZones.join(', '),
                    'Gestión de Residuos'
                );
                newUploadedUrls.push(url);
            }
            setUploadedFiles(prev => [...prev, ...newUploadedUrls]);
        } catch (error: any) {
            alert(`Error al subir archivo: ${error.message}`);
        } finally {
            setIsUploading(false);
            if (e.target) if (e.target && e.target.type === 'file') e.target.value = '';
        }
    };

    const removeFile = (indexToRemove: number) => {
        setUploadedFiles(prev => prev.filter((_, index) => index !== indexToRemove));
    };

    const filteredRecords = records.filter(r =>
        (!filterDocType || r.documentType === filterDocType) &&
        (!filterDate || r.date === filterDate) &&
        (!filterLocation || r.zona?.includes(filterLocation))
    );

    const getColumnRecords = (col: CertificateColumn) =>
        filteredRecords.filter(r => col.match(r.documentType));

    const otherRecords = filteredRecords.filter(
        r => !CERTIFICATE_COLUMNS.some(col => col.match(r.documentType))
    );

    const visibleColumns = filterDocType
        ? CERTIFICATE_COLUMNS.filter(col => col.match(filterDocType))
        : CERTIFICATE_COLUMNS;

    const renderRecordCard = (rec: any, iconBg: string) => (
        <Card key={rec.id} className="bg-slate-950/90 border-slate-800 hover:border-emerald-500/30 transition-all">
            <div className="p-3.5">
                <div className="flex justify-between items-start gap-2 mb-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                        <div className={`w-7 h-7 rounded-lg ${iconBg} font-black flex items-center justify-center text-xs shrink-0`}>
                            <FileText size={14} />
                        </div>
                        <div className="min-w-0">
                            <p className="text-[11px] font-bold text-white flex items-center gap-1">
                                <Calendar size={11} className="text-slate-400 shrink-0" /> {rec.date}
                            </p>
                            <p className="text-[10px] text-slate-500 truncate" title={rec.documentType}>{rec.documentType}</p>
                        </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                        <button
                            onClick={() => handleEdit(rec)}
                            className="p-1.5 bg-slate-800 hover:bg-emerald-500/20 text-slate-400 hover:text-emerald-400 rounded-lg transition-all flex items-center justify-center"
                            title="Editar"
                        >
                            <Edit2 size={13} />
                        </button>
                        <button
                            onClick={() => exportRecordToPDF('Gestión de Residuos', rec, `Gestion_Residuos_${rec.date}.pdf`)}
                            className="p-1.5 bg-slate-800 hover:bg-emerald-500/20 text-slate-400 hover:text-emerald-400 rounded-lg transition-all flex items-center justify-center"
                            title="Descargar Fila en PDF"
                        >
                            <DownloadCloud size={13} />
                        </button>
                        <button
                            onClick={() => handleDelete(rec.id)}
                            className="p-1.5 bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-400 rounded-lg transition-all"
                            title="Eliminar"
                        >
                            <Trash2 size={13} />
                        </button>
                    </div>
                </div>
                <div className="pt-2 border-t border-slate-800/50">
                    <p className="text-[9px] font-black text-slate-600 uppercase">Zona / Proyecto</p>
                    <p className="text-[10px] text-slate-300 truncate" title={rec.zona}>{rec.zona || '—'}</p>
                </div>
                {rec.fileUrls && rec.fileUrls.length > 0 && (
                    <div className="pt-2 mt-2 border-t border-slate-800/50">
                        <p className="text-[9px] font-black text-slate-600 uppercase mb-1.5">Archivos Adjuntos ({rec.fileUrls.length})</p>
                        <div className="flex flex-wrap gap-1.5">
                            {rec.fileUrls.map((url: string, idx: number) => (
                                <div key={idx} className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-0.5">
                                    <span className="text-[10px] font-bold text-slate-400">Arch. {idx + 1}</span>
                                    <button
                                        onClick={() => window.open(getDriveViewerUrl(url), '_blank')}
                                        className="p-0.5 hover:text-emerald-400 text-slate-500 transition-colors"
                                        title="Ver"
                                    >
                                        <FileText size={11} />
                                    </button>
                                    <a
                                        href={getDriveDownloadUrl(url)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="p-0.5 hover:text-blue-400 text-slate-500 transition-colors"
                                        title="Descargar"
                                    >
                                        <Download size={11} />
                                    </a>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </Card>
    );

    const renderColumn = (col: CertificateColumn, colRecords: any[]) => (
        <div
            key={col.id}
            className={`bg-slate-900/50 border border-slate-800/80 border-t-2 ${col.accentBorder} rounded-2xl flex flex-col overflow-hidden`}
        >
            <div className="p-3.5 border-b border-slate-800/80 bg-slate-900/80 flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-500 block">
                        {col.subtitle}
                    </span>
                    <h3 className="text-xs font-black text-white leading-snug mt-0.5">
                        {col.title}
                    </h3>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${col.badgeClass}`}>
                    {colRecords.length}
                </span>
            </div>
            <div className="p-3 space-y-3 flex-1">
                {colRecords.length === 0 ? (
                    <div className="text-center py-8 px-3 rounded-xl border border-dashed border-slate-800/80 text-slate-600 text-[10px] font-bold uppercase tracking-widest">
                        Sin registros
                    </div>
                ) : (
                    colRecords.map(rec => renderRecordCard(rec, col.iconBg))
                )}
            </div>
        </div>
    );

    return (
        <div className="flex h-screen bg-slate-950 text-slate-200 overflow-hidden">
            <main className="flex-1 overflow-auto p-4 md:p-8">
                <div className="max-w-[1920px] mx-auto space-y-6">
                    
                    {/* Header Premium Glassmorphism */}
                    <div className="bg-slate-900/40 backdrop-blur-md rounded-[2.5rem] border border-slate-800 p-8 shadow-2xl relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-full md:w-64 h-64 bg-emerald-500/5 blur-[120px] rounded-full -mr-32 -mt-32"></div>
                        
                        <div className="flex flex-col lg:flex-row items-center justify-between gap-6 relative z-10">
                            <div className="flex items-center gap-4">
                                <div className="p-3 bg-emerald-600 rounded-2xl shadow-lg shadow-emerald-900/40">
                                    <Archive className="text-white" size={32} />
                                </div>
                                <div>
                                    <h1 className="text-3xl font-black text-white uppercase tracking-tight">Gestión de Residuos</h1>
                                    <p className="text-xs text-slate-500 font-bold uppercase tracking-widest mt-1">Control de Certificados y Guías de Remisión</p>
                                </div>
                            </div>
                            
                            <button 
                                onClick={isAdding ? cancelEdit : () => setIsAdding(true)}
                                className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-3 rounded-2xl font-bold transition-all shadow-lg shadow-emerald-600/20 active:scale-95 flex items-center gap-2"
                            >
                                {isAdding ? <X size={20} /> : <Plus size={20} />}
                                {isAdding ? 'Cerrar Panel' : 'Subir Documento'}
                            </button>
                        </div>
                    </div>

                    {/* Add Document Panel */}
                    {isAdding && (
                        <Card className="bg-slate-900/80 border-slate-800 rounded-3xl p-6 shadow-xl animate-in fade-in slide-in-from-top-4 duration-300">
                            <h3 className="text-emerald-400 font-black uppercase text-sm tracking-widest mb-6 flex items-center gap-2">
                                <ArrowDownCircle size={18} /> {editingId ? 'Editar Documento' : 'Registrar Nuevo Documento'}
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-1">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1">Fecha Emisión</label>
                                    <input name="formData_date"
                                        type="date"
                                        value={formData.date}
                                        onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                                        className="w-full bg-slate-950 text-slate-300 px-4 py-3 rounded-xl border border-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all font-mono text-sm"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1">Tipo de Documento</label>
                                    <select name="formData_documentType"
                                        value={formData.documentType}
                                        onChange={(e) => setFormData({ ...formData, documentType: e.target.value })}
                                        className="w-full bg-slate-950 text-slate-300 px-4 py-3 rounded-xl border border-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all text-sm appearance-none"
                                    >
                                        <option value="">Seleccione tipo de documento...</option>
                                        {Object.entries(CERTIFICATE_GROUPS).map(([group, types]) => (
                                            <optgroup key={group} label={group} className="bg-slate-900 text-slate-400 font-bold">
                                                {types.map(t => <option key={t} value={t} className="text-white font-normal">{t}</option>)}
                                            </optgroup>
                                        ))}
                                    </select>
                                </div>

                                                                <div className="space-y-1 md:col-span-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1">Zonas / Proyectos (Selección Múltiple)</label>
                                    <div className="flex flex-wrap gap-2 mt-1">
                                        {SSOMA_LOCATIONS.map(l => (
                                            <button
                                                key={l}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedZones(prev => 
                                                        prev.includes(l) ? prev.filter(z => z !== l) : [...prev, l]
                                                    );
                                                }}
                                                className={`px-3 py-1.5 rounded-full text-[10px] font-bold border transition-colors ${
                                                    selectedZones.includes(l) ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50' : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-600'
                                                }`}
                                            >
                                                {l}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="space-y-1 md:col-span-3">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1">Subir Archivos (PDF)</label>
                                    <div 
                                        onDragOver={(e) => { e.preventDefault(); if (!isUploading) setIsDragging(true); }}
                                        onDragLeave={() => setIsDragging(false)}
                                        onDrop={(e) => { 
                                            e.preventDefault(); 
                                            setIsDragging(false); 
                                            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                                                handleFileUpload({ target: { files: e.dataTransfer.files } } as any);
                                            }
                                        }}
                                        className={`relative border-2 border-dashed rounded-xl p-4 transition-all flex items-center justify-center gap-3 cursor-pointer group ${
                                            isUploading ? 'border-amber-500 bg-amber-500/5' :
                                            isDragging ? 'border-emerald-500 bg-emerald-500/10' : 
                                            uploadedFiles.length > 0 ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-slate-800 hover:border-slate-700'
                                        }`}
                                    >
                                        <input name="input_79523" 
                                            type="file" multiple disabled={isUploading}
                                            onChange={handleFileUpload}
                                            className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-wait"
                                        />
                                        <div className={`p-2 rounded-lg ${isUploading ? 'bg-amber-500 animate-pulse' : 'bg-slate-800 group-hover:bg-emerald-900/50'}`}>
                                            {isUploading ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Upload size={20} className="text-slate-400 group-hover:text-emerald-400" />}
                                        </div>
                                        <div className="flex flex-col items-center">
                                            <p className="text-xs font-black uppercase text-slate-400 group-hover:text-white">
                                                {isUploading ? `Subiendo... ${uploadProgress.current}/${uploadProgress.total}` : uploadedFiles.length > 0 ? `${uploadedFiles.length} ARCHIVOS LISTOS` : 'Arrastra o haz clic aquí'}
                                            </p>
                                        </div>
                                        {isUploading && uploadProgress.total > 0 && (
                                            <div className="absolute bottom-0 left-0 h-1 bg-amber-500 transition-all duration-300" style={{ width: `${(uploadProgress.current / uploadProgress.total) * 100}%` }} />
                                        )}
                                    </div>
                                    
                                        {uploadedFiles.length > 0 && (
                                            <div className="flex flex-wrap gap-2 pt-3 pb-2">
                                                {uploadedFiles.map((url, idx) => (
                                                    <div key={idx} className="bg-slate-900/50 px-3 py-2 rounded-lg border border-slate-700 flex items-center gap-2 shadow-inner">
                                                        <FileText size={14} className="text-emerald-400" />
                                                        <span className="text-[11px] font-bold text-slate-300">Archivo {idx + 1}</span>
                                                        <button onClick={() => removeFile(idx)} className="text-slate-500 hover:text-red-400 ml-1 transition-colors">
                                                            <X size={14} />
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="md:col-span-2 flex justify-end gap-2 pt-4 border-t border-slate-800/50 mt-2">
                                        <button
                                            disabled={isSaving || isUploading}
                                            onClick={handleSave}
                                            className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-white px-8 py-3.5 rounded-xl font-black text-xs uppercase tracking-widest transition-all shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:shadow-[0_0_25px_rgba(16,185,129,0.4)] active:scale-95 flex items-center gap-2"
                                        >
                                            {isSaving ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Archive size={16} />}
                                            {isSaving ? 'Guardando...' : (editingId ? 'Actualizar Documento' : 'Registrar Documento')}
                                        </button>
                                        {editingId && (
                                            <button
                                                type="button"
                                                onClick={cancelEdit}
                                                className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-6 py-3.5 rounded-xl font-black text-xs uppercase tracking-widest transition-all active:scale-95 flex items-center gap-2"
                                            >
                                                <X size={16} /> Cancelar
                                            </button>
                                        )}
                                    </div>
                                </div>
                        </Card>
                    )}

                    {/* List Section */}
                    <div className="space-y-6">
                        <div className="flex flex-col md:flex-row md:items-center justify-between mb-2 gap-4">
                            <h2 className="text-sm font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 px-2">
                                <FileText size={18} className="text-emerald-500" />
                                Registro Documental
                            </h2>
                            <div className="flex items-center gap-2">
                                <div className="text-[10px] font-mono text-slate-500 bg-slate-950 px-3 py-1 rounded-full border border-slate-800">
                                    {filteredRecords.length} REGISTROS
                                </div>
                                <button
                                    onClick={() => {
                                        setIsDownloading(true);
                                        exportTableToPDF(
                                            'Gestión de Residuos',
                                            [
                                                { header: 'Fecha', dataKey: 'date' },
                                                { header: 'Documento', dataKey: 'documentType' },
                                                { header: 'Zona / Proyecto', dataKey: 'zona' },
                                            ],
                                            filteredRecords,
                                            `Gestion_Residuos_${new Date().toISOString().split('T')[0]}.pdf`
                                        );
                                        setIsDownloading(false);
                                    }}
                                    disabled={isDownloading || filteredRecords.length === 0}
                                    className="bg-slate-800 hover:bg-emerald-600 disabled:bg-slate-900 text-white px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 transition-all border border-slate-700"
                                >
                                    <DownloadCloud size={14} /> PDF
                                </button>
                                <button
                                    onClick={() => {
                                        setIsDownloading(true);
                                        handleBulkDownload(filteredRecords, 'Gestion_Residuos.zip', setDownloadMsg).finally(() => setIsDownloading(false));
                                    }}
                                    disabled={isDownloading || filteredRecords.length === 0}
                                    className="bg-slate-800 hover:bg-emerald-600 disabled:bg-slate-900 text-white px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 transition-all border border-slate-700"
                                >
                                    {isDownloading ? <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <DownloadCloud size={14} />}
                                    {isDownloading ? (downloadMsg || 'Comprimiendo...') : 'Descargar Visibles'}
                                </button>
                            </div>
                        </div>

                        {/* FILTERS */}
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6 bg-slate-800/30 p-4 rounded-2xl border border-slate-800/50 items-end">
                            <div className="space-y-1">
                                <div className="flex justify-between items-center px-1">
                                    <label className="text-[9px] font-black text-slate-500 uppercase">Filtrar por Fecha</label>
                                    {filterDate && (
                                        <button onClick={() => setFilterDate('')} className="text-[9px] text-red-400 hover:text-red-300 transition-colors">
                                            <X size={10} />
                                        </button>
                                    )}
                                </div>
                                <input name="filterDate" 
                                    type="date"
                                    value={filterDate}
                                    onChange={e => setFilterDate(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-[10px] text-white focus:border-emerald-500 outline-none"
                                />
                            </div>
                            <div className="space-y-1">
                                <div className="flex justify-between items-center px-1">
                                    <label className="text-[9px] font-black text-slate-500 uppercase">Filtrar por Tipo</label>
                                    {filterDocType && (
                                        <button onClick={() => setFilterDocType('')} className="text-[9px] text-red-400 hover:text-red-300 transition-colors">
                                            <X size={10} />
                                        </button>
                                    )}
                                </div>
                                <select name="filterDocType" 
                                    value={filterDocType}
                                    onChange={e => setFilterDocType(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-[10px] text-white focus:border-emerald-500 outline-none appearance-none"
                                >
                                    <option value="">Todos los tipos...</option>
                                    {Object.entries(CERTIFICATE_GROUPS).map(([group, types]) => (
                                        <optgroup key={group} label={group} className="bg-slate-900 text-slate-400 font-bold">
                                            {types.map(t => <option key={t} value={t} className="text-white font-normal">{t}</option>)}
                                        </optgroup>
                                    ))}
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
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-[10px] text-white focus:border-emerald-500 outline-none appearance-none"
                                >
                                    <option value="">Todos los lugares...</option>
                                    {SSOMA_LOCATIONS.map(l => <option key={l} value={l}>{l}</option>)}
                                </select>
                            </div>
                            <div className="space-y-1 flex flex-col justify-end h-[53px]">
                                <button 
                                    onClick={() => { setFilterDate(''); setFilterDocType(''); setFilterLocation(''); }}
                                    className={`w-full h-[33px] rounded-lg text-[10px] font-bold uppercase transition-all border flex items-center justify-center gap-2 active:scale-95 ${
                                        (filterDate || filterDocType || filterLocation)
                                        ? 'bg-red-500/10 hover:bg-red-500/20 text-red-400 border-red-500/20 shadow-lg shadow-red-950/20'
                                        : 'bg-slate-800/50 text-slate-500 border-slate-800 cursor-not-allowed opacity-50'
                                    }`}
                                    disabled={!(filterDate || filterDocType || filterLocation)}
                                >
                                    <X size={14} strokeWidth={3} /> Limpiar
                                </button>
                            </div>
                        </div>

                        {loading ? (
                            <div className="flex justify-center py-20">
                                <div className="w-10 h-10 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin" />
                            </div>
                        ) : filteredRecords.length === 0 ? (
                            <div className="text-center py-12 bg-slate-900/40 rounded-2xl border border-slate-800/60 text-slate-500 text-xs font-bold uppercase tracking-widest">
                                No hay documentos registrados
                            </div>
                        ) : (
                            <div className="space-y-6">
                                {/* 6 Columnas: Transporte y Disposición de Baños, Residuos y Aguas de Pozo Séptico */}
                                {visibleColumns.length > 0 && (
                                    <div
                                        className={`grid grid-cols-1 gap-3 items-start ${
                                            visibleColumns.length === 1
                                                ? 'max-w-md'
                                                : 'md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6'
                                        }`}
                                    >
                                        {visibleColumns.map(col => renderColumn(col, getColumnRecords(col)))}
                                    </div>
                                )}

                                {/* Otros certificados no clasificados (fallback para no ocultar registros) */}
                                {otherRecords.length > 0 && (
                                    <div className="space-y-3">
                                        {renderColumn(
                                            {
                                                id: 'otros-certificados',
                                                title: 'Otros Certificados',
                                                subtitle: 'Otros',
                                                accentBorder: 'border-t-slate-500',
                                                badgeClass: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
                                                iconBg: 'bg-slate-500/10 text-slate-400',
                                                match: () => true
                                            },
                                            otherRecords
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}
