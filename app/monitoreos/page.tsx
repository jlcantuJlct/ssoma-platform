"use client";

import { useState, useEffect, useRef } from "react";
import {
    Activity,
    Upload,
    Trash2,
    FileText,
    Eye,
    X,
    Save,
    Calendar,
    Thermometer,
    Wind,
    Zap,
    Ear,
    DownloadCloud,
    ChevronDown,
    Check,
    Pencil
} from "lucide-react";
import { getDriveViewerUrl, canDeleteRecord} from '@/lib/utils';
import { exportTableToPDF, exportRecordToPDF } from "@/lib/pdfExport";
import { uploadEvidence } from "@/lib/uploadClient";
import { useAuth } from "@/lib/auth";
import SearchableSelect from "@/components/SearchableSelect";
import { SSOMA_LOCATIONS, DEFAULT_WORKSPACES, getActiveWorkspace } from "@/lib/locations";

const AGENT_OPTIONS = [
    { value: 'Físico', label: 'Físico (Ruido, Iluminación, etc)' },
    { value: 'Químico', label: 'Químico (Polvo, Gases)' },
    { value: 'Ergonómico', label: 'Ergonómico (Posturas, Cargas)' },
    { value: 'Psicosocial', label: 'Psicosocial' },
    { value: 'Biológico', label: 'Biológico' },
] as const;

type AgentValue = typeof AGENT_OPTIONS[number]['value'];

const parseAgents = (agentType: string): string[] =>
    String(agentType || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);

const hasAgent = (agentType: string, target: string): boolean =>
    parseAgents(agentType).some(a => a.toLowerCase() === target.toLowerCase());

type MonitoringRecord = {
    id: number;
    date: string;
    agentType: string;
    parameter: string; // Ej: Ruido, Polvo, Iluminación
    location: string;
    files: string[];
};

export default function MonitoringPage() {
    const { user } = useAuth();
    const [records, setRecords] = useState<MonitoringRecord[]>([]);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [isLoaded, setIsLoaded] = useState(false);
    const activeProject = user?.workspace || getActiveWorkspace() || 'Red Vial 6';
    const projectOptions = Array.from(new Set([...DEFAULT_WORKSPACES, activeProject]));
    const [form, setForm] = useState({
        date: new Date().toISOString().split('T')[0],
        agentTypes: ['Físico'] as AgentValue[],
        location: activeProject
    });

    useEffect(() => {
        setForm(prev => ({ ...prev, location: activeProject }));
    }, [activeProject]);
    const [isAgentDropdownOpen, setIsAgentDropdownOpen] = useState(false);
    const agentDropdownRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        const handleOutsideClick = (ev: MouseEvent) => {
            if (agentDropdownRef.current && !agentDropdownRef.current.contains(ev.target as Node)) {
                setIsAgentDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutsideClick);
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, []);

    const toggleAgent = (val: AgentValue) => {
        setForm(prev => {
            const exists = prev.agentTypes.includes(val);
            const next = exists
                ? prev.agentTypes.filter(a => a !== val)
                : [...prev.agentTypes, val];
            return { ...prev, agentTypes: next };
        });
    };
    const [files, setFiles] = useState<string[]>([]);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });
    const [previewFile, setPreviewFile] = useState<{ url: string, type: 'pdf' | 'image' } | null>(null);

    // Filter State
    const [filterDate, setFilterDate] = useState("");
    const [filterAgent, setFilterAgent] = useState("");
    const [filterLocation, setFilterLocation] = useState("");

    const fetchRecords = async () => {
        try {
            const res = await fetch('/api/monitoreos');
            const data = await res.json();
            if (data.success) {
                setRecords(data.records);
            }
        } catch (e) {
            console.error('Error fetching Monitoreo records:', e);
        } finally {
            setIsLoaded(true);
        }
    };

    useEffect(() => {
        const performMigrationAndLoad = async () => {
            const stored = null;
            if (stored) {
                try {
                    const parsed = JSON.parse(stored);
                    if (Array.isArray(parsed) && parsed.length > 0) {
                        await fetch('/api/monitoreos', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                action: 'bulk-create',
                                data: parsed,
                                userName: user?.name
                            })
                        });
                        localStorage.removeItem('monitoring_records_v1');
                        alert("¡Excelente! Tus registros locales antiguos han sido sincronizados a la nube.");
                    }
                } catch(e) {
                    console.error("Migration error", e);
                }
            }
            await fetchRecords();
        };

        if (user) {
            performMigrationAndLoad();
        } else {
            performMigrationAndLoad();
        }
    }, [user]);

    const handleFileUpload = async (e: any) => {
        const inputFiles = (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) ? e.dataTransfer.files : e.target?.files;
        if (!inputFiles || inputFiles.length === 0) return;
        try {
            setIsUploading(true);
            const uploadedUrls: string[] = [];
            for (const file of Array.from(inputFiles)) {
                const tag = (form.agentTypes.join('_') || 'MONITOREO').replace(/\s+/g, '_');
                const url = await uploadEvidence(file as File, 'MONITOREO', `INF_${tag}`, form.date, user?.name || 'S/N', 'monitoreo', 'higiene', form.location || activeProject, 'Monitoreo Ocupacional');
                uploadedUrls.push(url);
            }
            setFiles(prev => [...prev, ...uploadedUrls]);
        } catch (error: any) { alert(error.message); }
        finally { setIsUploading(false); }
    };

    const handleEdit = (r: MonitoringRecord) => {
        const parsed = parseAgents(r.agentType)
            .map(a => AGENT_OPTIONS.find(opt => opt.value.toLowerCase() === a.toLowerCase())?.value)
            .filter(Boolean) as AgentValue[];
        setEditingId(r.id);
        setForm({
            date: r.date || new Date().toISOString().split('T')[0],
            agentTypes: parsed.length > 0 ? parsed : ['Físico'],
            location: r.location || activeProject
        });
        setFiles(Array.isArray(r.files) ? r.files : []);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleCancelEdit = () => {
        setEditingId(null);
        setForm({
            date: new Date().toISOString().split('T')[0],
            agentTypes: ['Físico'],
            location: activeProject
        });
        setFiles([]);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (form.agentTypes.length === 0) return alert("Selecciona al menos un Tipo de Agente.");
        if (files.length === 0) return alert("Subir el informe de monitoreo (PDF).");

        try {
            setIsUploading(true);
            const selectedAgentsText = form.agentTypes.join(', ');
            const targetProject = form.location || activeProject;
            const newRecordData = {
                date: form.date,
                agentType: selectedAgentsText,
                parameter: selectedAgentsText,
                location: targetProject,
                files
            };

            if (editingId !== null) {
                const res = await fetch('/api/monitoreos', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'update',
                        id: editingId,
                        data: newRecordData,
                        userName: user?.name
                    })
                });
                const result = await res.json();
                if (result.success) {
                    setRecords(prev => prev.map(rec => rec.id === editingId ? { id: editingId, ...newRecordData } : rec));
                    handleCancelEdit();
                    alert("Informe de monitoreo actualizado correctamente.");
                } else {
                    alert("Error al actualizar en la nube: " + result.error);
                }
                return;
            }
            
            const res = await fetch('/api/monitoreos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'create',
                    data: newRecordData,
                    userName: user?.name
                })
            });
            const result = await res.json();

            if (result.success) {
                const newRecord: MonitoringRecord = { id: result.id, ...newRecordData };
                setRecords(prev => [newRecord, ...prev]);
                setForm(prev => ({ ...prev, location: activeProject }));
                setFiles([]);
                alert("Informe de monitoreo guardado correctamente.");
            } else {
                alert("Error al guardar en la nube: " + result.error);
            }
        } catch (error: any) {
            alert("Error de conexión: " + error.message);
        } finally {
            setIsUploading(false);
        }
    };

    const handleDelete = async (id: number) => {
        const record = records.find(r => r.id === id);
        if (!canDeleteRecord(id, user?.role || 'user', record?.date)) {
            alert('\u23f1\ufe0f No se puede eliminar este registro.\nLos usuarios solo pueden eliminar documentos dentro de las primeras 24 horas de su ingreso.\nContacte al administrador si necesita realizar esta acci\u00f3n.');
            return;
        }
        if (confirm("¿Eliminar este registro de monitoreo?")) {
            try {
                const res = await fetch('/api/monitoreos', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'delete', id, userName: user?.name })
                });
                const result = await res.json();
                if (result.success) {
                    setRecords(prev => prev.filter(r => r.id !== id));
                } else {
                    alert("Error al eliminar: " + result.error);
                }
            } catch (e) {
                alert("Error de red");
            }
        }
    };

    return (
        <div className="flex h-screen bg-slate-950 text-slate-200 overflow-hidden">
            <main className="flex-1 overflow-auto p-4 md:p-8">
                <div className="max-w-[1400px] mx-auto space-y-6">
                    <div className="bg-slate-900 border border-slate-800 p-8 rounded-3xl shadow-2xl relative overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center">
                        <div className="relative z-10">
                            <h1 className="text-4xl font-black text-white tracking-tighter flex items-center gap-4 mb-2">
                                <Activity size={40} className="text-rose-500" />
                                14 Monitoreos Ocupacionales SSTMA
                            </h1>
                            <p className="text-slate-400 font-bold max-w-2xl">Gestión de informes de monitoreo de agentes físicos, químicos, biológicos y ergonómicos.</p>
                        </div>
                        <div className="mt-4 md:mt-0 flex items-center gap-2 z-10">
                            <button
                                onClick={() => {
                                    const cols = [
                                        { header: 'Fecha', dataKey: 'date' },
                                        { header: 'Agente', dataKey: 'agentType' },
                                        { header: 'Parámetro', dataKey: 'parameter' },
                                        { header: 'Lugar', dataKey: 'location' }
                                    ];
                                    const filtered = records.filter(r => {
                                        const matchesDate = !filterDate || r.date === filterDate;
                                        const matchesAgent = !filterAgent || hasAgent(r.agentType, filterAgent);
                                        const matchesLoc = !filterLocation || r.location.toLowerCase().includes(filterLocation.toLowerCase());
                                        return matchesDate && matchesAgent && matchesLoc;
                                    });
                                    exportTableToPDF('Monitoreos Ocupacionales', cols, filtered, 'Monitoreos.pdf');
                                }}
                                className="bg-slate-800 hover:bg-rose-600 text-white px-4 py-3 rounded-2xl text-xs font-bold uppercase tracking-widest flex items-center gap-2 transition-all border border-slate-700"
                            >
                                <FileText size={18} />
                                Descargar PDF
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                        <div className="xl:col-span-1">
                            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
                                <form onSubmit={handleSubmit} className="space-y-4">
                                    <div className="space-y-1">
                                        <label className="text-[10px] font-black text-slate-500 uppercase">Fecha del Monitoreo</label>
                                        <input name="form_date" type="date" value={form.date} onChange={e => setForm({...form, date: e.target.value})} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm text-white focus:border-rose-500 outline-none" required />
                                    </div>
                                    <div className="space-y-1 relative" ref={agentDropdownRef}>
                                        <label className="text-[10px] font-black text-slate-500 uppercase">Tipo de Agente (Multiopción)</label>
                                        <button
                                            type="button"
                                            onClick={() => setIsAgentDropdownOpen(o => !o)}
                                            className={`w-full bg-slate-950 border rounded-xl px-4 py-2 text-sm text-left flex items-center justify-between gap-2 transition-colors outline-none ${isAgentDropdownOpen ? 'border-rose-500' : 'border-slate-800 hover:border-slate-700'}`}
                                        >
                                            <div className="flex flex-wrap gap-1.5 flex-1 min-w-0">
                                                {form.agentTypes.length === 0 ? (
                                                    <span className="text-slate-500">Seleccionar uno o más agentes...</span>
                                                ) : (
                                                    form.agentTypes.map(ag => (
                                                        <span
                                                            key={ag}
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[11px] font-bold"
                                                        >
                                                            {ag}
                                                            <span
                                                                role="button"
                                                                tabIndex={0}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    toggleAgent(ag);
                                                                }}
                                                                className="hover:text-white cursor-pointer"
                                                            >
                                                                <X size={11} />
                                                            </span>
                                                        </span>
                                                    ))
                                                )}
                                            </div>
                                            <ChevronDown size={16} className={`text-slate-400 shrink-0 transition-transform ${isAgentDropdownOpen ? 'rotate-180 text-rose-400' : ''}`} />
                                        </button>

                                        {isAgentDropdownOpen && (
                                            <div className="absolute left-0 right-0 mt-1.5 z-30 bg-slate-950 border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
                                                <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-slate-900/80">
                                                    <button
                                                        type="button"
                                                        onClick={() => setForm(prev => ({ ...prev, agentTypes: AGENT_OPTIONS.map(o => o.value) }))}
                                                        className="text-[10px] font-black uppercase text-rose-400 hover:text-rose-300"
                                                    >
                                                        Seleccionar todos
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setForm(prev => ({ ...prev, agentTypes: [] }))}
                                                        className="text-[10px] font-black uppercase text-slate-400 hover:text-white"
                                                    >
                                                        Limpiar
                                                    </button>
                                                </div>
                                                <div className="py-1 max-h-60 overflow-y-auto">
                                                    {AGENT_OPTIONS.map(opt => {
                                                        const checked = form.agentTypes.includes(opt.value);
                                                        return (
                                                            <button
                                                                key={opt.value}
                                                                type="button"
                                                                onClick={() => toggleAgent(opt.value)}
                                                                className={`w-full px-3.5 py-2.5 text-left text-sm flex items-center gap-3 transition-colors ${checked ? 'bg-rose-500/15 text-white' : 'text-slate-300 hover:bg-slate-800/80'}`}
                                                            >
                                                                <span className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${checked ? 'bg-rose-600 border-rose-500 text-white' : 'border-slate-600 bg-slate-900'}`}>
                                                                    {checked && <Check size={12} strokeWidth={3} />}
                                                                </span>
                                                                <span className="font-medium">{opt.label}</span>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-[10px] font-black text-slate-500 uppercase">Proyecto Activo</label>
                                        <select
                                            name="form_location"
                                            value={form.location}
                                            onChange={e => setForm({ ...form, location: e.target.value })}
                                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm text-white focus:border-rose-500 outline-none"
                                            required
                                        >
                                            {projectOptions.map(proj => (
                                                <option key={proj} value={proj}>
                                                    {proj}{proj === activeProject ? ' (Activo)' : ''}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-slate-500 uppercase">Cargar Informe (PDF)</label>
                                        <div className="border-2 border-dashed border-slate-800 rounded-2xl p-6 hover:bg-slate-800/50 transition-all text-center group cursor-pointer relative">
                                            <input name="input_6890" type="file" onChange={handleFileUpload} className="absolute inset-0 opacity-0 cursor-pointer" />
                                            <Upload className="mx-auto text-slate-600 group-hover:text-rose-500 mb-2" size={24} />
                                            <p className="text-[10px] font-bold text-slate-500">
                                                {files.length > 0 ? `${files.length} INFORME(S) CARGADO(S)` : 'SUBIR INFORME TÉCNICO'}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        <button type="submit" className={`flex-1 ${editingId !== null ? 'bg-amber-600 hover:bg-amber-500' : 'bg-rose-600 hover:bg-rose-500'} text-white font-black uppercase py-4 rounded-2xl shadow-xl transition-all active:scale-[0.98]`}>
                                            {isUploading ? "Guardando..." : editingId !== null ? "Actualizar Informe" : "Guardar Informe"}
                                        </button>
                                        {editingId !== null && (
                                            <button type="button" onClick={handleCancelEdit} className="px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold uppercase text-xs rounded-2xl transition-all">
                                                Cancelar
                                            </button>
                                        )}
                                    </div>
                                </form>
                            </div>
                        </div>

                        <div className="xl:col-span-2">
                            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl min-h-[600px]">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                                    <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 flex items-center gap-4">
                                        <div className="p-3 bg-blue-500/10 rounded-xl text-blue-400"><Ear size={20} /></div>
                                        <div><p className="text-[10px] font-bold text-slate-500 uppercase">Físicos</p><p className="text-xl font-black text-white">{records.filter(r => hasAgent(r.agentType, 'Físico')).length}</p></div>
                                    </div>
                                    <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 flex items-center gap-4">
                                        <div className="p-3 bg-emerald-500/10 rounded-xl text-emerald-400"><Wind size={20} /></div>
                                        <div><p className="text-[10px] font-bold text-slate-500 uppercase">Químicos</p><p className="text-xl font-black text-white">{records.filter(r => hasAgent(r.agentType, 'Químico')).length}</p></div>
                                    </div>
                                </div>

                                {/* FILTERS GRID */}
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6 bg-slate-950/50 p-4 rounded-2xl border border-slate-800 items-end">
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
                                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-[10px] text-white focus:border-rose-500 outline-none transition-colors"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <div className="flex justify-between items-center px-1">
                                            <label className="text-[9px] font-black text-slate-500 uppercase">Filtrar por Agente</label>
                                            {filterAgent && (
                                                <button onClick={() => setFilterAgent("")} className="text-[9px] text-red-400 hover:text-red-300 transition-colors">
                                                    <X size={10} />
                                                </button>
                                            )}
                                        </div>
                                        <select name="filterAgent" 
                                            value={filterAgent}
                                            onChange={e => setFilterAgent(e.target.value)}
                                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-[10px] text-white focus:border-rose-500 outline-none"
                                        >
                                            <option value="">Todos los Agentes...</option>
                                            <option value="Físico">Físico</option>
                                            <option value="Químico">Químico</option>
                                            <option value="Ergonómico">Ergonómico</option>
                                            <option value="Psicosocial">Psicosocial</option>
                                            <option value="Biológico">Biológico</option>
                                        </select>
                                    </div>
                                    <div className="space-y-1">
                                        <div className="flex justify-between items-center px-1">
                                            <label className="text-[9px] font-black text-slate-500 uppercase">Filtrar por Proyecto</label>
                                            {filterLocation && (
                                                <button onClick={() => setFilterLocation("")} className="text-[9px] text-red-400 hover:text-red-300 transition-colors">
                                                    <X size={10} />
                                                </button>
                                            )}
                                        </div>
                                        <select name="filterLocation"
                                            value={filterLocation}
                                            onChange={e => setFilterLocation(e.target.value)}
                                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-[10px] text-white focus:border-rose-500 outline-none"
                                        >
                                            <option value="">Todos los Proyectos...</option>
                                            {projectOptions.map(proj => (
                                                <option key={proj} value={proj}>{proj}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="flex flex-col justify-end h-full">
                                        {(filterDate || filterAgent || filterLocation) && (
                                            <button 
                                                onClick={() => { setFilterDate(""); setFilterAgent(""); setFilterLocation(""); }}
                                                className="w-full h-[33px] bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg text-[10px] font-bold uppercase transition-colors border border-red-500/20 flex items-center justify-center gap-2 active:scale-95"
                                            >
                                                <X size={14} strokeWidth={3} /> Limpiar
                                            </button>
                                        )}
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
                                            <div key={m} className={`flex-1 flex flex-col items-center justify-center min-w-[45px] py-2 rounded-xl border transition-all ${count > 0 ? 'bg-rose-500/10 border-rose-500/30 text-rose-400' : 'bg-slate-950/50 border-slate-800/50 text-slate-600 opacity-40'}`}>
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
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="text-[10px] font-black text-slate-500 uppercase border-b border-slate-800">
                                            <th className="pb-4">Fecha</th>
                                            <th className="pb-4">Agente</th>
                                            <th className="pb-4">Proyecto</th>
                                            <th className="pb-4 text-center">Informe</th>
                                            <th className="pb-4 text-right">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-800">
                                        {records
                                            .filter(r => {
                                                const matchesDate = !filterDate || r.date === filterDate;
                                                const matchesAgent = !filterAgent || hasAgent(r.agentType, filterAgent);
                                                const matchesLoc = !filterLocation || r.location.toLowerCase().includes(filterLocation.toLowerCase());
                                                return matchesDate && matchesAgent && matchesLoc;
                                            })
                                            .map(r => (
                                            <tr key={r.id} className="group hover:bg-slate-800/30">
                                                <td className="py-4 text-xs font-mono text-slate-400">{r.date}</td>
                                                <td className="py-4">
                                                    <div className="flex flex-wrap gap-1">
                                                        {parseAgents(r.agentType).map((ag, idx) => (
                                                            <span key={idx} className="px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/30 text-[10px] font-bold text-rose-300 uppercase">
                                                                {ag}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </td>
                                                <td className="py-4 text-sm font-bold text-slate-300">{r.location || activeProject}</td>
                                                <td className="py-4 text-center">
                                                    {r.files.map((f, i) => (
                                                        <button key={i} onClick={() => setPreviewFile({url: f, type: 'pdf'})} className="p-2 bg-slate-800 text-rose-400 rounded-lg"><FileText size={16} /></button>
                                                    ))}
                                                </td>
                                                <td className="py-4 text-right">
                                                    <div className="flex justify-end gap-1">
                                                        <button onClick={() => handleEdit(r)} className="p-2 text-slate-500 hover:text-amber-400 transition-colors" title="Editar Registro">
                                                            <Pencil size={16} />
                                                        </button>
                                                        <button onClick={() => exportRecordToPDF('Detalle de Monitoreo', r, `Monitoreo_${r.parameter}.pdf`)} className="p-2 text-slate-600 hover:text-blue-400 transition-colors" title="Descargar Fila">
                                                            <DownloadCloud size={16} />
                                                        </button>
                                                        <button onClick={() => handleDelete(r.id)} className="p-2 text-slate-600 hover:text-red-400 transition-colors" title="Eliminar Registro"><Trash2 size={16} /></button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            </main>
            {previewFile && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" onClick={() => setPreviewFile(null)}>
                    <div className="relative w-full max-w-5xl bg-slate-900 rounded-3xl overflow-hidden h-[80vh]" onClick={e => e.stopPropagation()}>
                        <iframe src={getDriveViewerUrl(previewFile.url, false)} className="w-full h-full border-none" />
                    </div>
                </div>
            )}
        </div>
    );
}
