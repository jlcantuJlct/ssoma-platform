"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import {
    Trash2,
    Plus,
    Save,
    Calendar,
    MapPin,
    AlertTriangle,
    TrendingUp,
    BarChart,
    PieChart as PieIcon,
    ArrowDownRight,
    Scale,
    CheckCircle2,
    Upload,
    Eye,
    Edit2,
    X,
    Filter,
    RotateCcw,
    FileText,
    FileSpreadsheet,
    Download,
    FolderUp,
    Loader2
} from "lucide-react";
import SearchableSelect from "@/components/SearchableSelect";
import { sanitizeRecords, sanitizeValue, getDriveViewerUrl, canDeleteRecord} from "@/lib/utils";
import { 
    BarChart as RechartsBarChart, 
    Bar, 
    XAxis, 
    YAxis, 
    CartesianGrid, 
    Tooltip, 
    ResponsiveContainer, 
    PieChart as RechartsPieChart, 
    Pie, 
    Cell,
    LineChart,
    Line,
    Legend
} from 'recharts';
import { SSOMA_LOCATIONS } from "@/lib/locations";
import { useAuth, USER_LIST } from "@/lib/auth";
import { uploadEvidence } from "@/lib/uploadClient";

// --- TYPES ---
type WasteWeightRecord = {
    id: number;
    date: string;
    wasteType: string;
    weight: number;
    location: string;
    category: 'Peligroso' | 'No Peligroso' | 'RAEE';
    files: string[];
};

const WASTE_CATEGORIES = [
    // No Peligrosos (Aprovechables)
    { id: 'metalicos', label: 'RESIDUOS METALICOS', type: 'No Peligroso', color: '#64748b', unit: 'kg' },
    { id: 'papel_carton', label: 'PAPELES Y CARTONES', type: 'No Peligroso', color: '#3b82f6', unit: 'kg' },
    { id: 'plasticos', label: 'PLASTICOS', type: 'No Peligroso', color: '#10b981', unit: 'kg' },
    { id: 'vidrio', label: 'VIDRIO', type: 'No Peligroso', color: '#06b6d4', unit: 'kg' },
    { id: 'comida', label: 'RESIDUOS DE COMIDA', type: 'No Peligroso', color: '#f59e0b', unit: 'kg' },
    { id: 'madera', label: 'RESIDUOS DE MADERA', type: 'No Peligroso', color: '#8b5cf6', unit: 'kg' },
    { id: 'no_aprovechable', label: 'RESIDUOS NO APROVECHABLE', type: 'No Peligroso', color: '#ef4444', unit: 'kg' },
    
    // Peligrosos y Especiales
    { id: 'trapos', label: 'TRAPOS INDUSTRIALES', type: 'Peligroso', color: '#991b1b', unit: 'kg' },
    { id: 'tierra', label: 'TIERRA CONTAMINADA', type: 'Peligroso', color: '#78350f', unit: 'kg' },
    { id: 'solidos_p', label: 'RESIDUOS SOLIDOS (PEL)', type: 'Peligroso', color: '#b91c1c', unit: 'kg' },
    { id: 'liquidos_p', label: 'RESIDUOS LIQUIDOS', type: 'Peligroso', color: '#1e3a8a', unit: 'cilindro' },
    { id: 'topico', label: 'RESIDUOS DE TOPICO', type: 'Peligroso', color: '#be123c', unit: 'kg' },
    { id: 'raees', label: 'RAEEs', type: 'RAEE', color: '#4d7c0f', unit: 'kg' },
];

const CERT_TYPES = ["Certificado de Agua Residual", "Certificado de Residuos Comunes", "Manifiesto de Residuos Peligrosos", "Certificado de Operador (EO-RS)"];
const FULL_MONTHS = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];

export default function WasteManagementPage() {
    const { user } = useAuth();

    // --- STATE ---
    const [records, setRecords] = useState<WasteWeightRecord[]>([]);
    const [isLoaded, setIsLoaded] = useState(false);

    // Form State (Multi-entry)
    const [entryDate, setEntryDate] = useState(new Date().toISOString().split('T')[0]);
    const [entryLocation, setEntryLocation] = useState('');
    const [multiWeights, setMultiWeights] = useState<Record<string, string>>({});
    const [editingId, setEditingId] = useState<number | null>(null);
    
    const [filterLocation, setFilterLocation] = useState('');
    const [filterDate, setFilterDate] = useState('');
    const [filterWasteType, setFilterWasteType] = useState('');
    const [filterMonth, setFilterMonth] = useState(''); // 'YYYY-MM'
    const [files, setFiles] = useState<string[]>([]);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });
    const [isDragging, setIsDragging] = useState(false);
    const [previewFile, setPreviewFile] = useState<{ url: string, type: 'pdf' | 'image' } | null>(null);

    // --- EXCEL F-SIG-031 STATE ---
    const [templateStatus, setTemplateStatus] = useState<{ exists: boolean; filename: string; modifiedAt?: string } | null>(null);
    const [isExcelBusy, setIsExcelBusy] = useState(false);
    const [exportingKey, setExportingKey] = useState<string | null>(null);
    const [importPreview, setImportPreview] = useState<{
        metadata: { sheetName: string; proyecto: string; elaboradoPor: string; actualizadoAl: string; filename: string };
        rows: Array<{
            rowNumber: number;
            date: string;
            dateIsFallback: boolean;
            originalDescription: string;
            wasteType: string;
            category: 'No Peligroso' | 'Peligroso' | 'RAEE';
            weight: number;
            originalQuantity: number;
            unit: string;
            unitConverted: boolean;
            location: string;
            observations: string;
            matched: boolean;
            selected: boolean;
        }>;
        warnings: string[];
    } | null>(null);
    const [importDefaultLocation, setImportDefaultLocation] = useState('');
    const templateInputRef = useRef<HTMLInputElement | null>(null);
    const importInputRef = useRef<HTMLInputElement | null>(null);

    // --- DATA LOAD ---
    const fetchRecords = async () => {
        try {
            const res = await fetch('/api/pesaje-records');
            const data = await res.json();
            if (data.records && Array.isArray(data.records)) {
                setRecords(data.records);
            }
        } catch (err) {
            console.error("Error fetching waste records:", err);
        }
    };

    const fetchTemplateStatus = async () => {
        try {
            const res = await fetch('/api/residuos-excel?action=status');
            const data = await res.json();
            if (data.success) {
                setTemplateStatus({
                    exists: data.exists,
                    filename: data.filename,
                    modifiedAt: data.stats?.modifiedAt,
                });
            }
        } catch (err) {
            console.error("Error checking Excel template status:", err);
        }
    };

    useEffect(() => {
        fetchRecords();
        fetchTemplateStatus();
    }, []);

    // --- ANALYTICS & ACCUMULATION ---
    const accumulationData = useMemo(() => {
        const currentMonth = new Date().toISOString().substring(0, 7);
        const lastMonthDate = new Date();
        lastMonthDate.setMonth(lastMonthDate.getMonth() - 1);
        const lastMonth = lastMonthDate.toISOString().substring(0, 7);

        return WASTE_CATEGORIES.map(cat => {
            const catRecords = records.filter(r => r.wasteType === cat.label);
            const total = catRecords.reduce((acc, r) => acc + r.weight, 0);
            const currentMonthSum = catRecords
                .filter(r => r.date.startsWith(currentMonth))
                .reduce((acc, r) => acc + r.weight, 0);
            const lastMonthSum = catRecords
                .filter(r => r.date.startsWith(lastMonth))
                .reduce((acc, r) => acc + r.weight, 0);

            return {
                ...cat,
                currentMonthSum,
                lastMonthSum,
                total
            };
        });
    }, [records]);

    const stats = useMemo(() => {
        const totalWeight = records.reduce((acc, r) => acc + r.weight, 0);
        
        const monthsMap: Record<string, any> = {};
        
        records.forEach(r => {
            const month = r.date.substring(0, 7);
            if (!monthsMap[month]) {
                monthsMap[month] = { name: month };
                WASTE_CATEGORIES.forEach(cat => monthsMap[month][cat.label] = 0);
            }
            monthsMap[month][r.wasteType] = (monthsMap[month][r.wasteType] || 0) + r.weight;
        });

        const lineData = Object.values(monthsMap)
            .sort((a: any, b: any) => a.name.localeCompare(b.name))
            .slice(-12);

        return { totalWeight, lineData };
    }, [records]);

    const yearlyMatrix = useMemo(() => {
        const currentYear = new Date().getFullYear().toString();
        const matrix = WASTE_CATEGORIES.map(cat => {
            const row: any = { label: cat.label, type: cat.type, color: cat.color, unit: cat.unit, total: 0 };
            for(let i=1; i<=12; i++) {
                row[`m${i}`] = 0;
            }
            return row;
        });

        records.forEach(r => {
            if (r.date.startsWith(currentYear)) {
                const month = parseInt(r.date.split('-')[1]);
                const row = matrix.find(m => m.label === r.wasteType);
                if (row) {
                    row[`m${month}`] += r.weight;
                    row.total += r.weight;
                }
            }
        });

        return { year: currentYear, data: matrix };
    }, [records]);

    const monthlyExcelRecords = useMemo(() => {
        const grouped: Record<string, {
            monthKey: string;
            year: string;
            monthIndex: number;
            monthLabel: string;
            count: number;
            totalWeight: number;
            aprovechablesWeight: number;
            peligrososWeight: number;
            locations: Set<string>;
            records: WasteWeightRecord[];
        }> = {};

        records.forEach(r => {
            if (!r.date || r.date.length < 7) return;
            const monthKey = r.date.substring(0, 7); // YYYY-MM
            const [y, m] = monthKey.split('-');
            const mIdx = parseInt(m, 10) - 1;
            if (isNaN(mIdx) || mIdx < 0 || mIdx > 11) return;

            if (!grouped[monthKey]) {
                grouped[monthKey] = {
                    monthKey,
                    year: y,
                    monthIndex: mIdx,
                    monthLabel: `${FULL_MONTHS[mIdx]} ${y}`,
                    count: 0,
                    totalWeight: 0,
                    aprovechablesWeight: 0,
                    peligrososWeight: 0,
                    locations: new Set<string>(),
                    records: [],
                };
            }
            const g = grouped[monthKey];
            g.count += 1;
            g.totalWeight += Number(r.weight) || 0;
            if (r.category === 'No Peligroso') {
                g.aprovechablesWeight += Number(r.weight) || 0;
            } else {
                g.peligrososWeight += Number(r.weight) || 0;
            }
            if (r.location) g.locations.add(r.location);
            g.records.push(r);
        });

        return Object.values(grouped)
            .map(g => ({ ...g, locations: Array.from(g.locations) }))
            .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
    }, [records]);

    const filteredRecords = useMemo(() => {
        return records.filter(r => {
            const matchesLoc = !filterLocation || r.location === filterLocation;
            const matchesDate = !filterDate || r.date === filterDate;
            const matchesType = !filterWasteType || r.wasteType === filterWasteType;
            const matchesMonth = !filterMonth || r.date.startsWith(filterMonth);
            return matchesLoc && matchesDate && matchesType && matchesMonth;
        });
    }, [records, filterLocation, filterDate, filterWasteType, filterMonth]);

    // --- EXCEL F-SIG-031 HANDLERS ---
    const handleUploadTemplate = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            setIsExcelBusy(true);
            const fd = new FormData();
            fd.append('action', 'upload-template');
            fd.append('file', file);
            const res = await fetch('/api/residuos-excel', { method: 'POST', body: fd });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Error al cargar el formato Excel');
            }
            await fetchTemplateStatus();
            alert(`✅ Formato Excel cargado correctamente: ${file.name}\nSe utilizará como plantilla oficial F-SIG-031 para las exportaciones.`);
        } catch (err: any) {
            alert(`❌ Error al cargar el formato Excel: ${err.message}`);
        } finally {
            setIsExcelBusy(false);
            e.target.value = '';
        }
    };

    const handleDownloadTemplate = () => {
        window.open('/api/residuos-excel?action=template', '_blank');
    };

    const handleExportExcel = async (options?: { monthKey?: string; label?: string; customRecords?: WasteWeightRecord[] }) => {
        const key = options?.monthKey || 'ALL';
        try {
            setExportingKey(key);
            const elaboradoPor = user?.name || 'SSOMA';
            const params = new URLSearchParams({ action: 'export', elaboradoPor });

            let res: Response;
            if (options?.customRecords && options.customRecords.length > 0) {
                res = await fetch('/api/residuos-excel', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'export',
                        records: options.customRecords,
                        elaboradoPor,
                        actualizadoAl: options.label || new Date().toLocaleDateString('es-PE'),
                        fileSuffix: options.monthKey
                            ? (options.label || options.monthKey).replace(/\s+/g, '_')
                            : `Consolidado_${yearlyMatrix.year}`,
                        proyecto: filterLocation ? `Red Vial 6 - ${filterLocation}` : 'Red Vial 6',
                    }),
                });
            } else {
                if (options?.monthKey) params.set('month', options.monthKey);
                else params.set('year', yearlyMatrix.year);
                if (filterLocation) params.set('location', filterLocation);
                res = await fetch(`/api/residuos-excel?${params.toString()}`);
            }

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.error || 'No se pudo generar el archivo Excel');
            }

            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            const suffix = options?.label
                ? options.label.replace(/\s+/g, '_')
                : `Consolidado_${yearlyMatrix.year}`;
            a.download = `F-SIG-031_Control_Residuos_${suffix}.xlsx`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch (err: any) {
            alert(`❌ Error al exportar Excel F-SIG-031: ${err.message}`);
        } finally {
            setExportingKey(null);
        }
    };

    const handleImportExcelSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            setIsExcelBusy(true);
            const fd = new FormData();
            fd.append('action', 'import');
            fd.append('file', file);
            const res = await fetch('/api/residuos-excel', { method: 'POST', body: fd });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'No se pudo leer el archivo Excel');
            }
            if (!data.rows || data.rows.length === 0) {
                alert('⚠️ No se encontraron filas con cantidades mayores a 0 en el archivo Excel.\nVerifica que la columna "Cantidad" (Columna J) tenga valores numéricos.');
                return;
            }
            setImportDefaultLocation(entryLocation || SSOMA_LOCATIONS[0] || '');
            setImportPreview({
                metadata: data.metadata,
                rows: data.rows.map((r: any) => ({ ...r, selected: true })),
                warnings: data.warnings || [],
            });
        } catch (err: any) {
            alert(`❌ Error al importar Excel: ${err.message}`);
        } finally {
            setIsExcelBusy(false);
            e.target.value = '';
        }
    };

    const handleConfirmImport = async () => {
        if (!importPreview) return;
        const selectedRows = importPreview.rows.filter(r => r.selected && Number(r.weight) > 0);
        if (selectedRows.length === 0) {
            alert('⚠️ Selecciona al menos un registro válido para importar.');
            return;
        }

        const missingLoc = selectedRows.some(r => !(r.location || importDefaultLocation));
        if (missingLoc) {
            alert('⚠️ Selecciona una Sede / Ubicación por defecto antes de importar.');
            return;
        }

        try {
            setIsExcelBusy(true);
            const payloadRecords = selectedRows.map(r => {
                const catDef = WASTE_CATEGORIES.find(c => c.label === r.wasteType);
                return {
                    date: r.date,
                    wasteType: r.wasteType,
                    weight: Number(r.weight),
                    location: r.location || importDefaultLocation,
                    category: (catDef?.type as any) || r.category || 'No Peligroso',
                    files: [],
                };
            });

            const res = await fetch('/api/pesaje-records', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ records: payloadRecords }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Error guardando los registros importados');
            }

            await fetchRecords();
            setImportPreview(null);
            alert(`✅ Se importaron ${data.count || payloadRecords.length} registros desde el formato Excel F-SIG-031.`);
        } catch (err: any) {
            alert(`❌ Error al guardar importación: ${err.message}`);
        } finally {
            setIsExcelBusy(false);
        }
    };

    // --- HANDLERS ---
    const handleFileUpload = async (e: any) => {
        const inputFiles = (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) ? e.dataTransfer.files : e.target?.files;
        if (!inputFiles || inputFiles.length === 0) return;

        if (!entryLocation) {
            alert("⚠️ Por favor selecciona el lugar antes de subir la evidencia.");
            if (e.target && e.target.type === 'file') e.target.value = '';
            return;
        }

        try {
            setIsUploading(true);
            const uploadedUrls: string[] = [];
            const filesArray = Array.from(inputFiles);
            setUploadProgress({ current: 0, total: filesArray.length });

            for (const file of filesArray) {
                setUploadProgress(prev => ({ ...prev, current: prev.current + 1 }));
                const url = await uploadEvidence(
                    file,
                    'PMA',
                    `PESAJE_MASIVO_${entryLocation.replace(/\s+/g, '_')}`,
                    entryDate,
                    user?.name || 'S/N',
                    'pma',
                    'medio_ambiente',
                    entryLocation,
                    'Pesaje de Residuos'
                );
                uploadedUrls.push(url);
            }

            setFiles(prev => [...prev, ...uploadedUrls]);
        } catch (error: any) {
            alert(`Error al subir: ${error.message}`);
        } finally {
            setIsUploading(false);
            if (e.target && e.target.type === 'file') e.target.value = '';
        }
    };

    const handleSubmit = async (e: React.FormEvent, wasteTypeFilter: 'No Peligroso' | 'Peligroso') => {
        e.preventDefault();
        
        if (!entryLocation) {
            alert("⚠️ Selecciona una SEDE primero.");
            return;
        }

        if (editingId) {
            const oldRecord = records.find(r => r.id === editingId) || {} as WasteWeightRecord;
            const label = Object.keys(multiWeights)[0] || oldRecord.wasteType;
            const rawWeight = multiWeights[label];
            const weight = rawWeight !== undefined && rawWeight !== '' ? Number(rawWeight) : Number(oldRecord.weight || 0);
            const cat = WASTE_CATEGORIES.find(c => c.label === label);

            const updatedRecord: WasteWeightRecord = {
                ...oldRecord,
                id: editingId,
                date: entryDate,
                wasteType: label,
                weight,
                location: entryLocation,
                category: (cat?.type as any) || oldRecord.category || 'No Peligroso',
                files: files.length > 0 ? files : (oldRecord.files || [])
            };

            try {
                const res = await fetch('/api/pesaje-records', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'UPDATE', record: updatedRecord })
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.error || 'No se pudo actualizar el registro en la base de datos');
                }
                setRecords(prev => prev.map(rec => rec.id === editingId ? updatedRecord : rec));
                setEditingId(null);
                setMultiWeights({});
                setFiles([]);
                alert("✅ Registro actualizado correctamente.");
            } catch (err: any) {
                alert(`❌ Error al actualizar registro: ${err.message}`);
            }
            return;
        } else {
            const newEntries: WasteWeightRecord[] = [];
            const relevantCategories = WASTE_CATEGORIES.filter(c => 
                wasteTypeFilter === 'No Peligroso' ? c.type === 'No Peligroso' : c.type !== 'No Peligroso'
            ).map(c => c.label);

            Object.entries(multiWeights).forEach(([label, weight]) => {
                if (relevantCategories.includes(label) && Number(weight) > 0) {
                    const cat = WASTE_CATEGORIES.find(c => c.label === label);
                    newEntries.push({
                        id: Date.now() + Math.random(),
                        date: entryDate,
                        wasteType: label,
                        weight: Number(weight),
                        location: entryLocation,
                        category: (cat?.type as any) || 'No Peligroso',
                        files: files
                    });
                }
            });

            if (newEntries.length === 0) {
                alert("Ingresa al menos un peso en este panel.");
                return;
            }

            setRecords(prev => [...newEntries, ...prev]);

            // Sync CREATE to DB in background
            newEntries.forEach(rec => {
                fetch('/api/pesaje-records', {
                    method: 'POST',
                    body: JSON.stringify({ action: 'CREATE', record: rec })
                }).then(res => res.json()).then(data => {
                    if (data.success && data.id) {
                        setRecords(curr => curr.map(r => r.id === rec.id ? { ...r, id: data.id } : r));
                    }
                });
            });

            alert("Pesajes registrados correctamente.");
        }

        setMultiWeights({});
        setFiles([]);
    };

    const handleEdit = (record: WasteWeightRecord) => {
        setEditingId(record.id);
        setEntryDate(record.date);
        setEntryLocation(record.location);
        setMultiWeights({ [record.wasteType]: record.weight.toString() });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleDelete = async (id: number) => {
        const record = records.find(r => r.id === id);
        if (!canDeleteRecord(id, user?.role || 'user', record?.date)) {
            alert('\u23f1\ufe0f No se puede eliminar este registro.\nLos usuarios solo pueden eliminar documentos dentro de las primeras 24 horas de su ingreso.\nContacte al administrador si necesita realizar esta acci\u00f3n.');
            return;
        }
        if (confirm("¿Eliminar este pesaje?")) {
            setRecords(prev => prev.filter(r => r.id !== id));
            // Sync DELETE
            await fetch('/api/pesaje-records', {
                method: 'POST',
                body: JSON.stringify({ action: 'DELETE', id })
            });
        }
    };

    return (
        <div className="flex h-screen bg-slate-950 text-slate-200 overflow-hidden">
            <main className="flex-1 overflow-auto p-4 md:p-8">
                <div className="max-w-[1600px] mx-auto space-y-6">
                    
                    {/* Header */}
                    <div className="bg-slate-900 border border-slate-800 p-8 rounded-3xl shadow-2xl relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-full md:w-64 h-64 bg-emerald-500/10 blur-3xl -mr-32 -mt-32 rounded-full"></div>
                        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                            <div>
                                <h1 className="text-4xl font-black text-white tracking-tighter flex items-center gap-4 mb-2">
                                    <Scale size={40} className="text-emerald-500" />
                                    Panel de Control de Residuos
                                </h1>
                                <p className="text-slate-400 font-bold max-w-2xl">
                                    Monitoreo acumulado de segregación y gestión de certificados ambientales.
                                </p>
                            </div>
                            <div className="bg-slate-950/50 p-6 rounded-2xl border border-slate-800 text-center min-w-[200px]">
                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Peso Total Acumulado (KG)</p>
                                <p className="text-4xl font-black text-emerald-400">{stats.totalWeight.toLocaleString()} <span className="text-sm">kg</span></p>
                            </div>
                        </div>

                        {/* Hidden file inputs for Excel Template Upload & Data Import */}
                        <input
                            ref={templateInputRef}
                            type="file"
                            accept=".xlsx,.xls"
                            onChange={handleUploadTemplate}
                            className="hidden"
                        />
                        <input
                            ref={importInputRef}
                            type="file"
                            accept=".xlsx,.xls"
                            onChange={handleImportExcelSelect}
                            className="hidden"
                        />

                        {/* Excel F-SIG-031 Management Bar */}
                        <div className="relative z-10 mt-6 pt-5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                                    <FileSpreadsheet size={20} />
                                </div>
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-black text-white uppercase tracking-wider">
                                            Formato Excel F-SIG-031
                                        </span>
                                        {templateStatus?.exists && (
                                            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                                Plantilla Activa
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[11px] text-slate-400">
                                        {templateStatus?.exists
                                            ? `Formato base: ${templateStatus.filename}`
                                            : 'Carga el formato Excel F-SIG-031 para habilitar exportaciones oficiales'}
                                    </p>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    disabled={isExcelBusy}
                                    onClick={() => templateInputRef.current?.click()}
                                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-black uppercase tracking-wider flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
                                    title="Cargar o reemplazar el archivo plantilla Excel F-SIG-031"
                                >
                                    <FolderUp size={15} className="text-amber-400" />
                                    Cargar Formato
                                </button>

                                <button
                                    type="button"
                                    disabled={isExcelBusy || !templateStatus?.exists}
                                    onClick={handleDownloadTemplate}
                                    className="px-3.5 py-2 rounded-xl bg-slate-800/70 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[11px] font-black uppercase tracking-wider flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
                                    title="Descargar la plantilla en blanco F-SIG-031"
                                >
                                    <FileText size={15} className="text-sky-400" />
                                    Plantilla
                                </button>

                                <button
                                    type="button"
                                    disabled={isExcelBusy}
                                    onClick={() => importInputRef.current?.click()}
                                    className="px-3.5 py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 text-[11px] font-black uppercase tracking-wider flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
                                    title="Importar registros de residuos desde un archivo Excel F-SIG-031"
                                >
                                    {isExcelBusy ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
                                    Importar Excel
                                </button>

                                <button
                                    type="button"
                                    disabled={exportingKey === 'ALL' || records.length === 0}
                                    onClick={() => handleExportExcel()}
                                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-emerald-950/50 transition-all active:scale-95 disabled:opacity-50"
                                    title="Exportar los registros al formato oficial Excel F-SIG-031"
                                >
                                    {exportingKey === 'ALL' ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                                    Exportar Excel
                                </button>
                            </div>
                        </div>
                    </div>

                                        {/* Accumulation Summary Matrix Split */}
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                        
                        {/* Non-Hazardous Summary */}
                        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 shadow-xl overflow-x-auto">
                            <h3 className="text-emerald-400 font-black text-sm uppercase tracking-widest mb-6 flex items-center gap-2">
                                <TrendingUp size={18} /> Residuos Aprovechables (No Peligrosos) - {yearlyMatrix.year}
                            </h3>
                            <table className="w-full text-left whitespace-nowrap">
                                <thead>
                                    <tr className="text-[10px] font-black text-slate-500 uppercase border-b border-slate-800">
                                        <th className="pb-3 pl-2 text-[9px] min-w-[120px] sticky left-0 bg-slate-900 z-10">Tipo de Residuo</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">ENE</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">FEB</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">MAR</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">ABR</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">MAY</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">JUN</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">JUL</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">AGO</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">SET</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">OCT</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">NOV</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">DIC</th>
                                        <th className="pb-3 text-right pr-2 text-[9px] text-emerald-400">TOTAL</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800">
                                    {yearlyMatrix.data.filter((d: any) => d.type === 'No Peligroso').map((row: any, idx: number) => (
                                        <tr key={idx} className="group hover:bg-slate-800/30 transition-colors">
                                            <td className="py-2 pl-2 sticky left-0 bg-slate-900 group-hover:bg-slate-800 transition-colors z-10">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-1.5 h-6 rounded-full" style={{ backgroundColor: row.color }} />
                                                    <span className="font-bold text-white text-xs">{row.label}</span>
                                                </div>
                                            </td>
                                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => (
                                                <td key={m} className="py-3 text-center">
                                                    <span className={`text-[10px] font-mono font-bold ${row[`m${m}`] > 0 ? 'text-white' : 'text-slate-600'}`}>
                                                        {row[`m${m}`] > 0 ? row[`m${m}`].toFixed(1) : '-'}
                                                    </span>
                                                </td>
                                            ))}
                                            <td className="py-2 text-right pr-2 bg-emerald-500/5">
                                                <span className="text-sm font-black text-emerald-400">{row.total > 0 ? row.total.toFixed(1) : '0.0'} <span className="text-[10px] text-slate-500 font-normal">{row.unit}</span></span>
                                            </td>
                                        </tr>
                                    ))}
                                    {/* Total Row */}
                                    <tr className="bg-slate-800/50">
                                        <td className="py-2 pl-2 font-black text-white text-xs sticky left-0 bg-slate-800 z-10">TOTAL APROVECHABLES</td>
                                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => {
                                            const colTotal = yearlyMatrix.data.filter((d: any) => d.type === 'No Peligroso').reduce((sum: number, r: any) => sum + r[`m${m}`], 0);
                                            return (
                                                <td key={m} className="py-3 text-center">
                                                    <span className={`text-[10px] font-mono font-black ${colTotal > 0 ? 'text-emerald-400' : 'text-slate-600'}`}>
                                                        {colTotal > 0 ? colTotal.toFixed(1) : '-'}
                                                    </span>
                                                </td>
                                            );
                                        })}
                                        <td className="py-2 text-right pr-2 font-black text-emerald-400 text-sm">
                                            {yearlyMatrix.data.filter((d: any) => d.type === 'No Peligroso').reduce((sum: number, r: any) => sum + r.total, 0).toFixed(1)}
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>

                        {/* Hazardous Summary */}
                        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 shadow-xl overflow-x-auto">
                            <h3 className="text-red-400 font-black text-sm uppercase tracking-widest mb-6 flex items-center gap-2">
                                <AlertTriangle size={18} /> Residuos Peligrosos y Especiales - {yearlyMatrix.year}
                            </h3>
                            <table className="w-full text-left whitespace-nowrap">
                                <thead>
                                    <tr className="text-[10px] font-black text-slate-500 uppercase border-b border-slate-800">
                                        <th className="pb-3 pl-2 text-[9px] min-w-[120px] sticky left-0 bg-slate-900 z-10">Tipo de Residuo</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">ENE</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">FEB</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">MAR</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">ABR</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">MAY</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">JUN</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">JUL</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">AGO</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">SET</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">OCT</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">NOV</th>
                                        <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">DIC</th>
                                        <th className="pb-3 text-right pr-2 text-[9px] text-red-400">TOTAL</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800">
                                    {yearlyMatrix.data.filter((d: any) => d.type !== 'No Peligroso').map((row: any, idx: number) => (
                                        <tr key={idx} className="group hover:bg-slate-800/30 transition-colors">
                                            <td className="py-2 pl-2 sticky left-0 bg-slate-900 group-hover:bg-slate-800 transition-colors z-10">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-1.5 h-6 rounded-full" style={{ backgroundColor: row.color }} />
                                                    <span className="font-bold text-white text-xs">{row.label}</span>
                                                </div>
                                            </td>
                                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => (
                                                <td key={m} className="py-3 text-center">
                                                    <span className={`text-[10px] font-mono font-bold ${row[`m${m}`] > 0 ? 'text-white' : 'text-slate-600'}`}>
                                                        {row[`m${m}`] > 0 ? row[`m${m}`].toFixed(1) : '-'}
                                                    </span>
                                                </td>
                                            ))}
                                            <td className="py-2 text-right pr-2 bg-red-500/5">
                                                <span className="text-sm font-black text-red-400">{row.total > 0 ? row.total.toFixed(1) : '0.0'} <span className="text-[10px] text-slate-500 font-normal">{row.unit}</span></span>
                                            </td>
                                        </tr>
                                    ))}
                                    {/* Total Row */}
                                    <tr className="bg-slate-800/50">
                                        <td className="py-2 pl-2 font-black text-white text-xs sticky left-0 bg-slate-800 z-10">TOTAL PELIGROSOS</td>
                                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => {
                                            const colTotal = yearlyMatrix.data.filter((d: any) => d.type !== 'No Peligroso').reduce((sum: number, r: any) => sum + r[`m${m}`], 0);
                                            return (
                                                <td key={m} className="py-3 text-center">
                                                    <span className={`text-[10px] font-mono font-black ${colTotal > 0 ? 'text-red-400' : 'text-slate-600'}`}>
                                                        {colTotal > 0 ? colTotal.toFixed(1) : '-'}
                                                    </span>
                                                </td>
                                            );
                                        })}
                                        <td className="py-2 text-right pr-2 font-black text-red-400 text-sm">
                                            {yearlyMatrix.data.filter((d: any) => d.type !== 'No Peligroso').reduce((sum: number, r: any) => sum + r.total, 0).toFixed(1)}
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
{/* General Configuration Bar */}
                    <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 shadow-xl flex flex-wrap items-center justify-center gap-8">
                        <div className="flex items-center gap-3">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Fecha de Carga:</label>
                            <input name="entryDate" type="date" value={entryDate} onChange={e => setEntryDate(e.target.value)} className="bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm text-emerald-400 font-bold outline-none focus:border-emerald-500" />
                        </div>
                        <div className="flex items-center gap-3">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Sede / Ubicación:</label>
                            <select name="entryLocation" value={entryLocation} onChange={e => setEntryLocation(e.target.value)} className="bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm text-white font-bold outline-none focus:border-emerald-500">
                                <option value="">Seleccionar Sede...</option>
                                {SSOMA_LOCATIONS.map(l => <option key={l} value={l}>{l}</option>)}
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
                        
                        {/* LEFT: Aprovechables Form */}
                        <div className="xl:col-span-1 space-y-6">
                            <div className={`bg-slate-900 border rounded-3xl p-6 shadow-xl transition-all ${editingId ? 'opacity-50 pointer-events-none' : 'border-emerald-500/30'}`}>
                                <h3 className="text-emerald-400 font-black uppercase text-xs tracking-widest mb-6 flex items-center gap-2">
                                    <Plus size={16} /> Pesaje Aprovechables
                                </h3>

                                <form onSubmit={e => handleSubmit(e, 'No Peligroso')} className="space-y-6">
                                    <div className="space-y-3">
                                        {WASTE_CATEGORIES.filter(c => c.type === 'No Peligroso').map(cat => (
                                            <div key={cat.id} className="flex items-center justify-between gap-4 bg-slate-950 p-2 rounded-xl border border-slate-800 hover:border-emerald-500/50 transition-colors">
                                                <label className="text-[10px] font-bold text-slate-300 flex-1">{cat.label}</label>
                                                <input name="multiWeights_cat_label" 
                                                    type="number" 
                                                    step="0.01" 
                                                    placeholder="0.00"
                                                    value={multiWeights[cat.label] || ''}
                                                    onChange={e => setMultiWeights({...multiWeights, [cat.label]: e.target.value})}
                                                    className="w-20 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-xs text-emerald-400 font-mono text-right outline-none focus:border-emerald-500"
                                                />
                                            </div>
                                        ))}
                                    </div>

                                    <div className="space-y-2">
                                        <div 
                                            className={`border-2 border-dashed rounded-2xl p-4 transition-all text-center group cursor-pointer relative ${
                                                isDragging ? 'border-emerald-500 bg-emerald-500/20' : 'border-slate-800 hover:border-slate-600'
                                            }`}
                                            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                                            onDragLeave={() => setIsDragging(false)}
                                            onDrop={(e) => { e.preventDefault(); setIsDragging(false); handleFileUpload(e as any); }}
                                        >
                                            <input name="input_11499" type="file" onChange={handleFileUpload} className="absolute inset-0 opacity-0 cursor-pointer z-50" multiple />
                                            <Upload className={`mx-auto mb-2 ${isDragging ? 'text-emerald-500 animate-bounce' : 'text-slate-600'}`} size={20} />
                                            <p className="text-[10px] font-bold text-slate-500 group-hover:text-slate-300">
                                                {files.length > 0 ? `${files.length} ARCHIVOS` : 'SUBIR EVIDENCIA'}
                                            </p>
                                        </div>
                                    </div>

                                    <button type="submit" disabled={isUploading} className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase py-4 rounded-2xl shadow-xl transition-all active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-50">
                                        {isUploading ? "Subiendo..." : <><Save size={18} /> Guardar Aprovechables</>}
                                    </button>
                                </form>
                            </div>
                        </div>

                        {/* CENTER: Charts and History (2 columns wide) */}
                        <div className="xl:col-span-2 space-y-6">
                            
                            {/* Chart 1: Aprovechables */}
                            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl h-72">
                                <h3 className="text-emerald-400 font-bold text-xs uppercase tracking-widest mb-6 flex items-center gap-2">
                                    <BarChart size={16} /> Tendencia: Residuos Aprovechables
                                </h3>
                                <ResponsiveContainer width="100%" height="75%">
                                    <LineChart data={stats.lineData}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                                        <XAxis dataKey="name" stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} />
                                        <YAxis stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} />
                                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: 'none', borderRadius: '12px', fontSize: '9px' }} />
                                        <Legend iconType="circle" wrapperStyle={{ fontSize: '8px', fontWeight: 'bold', textTransform: 'uppercase', paddingTop: '15px' }} />
                                        {WASTE_CATEGORIES.filter(c => c.type === 'No Peligroso').map(cat => (
                                            <Line key={cat.id} type="monotone" dataKey={cat.label} stroke={cat.color} strokeWidth={2} dot={{ r: 3 }} name={cat.label} />
                                        ))}
                                    </LineChart>
                                </ResponsiveContainer>
                            </div>

                            {/* Chart 2: Peligrosos */}
                            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl h-72">
                                <h3 className="text-red-400 font-bold text-xs uppercase tracking-widest mb-6 flex items-center gap-2">
                                    <AlertTriangle size={16} /> Tendencia: Residuos Peligrosos
                                </h3>
                                <ResponsiveContainer width="100%" height="75%">
                                    <LineChart data={stats.lineData}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                                        <XAxis dataKey="name" stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} />
                                        <YAxis stroke="#64748b" fontSize={9} tickLine={false} axisLine={false} />
                                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: 'none', borderRadius: '12px', fontSize: '9px' }} />
                                        <Legend iconType="circle" wrapperStyle={{ fontSize: '8px', fontWeight: 'bold', textTransform: 'uppercase', paddingTop: '15px' }} />
                                        {WASTE_CATEGORIES.filter(c => c.type !== 'No Peligroso').map(cat => (
                                            <Line key={cat.id} type="monotone" dataKey={cat.label} stroke={cat.color} strokeWidth={2} dot={{ r: 3 }} name={cat.label} />
                                        ))}
                                    </LineChart>
                                </ResponsiveContainer>
                            </div>

                            {/* Detailed History Table Card */}
                            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
                                <div className="flex flex-col md:flex-row md:items-center justify-between mb-2 gap-4">
                                    <h3 className="text-white font-black text-lg flex items-center gap-2">
                                        <BarChart size={20} className="text-slate-500" /> Historial Detallado
                                    </h3>
                                    <div className="flex items-center gap-2">
                                        {filterMonth && (
                                            <button
                                                onClick={() => setFilterMonth('')}
                                                className="text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2.5 py-1 rounded-full flex items-center gap-1 hover:bg-emerald-500/25 transition-colors"
                                            >
                                                MES: {filterMonth} <X size={11} />
                                            </button>
                                        )}
                                        <div className="text-[10px] font-mono text-slate-500 bg-slate-950 px-3 py-1 rounded-full border border-slate-800">
                                            {filteredRecords.length} REGISTROS
                                        </div>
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
                                            {filterWasteType && (
                                                <button onClick={() => setFilterWasteType('')} className="text-[9px] text-red-400 hover:text-red-300 transition-colors">
                                                    <X size={10} />
                                                </button>
                                            )}
                                        </div>
                                        <SearchableSelect name="SearchableSelect_91288" 
                                            options={WASTE_CATEGORIES.map(c => ({ id: c.label, label: c.label }))}
                                            value={filterWasteType}
                                            onChange={(val) => setFilterWasteType(val)}
                                            placeholder="Todos los tipos..."
                                            className="[&>div]:bg-slate-950 [&>div]:border-slate-700 [&>div]:py-1.5 [&>div]:px-3 [&>div]:text-[10px]"
                                        />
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
                                        <SearchableSelect name="SearchableSelect_91357" 
                                            options={SSOMA_LOCATIONS.map(l => ({ id: l, label: l }))}
                                            value={filterLocation}
                                            onChange={(val) => setFilterLocation(val)}
                                            placeholder="Todos los lugares..."
                                            className="[&>div]:bg-slate-950 [&>div]:border-slate-700 [&>div]:py-1.5 [&>div]:px-3 [&>div]:text-[10px]"
                                        />
                                    </div>
                                    <div className="space-y-1 flex flex-col justify-end h-[53px]">
                                        <button 
                                            onClick={() => { setFilterLocation(''); setFilterDate(''); setFilterWasteType(''); setFilterMonth(''); }}
                                            className={`w-full h-[33px] rounded-lg text-[10px] font-bold uppercase transition-all border flex items-center justify-center gap-2 active:scale-95 ${
                                                (filterLocation || filterDate || filterWasteType || filterMonth)
                                                ? 'bg-red-500/10 hover:bg-red-500/20 text-red-400 border-red-500/20 shadow-lg shadow-red-950/20'
                                                : 'bg-slate-800/50 text-slate-500 border-slate-800 cursor-not-allowed opacity-50'
                                            }`}
                                            disabled={!(filterLocation || filterDate || filterWasteType || filterMonth)}
                                        >
                                            <RotateCcw size={14} strokeWidth={3} /> Limpiar Filtros
                                        </button>
                                    </div>
                                </div>

                                {/* RESUMEN MENSUAL */}
                                <div className="flex flex-wrap gap-2 mb-5">
                                    {['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SET', 'OCT', 'NOV', 'DIC'].map((m, i) => {
                                        const monthKey = `${yearlyMatrix.year}-${String(i + 1).padStart(2, '0')}`;
                                        const count = records.filter(r => r.date && r.date.startsWith(monthKey)).length;
                                        const isActive = filterMonth === monthKey;
                                        return (
                                            <button
                                                type="button"
                                                key={m}
                                                onClick={() => setFilterMonth(isActive ? '' : monthKey)}
                                                className={`flex flex-col items-center justify-center min-w-[42px] py-1.5 rounded-xl border transition-all ${
                                                    isActive
                                                        ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-lg shadow-emerald-500/20 scale-105'
                                                        : count > 0
                                                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
                                                            : 'bg-slate-950 border-slate-800 text-slate-600 opacity-50 hover:opacity-80'
                                                }`}
                                                title={`Filtrar registros de ${FULL_MONTHS[i]} ${yearlyMatrix.year}`}
                                            >
                                                <span className="text-[7px] font-black uppercase tracking-tighter">{m}</span>
                                                <span className="text-[9px] font-black">{count}</span>
                                            </button>
                                        );
                                    })}
                                    <button
                                        type="button"
                                        onClick={() => setFilterMonth('')}
                                        className={`flex flex-col items-center justify-center min-w-[60px] py-1.5 rounded-xl border ml-auto transition-all ${
                                            !filterMonth
                                                ? 'bg-blue-500/20 border-blue-400/50 text-blue-300'
                                                : 'bg-blue-500/10 border-blue-500/30 text-blue-400 hover:bg-blue-500/20'
                                        }`}
                                    >
                                        <span className="text-[7px] font-black uppercase tracking-tighter">TOTAL</span>
                                        <span className="text-[9px] font-black">{records.length}</span>
                                    </button>
                                </div>

                                {/* FORMATOS EXCEL F-SIG-031 POR MES */}
                                {monthlyExcelRecords.length > 0 && (
                                    <div className="mb-6 bg-slate-950/70 border border-emerald-500/20 rounded-2xl p-4">
                                        <div className="flex items-center justify-between gap-2 mb-3">
                                            <h4 className="text-[11px] font-black text-emerald-400 uppercase tracking-widest flex items-center gap-2">
                                                <FileSpreadsheet size={15} />
                                                Formatos Excel F-SIG-031 Registrados por Mes
                                            </h4>
                                            <span className="text-[10px] font-mono text-slate-500">
                                                {monthlyExcelRecords.length} {monthlyExcelRecords.length === 1 ? 'mes' : 'meses'}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[220px] overflow-y-auto pr-1">
                                            {monthlyExcelRecords.map(m => {
                                                const isSelectedMonth = filterMonth === m.monthKey;
                                                const isExportingThis = exportingKey === m.monthKey;
                                                return (
                                                    <div
                                                        key={m.monthKey}
                                                        className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-all ${
                                                            isSelectedMonth
                                                                ? 'bg-emerald-500/10 border-emerald-500/40'
                                                                : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                                                        }`}
                                                    >
                                                        <button
                                                            type="button"
                                                            onClick={() => setFilterMonth(isSelectedMonth ? '' : m.monthKey)}
                                                            className="flex items-center gap-3 text-left flex-1 min-w-0"
                                                            title="Clic para filtrar el historial detallado por este mes"
                                                        >
                                                            <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shrink-0">
                                                                <FileSpreadsheet size={16} />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <p className="text-xs font-black text-white truncate">
                                                                    F-SIG-031 — {m.monthLabel}
                                                                </p>
                                                                <p className="text-[10px] text-slate-400 font-mono truncate">
                                                                    {m.count} reg. • <span className="text-emerald-400 font-bold">{m.totalWeight.toFixed(1)} kg</span>
                                                                </p>
                                                            </div>
                                                        </button>

                                                        <button
                                                            type="button"
                                                            disabled={isExportingThis}
                                                            onClick={() => handleExportExcel({
                                                                monthKey: m.monthKey,
                                                                label: m.monthLabel,
                                                                customRecords: m.records,
                                                            })}
                                                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/30 text-[10px] font-black uppercase flex items-center gap-1.5 transition-all shrink-0 disabled:opacity-50"
                                                            title={`Descargar formato Excel F-SIG-031 de ${m.monthLabel}`}
                                                        >
                                                            {isExportingThis ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
                                                            Excel
                                                        </button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                <div className="overflow-x-auto max-h-[400px] overflow-y-auto no-scrollbar">
                                    <table className="w-full text-left">
                                        <thead>
                                            <tr className="text-[10px] font-black text-slate-500 uppercase border-b border-slate-800 sticky top-0 bg-slate-900 z-10">
                                                <th className="pb-3 pl-2 text-[9px] min-w-[100px]">Fecha</th>
                                                <th className="pb-4">Residuo</th>
                                                <th className="pb-4 text-right pr-3">Peso</th>
                                                <th className="pb-4">Lugar</th>
                                                <th className="pb-3 text-center px-0.5 text-[8px] sm:text-[9px]">Evidencia</th>
                                                <th className="pb-3 text-right pr-2 text-[9px]">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-800">
                                            {filteredRecords.map(r => {
                                                const catDef = WASTE_CATEGORIES.find(c => c.label === r.wasteType);
                                                return (
                                                    <tr key={r.id} className="group hover:bg-slate-800/30 transition-colors">
                                                        <td className="py-4 pl-2 text-xs font-mono text-slate-400">{r.date}</td>
                                                        <td className="py-4 text-xs font-bold text-white">{r.wasteType}</td>
                                                        <td className="py-4 text-right pr-3 text-xs font-mono font-black text-emerald-400 whitespace-nowrap">
                                                            {Number(r.weight).toFixed(1)} <span className="text-[9px] text-slate-500 font-normal">{catDef?.unit || 'kg'}</span>
                                                        </td>
                                                        <td className="py-4 text-xs text-slate-400">{r.location}</td>
                                                        <td className="py-4 text-center">
                                                            {r.files && r.files.length > 0 ? (
                                                                <button onClick={() => setPreviewFile({url: r.files[0], type: 'image'})} className="p-1.5 rounded bg-slate-800 border border-slate-700 hover:border-emerald-500">
                                                                    <Eye size={14} className="text-emerald-500" />
                                                                </button>
                                                            ) : <span className="text-[10px] text-slate-700 italic">N/A</span>}
                                                        </td>
                                                        <td className="py-4 text-right pr-2">
                                                            <div className="flex justify-end gap-2">
                                                                <button onClick={() => handleEdit(r)} className="p-2 text-slate-600 hover:text-amber-400 transition-colors">
                                                                    <Edit2 size={16} />
                                                                </button>
                                                                <button onClick={() => handleDelete(r.id)} className="p-2 text-slate-600 hover:text-red-400 transition-colors">
                                                                    <Trash2 size={16} />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>

                        {/* RIGHT: Peligrosos Form */}
                        <div className="xl:col-span-1 space-y-6">
                            <div className={`bg-slate-900 border rounded-3xl p-6 shadow-xl transition-all ${editingId ? 'border-amber-500 ring-2' : 'border-red-500/30'}`}>
                                <h3 className={`${editingId ? 'text-amber-500' : 'text-red-400'} font-black uppercase text-xs tracking-widest mb-6 flex items-center justify-between`}>
                                    <span className="flex items-center gap-2">
                                        {editingId ? <Edit2 size={16} /> : <AlertTriangle size={16} />} 
                                        {editingId ? 'Modificando' : 'Pesaje Peligrosos'}
                                    </span>
                                    {editingId && (
                                        <button onClick={() => { setEditingId(null); setMultiWeights({}); }} className="text-[9px] bg-amber-500/10 px-2 py-1 rounded-lg">
                                            CANCELAR
                                        </button>
                                    )}
                                </h3>

                                <form onSubmit={e => handleSubmit(e, 'Peligroso')} className="space-y-6">
                                    <div className="space-y-3">
                                        {(editingId
                                            ? WASTE_CATEGORIES.filter(c => {
                                                const recordToEdit = records.find(r => r.id === editingId);
                                                return c.label === recordToEdit?.wasteType;
                                            })
                                            : WASTE_CATEGORIES.filter(c => c.type !== 'No Peligroso')
                                        ).map(cat => {
                                            return (
                                                <div key={cat.id} className={`flex items-center justify-between gap-4 bg-slate-950 p-2 rounded-xl border border-slate-800 transition-colors ${editingId ? 'hover:border-amber-500/50' : 'hover:border-red-500/50'}`}>
                                                    <div className="flex-1">
                                                        <label className="text-[10px] font-bold text-slate-300 block leading-tight">{cat.label}</label>
                                                        <span className="text-[8px] text-slate-500 font-mono uppercase">{cat.unit}</span>
                                                    </div>
                                                    <input name="multiWeights_cat_label" 
                                                        type="number" 
                                                        step="0.01" 
                                                        placeholder="0.0"
                                                        value={multiWeights[cat.label] || ''}
                                                        onChange={e => setMultiWeights({...multiWeights, [cat.label]: e.target.value})}
                                                        className={`w-20 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-xs font-mono text-right outline-none ${editingId ? 'text-amber-400 focus:border-amber-500' : 'text-red-400 focus:border-red-500'}`}
                                                    />
                                                </div>
                                            );
                                        })}
                                    </div>

                                    <div className="space-y-2">
                                        <div className="border-2 border-dashed border-slate-800 rounded-2xl p-4 text-center cursor-pointer hover:border-red-500/50 relative">
                                            <input name="input_35715" type="file" onChange={handleFileUpload} className="absolute inset-0 opacity-0 cursor-pointer z-50" multiple />
                                            <Upload className="mx-auto mb-2 text-slate-600" size={20} />
                                            <p className="text-[10px] font-bold text-slate-500 uppercase">Subir Manifiesto / Guía</p>
                                        </div>
                                    </div>

                                    <button type="submit" disabled={isUploading} className={`w-full ${editingId ? 'bg-amber-600 hover:bg-amber-500' : 'bg-red-700 hover:bg-red-600'} text-white font-black uppercase py-4 rounded-2xl shadow-xl transition-all flex items-center justify-center gap-2`}>
                                        {isUploading ? "Subiendo..." : <><Save size={18} /> {editingId ? 'Guardar Cambios' : 'Guardar Peligrosos'}</>}
                                    </button>
                                </form>
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            {/* Preview Modal */}
            {previewFile && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm" onClick={() => setPreviewFile(null)}>
                    <div className="relative max-w-4xl w-full flex flex-col items-center gap-4" onClick={e => e.stopPropagation()}>
                        <img src={previewFile.url} className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl border border-white/10" />
                        <button onClick={() => setPreviewFile(null)} className="bg-slate-800 hover:bg-slate-700 text-white px-8 py-3 rounded-2xl font-black uppercase tracking-widest transition-all">
                            Cerrar
                        </button>
                    </div>
                </div>
            )}

            {/* Excel Import Preview Modal */}
            {importPreview && (
                <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm" onClick={() => !isExcelBusy && setImportPreview(null)}>
                    <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
                        {/* Modal Header */}
                        <div className="p-6 border-b border-slate-800 flex items-center justify-between gap-4">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 rounded-xl bg-blue-500/15 border border-blue-500/30 text-blue-400">
                                    <FileSpreadsheet size={22} />
                                </div>
                                <div>
                                    <h3 className="text-lg font-black text-white">Vista Previa de Importación — Excel F-SIG-031</h3>
                                    <p className="text-xs text-slate-400">
                                        Archivo: <span className="text-slate-200 font-bold">{importPreview.metadata.filename}</span> • Hoja: <span className="text-emerald-400 font-mono">{importPreview.metadata.sheetName}</span> • {importPreview.rows.filter(r => r.selected).length} de {importPreview.rows.length} registros seleccionados
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                disabled={isExcelBusy}
                                onClick={() => setImportPreview(null)}
                                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Default Location & Warnings */}
                        <div className="px-6 py-4 bg-slate-950/60 border-b border-slate-800 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-4">
                                <div className="flex items-center gap-3">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                        Sede / Ubicación por defecto:
                                    </label>
                                    <select
                                        value={importDefaultLocation}
                                        onChange={e => setImportDefaultLocation(e.target.value)}
                                        className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white font-bold outline-none focus:border-emerald-500"
                                    >
                                        <option value="">Seleccionar Sede...</option>
                                        {SSOMA_LOCATIONS.map(l => <option key={l} value={l}>{l}</option>)}
                                    </select>
                                </div>
                                <div className="text-xs font-mono text-emerald-400 font-bold">
                                    Total a importar: {importPreview.rows.filter(r => r.selected).reduce((s, r) => s + (Number(r.weight) || 0), 0).toFixed(2)} kg/u
                                </div>
                            </div>

                            {importPreview.warnings.length > 0 && (
                                <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-[11px] text-amber-300 space-y-1">
                                    <p className="font-black uppercase text-[10px] flex items-center gap-1.5">
                                        <AlertTriangle size={13} /> Revisar asignaciones automáticas:
                                    </p>
                                    {importPreview.warnings.map((w, i) => <p key={i}>• {w}</p>)}
                                </div>
                            )}
                        </div>

                        {/* Preview Table */}
                        <div className="flex-1 overflow-auto p-6">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="text-[10px] font-black text-slate-500 uppercase border-b border-slate-800">
                                        <th className="pb-3 pr-2 w-8">
                                            <input
                                                type="checkbox"
                                                checked={importPreview.rows.every(r => r.selected)}
                                                onChange={e => {
                                                    const checked = e.target.checked;
                                                    setImportPreview(prev => prev ? {
                                                        ...prev,
                                                        rows: prev.rows.map(r => ({ ...r, selected: checked }))
                                                    } : null);
                                                }}
                                            />
                                        </th>
                                        <th className="pb-3 pr-3">Fecha</th>
                                        <th className="pb-3 pr-3">Descripción Excel</th>
                                        <th className="pb-3 pr-3">Tipo en Panel</th>
                                        <th className="pb-3 pr-3 text-right">Cantidad</th>
                                        <th className="pb-3">Sede</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800">
                                    {importPreview.rows.map((row, idx) => (
                                        <tr key={idx} className={`${row.selected ? 'bg-transparent' : 'opacity-40'} hover:bg-slate-800/30`}>
                                            <td className="py-2.5 pr-2">
                                                <input
                                                    type="checkbox"
                                                    checked={row.selected}
                                                    onChange={e => {
                                                        const checked = e.target.checked;
                                                        setImportPreview(prev => prev ? {
                                                            ...prev,
                                                            rows: prev.rows.map((r, i) => i === idx ? { ...r, selected: checked } : r)
                                                        } : null);
                                                    }}
                                                />
                                            </td>
                                            <td className="py-2.5 pr-3">
                                                <input
                                                    type="date"
                                                    value={row.date}
                                                    onChange={e => {
                                                        const val = e.target.value;
                                                        setImportPreview(prev => prev ? {
                                                            ...prev,
                                                            rows: prev.rows.map((r, i) => i === idx ? { ...r, date: val, dateIsFallback: false } : r)
                                                        } : null);
                                                    }}
                                                    className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs font-mono text-emerald-400 outline-none focus:border-emerald-500"
                                                />
                                            </td>
                                            <td className="py-2.5 pr-3 text-xs text-slate-300">
                                                {row.originalDescription}
                                                {row.unitConverted && (
                                                    <span className="ml-1.5 text-[9px] bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded font-mono">
                                                        {row.originalQuantity} {row.unit} → kg
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-2.5 pr-3">
                                                <select
                                                    value={row.wasteType}
                                                    onChange={e => {
                                                        const val = e.target.value;
                                                        const cat = WASTE_CATEGORIES.find(c => c.label === val);
                                                        setImportPreview(prev => prev ? {
                                                            ...prev,
                                                            rows: prev.rows.map((r, i) => i === idx ? {
                                                                ...r,
                                                                wasteType: val,
                                                                category: (cat?.type as any) || r.category,
                                                                matched: true
                                                            } : r)
                                                        } : null);
                                                    }}
                                                    className={`bg-slate-950 border rounded-lg px-2 py-1 text-xs font-bold outline-none ${row.matched ? 'border-slate-800 text-white' : 'border-amber-500/60 text-amber-300'}`}
                                                >
                                                    {WASTE_CATEGORIES.map(c => (
                                                        <option key={c.id} value={c.label}>{c.label}</option>
                                                    ))}
                                                </select>
                                            </td>
                                            <td className="py-2.5 pr-3 text-right">
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    value={row.weight}
                                                    onChange={e => {
                                                        const val = Number(e.target.value);
                                                        setImportPreview(prev => prev ? {
                                                            ...prev,
                                                            rows: prev.rows.map((r, i) => i === idx ? { ...r, weight: val } : r)
                                                        } : null);
                                                    }}
                                                    className="w-24 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs font-mono text-right text-emerald-400 outline-none focus:border-emerald-500"
                                                />
                                            </td>
                                            <td className="py-2.5">
                                                <select
                                                    value={row.location || ''}
                                                    onChange={e => {
                                                        const val = e.target.value;
                                                        setImportPreview(prev => prev ? {
                                                            ...prev,
                                                            rows: prev.rows.map((r, i) => i === idx ? { ...r, location: val } : r)
                                                        } : null);
                                                    }}
                                                    className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-300 outline-none focus:border-emerald-500 max-w-[180px]"
                                                >
                                                    <option value="">(Usar sede por defecto)</option>
                                                    {SSOMA_LOCATIONS.map(l => <option key={l} value={l}>{l}</option>)}
                                                </select>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Modal Footer */}
                        <div className="p-6 border-t border-slate-800 flex items-center justify-end gap-3 bg-slate-950/50">
                            <button
                                type="button"
                                disabled={isExcelBusy}
                                onClick={() => setImportPreview(null)}
                                className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-black uppercase tracking-wider transition-all"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                disabled={isExcelBusy}
                                onClick={handleConfirmImport}
                                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-lg transition-all disabled:opacity-50"
                            >
                                {isExcelBusy ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                                Confirmar e Importar ({importPreview.rows.filter(r => r.selected).length})
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
