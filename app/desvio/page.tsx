"use client";

import { useState, useEffect } from "react";
import {
    Map as MapIcon,
    Upload,
    Trash2,
    Image as ImageIcon,
    Calendar,
    User,
    FileText,
    Eye,
    X,
    Save,
    Target,
    Filter,
    ArrowUpRight,
    MapPin,
    AlertCircle,
    CheckCircle2,
    Download,
    TrendingUp,
    RotateCcw,
    Pencil
} from "lucide-react";
import * as Utils from '@/lib/utils';
import jsPDF from 'jspdf';
import { uploadEvidence } from "@/lib/uploadClient";
import { SSOMA_LOCATIONS } from "@/lib/locations";
import { useAuth, USER_LIST } from "@/lib/auth";
import * as Categories from "@/lib/categories";
import SearchableSelect from "@/components/SearchableSelect";

// --- TYPES ---
type DetourEvidenceRecord = {
    id: number;
    date: string;
    responsible: string;
    category: string;
    description: string;
    location: string;
    images: string[];
};

export default function DetourPage() {
    const { user } = useAuth();
    // --- STATE ---
    const [records, setRecords] = useState<DetourEvidenceRecord[]>([]);
    const [isLoaded, setIsLoaded] = useState(false);


    // Form State
    const [form, setForm] = useState({
        date: new Date().toISOString().split('T')[0],
        responsible: '',
        category: '',
        description: '',
        location: ''
    });
    const [images, setImages] = useState<string[]>([]);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });
    const [isSyncing, setIsSyncing] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);
    const [downloadMsg, setDownloadMsg] = useState('');
    const [previewFile, setPreviewFile] = useState<{ url: string, type: 'pdf' | 'image' } | null>(null);

    // Table Filter State
    const [filterDate, setFilterDate] = useState("");
    const [filterResponsible, setFilterResponsible] = useState("");
    const [filterArea, setFilterArea] = useState<"" | "SEGURIDAD" | "MEDIO AMBIENTE">("");
    const [filterCategory, setFilterCategory] = useState("");
    // Área seleccionada en el formulario (Seguridad vs Medio Ambiente)
    const [selectedFormArea, setSelectedFormArea] = useState<'SEGURIDAD' | 'MEDIO AMBIENTE'>('SEGURIDAD');
    // Pestaña activa en Rastro de Controles (Seguridad vs Medio Ambiente)
    const [activeRastroTab, setActiveRastroTab] = useState<'SEGURIDAD' | 'MEDIO AMBIENTE'>('SEGURIDAD');
    // Categories from static list
    const [detourCategories] = useState<Categories.DetourCategory[]>(Categories.DETOUR_CATEGORIES);
    const filteredFormCategories = detourCategories.filter(c => c.area === selectedFormArea);


    // --- EFFECT: LOAD/SAVE ---
    useEffect(() => {
        localStorage.removeItem('desvio_evidence_records'); // AUTO-KILL GHOSTS
        const loadRecords = async () => {
            try {
                const res = await fetch('/api/desvio-records');
                const data = await res.json();
                if (data.success && data.records.length > 0) {
                    const mapped = data.records.map((r: any) => ({
                        id: Number(r.id) || Number(r.record_id),
                        date: r.date,
                        responsible: r.responsible,
                        category: r.category,
                        description: r.description,
                        location: r.location || '',
                        images: typeof r.images === 'string' ? JSON.parse(r.images) : (r.images || [])
                    }));
                    setRecords(mapped);
                    try {
                        localStorage.setItem('desvio_evidence_records', JSON.stringify(mapped));
                    } catch (storageError) {
                        console.warn('LocalStorage quota exceeded, skipping local cache for desvios.');
                    }
                }
            } catch (e) {
                console.warn('Could not fetch Desvio records from cloud:', e);
            } finally {
                setIsLoaded(true);
            }
        };
        loadRecords();
    }, []);

    useEffect(() => {
        if (isLoaded) {
            localStorage.setItem('desvio_evidence_records', JSON.stringify(records));
            // Sync to cloud
            setIsSyncing(true);
            fetch('/api/desvio-records', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ records, userName: user?.name })
            })
                .catch(e => console.warn('Desvio cloud sync failed:', e))
                .finally(() => setIsSyncing(false));
        }
    }, [records, isLoaded]);

    // --- HANDLERS ---
    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files) return;

        if (!form.responsible || !form.category) {
            alert("⚠️ Por favor completa Responsable y Tipo de Documento antes de subir archivos.");
            if (e.target && e.target.type === 'file') e.target.value = '';
            return;
        }

        if (images.length + files.length > 9) {
            alert(`Solo puedes cargar hasta 9 archivos por registro.`);
            if (e.target && e.target.type === 'file') e.target.value = '';
            return;
        }

        try {
            setIsUploading(true);
            const uploadedUrls: string[] = [];
            const filesArray = Array.from(files);

            const catObj = detourCategories.find(c => c.id === form.category);
            const catLabel = catObj?.label || form.category || 'DocGestion';
            const catArea = catObj?.area === 'MEDIO AMBIENTE' ? 'medio_ambiente' : 'seguridad';
            const catShort = catLabel.split(' ').slice(0, 3).join('_').substring(0, 20).replace(/[^a-zA-Z0-9_]/g, '');
            const descWithCat = catShort;

            for (const file of filesArray) {
                setUploadProgress(prev => ({ ...prev, current: prev.current + 1 }));
                const extension = file.name.split('.').pop() || 'jpg';
                const filename = await Utils.generateFilename(
                    form.description,
                    form.date,
                    form.responsible,
                    extension
                );
                const url = await uploadEvidence(
                    file,
                    'DocGestion',
                    descWithCat,
                    form.date,
                    form.responsible,
                    'desvio',
                    catArea,
                    'General',
                    catLabel,
                    filename
                );
                const cleanOriginalName = file.name.replace(/\.[^/.]+$/, '').trim();
                const taggedUrl = cleanOriginalName
                    ? `${url.split('#')[0]}#name=${encodeURIComponent(cleanOriginalName)}`
                    : url;
                uploadedUrls.push(taggedUrl);
            }

            setImages(prev => [...prev, ...uploadedUrls]);
            alert(`✅ Se subieron ${uploadedUrls.length} archivos con éxito.`);
        } catch (error: any) {
            alert(`Error al subir: ${error.message}`);
        } finally {
            setIsUploading(false);
            if (e.target && e.target.type === 'file') e.target.value = ''; // Reset input
        }
    };

    const removeFile = (index: number) => {
        setImages(prev => prev.filter((_, i) => i !== index));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (isUploading) return;

        if (!form.responsible || !form.category) {
            alert("Por favor complete Responsable y Tipo de Documento.");
            return;
        }

        if (images.length === 0) {
            alert("Debe subir al menos un archivo como evidencia.");
            return;
        }

        if (editingId !== null) {
            setRecords(prev => prev.map(r => r.id === editingId ? {
                ...r,
                date: form.date,
                responsible: form.responsible,
                category: form.category,
                description: form.description,
                location: '',
                images: images
            } : r));
            setEditingId(null);
            setForm(prev => ({ ...prev, category: '', description: '', location: '' }));
            setImages([]);
            alert("✅ Documento de Gestión actualizado correctamente.");
            return;
        }

        const newRecord: DetourEvidenceRecord = {
            id: Date.now(),
            date: form.date,
            responsible: form.responsible,
            category: form.category,
            description: form.description,
            location: '',
            images: images
        };

        setRecords(prev => [newRecord, ...prev]);

        // Reset
        setForm(prev => ({ ...prev, category: '', description: '', location: '' }));
        setImages([]);
        alert("Documento de Gestión registrado y vinculado al Programa Anual.");
    };

    const getCleanFileUrl = (url: string) => String(url || '').split('#')[0].trim();

    const getFileDisplayName = (url: string, idx: number, total: number) => {
        const raw = String(url || '');
        const hashIdx = raw.indexOf('#name=');
        if (hashIdx !== -1) {
            try {
                const decoded = decodeURIComponent(raw.slice(hashIdx + 6)).trim();
                if (decoded) return decoded;
            } catch {}
        }
        return total > 1 ? `Archivo ${idx + 1}` : 'Archivo';
    };

    const renameUploadedFile = (index: number, newName: string) => {
        setImages(prev => prev.map((u, i) => {
            if (i !== index) return u;
            const base = getCleanFileUrl(u);
            const cleaned = newName.trim();
            return cleaned ? `${base}#name=${encodeURIComponent(cleaned)}` : base;
        }));
    };

    const getDirectDownloadUrl = (url: string) => {
        const clean = getCleanFileUrl(url);
        const sheetMatch = clean.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
        if (sheetMatch && sheetMatch[1]) {
            return `https://docs.google.com/spreadsheets/d/${sheetMatch[1]}/export?format=pdf&fitw=true`;
        }
        const driveMatch = clean.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
            clean.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/) ||
            clean.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
        if (driveMatch && driveMatch[1]) {
            return `https://drive.google.com/uc?export=download&id=${driveMatch[1]}`;
        }
        return clean;
    };

    const handleEdit = (record: DetourEvidenceRecord) => {
        const catObj = detourCategories.find(c => c.id === record.category);
        if (catObj?.area) {
            setSelectedFormArea(catObj.area);
        }
        setEditingId(record.id);
        setForm({
            date: record.date || new Date().toISOString().split('T')[0],
            responsible: record.responsible || '',
            category: record.category || '',
            description: record.description || '',
            location: record.location || ''
        });
        setImages(Array.isArray(record.images) ? [...record.images] : []);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const cancelEdit = () => {
        setEditingId(null);
        setForm({
            date: new Date().toISOString().split('T')[0],
            responsible: user?.name || '',
            category: '',
            description: '',
            location: ''
        });
        setImages([]);
    };

    const handleDelete = (id: number) => {
        const record = records.find(r => r.id === id);
        if (!Utils.canDeleteRecord(id, user?.role || 'user', record?.date)) {
            alert('\u23f1\ufe0f No se puede eliminar este registro.\nLos usuarios solo pueden eliminar documentos dentro de las primeras 24 horas de su ingreso.\nContacte al administrador si necesita realizar esta acci\u00f3n.');
            return;
        }
        if (confirm("¿Está seguro de eliminar este registro?")) {
            setRecords(prev => prev.filter(r => r.id !== id));
            fetch('/api/desvio-records', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'delete', id, userName: user?.name })
            }).catch(e => console.warn('Delete sync failed:', e));
        }
    };

    const getFileName = (record: DetourEvidenceRecord) => {
        const catLabel = detourCategories.find(c => c.id === record.category)?.label || record.category;
        const catShort = catLabel.split(' ').slice(0, 3).join('_').substring(0, 20).replace(/[^a-zA-Z0-9_]/g, '');
        return `DOC_GESTION_${catShort}_${record.date}`;
    };

    const generatePDF = (record: DetourEvidenceRecord) => {
        const doc = new jsPDF();
        let y = 20;

        doc.setFontSize(16);
        doc.setTextColor(20, 100, 200); // Blueish
        doc.text("REPORTE DE DOCUMENTOS DE GESTIÓN SSOMA", 105, y, { align: 'center' });
        y += 15;

        doc.setFontSize(10);
        doc.setTextColor(0);
        const recArea = detourCategories.find(c => c.id === record.category)?.area || 'SEGURIDAD';
        doc.text(`Fecha: ${record.date}`, 20, y);
        doc.text(`Responsable: ${record.responsible}`, 75, y);
        doc.text(`Área: ${recArea}`, 145, y);
        y += 8;

        doc.setFont("helvetica", "bold");
        doc.text("Actividad/Categoría:", 20, y);
        y += 5;
        doc.setFont("helvetica", "normal");
        const categoryLabel = detourCategories.find(c => c.id === record.category)?.label || record.category;
        const categoryLines = doc.splitTextToSize(categoryLabel, 170);
        doc.text(categoryLines, 20, y);
        y += (categoryLines.length * 5) + 5;

        if (record.description) {
            doc.setFont("helvetica", "bold");
            doc.text("Observaciones:", 20, y);
            y += 5;
            doc.setFont("helvetica", "normal");
            const descLines = doc.splitTextToSize(record.description, 170);
            doc.text(descLines, 20, y);
            y += (descLines.length * 5) + 5;
        }

        const imageFiles = record.images.filter(img => !img.toLowerCase().includes('.pdf'));
        const pdfFiles = record.images.filter(img => img.toLowerCase().includes('.pdf'));

        doc.setFont("helvetica", "bold");
        doc.text(`Evidencias (${record.images.length} archivos):`, 20, y);
        y += 10;

        if (pdfFiles.length > 0) {
            doc.setFontSize(9);
            doc.setTextColor(0, 0, 255);
            pdfFiles.forEach((pdf, idx) => {
                doc.text(`Archivo PDF Adjunto: [Ver PDF ${idx + 1}]`, 25, y);
                doc.link(25, y - 4, 100, 5, { url: pdf });
                y += 6;
            });
            y += 4;
            doc.setTextColor(0);
            doc.setFontSize(10);
        }

        imageFiles.forEach((img, index) => {
            if (y > 230) {
                doc.addPage();
                y = 20;
            }
            try {
                doc.addImage(img, 'JPEG', 20, y, 170, 100);
                y += 110;
            } catch (err) {}
        });

        doc.save(`${getFileName(record)}.pdf`);
    };

    return (
        <div className="flex h-screen bg-slate-950 text-slate-200 overflow-hidden">
            <main className="flex-1 overflow-auto p-4 md:p-8">
                <div className="max-w-full mx-auto space-y-6">

                    {/* Header */}
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-900/80 p-6 rounded-2xl border border-slate-800 backdrop-blur-sm">
                        <div>
                            <h1 className="text-3xl font-black text-white tracking-tighter mb-2 flex items-center gap-3">
                                <ArrowUpRight className="text-blue-500" size={32} />
                                Control de Documentos de Gestión
                            </h1>
                            <p className="text-slate-400 font-medium tracking-tight">Seguridad (PASST, Contingencia, IPERC, PETS, Mapas, Matriz de Requisitos Legales) y Medio Ambiente (IIAS, Cuadro de Resumen de Impactos, Matriz de Aspectos Ambientales)</p>
                        </div>
                        <div className="bg-slate-800/50 px-6 py-3 rounded-xl border border-slate-700">
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 text-center">Registros Totales</p>
                            <p className="text-2xl font-black text-white text-center">{records.length}</p>
                        </div>
                    </div>

                    <div className="space-y-6">

                        {/* FORMULARIO COMPACTO ARRIBA */}
                        <div className="w-full">
                            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-2xl">
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                    <h3 className="text-blue-400 font-bold text-sm flex flex-wrap items-center gap-2 uppercase tracking-tight">
                                        {editingId !== null ? <Pencil size={16} className="text-amber-400" /> : <Upload size={16} />}
                                        {editingId !== null ? 'Editar Documento de Gestión' : 'Nuevo Documento de Gestión'}
                                        {isSyncing && (
                                            <span className="flex items-center gap-1 text-[8px] bg-blue-900/50 text-blue-300 px-2 py-0.5 rounded-full animate-pulse border border-blue-700/30">
                                                SINC...
                                            </span>
                                        )}
                                    </h3>
                                    {editingId !== null && (
                                        <button
                                            type="button"
                                            onClick={cancelEdit}
                                            className="px-3 py-1 text-[10px] font-bold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg uppercase tracking-wider transition-colors"
                                        >
                                            Cancelar Edición
                                        </button>
                                    )}
                                </div>

                                <form onSubmit={handleSubmit} className="space-y-3">
                                    <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-12 gap-3 items-end">
                                        <div className="xl:col-span-2 space-y-1">
                                            <label className="text-[9px] font-black text-slate-400 uppercase">Fecha</label>
                                            <div className="relative group">
                                                <Calendar className="absolute left-2.5 top-2.5 text-slate-500" size={14} />
                                                <input name="form_date"
                                                    type="date"
                                                    value={form.date}
                                                    onChange={e => setForm({ ...form, date: e.target.value })}
                                                    className="w-full h-[38px] bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-2 text-white text-xs focus:border-blue-500 outline-none transition-colors"
                                                    required
                                                />
                                            </div>
                                        </div>

                                        <div className="xl:col-span-2 space-y-1">
                                            <label className="text-[9px] font-black text-slate-400 uppercase">Responsable</label>
                                            <div className="relative group">
                                                <User className="absolute left-2.5 top-2.5 text-slate-500" size={14} />
                                                <select name="form_responsible"
                                                    value={form.responsible}
                                                    onChange={e => setForm({ ...form, responsible: e.target.value })}
                                                    className="w-full h-[38px] bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-2 text-white text-xs focus:border-blue-500 outline-none appearance-none transition-colors"
                                                    required
                                                >
                                                    <option value="">Seleccionar...</option>
                                                    {USER_LIST.map(u => <option key={u.name} value={u.name}>{u.name}</option>)}
                                                </select>
                                            </div>
                                        </div>

                                        <div className="xl:col-span-2 space-y-1">
                                            <label className="text-[9px] font-black text-slate-400 uppercase">Área</label>
                                            <div className="grid grid-cols-2 gap-1.5 h-[38px]">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedFormArea('SEGURIDAD');
                                                        setForm(prev => ({ ...prev, category: '' }));
                                                    }}
                                                    className={`px-2 rounded-lg text-[10px] font-black uppercase tracking-tight border transition-all ${
                                                        selectedFormArea === 'SEGURIDAD'
                                                            ? 'bg-blue-600 text-white border-blue-400 shadow-sm'
                                                            : 'bg-slate-950 text-slate-400 border-slate-700 hover:border-blue-500/50 hover:text-blue-300'
                                                    }`}
                                                >
                                                    🛡️ Seg.
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedFormArea('MEDIO AMBIENTE');
                                                        setForm(prev => ({ ...prev, category: '' }));
                                                    }}
                                                    className={`px-2 rounded-lg text-[10px] font-black uppercase tracking-tight border transition-all ${
                                                        selectedFormArea === 'MEDIO AMBIENTE'
                                                            ? 'bg-emerald-600 text-white border-emerald-400 shadow-sm'
                                                            : 'bg-slate-950 text-slate-400 border-slate-700 hover:border-emerald-500/50 hover:text-emerald-300'
                                                    }`}
                                                >
                                                    🌿 M.A.
                                                </button>
                                            </div>
                                        </div>

                                        <div className="xl:col-span-2 space-y-1">
                                            <label className="text-[9px] font-black text-slate-400 uppercase">
                                                Tipo — {selectedFormArea === 'SEGURIDAD' ? 'Seguridad' : 'M. Ambiente'}
                                            </label>
                                            <SearchableSelect name="form_category" 
                                                options={filteredFormCategories}
                                                value={form.category}
                                                onChange={(val) => setForm({ ...form, category: val })}
                                                placeholder={selectedFormArea === 'SEGURIDAD' ? 'Doc. Seguridad...' : 'Doc. M. Ambiente...'}
                                                icon={<MapIcon size={14} />}
                                            />
                                        </div>

                                        <div className="xl:col-span-2 space-y-1">
                                            <label className="text-[9px] font-black text-slate-400 uppercase">Archivos (Max 9)</label>
                                            <div
                                                onDragOver={(e) => { e.preventDefault(); if (!isUploading) setIsDragging(true); }}
                                                onDragLeave={() => setIsDragging(false)}
                                                onDrop={(e) => {
                                                    e.preventDefault();
                                                    setIsDragging(false);
                                                    if (!isUploading && e.dataTransfer?.files?.length) {
                                                        handleFileUpload({ target: { files: e.dataTransfer.files } } as any);
                                                    }
                                                }}
                                                className={`h-[38px] border border-dashed rounded-lg px-2.5 transition-all flex items-center justify-center gap-2 cursor-pointer group relative ${
                                                    isUploading
                                                        ? 'border-amber-500 bg-amber-500/10'
                                                        : isDragging
                                                            ? 'border-blue-400 bg-blue-500/15'
                                                            : 'border-slate-700 hover:bg-slate-800/50 bg-slate-950'
                                                }`}
                                            >
                                                <input name="input_57582"
                                                    type="file"
                                                    accept=".pdf,.xlsx,.xls,.csv,.doc,.docx,image/*"
                                                    onChange={handleFileUpload}
                                                    multiple
                                                    disabled={isUploading}
                                                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-50"
                                                />
                                                <Upload size={14} className={isDragging ? 'text-blue-300 animate-bounce' : 'text-slate-400 group-hover:text-blue-400'} />
                                                <span className="text-[11px] font-medium text-slate-300 truncate">
                                                    {isUploading
                                                        ? 'Subiendo...'
                                                        : images.length > 0
                                                            ? `${images.length} archivo(s) +`
                                                            : 'Subir archivos'}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="xl:col-span-2">
                                            <button
                                                type="submit"
                                                className={`w-full h-[38px] font-bold text-xs rounded-lg shadow-lg transition-all active:scale-95 flex items-center justify-center gap-1.5 ${
                                                    editingId !== null
                                                        ? 'bg-amber-600 hover:bg-amber-500 text-white shadow-amber-900/20'
                                                        : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-900/20'
                                                }`}
                                            >
                                                <Save size={14} /> {editingId !== null ? 'Actualizar' : 'Guardar Documento'}
                                            </button>
                                        </div>
                                    </div>

                                    {images.length > 0 && (
                                        <div className="flex flex-wrap gap-2 bg-slate-950 p-2 rounded-lg border border-slate-800">
                                            {images.map((img, idx) => (
                                                <div key={idx} className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-slate-900 border border-slate-700 text-[10px] text-blue-300 font-bold">
                                                    <FileText size={11} className="shrink-0" />
                                                    <input
                                                        type="text"
                                                        value={getFileDisplayName(img, idx, images.length)}
                                                        onChange={(e) => renameUploadedFile(idx, e.target.value)}
                                                        placeholder={`Archivo ${idx + 1}`}
                                                        className="bg-transparent text-blue-200 text-[10px] font-bold outline-none border-b border-transparent focus:border-blue-400 w-56 sm:w-72"
                                                        title="Puedes editar el nombre visible del archivo"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => removeFile(idx)}
                                                        className="ml-0.5 text-red-400 hover:text-red-300 shrink-0"
                                                        title="Quitar archivo"
                                                    >
                                                        <X size={11} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </form>
                            </div>
                        </div>

                        {/* LISTA A TODO LO ANCHO DEBAJO */}
                        <div className="w-full">
                            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl overflow-hidden">
                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                                    <h3 className="text-white font-bold text-lg flex items-center gap-2">
                                        <FileText size={20} className="text-emerald-400" /> Rastro de Controles
                                    </h3>
                                    <div className="flex items-center gap-3 w-full sm:w-auto">
                                        {isDownloading && (
                                            <span className="text-[10px] text-blue-400 font-bold uppercase tracking-widest animate-pulse flex items-center gap-1">
                                                <RotateCcw size={10} className="animate-spin" /> {downloadMsg}
                                            </span>
                                        )}
                                        <button
                                            onClick={() => Utils.handleBulkDownload(
                                                records.filter(r => {
                                                    const matchesDate = filterDate === "" || r.date === filterDate;
                                                    const matchesResp = filterResponsible === "" || (r.responsible?.toLowerCase() || "").includes(filterResponsible.toLowerCase());
                                                    const catArea = detourCategories.find(c => c.id === r.category)?.area || 'SEGURIDAD';
                                                    const matchesArea = filterArea === "" || catArea === filterArea;
                                                    const matchesCat = filterCategory === "" || r.category === filterCategory;
                                                    return matchesDate && matchesResp && matchesArea && matchesCat;
                                                }), 
                                                'desvios', setIsDownloading, setDownloadMsg, true)}
                                            disabled={isDownloading || records.length === 0}
                                            className="w-full sm:w-auto bg-slate-800 hover:bg-blue-600 text-white px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                                        >
                                            <Download size={14} /> Descargar Visibles (ZIP)
                                        </button>
                                    </div>
                                </div>

                                {/* FILTERS */}
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6 bg-blue-950/10 p-4 rounded-xl border border-blue-500/10 items-end">
                                    <div className="space-y-1">
                                        <div className="flex justify-between items-center px-1">
                                            <label className="text-[9px] font-black text-slate-500 uppercase">Filtrar por Fecha</label>
                                            {filterDate && (
                                                <button onClick={() => setFilterDate("")} className="text-[9px] text-red-400 hover:text-red-300 transition-colors">
                                                    <X size={10} />
                                                </button>
                                            )}
                                        </div>
                                        <input name="filterDate"
                                            type="date"
                                            value={filterDate}
                                            onChange={e => setFilterDate(e.target.value)}
                                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-[10px] text-white focus:border-blue-500 outline-none transition-colors"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <div className="flex justify-between items-center px-1">
                                            <label className="text-[9px] font-black text-slate-500 uppercase">Filtrar por Responsable</label>
                                            {filterResponsible && (
                                                <button onClick={() => setFilterResponsible("")} className="text-[9px] text-red-400 hover:text-red-300 transition-colors">
                                                    <X size={10} />
                                                </button>
                                            )}
                                        </div>
                                        <SearchableSelect name="SearchableSelect_90096" 
                                            options={USER_LIST.map(u => ({ id: u.name, label: u.name }))}
                                            value={filterResponsible}
                                            onChange={(val) => setFilterResponsible(val)}
                                            placeholder="Todos los responsables..."
                                            className="[&>div]:bg-slate-950 [&>div]:border-slate-700 [&>div]:py-1.5 [&>div]:px-3 [&>div]:text-[10px]"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <div className="flex justify-between items-center px-1">
                                            <label className="text-[9px] font-black text-slate-500 uppercase">Filtrar por Categoría</label>
                                            {filterCategory && (
                                                <button onClick={() => setFilterCategory("")} className="text-[9px] text-red-400 hover:text-red-300 transition-colors">
                                                    <X size={10} />
                                                </button>
                                            )}
                                        </div>
                                        <SearchableSelect name="filterCategory" 
                                            options={detourCategories}
                                            value={filterCategory}
                                            onChange={(val) => setFilterCategory(val)}
                                            placeholder="Todas las categorías..."
                                            className="[&>div]:bg-slate-950 [&>div]:border-slate-700 [&>div]:py-1.5 [&>div]:px-3 [&>div]:text-[10px]"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <div className="flex justify-between items-center px-1">
                                            <label className="text-[9px] font-black text-slate-500 uppercase">Filtrar por Área</label>
                                            {filterArea && (
                                                <button onClick={() => setFilterArea("")} className="text-[9px] text-red-400 hover:text-red-300 transition-colors">
                                                    <X size={10} />
                                                </button>
                                            )}
                                        </div>
                                        <select
                                            value={filterArea}
                                            onChange={e => setFilterArea(e.target.value as any)}
                                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-[10px] text-white focus:border-blue-500 outline-none"
                                        >
                                            <option value="">Todas las áreas...</option>
                                            <option value="SEGURIDAD">Seguridad</option>
                                            <option value="MEDIO AMBIENTE">Medio Ambiente</option>
                                        </select>
                                    </div>
                                    <div className="flex flex-col justify-end h-full">
                                        <button
                                            onClick={() => {
                                                setFilterDate("");
                                                setFilterResponsible("");
                                                setFilterCategory("");
                                                setFilterArea("");
                                            }}
                                            className={`w-full h-[33px] rounded-lg text-[10px] font-bold uppercase transition-all border flex items-center justify-center gap-2 active:scale-95 ${
                                                (filterDate || filterResponsible || filterCategory || filterArea)
                                                ? 'bg-red-500/10 hover:bg-red-500/20 text-red-400 border-red-500/20 shadow-lg shadow-red-950/20'
                                                : 'bg-slate-800/50 text-slate-500 border-slate-800 cursor-not-allowed opacity-50'
                                            }`}
                                            disabled={!(filterDate || filterResponsible || filterCategory || filterArea)}
                                        >
                                            <RotateCcw size={12} strokeWidth={3} /> Limpiar Filtros
                                        </button>
                                    </div>
                                </div>

                                {/* RESUMEN MENSUAL */}
                                <div className="flex flex-wrap gap-2 mb-6 bg-slate-900/50 p-3 rounded-2xl border border-slate-800">
                                    {['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SET', 'OCT', 'NOV', 'DIC'].map((m, i) => {
                                        const count = records.filter(r => {
                                            const mPart = parseInt(r.date?.split('-')[1] || "0");
                                            return mPart === (i + 1);
                                        }).length;
                                        return (
                                            <div key={m} className={`flex-1 flex flex-col items-center justify-center min-w-[45px] py-2 rounded-xl border transition-all ${count > 0 ? 'bg-amber-500/10 border-amber-500/30 text-amber-400' : 'bg-slate-950/50 border-slate-800/50 text-slate-600 opacity-40'}`}>
                                                <span className="text-[7px] font-black uppercase tracking-tighter mb-0.5">{m}</span>
                                                <span className="text-[10px] font-black">{count}</span>
                                            </div>
                                        );
                                    })}
                                    <div className="flex flex-col items-center justify-center min-w-[70px] py-2 rounded-xl border bg-emerald-500/10 border-emerald-500/30 text-emerald-400 ml-auto">
                                        <span className="text-[7px] font-black uppercase tracking-tighter">TOTAL</span>
                                        <span className="text-[10px] font-black">{records.length}</span>
                                    </div>
                                </div>

                                
                                {/* BOTONES DE PESTAÑA PARA SEPARAR SEGURIDAD Y MEDIO AMBIENTE */}
                                {(() => {
                                    const activeArea = filterArea || activeRastroTab;
                                    const segCount = records.filter(r => (detourCategories.find(c => c.id === r.category)?.area || 'SEGURIDAD') === 'SEGURIDAD').length;
                                    const maCount = records.filter(r => detourCategories.find(c => c.id === r.category)?.area === 'MEDIO AMBIENTE').length;
                                    const isMA = activeArea === 'MEDIO AMBIENTE';
                                    const areaCats = detourCategories.filter(c => c.area === activeArea);

                                    return (
                                        <div className="space-y-4">
                                            <div className="flex flex-wrap items-center gap-3">
                                                <button
                                                    type="button"
                                                    onClick={() => { setActiveRastroTab('SEGURIDAD'); if (filterArea) setFilterArea(''); }}
                                                    className={`flex items-center gap-2.5 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider border transition-all active:scale-95 ${
                                                        activeArea === 'SEGURIDAD'
                                                            ? 'bg-blue-600 text-white border-blue-400 shadow-lg shadow-blue-900/30'
                                                            : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-blue-500/50 hover:text-blue-300'
                                                    }`}
                                                >
                                                    <span>🛡️ Seguridad</span>
                                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                                        activeArea === 'SEGURIDAD' ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                                                    }`}>
                                                        {segCount}
                                                    </span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => { setActiveRastroTab('MEDIO AMBIENTE'); if (filterArea) setFilterArea(''); }}
                                                    className={`flex items-center gap-2.5 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider border transition-all active:scale-95 ${
                                                        activeArea === 'MEDIO AMBIENTE'
                                                            ? 'bg-emerald-600 text-white border-emerald-400 shadow-lg shadow-emerald-900/30'
                                                            : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-emerald-500/50 hover:text-emerald-300'
                                                    }`}
                                                >
                                                    <span>🌿 Medio Ambiente</span>
                                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                                        activeArea === 'MEDIO AMBIENTE' ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                                                    }`}>
                                                        {maCount}
                                                    </span>
                                                </button>
                                            </div>

                                            <div className={`rounded-2xl border p-4 bg-slate-950/40 ${isMA ? 'border-emerald-500/25' : 'border-blue-500/25'}`}>
                                                <div className={`grid grid-cols-1 sm:grid-cols-2 ${isMA ? 'lg:grid-cols-3' : 'lg:grid-cols-3 xl:grid-cols-6'} gap-4`}>
                                                    {areaCats.map((cat) => {
                                                        const catRecords = records.filter(r => {
                                                            const matchesDate = filterDate === "" || r.date === filterDate;
                                                            const matchesResp = filterResponsible === "" || (r.responsible?.toLowerCase() || "").includes(filterResponsible.toLowerCase());
                                                            const matchesCat = filterCategory === "" || r.category === filterCategory;
                                                            return r.category === cat.id && matchesDate && matchesResp && matchesCat;
                                                        });
                                                        return (
                                                            <div key={cat.id} className={`min-w-0 bg-slate-950/85 border border-slate-800 rounded-xl p-3.5 flex flex-col justify-between transition-all shadow-lg ${isMA ? 'hover:border-emerald-500/40' : 'hover:border-blue-500/40'}`}>
                                                                <div>
                                                                    <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-800/80">
                                                                        <h4 className={`text-[11px] font-black uppercase tracking-tight leading-snug ${isMA ? 'text-emerald-400' : 'text-blue-400'}`}>{cat.label}</h4>
                                                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${catRecords.length > 0 ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-slate-800 text-slate-500'}`}>
                                                                            {catRecords.length}
                                                                        </span>
                                                                    </div>
                                                                    {catRecords.length === 0 ? (
                                                                        <p className="text-[10px] text-slate-600 italic py-4 text-center">Sin documentos registrados</p>
                                                                    ) : (
                                                                        <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                                                                            {catRecords.map(r => (
                                                                                <div key={r.id} className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 flex flex-col gap-2">
                                                                                    <div className="flex items-center justify-between gap-2 text-[10px]">
                                                                                        <span className="font-mono font-bold text-slate-200 whitespace-nowrap">{r.date}</span>
                                                                                        <span className="text-slate-400 truncate" title={r.responsible}>{r.responsible}</span>
                                                                                    </div>
                                                                                    <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-800/60">
                                                                                        {(r.images || []).map((fileUrl, idx) => {
                                                                                            const displayName = getFileDisplayName(fileUrl, idx, r.images.length);
                                                                                            return (
                                                                                            <div key={idx} className="flex items-stretch w-full rounded-md overflow-hidden border border-blue-500/30 bg-blue-500/10">
                                                                                                <button
                                                                                                    type="button"
                                                                                                    onClick={() => setPreviewFile({ url: fileUrl, type: getCleanFileUrl(fileUrl).toLowerCase().includes('.pdf') ? 'pdf' : 'image' })}
                                                                                                    className="flex-1 flex items-center gap-1.5 px-2 py-1.5 hover:bg-blue-500/30 text-blue-300 text-[9px] font-bold transition-colors min-w-0 text-left"
                                                                                                    title={`Ver: ${displayName}`}
                                                                                                >
                                                                                                    <Eye size={10} className="shrink-0" />
                                                                                                    <span className="break-words whitespace-normal leading-tight">{displayName}</span>
                                                                                                </button>
                                                                                                <a
                                                                                                    href={getDirectDownloadUrl(fileUrl)}
                                                                                                    target="_blank"
                                                                                                    rel="noopener noreferrer"
                                                                                                    download
                                                                                                    className="inline-flex items-center justify-center px-2 py-1.5 bg-blue-500/20 hover:bg-emerald-500/30 text-emerald-300 border-l border-blue-500/30 transition-colors shrink-0"
                                                                                                    title={`Descargar: ${displayName}`}
                                                                                                >
                                                                                                    <Download size={10} />
                                                                                                </a>
                                                                                            </div>
                                                                                            );
                                                                                        })}
                                                                                    </div>
                                                                                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1 border-t border-slate-800/50">
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() => Utils.handleBulkDownload([r], `DocGestion_${r.date}`, setIsDownloading, setDownloadMsg, true)}
                                                                                            className="inline-flex items-center gap-1 px-2 py-1 text-[9px] font-bold text-blue-300 bg-slate-800 hover:bg-blue-500/20 border border-slate-700 rounded-md transition-colors"
                                                                                            title="Descargar todos los archivos del registro"
                                                                                        >
                                                                                            <Download size={10} /> Descargar
                                                                                        </button>
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() => generatePDF(r)}
                                                                                            className="inline-flex items-center gap-1 px-2 py-1 text-[9px] font-bold text-emerald-300 bg-slate-800 hover:bg-emerald-500/20 border border-slate-700 rounded-md transition-colors"
                                                                                            title="Generar reporte PDF"
                                                                                        >
                                                                                            <FileText size={10} /> PDF
                                                                                        </button>
                                                                                        {(user?.role === 'developer' || user?.role === 'manager' || user?.name === r.responsible) && (
                                                                                            <>
                                                                                                <button
                                                                                                    type="button"
                                                                                                    onClick={() => handleEdit(r)}
                                                                                                    className="inline-flex items-center gap-1 px-2 py-1 text-[9px] font-bold text-amber-300 bg-slate-800 hover:bg-amber-500/20 border border-slate-700 rounded-md transition-colors"
                                                                                                    title="Modificar registro y archivos"
                                                                                                >
                                                                                                    <Pencil size={10} /> Modificar
                                                                                                </button>
                                                                                                <button
                                                                                                    type="button"
                                                                                                    onClick={() => handleDelete(r.id)}
                                                                                                    className="p-1 text-red-400 bg-slate-800 hover:bg-red-500/20 border border-slate-700 rounded-md transition-colors"
                                                                                                    title="Eliminar registro"
                                                                                                >
                                                                                                    <Trash2 size={11} />
                                                                                                </button>
                                                                                            </>
                                                                                        )}
                                                                                    </div>
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })()}
                            </div>
                        </div>

                    </div>
                </div>
            </main>

            {previewFile && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-4" onClick={() => setPreviewFile(null)}>
                    <div className="relative max-w-4xl w-full flex flex-col bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
                        <div className="w-full p-4 border-b border-slate-800 flex justify-between items-center">
                            <h3 className="text-white font-bold flex items-center gap-2 truncate">
                                Vista Previa — {getFileDisplayName(previewFile.url, 0, 1)}
                            </h3>
                            <div className="flex items-center gap-2">
                                <a
                                    href={getDirectDownloadUrl(previewFile.url)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    download
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg transition-colors"
                                >
                                    <Download size={14} /> Descargar
                                </a>
                                <button onClick={() => setPreviewFile(null)} className="text-slate-400 hover:text-white bg-slate-800 p-2 rounded-full transition-colors"><X size={20} /></button>
                            </div>
                        </div>
                        <div className="w-full h-[70vh] p-2 bg-black/20">
                            <iframe src={Utils.getDriveViewerUrl(getCleanFileUrl(previewFile.url), false)} className="w-full h-full rounded-lg border-0 shadow-2xl" />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
