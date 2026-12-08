"use client";

import { useState, useEffect, useRef, Suspense } from 'react';
import { useAuth, USER_LIST, ALL_USER_LIST, getUsersForWorkspace } from '@/lib/auth';
import { saveMonthlyProgram, getMonthlyProgram, saveInspection, updateInspection, getInspections, deleteInspectionRecord, syncProgramToDashboard } from '@/app/actions';
import { ChevronDown, ClipboardList, Plus, FileSpreadsheet, ListTodo, Edit3 } from 'lucide-react';
import SearchableSelect from '@/components/SearchableSelect';
import { uploadEvidence } from '@/lib/uploadClient';
import Sidebar from '@/components/Sidebar';
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { ComplianceGauge } from "@/components/dashboard/ComplianceGauge";
import {
    ClipboardCheck,
    Calendar,
    User,
    MapPin,
    AlertCircle,
    CheckCircle,
    Search,
    Filter,
    FileText,
    Download,
    Shield,
    Activity as ActivityIcon,
    TrendingUp,
    Trash2,
    Settings,
    X,
    Image as ImageIcon,
    Pencil
} from "lucide-react";
import { getDriveViewerUrl } from "@/lib/utils";
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import { generateFilename, getInitials } from '@/lib/utils';
import { ModuleVisualIcon } from '@/components/inspections/ModuleVisualIcon';

// Tipos de datos
type InspectionRecord = {
    id: number;
    date: string;
    responsible: string;
    inspectionType: string;
    area: 'Seguridad' | 'Salud' | 'Medioambiente';
    zone: string;
    status: 'Pendiente' | 'En Proceso' | 'Completado';
    observations: string;
    evidencePdf?: string;
    evidenceImgs?: string[];
};

// Listas de opciones
const INITIAL_RESPONSIBLES = ALL_USER_LIST.map(user => user.name);

const AREAS = [
    "Seguridad",
    "Salud",
    "Medioambiente"
];

import { SSOMA_LOCATIONS, getLocationsForWorkspace } from '@/lib/locations';

const INITIAL_ZONES = SSOMA_LOCATIONS;

// Lista de Tipos de Inspección
// Lista de Tipos de Inspección por Área
const INSPECTION_TYPES_BY_AREA = {
    "Seguridad": [
        "Botiquines",
        "Inspecciones y observaciones maquinaria Línea amarilla (Excavadoras, retro, cargador, tractor, moto niveladora, cisterna de agua) F-OP-015 V02 22.12.16 Maquinaria Pesada",
        "Inspecciones y observaciones vehículos (Volquetes, camionetas, camiones.) F-OP-010 V02 22.12.16 Vehiculos",
        "Inspección de Equipos de Emergencia (Extintores) F-SIG-058 Registro de inspección de equipos de seguridad o emergencia",
        "Inspección de Herramientas manuales y eléctricas (F-OP-019) Verificación de Herramientas Manuales, Eléctricas y Equipos Portátiles",
        "Inspección de generador, tableros eléctrico F-SIG-075 Inspeccion de Instalaciones Eléctricas V01",
        "Inspección de EPP básico o especifico (Cantidad refiere a la cantidad de personas) F-SIG-044 Inspección de EPP V03",
        "Inspección de Señalización Vial (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspección de vías de acceso y bermas de seguridad plataformas de descarga de material (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspección de Señalización de Obra (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspección de almacenes F-SIG-028 Inspeccion Almacén V09",
        "Inspección del almacén de productos químicos F-SIG-028 Inspeccion Almacén V09",
        "Inspección de orden y limpieza de áreas de trabajo (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspeccion de laboratorio F-SIG-077 INSPECCIÓN DE LABORATORIO",
        "Inspeccion de planta de asfalto LISTA DE CHEQUEO DE PLANTA DE ASFALTO",
        "Inspeccion de planta de concreto LISTA DE CHEQUEO DE PLANTA DE CONCRETO",
        "Inspeccion de planta de Chancado LISTA DE CHEQUEO DE PLANTA DE AGREGADOS",
        "Inspección de taller de soldadura/ mecanico F-SIG-079 Inspección de Talleres V02",
        "Inspección de escalera o andamios F-OP-001 CHECK LIST DE ANDAMIOS F-OP-018 INSPECCIÓN DE ESCALERAS",
        "Inspección de Equipo contra caídas (arnés, línea de vida, etc.) F-OP-017 INSPECCIÓN DE EQUIPOS CONTRA CAIDA"
    ],
    "Salud": [
        "Inspecciones botiquines F-SIG-030 INSPECCIÓN DE BOTIQUÍN",
        "Inspecciones Estaciones de emergencia (F-SIG-008) INSPECCIÓN DE ESTACIÒN DE PRIMEROS AUXILIOS",
        "Inspección de puntos de hidratacion (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspección punto de proteccion solar (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspección de lavaderos de SSHH y mano (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspección de Cocina y comedor F-SIG-074 INSPECCIÓN DE COCINA Y COMEDOR",
        "Inspección de EPP Inspección de EPP Seguimiento de observacion medica F-SIG-044 Inspección de EPP V03",
        "Inspección de Topico (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspección de Alcotest (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspección de señalización de salud (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspección de EPP Ligado a Enf. Ocupacionales F-SIG-044 Inspección de EPP V03"
    ],
    "Medioambiente": [
        "Inspecciones de estaciones de residuos por colores (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspecciones de almacén de acopio temporal de residuos solidos (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspecciones de la segregacion (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspección de controles de polucion. (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspección de controles de ruido. (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspección de Kit antiderrames F-SIG-076 INSPECCION DE KIT ANTIDERRAME",
        "Inspección de Señalización Medio ambiental (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspección de trampas de grasa de talleres (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspección de almacén de acopio temporal de residuos peligrosos (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente",
        "Inspección de limpieza de accesos y vías (F-SIG-073) Inspección Interna Seguridad, Salud en el trabajo y Medio Ambiente"
    ]
};

export default function InspectionsPage({ initialInspections, initialProgram }: { initialInspections: any[], initialProgram: any[] }) {
    const { user } = useAuth();

    // MASTER DATA (Dynamic from Storage per Workspace)
    // We use capitalized names to match existing code usage (RESPONSIBLES.map...)
    const [RESPONSIBLES, setRESPONSIBLES] = useState<string[]>(() => getUsersForWorkspace(user?.workspace).map(u => u.name));
    const [ZONES, setZONES] = useState<string[]>(() => getLocationsForWorkspace(user?.workspace));

    useEffect(() => {
        // Load Master Data updates per active workspace
        if (typeof window !== 'undefined') {
            const updateMasterData = () => {
                setRESPONSIBLES(getUsersForWorkspace(user?.workspace).map(u => u.name));
                setZONES(getLocationsForWorkspace(user?.workspace));
            };
            updateMasterData();
            window.addEventListener('ssoma_locations_updated', updateMasterData);
            return () => window.removeEventListener('ssoma_locations_updated', updateMasterData);
        }
    }, [user?.workspace]);

    // Estado de Cuotas por Usuario (Inicializado en 4)
    const [userQuotas, setUserQuotas] = useState<Record<string, number>>(() => {
        const initial: Record<string, number> = {};
        INITIAL_RESPONSIBLES.forEach(r => initial[r] = 4);
        return initial;
    });

    // Sync Quotas with dynamic responsibles
    useEffect(() => {
        setUserQuotas(prev => {
            const next = { ...prev };
            RESPONSIBLES.forEach(r => {
                if (next[r] === undefined) next[r] = 4;
            });
            return next;
        });
    }, [RESPONSIBLES]);
    const [showGoals, setShowGoals] = useState(true);
    const [showQuotaSettings, setShowQuotaSettings] = useState(false);

    // Estado para el formulario
    const [formData, setFormData] = useState({
        date: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' }),
        responsible: '',
        inspectionType: '',
        area: 'Seguridad',
        zone: '',
        observations: ''
    });

    // Estado para evidencias
    const [newEvidence, setNewEvidence] = useState<{ pdf: string, imgs: string[] }>({ pdf: '', imgs: [] });
    const [isUploading, setIsUploading] = useState(false);

    const [hasObservations, setHasObservations] = useState(false);
    const [observedAreas, setObservedAreas] = useState<string[]>([]);
    const [otherObservedArea, setOtherObservedArea] = useState('');

    // Estado para Edición
    const [editingId, setEditingId] = useState<number | null>(null);

    // Estado para Selección Múltiple
    const [selectedIds, setSelectedIds] = useState<number[]>([]);

    // Estados para Drag and Drop
    const [isDraggingPdf, setIsDraggingPdf] = useState(false);
    const [isDraggingImgs, setIsDraggingImgs] = useState(false);

    // Estado para la lista de inspecciones (Datos de ejemplo iniciales)
    const [inspections, setInspections] = useState<any[]>(initialInspections || []);

    const [isLoaded, setIsLoaded] = useState(false);

    // Estado para el Programa Mensual (Importado)
    const [monthlyProgram, setMonthlyProgram] = useState<any[]>(initialProgram || []);

    // Filtro de Mes
    const MONTH_NAMES = [
        "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
        "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
    ];
    const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
    const [showProgramModal, setShowProgramModal] = useState(false);
    const [viewMode, setViewMode] = useState<'menu' | 'fisica' | 'digital'>('menu');

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            if (params.get('openDigital') === 'true') {
                setViewMode('digital');
            }
        }
    }, []);

    // Sincronización dinámica de Espacio de Trabajo (Multi-Tenant)
    useEffect(() => {
        if (!user?.workspace) return;
        getInspections(user.workspace).then(res => {
            if (res && res.success && res.data) {
                setInspections(res.data);
            }
        });
        getMonthlyProgram(user.workspace).then(res => {
            if (res && res.success && res.data) {
                setMonthlyProgram(res.data);
            }
        });
    }, [user?.workspace]);

const DEFAULT_INSPECTION_MODULES = [
    { id: 1, name: 'Vehículos y Equipos', description: 'Parte diario, lista de chequeo para volquetes, camionetas y maquinaria pesada.', icon: 'truck', status: 'active' },
    { id: 2, name: 'Extintores', description: 'Inspección mensual de equipos contra incendios.', icon: 'extinguisher', status: 'active' },
    { id: 3, name: 'Botiquines', description: 'Inspección de botiquines y primeros auxilios.', icon: 'first-aid', status: 'active' }
];

    // Dynamic Modules States
    const [inspectionModules, setInspectionModules] = useState<any[]>(() => {
        if (typeof window !== 'undefined') {
            try {
                const stored = localStorage.getItem('ssoma_inspection_modules');
                if (stored) return JSON.parse(stored);
            } catch (e) {}
        }
        return DEFAULT_INSPECTION_MODULES;
    });
    const [showCreateModuleModal, setShowCreateModuleModal] = useState(false);
    const [newModuleData, setNewModuleData] = useState({ name: '', description: '' });

    useEffect(() => {
        const fetchModules = async () => {
            try {
                const res = await fetch('/api/modules');
                const data = await res.json();
                if (data.success && data.modules?.length > 0) {
                    setInspectionModules(data.modules);
                    if (typeof window !== 'undefined') {
                        localStorage.setItem('ssoma_inspection_modules', JSON.stringify(data.modules));
                    }
                }
            } catch (error) {
                console.warn("Modo offline en módulos de inspección, usando respaldo local:", error);
                if (typeof window !== 'undefined') {
                    const stored = localStorage.getItem('ssoma_inspection_modules');
                    if (stored) {
                        try {
                            setInspectionModules(JSON.parse(stored));
                        } catch (e) {}
                    }
                }
            }
        };
        fetchModules();
    }, []);

    const handleCreateModule = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const res = await fetch('/api/modules', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newModuleData)
            });
            const data = await res.json();
            if (data.success) {
                setShowCreateModuleModal(false);
                setInspectionModules([...inspectionModules, data.module]);
            }
        } catch(err) {
            console.error(err);
        }
    };
    
    // Motor Analizador de Excel States
    const [showParserModal, setShowParserModal] = useState(false);
    const [isParsing, setIsParsing] = useState(false);
    const [parserResult, setParserResult] = useState<any>(null);
    const [parserFile, setParserFile] = useState<File | null>(null);
    const [targetModule, setTargetModule] = useState<string>('');
    const [editableItems, setEditableItems] = useState<any[]>([]);
    const [isSavingTemplate, setIsSavingTemplate] = useState(false);
    
    // Opciones de Formato
    const [showFormatOptionsModal, setShowFormatOptionsModal] = useState(false);
    const [formatActionType, setFormatActionType] = useState<'new' | 'update' | null>(null);

    const [viewingEvidence, setViewingEvidence] = useState<InspectionRecord | null>(null);

    // IMPORT LOGIC STATES
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [showImportMenu, setShowImportMenu] = useState(false);
    const [importType, setImportType] = useState<string>('General');

    const triggerImport = (type: string) => {
        setImportType(type);
        setTimeout(() => fileInputRef.current?.click(), 0);
        setShowImportMenu(false);
    };

    const [botiquinAuthKey, setBotiquinAuthKey] = useState<string>('');

    const checkBotiquinAuthorization = (actionLabel: string = 'realizar cambios'): string | null => {
        if (!targetModule || !targetModule.toLowerCase().includes('botiquin')) {
            return '';
        }
        if (botiquinAuthKey === '161976') {
            return botiquinAuthKey;
        }
        const entered = prompt(`🔒 Formato Blindado (Botiquines)\nPara ${actionLabel}, ingresa la clave de autorización (161976):`);
        if (entered !== '161976') {
            alert('⛔ Clave incorrecta o cancelada. El formato de Botiquines está protegido contra modificaciones no autorizadas.');
            return null;
        }
        setBotiquinAuthKey(entered);
        return entered;
    };

    const handleMasterTemplateUpload = async (e: React.ChangeEvent<HTMLInputElement>, moduleName: string) => {
        const file = e.target.files?.[0];
        if (!file) return;

        let auth = botiquinAuthKey;
        if (moduleName.toLowerCase().includes('botiquin')) {
            const key = checkBotiquinAuthorization('cargar una plantilla maestra');
            if (!key) {
                e.target.value = '';
                return;
            }
            auth = key;
        }

        const formData = new FormData();
        formData.append('file', file);
        formData.append('moduleName', moduleName);
        if (auth) formData.append('authKey', auth);

        try {
            alert(`Subiendo plantilla maestra para ${moduleName}...`);
            const response = await fetch('/api/templates/upload-master', {
                method: 'POST',
                body: formData
            });
            const result = await response.json();
            if (result.success) {
                alert('¡Plantilla Maestra guardada exitosamente! Ya puedes generar Excels.');
            } else {
                alert('Error al subir: ' + result.error);
            }
        } catch(e) {
            alert('Error de red al subir la plantilla.');
        }
        
        // Reset input
        e.target.value = '';
    };

    const handleParseTemplate = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        let auth = botiquinAuthKey;
        if (targetModule && targetModule.toLowerCase().includes('botiquin')) {
            const key = checkBotiquinAuthorization('procesar o refactorizar el formato');
            if (!key) {
                e.target.value = '';
                return;
            }
            auth = key;
        }

        setParserFile(file);
        setIsParsing(true);
        setParserResult(null);
        setEditableItems([]);

        const formData = new FormData();
        formData.append('file', file);
        formData.append('moduleName', targetModule || '');
        if (auth) formData.append('authKey', auth);

        try {
            const response = await fetch('/api/templates/parse', {
                method: 'POST',
                body: formData
            });
            const result = await response.json();
            setParserResult(result);
            if (result.success && result.data.allItems) {
                // Por defecto, asumimos que todo es una pregunta
                setEditableItems(result.data.allItems.map((item: any) => typeof item === 'string' ? { text: item, type: 'question' } : { text: item.text, type: 'question', qty: item.qty }));
            }
        } catch (error) {
            console.error(error);
            setParserResult({ success: false, error: 'Error de conexión con el motor analizador.' });
        } finally {
            setIsParsing(false);
        }
    };

    const handleRemoveEditableItem = (index: number) => {
        setEditableItems(prev => prev.filter((_, i) => i !== index));
    };

    const toggleItemType = (index: number, newType: 'question' | 'title') => {
        setEditableItems(prev => {
            const copy = [...prev];
            copy[index].type = newType;
            return copy;
        });
    };

    const handleSaveTemplate = async () => {
        let auth = botiquinAuthKey;
        if (targetModule && targetModule.toLowerCase().includes('botiquin') && auth !== '161976') {
            const key = checkBotiquinAuthorization('guardar cambios en el formato');
            if (!key) return;
            auth = key;
        }

        setIsSavingTemplate(true);
        try {
            const response = await fetch('/api/templates/save', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    moduleName: targetModule,
                    actionType: formatActionType,
                    items: editableItems,
                    authKey: auth
                })
            });
            const data = await response.json();
            
            if (data.success) {
                alert('¡Configuración guardada exitosamente en la base de datos!');
                setShowParserModal(false);
                const res = await fetch('/api/modules');
                const mods = await res.json();
                if (mods.success) setInspectionModules(mods.modules);
            } else {
                alert('Error al guardar: ' + data.error);
            }
        } catch (error) {
            console.error(error);
            alert('Error al guardar.');
        } finally {
            setIsSavingTemplate(false);
        }
    };

    const deleteProgramByArea = (targetArea: string) => {
        if (!confirm(`¿Eliminar programación de ${targetArea} para ${MONTH_NAMES[selectedMonth]}?`)) return;

        setMonthlyProgram(prev => {
            const newProgram = prev.filter(item => {
                const isSameMonth = item.month === selectedMonth;
                const isSameArea = item.area === targetArea;
                return !(isSameMonth && isSameArea);
            });

            if (isLoaded) {
                localStorage.setItem('monthly_inspections_program', JSON.stringify(newProgram));
            }
            return newProgram;
        });
        setShowImportMenu(false);
    };

    // PERSISTENCIA
    useEffect(() => {
        const storedQuotas = localStorage.getItem('user_quotas');
        if (storedQuotas) {
            setUserQuotas(JSON.parse(storedQuotas));
        }

        

        

        setIsLoaded(true);
    }, []);

    // DRAFT PERSISTENCE - Save current form state
    useEffect(() => {
        localStorage.setItem('inspections_form_draft_v1', JSON.stringify(formData));
    }, [formData]);

    // DRAFT LOAD
    useEffect(() => {
        const savedDraft = localStorage.getItem('inspections_form_draft_v1');
        if (savedDraft) {
            try {
                const draft = JSON.parse(savedDraft);
                // Solo cargar si el formulario actual está mayormente vacío (excepto fecha por defecto)
                if (!formData.responsible && !formData.inspectionType) {
                    setFormData(prev => ({ ...prev, ...draft }));
                }
            } catch (e) {
                console.error("Error loading inspections draft", e);
            }
        }
    }, []);

    // PERSISTENCIA (Solo Quotas ahora, lo demas es DB)
    useEffect(() => {
        if (isLoaded) {
            localStorage.setItem('user_quotas', JSON.stringify(userQuotas));
        }
    }, [userQuotas, isLoaded]);

    // Función para actualizar metas manuales
    const updateQuota = (responsible: string, increment: boolean) => {
        setUserQuotas(prev => {
            const current = prev[responsible] !== undefined ? prev[responsible] : 4;
            const newValue = increment ? current + 1 : Math.max(0, current - 1);
            return { ...prev, [responsible]: newValue };
        });
    };

    // Importar Programa Mensual
    const handleProgramImport = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (evt) => {
            const arrayBuffer = evt.target?.result;
            const wb = XLSX.read(arrayBuffer, { type: 'array' });
            const ws = wb.Sheets[wb.SheetNames[0]];
            const data = XLSX.utils.sheet_to_json(ws, { header: 1 }) as any[][];

            const parsedItems: any[] = [];
            const monthNames = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

            // Detección de Formato
            // Buscamos si existe una columna "Responsable" en las primeras 20 filas
            let isFormatB = false; // Formato Lista (Filas=Responsables, Cols=Sedes)
            let headerRowIndex = -1;

            for (let i = 0; i < Math.min(20, data.length); i++) {
                const row = data[i];
                if (row && row.some((c: any) => c && typeof c === 'string' && c.toLowerCase().trim() === 'responsable')) {
                    isFormatB = true;
                    headerRowIndex = i;
                    break;
                }
            }

            if (isFormatB) {
                // Lógica Formato B (Lista de Responsables)
                const headerRow = data[headerRowIndex];
                const respIdx = headerRow.findIndex((c: any) => c?.toString().toLowerCase().trim() === 'responsable');
                const monthIdx = headerRow.findIndex((c: any) => c?.toString().toLowerCase().trim() === 'mes');
                const typeIdx = headerRow.findIndex((c: any) => c?.toString().toLowerCase().includes('tipo')); // Tipo de Inspección

                // Las columnas de sedes son las que NO son las anteriores y tienen contenido
                const locationIndices: number[] = [];
                for (let j = 0; j < headerRow.length; j++) {
                    if (j !== respIdx && j !== monthIdx && j !== typeIdx && headerRow[j]) {
                        locationIndices.push(j);
                    }
                }

                for (let i = headerRowIndex + 1; i < data.length; i++) {
                    const row = data[i];
                    if (!row || !row[respIdx]) continue;

                    const responsible = row[respIdx].toString().trim();
                    if (responsible.toLowerCase().includes('total')) continue;

                    const type = typeIdx !== -1 ? row[typeIdx] : 'Inspección';
                    const rawMonth = row[monthIdx]?.toString().toLowerCase().trim() || '';

                    let mIndex = monthNames.indexOf(rawMonth);
                    if (mIndex === -1) {
                        // Intentar parsear si es fecha excel
                        if (typeof row[monthIdx] === 'number') {
                            const jsDate = new Date((row[monthIdx] - (25567 + 1)) * 86400 * 1000);
                            if (!isNaN(jsDate.getTime())) mIndex = jsDate.getMonth();
                        }
                    }

                    // Calcular cantidad sumando "1"s en columnas de sedes
                    let quantity = 0;
                    locationIndices.forEach(locIdx => {
                        const val = row[locIdx];
                        if (val == 1 || val === '1' || val === true) {
                            quantity++;
                        }
                    });

                    // Añadir items individuales para que el conteo funcione
                    for (let k = 0; k < quantity; k++) {
                        parsedItems.push({
                            responsible,
                            type,
                            quantity: 1,
                            month: selectedMonth, // Force selected month as per user request
                            area: importType === 'General' ? 'General' : importType
                        });
                    }
                }

            } else {
                // Estructura para el parseo dinámico (Formato A - Matriz)
                let responsibleMap: { index: number, name: string }[] = [];
                let typeColIdx = -1;
                let dateColIdx = -1;
                let areaColIdx = -1;
                let isParsing = false;

                for (let i = 0; i < data.length; i++) {
                    const row = data[i];
                    if (!row || row.length === 0) continue;

                    // 1. Detectar Nueva Sección por Encabezado
                    const typeHeaderIdx = row.findIndex((c: any) => c && typeof c === 'string' && c.toLowerCase().includes('tipo de inspección'));

                    if (typeHeaderIdx !== -1) {
                        isParsing = true;
                        typeColIdx = typeHeaderIdx;

                        // Buscar columnas relativas a este encabezado
                        dateColIdx = row.findIndex((c: any) => c && typeof c === 'string' && c.toLowerCase().includes('fecha'));
                        if (dateColIdx === -1) dateColIdx = 0;

                        areaColIdx = row.findIndex((c: any) => c && typeof c === 'string' && c.toLowerCase().includes('area'));
                        if (areaColIdx === -1) areaColIdx = 2; // Default C

                        // Mapear Responsables (Columnas a la derecha de Tipo)
                        responsibleMap = [];
                        for (let j = typeColIdx + 1; j < row.length; j++) {
                            const cellVal = row[j];
                            if (cellVal && typeof cellVal === 'string' && cellVal.trim() !== '' && !cellVal.toLowerCase().includes('total')) {
                                responsibleMap.push({ index: j, name: cellVal.trim() });
                            }
                        }
                        continue;
                    }

                    if (!isParsing) continue;

                    // 2. Parsear Fila
                    const firstCell = row[0]?.toString().toLowerCase();
                    if (firstCell && firstCell.includes('total')) continue;

                    const type = row[typeColIdx];
                    if (!type) continue;

                    // Fecha/Mes
                    const rawDate = row[dateColIdx];
                    let monthIdx = -1;
                    if (typeof rawDate === 'number') {
                        const jsDate = new Date((rawDate - (25567 + 1)) * 86400 * 1000);
                        if (!isNaN(jsDate.getTime())) monthIdx = jsDate.getMonth();
                    } else if (typeof rawDate === 'string') {
                        const parts = rawDate.split('/');
                        if (parts.length >= 2) monthIdx = parseInt(parts[1]) - 1;
                    }

                    const area = row[areaColIdx]?.toString() || (importType === 'General' ? 'General' : importType);

                    // Mapear
                    responsibleMap.forEach(r => {
                        const val = row[r.index];
                        if (val == 1 || (typeof val === 'number' && val > 0) || (typeof val === 'string' && val.trim() === '1')) {
                            parsedItems.push({
                                responsible: r.name,
                                type: type,
                                quantity: 1,
                                month: selectedMonth, // Force selected month as per user request
                                area: area
                            });
                        }
                    });
                }
            }

            // REGLA DE NEGOCIO: Si es importación de SALUD, asignar todo a Gladis Aroste force
            if (importType === 'Salud') {
                parsedItems.forEach(item => {
                    item.responsible = "Gladis Aroste Huertas";
                });
            }

            if (parsedItems.length === 0) {
                alert("⚠️ No se encontraron datos válidos. Verifique el formato del Excel.");
                return;
            }

            setMonthlyProgram(prev => {
                let newProgram;
                if (importType === 'General') {
                    // Si es importación general, reemplazamos todo
                    newProgram = parsedItems;
                } else {
                    // Si es específico (ej. Seguridad), borramos SOLO lo de esa área EN EL MES SELECCIONADO y sumamos lo nuevo
                    const others = prev.filter(p => !(p.area === importType && p.month === selectedMonth));
                    newProgram = [...others, ...parsedItems];
                }


                // SAVE TO DB
                saveMonthlyProgram(parsedItems, importType, selectedMonth)
                    .then(res => {
                        if (res.success) {
                            console.log("Guardado en Servidor");
                            // Also sync to Main Dashboard
                            syncProgramToDashboard(parsedItems).then(r => console.log("Dashboard Sincronizado:", r.success));
                        }
                        else alert("Error al sincronizar con servidor");
                    });

                if (isLoaded) {
                    localStorage.setItem('monthly_inspections_program', JSON.stringify(newProgram));
                }
                return newProgram;
            });

            alert(`✅ Programa (${importType}) importado correctamente. ${parsedItems.length} registros detectados.`);
        };
        reader.readAsArrayBuffer(file);
        e.target.value = '';
    };

    // Helper para calcular progreso con filtro de Mes
    const getProgressStats = (responsibleName: string) => {
        const currentYear = new Date().getFullYear();

        // 1. EJECUTADO: Contar registros del mes seleccionado
        const executed = inspections.filter(i => {
            const d = new Date(i.date + 'T00:00:00');
            return i.responsible === responsibleName &&
                d.getMonth() === selectedMonth &&
                d.getFullYear() === currentYear;
        }).length;

        // 2. PROGRAMADO: Filtrar del programa importado
        const programItems = monthlyProgram.filter(p => {
            // Match de Nombre (Flexible: Primer nombre o contiene)
            const nameMatch = p.responsible && (
                p.responsible.toLowerCase().includes(responsibleName.toLowerCase()) ||
                responsibleName.toLowerCase().includes(p.responsible.toLowerCase().split(' ')[0])
            );
            return nameMatch;
        });

        let planned = 0;

        // Filtramos por mes seleccionado
        const monthlySpecificItems = programItems.filter(p => p.month === selectedMonth || p.month === -1);

        if (monthlySpecificItems.length > 0) {
            const isGladis = responsibleName.toLowerCase().includes('gladis');

            const areaFiltered = monthlySpecificItems.filter(p => {
                if (!p.area) return true;
                const a = (p.area || '').toLowerCase();

                if (isGladis) {
                    // Gladis: Se le programa todo lo asignado (especialmente Salud)
                    return true;
                } else {
                    // Otros: Excluir Salud estrictamente. Solo Seguridad y Medio Ambiente.
                    if (a.includes('salud')) return false;
                    return a.includes('seguridad') || a.includes('ambiente') || a.includes('environment');
                }
            });

            planned = areaFiltered.reduce((acc, item) => acc + item.quantity, 0);
        } else {
            planned = userQuotas[responsibleName] !== undefined ? userQuotas[responsibleName] : 4; // Fallback manual
        }

        const percent = planned > 0 ? (executed / planned) * 100 : 0;

        return { executed, planned, percent };
    };

    // Efecto para asegurar que si el usuario cambia, el form se actualice (opcional pero seguro)
    useEffect(() => {
        if (user && user.role === 'user') {
            setFormData(prev => ({ ...prev, responsible: user.name }));
        }
    }, [user]);

    // Filtros
    const [filterResponsible, setFilterResponsible] = useState('');
    const [filterType, setFilterType] = useState('');
    const [filterZone, setFilterZone] = useState('');
    const [filterDate, setFilterDate] = useState('');
    const [filterArea, setFilterArea] = useState('Todas');

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: value
        }));
    };

    const processPdf = async (file: File) => {
        if (!file) return;
        // Validación eliminada a petición del usuario

        try {
            setIsUploading(true);
            const url = await uploadEvidence(
                file,
                'Inspeccion',
                formData.inspectionType,
                formData.date,
                formData.responsible,
                'inspeccion',
                formData.area,
                formData.zone
            );
            setNewEvidence(prev => ({ ...prev, pdf: url }));
            console.log("✅ PDF subido con éxito:", url);
        } catch (error: any) {
            alert(`Error al subir PDF: ${error.message}`);
        } finally {
            setIsUploading(false);
        }
    };

    const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) await processPdf(file);
        e.target.value = '';
    };

    const processImages = async (files: FileList | File[]) => {
        if (!files || files.length === 0) return;

        if (newEvidence.imgs.length + files.length > 5) {
            alert('⚠️ Máximo 5 imágenes permitidas.');
            return;
        }

        // Validación eliminada a petición del usuario

        setIsUploading(true);
        try {
            const newUrls: string[] = [];
            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                if (!file.type.match('image/.*')) continue;

                const url = await uploadEvidence(
                    file,
                    'Inspeccion',
                    `${formData.inspectionType}_img${newEvidence.imgs.length + i + 1}`,
                    formData.date,
                    formData.responsible,
                    'inspeccion',
                    formData.area,
                    formData.zone
                );
                newUrls.push(url);
            }
            setNewEvidence(prev => ({ ...prev, imgs: [...prev.imgs, ...newUrls] }));
            console.log("✅ Imágenes subidas con éxito");
        } catch (error: any) {
            alert(`Error subiendo imagen: ${error.message}`);
        } finally {
            setIsUploading(false);
        }
    };

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (files) await processImages(files);
        e.target.value = '';
    };

    // Handlers para Drag & Drop
    const handleDragOver = (e: React.DragEvent, type: 'pdf' | 'imgs') => {
        e.preventDefault();
        e.stopPropagation();
        if (type === 'pdf') setIsDraggingPdf(true);
        else setIsDraggingImgs(true);
    };

    const handleDragLeave = (e: React.DragEvent, type: 'pdf' | 'imgs') => {
        e.preventDefault();
        e.stopPropagation();
        if (type === 'pdf') setIsDraggingPdf(false);
        else setIsDraggingImgs(false);
    };

    const handleDrop = async (e: React.DragEvent, type: 'pdf' | 'imgs') => {
        e.preventDefault();
        e.stopPropagation();
        if (type === 'pdf') setIsDraggingPdf(false);
        else setIsDraggingImgs(false);

        const files = e.dataTransfer.files;
        if (!files || files.length === 0) return;

        if (type === 'pdf') {
            const pdfFile = Array.from(files).find(f => f.type === 'application/pdf');
            if (pdfFile) await processPdf(pdfFile);
            else alert("⚠️ Por favor suelta un archivo PDF válido.");
        } else {
            const imageFiles = Array.from(files).filter(f => f.type.startsWith('image/'));
            if (imageFiles.length > 0) await processImages(imageFiles);
            else alert("⚠️ Por favor suelta archivos de imagen válidos.");
        }
    };

    const removeImage = (index: number) => {
        setNewEvidence(prev => ({ ...prev, imgs: prev.imgs.filter((_, i) => i !== index) }));
    };

    const generateInspectionPDF = (record: InspectionRecord) => {
        const doc = new jsPDF();

        // Header
        doc.setFontSize(16);
        doc.setTextColor(0, 100, 0); // Dark Green
        doc.text(`REPORTE DE INSPECCIÓN: ${record.zone.toUpperCase()}`, 105, 20, { align: 'center' });

        doc.setFontSize(10);
        doc.setTextColor(0);
        doc.text(`Fecha: ${record.date} | Responsable: ${record.responsible}`, 20, 30);
        doc.text(`Tipo: ${record.inspectionType} | Área: ${record.area}`, 20, 35);
        doc.text(`Estado: ${record.status}`, 20, 40);

        // Reseña
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text("Reseña / Observaciones:", 20, 50);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);

        const splitText = doc.splitTextToSize(record.observations || "Sin observaciones.", 170);
        doc.text(splitText, 20, 60);

        let y = 60 + (splitText.length * 5) + 10;

        // PDF Attachment Note
        if (record.evidencePdf) {
            doc.setTextColor(0, 0, 255);
            doc.text("[ PDF Adjunto disponible en plataforma ]", 20, y);
            doc.setTextColor(0);
            y += 10;
        }

        // Images
        if (record.evidenceImgs && record.evidenceImgs.length > 0) {
            doc.setFont("helvetica", "bold");
            doc.text("Evidencia Fotográfica:", 20, y);
            y += 10;

            record.evidenceImgs.forEach((img) => {
                if (y > 250) {
                    doc.addPage();
                    y = 20;
                }
                try {
                    doc.addImage(img, 'JPEG', 20, y, 170, 100);
                    y += 110;
                } catch (e) {
                    // Ignore image errors
                }
            });
        }

        doc.save(`Inspeccion_${record.id}.pdf`);
    };

    const generateBulkPDF = () => {
        if (filteredInspections.length === 0) {
            alert("No hay registros para exportar.");
            return;
        }

        const doc = new jsPDF();

        filteredInspections.forEach((record, index) => {
            if (index > 0) doc.addPage();

            // Header
            doc.setFontSize(16);
            doc.setTextColor(0, 100, 0);
            doc.text(`REPORTE DE INSPECCIÓN: ${record.zone.toUpperCase()}`, 105, 20, { align: 'center' });

            doc.setFontSize(10);
            doc.setTextColor(0);
            doc.text(`Fecha: ${record.date} | Responsable: ${record.responsible}`, 20, 30);
            doc.text(`Tipo: ${record.inspectionType} | Área: ${record.area}`, 20, 35);

            // Reseña
            doc.setFontSize(12);
            doc.setFont("helvetica", "bold");
            doc.text("Reseña / Observaciones:", 20, 50);
            doc.setFont("helvetica", "normal");
            doc.setFontSize(10);

            const splitText = doc.splitTextToSize(record.observations || "Sin observaciones.", 170);
            doc.text(splitText, 20, 60);

            let y = 60 + (splitText.length * 5) + 10;

            // Images
            if (record.evidenceImgs && record.evidenceImgs.length > 0) {
                doc.setFont("helvetica", "bold");
                doc.text("Evidencia Fotográfica:", 20, y);
                y += 10;

                record.evidenceImgs.forEach((img) => {
                    if (y > 250) {
                        doc.addPage();
                        y = 20;
                    }
                    try {
                        doc.addImage(img, 'JPEG', 20, y, 170, 100);
                        y += 110;
                    } catch (e) { }
                });
            }
        });

        doc.save("Reporte_Inspecciones_Filtrado.pdf");
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (isUploading) {
            alert("⏳ Por favor espere a que terminen de subir los archivos...");
            return;
        }

        // Validación eliminada a petición del usuario

        if (editingId) {
            // ACTUALIZACIÓN
            const updatedRecord: InspectionRecord = {
                id: editingId,
                date: formData.date,
                responsible: formData.responsible,
                inspectionType: formData.inspectionType,
                area: formData.area as any,
                zone: formData.zone,
                status: 'Pendiente', // O mantener el status anterior si se desea, por ahora reseteamos o mantenemos? Mejor mantener status si es edit.
                // Pero formData no tiene status. Vamos a buscar el original para mantener status.
                // Simplificación: Mantenemos 'Pendiente' o agregamos campo status al form? 
                // El usuario no pidió cambiar status, solo corregir datos.
                // Vamos a buscar el record actual en inspections para preservar status si no esta en form.
                observations: formData.observations,
                evidencePdf: newEvidence.pdf,
                evidenceImgs: newEvidence.imgs
            };

            // Preservar Status original:
            const original = inspections.find(i => i.id === editingId);
            if (original) updatedRecord.status = original.status;

            setInspections(prev => prev.map(i => i.id === editingId ? updatedRecord : i));

            updateInspection(updatedRecord, user?.workspace || 'Red Vial 6').then(res => {
                if (res.success) {
                    console.log("✅ Inspección actualizada correctamente");
                    setEditingId(null);
                    // Reset form
                    setFormData({
                        date: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' }),
                        responsible: user?.role === 'user' ? user.name : '',
                        inspectionType: '',
                        area: 'Seguridad',
                        zone: '',
                        observations: ''
                    });
                    setNewEvidence({ pdf: '', imgs: [] });
                    setHasObservations(false);
                    setObservedAreas([]);
                    setOtherObservedArea('');
                    setViewMode('menu');
                    alert("Inspección actualizada correctamente");
                } else {
                    alert("Error al actualizar: " + res.error);
                }
            });

        } else {
            // CREACIÓN (Lógica Original)
            const newInspection: InspectionRecord = {
                id: Date.now(),
                date: formData.date,
                responsible: formData.responsible,
                inspectionType: formData.inspectionType,
                area: formData.area as any,
                zone: formData.zone,
                status: 'Pendiente',
                observations: formData.observations,
                evidencePdf: newEvidence.pdf,
                evidenceImgs: newEvidence.imgs
            };

            setInspections(prev => [newInspection, ...prev]);

            // Save to DB
            console.log("💾 Guardando inspección:", newInspection);
            saveInspection(newInspection, user?.name || 'Usuario', user?.workspace || 'Red Vial 6').then(res => {
                if (!res.success) {
                    console.error("Save error:", res.error);
                    alert("Error al guardar en servidor: " + (res.error || "Error desconocido"));
                } else {
                    if (hasObservations) {
                        fetch('/api/send-alert', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                areas: observedAreas,
                                areaText: otherObservedArea,
                                inspectionLink: newEvidence.pdf || 'https://ssoma-platform.vercel.app/inspections'
                            })
                        }).then(async (res) => {
                            if(res.ok) alert("Correo de alerta enviado a los responsables seleccionados");
                            else {
                                try {
                                    const err = await res.json();
                                    alert("Error interno enviando correo: " + (err.error || err.message || "Desconocido"));
                                } catch(e) {
                                    alert("Error interno enviando correo: Fallo desconocido");
                                }
                            }
                        }).catch(e => {
                            console.error("Error sending alert", e);
                            alert("Fallo de conexión al intentar enviar el correo");
                        });
                    }
                }
            });
            // ... Logic for Dashboard Sync (Only on Create) ...

            // --- SINCRONIZACION DASHBOARD ---
            try {
                const dashboardData = JSON.parse(localStorage.getItem('dashboard_data_v1') || 'null');
                if (dashboardData && dashboardData.sections) {
                    let updated = false;
                    dashboardData.sections.forEach((section: any) => {
                        if (section.id === 'inspections' || section.activities) {
                            section.activities.forEach((act: any) => {
                                const isMatch = act.name.toLowerCase().includes(newInspection.inspectionType.toLowerCase()) ||
                                    newInspection.inspectionType.toLowerCase().includes(act.name.toLowerCase());

                                if (isMatch) {
                                    const monthIdx = new Date(newInspection.date).getMonth();
                                    if (act.data && act.data.executed) {
                                        const currentExec = act.data.executed[monthIdx] || 0;
                                        act.data.executed[monthIdx] = currentExec + 1;
                                        updated = true;
                                    }
                                }
                            });
                        }
                    });
                    if (updated) {
                        localStorage.setItem('dashboard_data_v1', JSON.stringify(dashboardData));
                        window.dispatchEvent(new Event('storage'));
                    }
                }
            } catch (e) { console.error("Dashboard sync error", e); }

            // Reset form
            setFormData(prev => ({
                ...prev,
                inspectionType: '',
                observations: ''
            }));
            setNewEvidence({ pdf: '', imgs: [] });
                    setHasObservations(false);
                    setObservedAreas([]);
                    setOtherObservedArea('');

            alert("Inspección registrada correctamente");
        }
    };

    const handleEdit = (record: InspectionRecord) => {
        setEditingId(record.id);
        setFormData({
            date: record.date,
            responsible: record.responsible,
            inspectionType: record.inspectionType,
            area: record.area,
            zone: record.zone,
            observations: record.observations
        });
        setNewEvidence({
            pdf: record.evidencePdf || '',
            imgs: record.evidenceImgs || []
        });
        setViewMode('fisica');
        // Scroll to form (optional but good UX)
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const cancelEdit = () => {
        setEditingId(null);
        setFormData({
            date: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' }),
            responsible: user?.role === 'user' ? user.name : '',
            inspectionType: '',
            area: 'Seguridad',
            zone: '',
            observations: ''
        });
        setNewEvidence({ pdf: '', imgs: [] });
                    setHasObservations(false);
                    setObservedAreas([]);
                    setOtherObservedArea('');
        setViewMode('menu');
    };

    const exportToExcel = () => {
        const ws = XLSX.utils.json_to_sheet(inspections);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Inspecciones");
        XLSX.writeFile(wb, "Reporte_Inspecciones.xlsx");
    };

    // Helper para calcular progreso: Eliminado (ya existe getProgressStats)


    const deleteInspection = (id: number) => {
        if (!confirm('¿Estás seguro de eliminar este registro?')) return;
        setInspections(prev => prev.filter(i => i.id !== id));
        deleteInspectionRecord(id, user?.workspace || 'Red Vial 6');
    };

    const handleBulkDelete = () => {
        if (!confirm(`¿Estás seguro de eliminar los ${selectedIds.length} registros seleccionados?`)) return;
        setInspections(prev => prev.filter(i => !selectedIds.includes(i.id)));
        for (const id of selectedIds) {
            deleteInspectionRecord(id, user?.workspace || 'Red Vial 6');
        }
        setSelectedIds([]);
    };

    // Filtrado de datos
    const filteredInspections = inspections.filter(item => {
        const matchesResponsible = filterResponsible === '' || item.responsible === filterResponsible;
        const matchesType = filterType === '' || item.inspectionType === filterType;
        const matchesZone = filterZone === '' || item.zone === filterZone;
        const matchesDate = filterDate === '' || item.date === filterDate;
        const itemAreaNorm = (item.area || '').trim().toLowerCase();
        const inferredArea =
            itemAreaNorm === 'salud' ? 'Salud' :
            itemAreaNorm === 'medioambiente' || itemAreaNorm === 'medio ambiente' ? 'Medioambiente' :
            itemAreaNorm === 'seguridad' ? 'Seguridad' :
            /botiquin|cocina|comedor|topico|agua|alimento/i.test(item.inspectionType || '') ? 'Salud' :
            /residuo|derrame|ambiental|pma/i.test(item.inspectionType || '') ? 'Medioambiente' :
            'Seguridad';
        const matchesArea = filterArea === 'Todas' || item.area === filterArea || inferredArea === filterArea;

        return matchesResponsible && matchesType && matchesZone && matchesDate && matchesArea;
    });

    return (
        <div className="flex h-screen bg-slate-950 text-slate-200">


            {viewMode === 'menu' && (
                <main className="flex-1 overflow-auto p-4 md:p-8">
                    <div className="max-w-[1600px] mx-auto space-y-6">
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
                            <button onClick={() => setViewMode('fisica')} className="group p-8 bg-slate-900 border border-slate-700 rounded-3xl hover:border-emerald-500 hover:shadow-2xl hover:shadow-emerald-900/20 transition-all text-center flex flex-col items-center">
                                <div className="w-24 h-24 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-500 mb-6 group-hover:scale-110 transition-transform">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/></svg>
                                </div>
                                <h2 className="text-2xl font-black text-white mb-2">Inspección Física</h2>
                                <p className="text-slate-400">Registrar y subir reportes escaneados de inspecciones físicas.</p>
                            </button>

                            <button onClick={() => setViewMode('digital')} className="group p-8 bg-slate-900 border border-slate-700 rounded-3xl hover:border-blue-500 hover:shadow-2xl hover:shadow-blue-900/20 transition-all text-center flex flex-col items-center">
                                <div className="w-24 h-24 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-500 mb-6 group-hover:scale-110 transition-transform">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>
                                </div>
                                <h2 className="text-2xl font-black text-white mb-2">Inspección Digital</h2>
                                <p className="text-slate-400">Llenado directo de formatos inteligentes desde la plataforma web.</p>
                            </button>
                        </div>


                    {/* Header */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900/80 p-6 rounded-2xl border border-slate-800 backdrop-blur-sm shadow-xl">
                        <div>
                            <h1 className="text-3xl font-black text-white tracking-tighter mb-2 flex items-center gap-3">
                                <ClipboardCheck className="text-emerald-500" size={32} />
                                Control de Inspecciones
                            </h1>
                            <p className="text-slate-400 font-medium">Panel de Registro y Seguimiento Histórico</p>
                        </div>
                        <div className="flex gap-3 flex-wrap items-center">

                            {/* Selector de Mes */}
                            <div className="relative group">
                                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-indigo-400" size={16} />
                                <select name="selectedMonth"
                                    value={selectedMonth}
                                    onChange={(e) => setSelectedMonth(Number(e.target.value))}
                                    className="pl-9 pr-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white font-bold focus:outline-none focus:border-indigo-500 appearance-none hover:bg-slate-700 transition-colors cursor-pointer"
                                >
                                    {MONTH_NAMES.map((m, i) => (
                                        <option key={i} value={i}>{m}</option>
                                    ))}
                                </select>
                            </div>

                            {/* Importar Programa Menu - SOLO DEV Y USER */}
                            {user?.role !== 'manager' && (
                                <div className="relative group">
                                    <button
                                        onClick={() => setShowImportMenu(!showImportMenu)}
                                        className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-3 rounded-xl font-bold transition-all shadow-lg shadow-indigo-900/20 active:scale-95"
                                    >
                                        <Download size={20} className="rotate-180" />
                                        Importar
                                        <ChevronDown size={14} />
                                    </button>

                                    {showImportMenu && (
                                        <div className="absolute top-full left-0 mt-2 w-full md:w-72 bg-slate-900 border border-slate-700 rounded-xl shadow-xl overflow-hidden z-20 flex flex-col animate-in fade-in zoom-in-95 duration-200">

                                            {/* Seguridad */}
                                            <div className="flex items-center border-b border-slate-800 p-1 group hover:bg-slate-800/50 transition-colors">
                                                <button
                                                    onClick={() => triggerImport('Seguridad')}
                                                    className="flex-1 px-3 py-2 text-left text-white text-sm font-medium flex items-center gap-3 hover:text-emerald-400 transition-colors"
                                                >
                                                    <Shield size={16} className="text-emerald-500" />
                                                    <span>Importar Seguridad ({MONTH_NAMES[selectedMonth]})</span>
                                                </button>
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); deleteProgramByArea('Seguridad'); }}
                                                    className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all mr-1"
                                                    title={`Limpiar Seguridad (${MONTH_NAMES[selectedMonth]})`}
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>

                                            {/* Medio Ambiente */}
                                            <div className="flex items-center border-b border-slate-800 p-1 group hover:bg-slate-800/50 transition-colors">
                                                <button
                                                    onClick={() => triggerImport('Medioambiente')}
                                                    className="flex-1 px-3 py-2 text-left text-white text-sm font-medium flex items-center gap-3 hover:text-amber-400 transition-colors"
                                                >
                                                    <ActivityIcon size={16} className="text-amber-500" />
                                                    <span>Importar Medio Amb. ({MONTH_NAMES[selectedMonth]})</span>
                                                </button>
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); deleteProgramByArea('Medioambiente'); }}
                                                    className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all mr-1"
                                                    title={`Limpiar Medioambiente (${MONTH_NAMES[selectedMonth]})`}
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>

                                            {/* Salud */}
                                            <div className="flex items-center p-1 group hover:bg-slate-800/50 transition-colors">
                                                <button
                                                    onClick={() => triggerImport('Salud')}
                                                    className="flex-1 px-3 py-2 text-left text-white text-sm font-medium flex items-center gap-3 hover:text-blue-400 transition-colors"
                                                >
                                                    <TrendingUp size={16} className="text-blue-500" />
                                                    <span>Importar Salud ({MONTH_NAMES[selectedMonth]})</span>
                                                </button>
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); deleteProgramByArea('Salud'); }}
                                                    className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all mr-1"
                                                    title={`Limpiar Salud (${MONTH_NAMES[selectedMonth]})`}
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>

                                        </div>
                                    )}

                                    <input name="input_11698"
                                        type="file"
                                        accept=".xlsx, .xls"
                                        ref={fileInputRef}
                                        onChange={handleProgramImport}
                                        className="hidden"
                                    />
                                </div>
                            )}

                            {/* Ver Programa Cargado - DISPONIBLE PARA TODOS (Deseable para ver metas) */}
                            <button
                                onClick={() => setShowProgramModal(true)}
                                className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-indigo-300 px-3 py-3 rounded-xl font-bold transition-all border border-slate-700"
                                title="Ver datos importados"
                            >
                                <Search size={20} />
                            </button>

                            {/* Botón Configurar Metas (Manual) */}
                            {user?.role === 'developer' && (
                                <button
                                    onClick={() => { setShowQuotaSettings(!showQuotaSettings); setShowGoals(true); }}
                                    className={`flex items-center gap-2 px-4 py-3 rounded-xl font-bold transition-all border ${showQuotaSettings ? 'bg-emerald-500 text-white border-emerald-400' : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'}`}
                                >
                                    <Settings size={20} className={showQuotaSettings ? "animate-spin-slow" : ""} />
                                    Metas Manuales
                                </button>
                            )}

                            <button
                                onClick={() => setShowGoals(!showGoals)}
                                className="hidden md:flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-3 rounded-xl font-bold transition-all border border-slate-700"
                            >
                                <ActivityIcon size={20} className={showGoals ? "text-emerald-500" : ""} />
                                {showGoals ? 'Ocultar' : 'Ver Avance'}
                            </button>

                            {/* Exportar - SOLO NO MANAGERS (Según requerimiento: "No podra descargar") */}
                            {user?.role !== 'manager' && (
                                <>
                                    <button
                                        onClick={exportToExcel}
                                        className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-3 rounded-xl font-bold transition-all shadow-lg shadow-emerald-900/20 active:scale-95"
                                    >
                                        <Download size={20} />
                                        Excel
                                    </button>
                                    <button
                                        onClick={generateBulkPDF}
                                        className="flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white px-6 py-3 rounded-xl font-bold transition-all shadow-lg shadow-red-900/20 active:scale-95"
                                    >
                                        <FileText size={20} />
                                        PDF
                                    </button>
                                </>
                            )}
                        </div>
                    </div>

                    {/* Modal de Menú Digital */}







                        {/* HISTORIAL Y TABLA (4 Columnas) */}
                        <div className={`space-y-6 ${user?.role === 'manager' ? 'w-full' : 'w-full'}`}>

                            {/* Panel Superior de Filtros */}
                            <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-lg">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">

                                    {/* Filtro Responsable */}
                                    <div className="relative">
                                        <User className="absolute left-3 top-3 text-slate-500" size={16} />
                                        <select name="filterResponsible"
                                            value={filterResponsible}
                                            onChange={(e) => setFilterResponsible(e.target.value)}
                                            className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-xs text-slate-300 focus:outline-none focus:border-emerald-500 appearance-none"
                                        >
                                            <option value="">Todo Responsable</option>
                                            {RESPONSIBLES.map(r => <option key={r} value={r}>{r}</option>)}
                                        </select>
                                    </div>

                                    {/* Filtro Zona */}
                                    <div className="relative">
                                        <MapPin className="absolute left-3 top-3 text-slate-500" size={16} />
                                        <select name="filterZone"
                                            value={filterZone}
                                            onChange={(e) => setFilterZone(e.target.value)}
                                            className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-xs text-slate-300 focus:outline-none focus:border-emerald-500 appearance-none truncate"
                                        >
                                            <option value="">Toda Zona</option>
                                            {ZONES.map(z => <option key={z} value={z}>{z}</option>)}
                                        </select>
                                    </div>

                                    {/* Filtro Tipo */}
                                    <div className="relative">
                                        <SearchableSelect name="filterType_Todo_Tipo"
                                            options={["Todo Tipo", ...Object.values(INSPECTION_TYPES_BY_AREA).flat().sort()]}
                                            value={filterType || "Todo Tipo"}
                                            onChange={(val) => setFilterType(val === "Todo Tipo" ? "" : val)}
                                            placeholder="Todo Tipo"
                                            icon={<AlertCircle className="text-slate-500" size={16} />}
                                            className="h-[42px]"
                                        />
                                    </div>

                                    {/* Filtro Fecha */}
                                    <div className="relative">
                                        <Calendar className="absolute left-3 top-3 text-slate-500" size={16} />
                                        <input name="filterDate"
                                            type="date"
                                            value={filterDate}
                                            onChange={(e) => setFilterDate(e.target.value)}
                                            className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-xs text-slate-300 focus:outline-none focus:border-emerald-500"
                                        />
                                    </div>

                                    {/* Filtro Area (reset button if needed or just Area select) */}
                                    <div className="relative">
                                        <Filter className="absolute left-3 top-3 text-slate-500" size={16} />
                                        <select name="filterArea"
                                            value={filterArea}
                                            onChange={(e) => setFilterArea(e.target.value)}
                                            className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-xs text-slate-300 focus:outline-none focus:border-emerald-500 appearance-none"
                                        >
                                            <option value="Todas">Todas las Áreas</option>
                                            {AREAS.map(a => <option key={a} value={a}>{a}</option>)}
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {/* PANEL DE HISTORIAL (Tabla) */}
                            <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-lg overflow-hidden flex flex-col h-[calc(100vh-280px)]">
                                <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/50">
                                    <h2 className="font-bold text-lg text-white flex items-center gap-2">
                                        <ClipboardCheck className="text-emerald-500" />
                                        Rastro de Registros
                                    </h2>
                                    <div className="flex items-center gap-3">
                                        
                                        <span className="text-xs font-mono text-slate-500 bg-slate-800 px-2 py-1 rounded">
                                            Total: {filteredInspections.length}
                                        </span>
                                    </div>
                                </div>

                                <div className="overflow-auto flex-1">
                                    <table className="w-full text-left text-sm text-slate-400">
                                        <thead className="bg-slate-950 text-xs uppercase font-black text-slate-500 sticky top-0 z-10">
                                            <tr>
                                                
                                                <th className="px-3 py-3 tracking-wider text-xs">Fecha</th>
                                                <th className="px-3 py-3 tracking-wider text-xs">Responsable</th>
                                                <th className="px-3 py-3 tracking-wider text-xs">Tipo de Inspección</th>
                                                <th className="px-3 py-3 tracking-wider text-xs">Área / Zona</th>
                                                <th className="px-3 py-3 tracking-wider text-center text-xs">Estado</th>
                                                <th className="px-3 py-3 tracking-wider text-left text-xs">Archivo</th>
                                                <th className="px-3 py-3 tracking-wider text-center text-xs">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-800/50">
                                            {filteredInspections.length === 0 ? (
                                                <tr>
                                                    <td colSpan={8} className="px-6 py-12 text-center text-slate-600 italic">
                                                        No se encontraron registros
                                                    </td>
                                                </tr>
                                            ) : (
                                                filteredInspections.map(item => (
                                                    <tr key={item.id} className="hover:bg-slate-800/30 transition-colors group">
                                                        
                                                        <td className="px-3 py-3 whitespace-nowrap font-mono text-white text-xs">
                                                            {item.date}
                                                        </td>
                                                        <td className="px-3 py-3 max-w-[150px] truncate text-xs">
                                                            <div className="flex items-center gap-2 text-slate-300">
                                                                <User size={14} className="text-emerald-500" />
                                                                {getInitials(item.responsible)}
                                                            </div>
                                                        </td>
                                                        <td className="px-3 py-3 font-medium text-slate-200 text-xs text-wrap max-w-[200px]">
                                                            {item.inspectionType}
                                                        </td>
                                                        <td className="px-3 py-3 text-xs">
                                                            <div className="flex flex-col gap-1">
                                                                <span className={`text-[9px] font-black uppercase w-fit px-2 py-0.5 rounded ${item.area === 'Seguridad' ? 'bg-blue-500/20 text-blue-400' :
                                                                    item.area === 'Salud' ? 'bg-rose-500/20 text-rose-400' :
                                                                        'bg-emerald-500/20 text-emerald-400'
                                                                    }`}>
                                                                    {item.area}
                                                                </span>
                                                                <span className="text-[10px] text-slate-500 flex items-center gap-1 truncate max-w-[120px]">
                                                                    <MapPin size={10} /> {item.zone}
                                                                </span>
                                                            </div>
                                                        </td>
                                                        <td className="px-3 py-3 text-center">
                                                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${(item.status === 'Completado' || item.status === 'Cerrado') ? 'bg-emerald-500/10 text-emerald-500' :
                                                                'bg-amber-500/10 text-amber-500'
                                                                }`}>
                                                                {item.status}
                                                            </span>
                                                        </td>
                                                        <td className="px-3 py-3 text-left">
                                                            <div className="flex flex-col gap-1">
                                                                {item.evidencePdf ? (
                                                                    <span className="text-[10px] text-slate-400 truncate max-w-[100px] block" title={generateFilename(item.inspectionType, item.date, item.responsible, 'pdf', 'inspeccion', undefined, item.area)}>
                                                                        {generateFilename(item.inspectionType, item.date, item.responsible, 'pdf', 'inspeccion', undefined, item.area)}
                                                                    </span>
                                                                ) : item.evidenceImgs && item.evidenceImgs.length > 0 ? (
                                                                    <span className="text-[10px] text-slate-400 truncate max-w-[100px] block" title={generateFilename(item.inspectionType, item.date, item.responsible, 'jpg', 'inspeccion', undefined, item.area)}>
                                                                        {generateFilename(item.inspectionType, item.date, item.responsible, 'jpg', 'inspeccion', undefined, item.area)} (Img)
                                                                    </span>
                                                                ) : <span className="text-slate-600">-</span>}
                                                            </div>
                                                        </td>
                                                        <td className="px-3 py-3 text-center">
                                                            <div className="flex justify-center gap-2">
                                                                {/* EVIDENCE BUTTONS */}
                                                                {item.evidencePdf && (
                                                                    <button
                                                                        onClick={() => {
                                                                            if (item.evidencePdf!.startsWith('http')) {
                                                                                window.open(item.evidencePdf, '_blank', 'noopener,noreferrer');
                                                                            } else {
                                                                                const link = document.createElement('a');
                                                                                link.href = item.evidencePdf!;
                                                                                link.download = generateFilename(item.inspectionType, item.date, item.responsible, 'pdf', 'inspeccion', undefined, item.area);
                                                                                document.body.appendChild(link);
                                                                                link.click();
                                                                                document.body.removeChild(link);
                                                                            }
                                                                        }}
                                                                        className="text-red-400 hover:bg-red-500/10 p-2 rounded-lg transition-colors"
                                                                        title="Descargar PDF Adjunto"
                                                                    >
                                                                        <FileText size={16} />
                                                                    </button>
                                                                )}

                                                                {item.evidenceImgs && item.evidenceImgs.length > 0 && (
                                                                    <button
                                                                        onClick={() => setViewingEvidence(item)}
                                                                        className="text-emerald-400 hover:bg-emerald-500/10 p-2 rounded-lg transition-colors flex items-center gap-1"
                                                                        title="Ver Imágenes"
                                                                    >
                                                                        <ImageIcon size={16} />
                                                                        <span className="text-[10px] font-bold">{item.evidenceImgs.length}</span>
                                                                    </button>
                                                                )}

                                                                <button
                                                                    onClick={() => generateInspectionPDF(item)}
                                                                    className="text-slate-500 hover:text-emerald-400 transition-colors p-2 hover:bg-emerald-500/10 rounded-lg"
                                                                    title="Exportar PDF Individual"
                                                                >
                                                                    <Download size={16} />
                                                                </button>

                                                                {(user?.role === 'developer' || (user?.role === 'user' && user?.name === item.responsible) || user?.role === 'manager') && (
                                                                    <>
                                                                        <button
                                                                            onClick={() => handleEdit(item)}
                                                                            className="text-slate-500 hover:text-blue-400 transition-colors p-2 hover:bg-blue-500/10 rounded-lg"
                                                                            title="Editar registro"
                                                                        >
                                                                            <Pencil size={16} />
                                                                        </button>

                                                                        <button
                                                                            type="button"
                                                                            onClick={() => deleteInspection(item.id)}
                                                                            className="text-slate-500 hover:text-red-400 transition-colors p-2 hover:bg-red-500/10 rounded-lg"
                                                                            title="Eliminar registro"
                                                                        >
                                                                            <Trash2 size={16} />
                                                                        </button>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>

                    {/* SECTION: METAS Y AVANCE (3D Gauges) - REPOSICIONADO */}
                    {showGoals && (
                        <div className="animate-in slide-in-from-top-4 duration-500 hidden md:block">
                            <div className="flex items-center justify-between mb-4 px-2">
                                <h3 className="text-lg font-black text-white uppercase tracking-widest flex items-center gap-2">
                                    <TrendingUp className="text-emerald-500" />
                                    Avance Mensual (Objetivo 3)
                                </h3>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-6">
                                {RESPONSIBLES.filter(r => r !== 'Jose Luis Cancino' && !r.toLowerCase().includes('gerencia')).map(resp => {
                                    const stats = getProgressStats(resp);

                                    // Determinar Color NEON según reglas de usuario:
                                    // 0% - 80%  -> Rojo Neon (#ef4444)
                                    // 81% - 95% -> Naranja Neon (#f97316)
                                    // 96% - 100%-> Verde Neon (#22c55e)
                                    let gaugeColor = '#ef4444';
                                    if (stats.percent >= 96) {
                                        gaugeColor = '#22c55e';
                                    } else if (stats.percent >= 81) {
                                        gaugeColor = '#f97316';
                                    }

                                    return (
                                        <div key={resp} className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 rounded-[2rem] p-4 border border-slate-700/50 shadow-2xl flex flex-col items-center justify-between group hover:scale-105 transition-transform duration-300 relative overflow-hidden">
                                            {/* Spotlight Effect */}
                                            <div className="absolute top-0 left-0 w-full h-1/2 bg-white/5 blur-xl pointer-events-none"></div>

                                            <ComplianceGauge
                                                title={resp}
                                                value={stats.executed}
                                                max={stats.planned}
                                                width={130}
                                                height={90}
                                                color={gaugeColor}
                                            />
                                            <div className="mt-3 w-full flex justify-between px-2 text-[10px] font-mono font-bold text-slate-500 border-t border-slate-800/50 pt-2">
                                                <span className="flex items-center gap-1">E: <span style={{ color: gaugeColor }} className="text-xs drop-shadow-md">{stats.executed}</span></span>
                                                <span className="flex items-center gap-1">P: <span className="text-slate-300 text-xs">{stats.planned}</span></span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>

                </main>
            )}

            {viewMode === 'fisica' && (
                <main className="flex-1 overflow-auto p-4 md:p-8 flex items-center justify-center">
                    <div className="max-w-3xl w-full space-y-6">
                        <button onClick={() => { if (editingId) cancelEdit(); else setViewMode('menu'); }} className="text-slate-400 hover:text-white flex items-center gap-2 font-medium mb-6">
                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
                            Volver al Menú
                        </button>
                                                {/* FORMULARIO DE REGISTRO (1 Columna) */}
                        {(user?.role !== 'manager' || editingId !== null) && (
                            <Card className="bg-slate-900 border-slate-800 w-full h-fit shadow-2xl">
                                <CardHeader className="border-b border-slate-800 pb-4">
                                    <CardTitle className="text-emerald-400 flex flex-wrap items-center gap-2 text-xl">
                                        <FileText size={24} />
                                        {editingId ? 'Editar Inspección' : 'Nueva Inspección'}
                                        {isUploading && (
                                            <span className="flex items-center gap-1 text-[8px] bg-indigo-900/50 text-indigo-300 px-2 py-0.5 rounded-full animate-pulse border border-indigo-700/30">
                                                <span className="w-1 h-1 bg-indigo-400 rounded-full animate-ping"></span>
                                                SUBIENDO...
                                            </span>
                                        )}
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="pt-6">
                                    <form onSubmit={handleSubmit} className="space-y-5">

                                        <div className="space-y-2">
                                            <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Fecha</label>
                                            <div className="relative group">
                                                <Calendar className="absolute left-3 top-3 text-slate-500 group-focus-within:text-emerald-500 transition-colors" size={18} />
                                                <input
                                                    type="date"
                                                    name="date"
                                                    value={formData.date}
                                                    onChange={handleInputChange}
                                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-white focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
                                                    required
                                                />
                                            </div>
                                        </div>

                                        <div className="space-y-2">
                                            <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Responsable</label>
                                            <div className="relative group">
                                                <User className="absolute left-3 top-3 text-slate-500 group-focus-within:text-emerald-500 transition-colors" size={18} />
                                                <select
                                                    name="responsible"
                                                    value={formData.responsible}
                                                    onChange={handleInputChange}
                                                    disabled={user?.role === 'user'}
                                                    className={`w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-white focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all appearance-none ${user?.role === 'user' ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                    required
                                                >
                                                    <option value="">Seleccionar Responsable...</option>
                                                    {USER_LIST.map(r => (
                                                        <option key={r.name} value={r.name}>{r.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>

                                        <div className="space-y-2">
                                            <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Área</label>
                                            <div className="grid grid-cols-3 gap-1">
                                                {AREAS.map(area => (
                                                    <button
                                                        type="button"
                                                        key={area}
                                                        onClick={() => setFormData(prev => ({ ...prev, area: area as any }))}
                                                        className={`px-1 py-2 text-[9px] font-black uppercase rounded-lg border transition-all truncate ${formData.area === area
                                                            ? 'bg-emerald-600 text-white border-emerald-500 shadow-lg shadow-emerald-900/50'
                                                            : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white'
                                                            }`}
                                                        title={area}
                                                    >
                                                        {area}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="space-y-2">
                                            <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Zona / Ubicación</label>
                                            <div className="relative group">
                                                <MapPin className="absolute left-3 top-3 text-slate-500 group-focus-within:text-emerald-500 transition-colors" size={18} />
                                                <select
                                                    name="zone"
                                                    value={formData.zone}
                                                    onChange={handleInputChange}
                                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-white focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all appearance-none"
                                                    required
                                                >
                                                    <option value="">Seleccionar Zona...</option>
                                                    {ZONES.map(z => (
                                                        <option key={z} value={z}>{z}</option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>

                                        <SearchableSelect name="formData_inspectionType"
                                            options={INSPECTION_TYPES_BY_AREA[formData.area as keyof typeof INSPECTION_TYPES_BY_AREA] || INSPECTION_TYPES_BY_AREA['Seguridad']}
                                            value={formData.inspectionType}
                                            onChange={(val) => setFormData({ ...formData, inspectionType: val })}
                                            placeholder="Seleccionar Tipo de Inspección..."
                                            label="Tipo de Inspección"
                                            icon={<AlertCircle size={18} className="text-emerald-500" />}
                                        />

                                        {/* Advertencia Preventiva */}
                                        <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 flex items-center gap-3 animate-pulse">
                                            <AlertCircle className="text-amber-500" size={18} />
                                            <p className="text-[11px] text-amber-200 font-bold leading-tight">
                                                ASEGÚRESE QUE EL FORMATO CORRESPONDE A LA INSPECCIÓN <br/>
                                                <span className="text-[9px] opacity-70 font-normal">Verifique el código F-SIG antes de cargar su archivo.</span>
                                            </p>
                                        </div>

                                        {/* Evidencias */}
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Evidencia (PDF)</label>
                                                <div 
                                                    onDragOver={(e) => handleDragOver(e, 'pdf')}
                                                    onDragLeave={(e) => handleDragLeave(e, 'pdf')}
                                                    onDrop={(e) => handleDrop(e, 'pdf')}
                                                    className={`relative group bg-slate-950 border border-slate-800 rounded-xl p-3 border-dashed hover:border-emerald-500/50 transition-all ${isDraggingPdf ? 'border-emerald-500 bg-emerald-500/10 scale-[1.02]' : ''}`}
                                                >
                                                    <div className="flex flex-col items-center gap-1">
                                                        <input name="input_21575"
                                                            type="file"
                                                            accept=".pdf"
                                                            onChange={handlePdfUpload}
                                                            className="w-full text-xs text-slate-400 file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:text-[10px] file:bg-emerald-600/10 file:text-emerald-400 cursor-pointer"
                                                        />
                                                        {isDraggingPdf && <span className="text-[9px] text-emerald-400 font-bold animate-bounce text-center">¡Suelta el PDF aquí!</span>}
                                                    </div>
                                                    {newEvidence.pdf && <span className="absolute right-2 top-2 text-[10px] text-emerald-500 font-bold">✅</span>}
                                                </div>
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Imágenes (Max 5)</label>
                                                <div 
                                                    onDragOver={(e) => handleDragOver(e, 'imgs')}
                                                    onDragLeave={(e) => handleDragLeave(e, 'imgs')}
                                                    onDrop={(e) => handleDrop(e, 'imgs')}
                                                    className={`relative group bg-slate-950 border border-slate-800 rounded-xl p-3 border-dashed hover:border-blue-500/50 transition-all ${isDraggingImgs ? 'border-blue-500 bg-blue-500/10 scale-[1.02]' : ''}`}
                                                >
                                                    <div className="flex flex-col items-center gap-1">
                                                        <input name="input_26698"
                                                            type="file"
                                                            accept="image/*"
                                                            multiple
                                                            onChange={handleImageUpload}
                                                            disabled={newEvidence.imgs.length >= 5}
                                                            className="w-full text-xs text-slate-400 file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:text-[10px] file:bg-blue-600/10 file:text-blue-400 cursor-pointer disabled:opacity-50"
                                                        />
                                                        {isDraggingImgs && <span className="text-[9px] text-blue-400 font-bold animate-bounce text-center">¡Suelta imágenes aquí!</span>}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Thumbnails */}
                                        {newEvidence.imgs.length > 0 && (
                                            <div className="flex gap-2 pb-2 overflow-x-auto">
                                                {newEvidence.imgs.map((img, idx) => (
                                                    <div key={idx} className="relative w-16 h-16 flex-shrink-0 group">
                                                        <img src={img} alt={`thumb-${idx}`} className="w-full h-full object-cover rounded-lg border border-slate-700" />
                                                        <button
                                                            type="button"
                                                            onClick={() => removeImage(idx)}
                                                            className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                                                        >
                                                            <X size={10} />
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        
                                        {/* CONTROLES DE OBSERVACIONES */}
                                        <div className="bg-slate-900 border border-slate-700 rounded-xl p-4 space-y-3">
                                            <div className="flex items-center gap-2">
                                                <input name="input_42064" 
                                                    type="checkbox" 
                                                    id="hasObs"
                                                    checked={hasObservations}
                                                    onChange={e => setHasObservations(e.target.checked)}
                                                    className="w-4 h-4 text-emerald-500 rounded border-slate-700 bg-slate-950 focus:ring-emerald-500 focus:ring-offset-slate-900"
                                                />
                                                <label htmlFor="hasObs" className="text-sm font-bold text-slate-300">¿Contiene observaciones?</label>
                                            </div>
                                            
                                            {hasObservations && (
                                                <div className="pl-6 space-y-3 border-l-2 border-slate-800 ml-2 mt-2">
                                                    <div className="space-y-1">
                                                        <label className="text-[10px] uppercase font-bold text-slate-500">Área Responsable</label>
                                                        <div className="flex flex-wrap gap-2">
                                                            {["Equipos", "Almacén", "Mantenimiento Rutinario", "Mantenimiento Periódico", "Señalización", "Movimiento de Tierras", "Obras de Arte", "Administración", "SSTMA", "Otros"].map(area => (
                                                                <button
                                                                    key={area}
                                                                    type="button"
                                                                    onClick={() => {
                                                                        if (observedAreas.includes(area)) {
                                                                            setObservedAreas(observedAreas.filter(a => a !== area));
                                                                        } else {
                                                                            setObservedAreas([...observedAreas, area]);
                                                                        }
                                                                    }}
                                                                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${observedAreas.includes(area) ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20' : 'bg-slate-800/50 text-slate-400 hover:bg-slate-700 hover:text-slate-200 border border-slate-700'}`}
                                                                >
                                                                    {area}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>

                                                    {observedAreas.includes('Otros') && (
                                                        <div className="space-y-1">
                                                            <label className="text-[10px] uppercase font-bold text-slate-500">Especificar Área / Correo</label>
                                                            <input name="otherObservedArea" 
                                                                type="text" 
                                                                value={otherObservedArea}
                                                                onChange={e => setOtherObservedArea(e.target.value)}
                                                                className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2 px-3 text-white focus:border-emerald-500 text-sm"
                                                                placeholder="Ej: Contratista externo, etc."
                                                                required={observedAreas.includes('Otros')}
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        <button
                                            type="submit"
                                            className="w-full bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-bold py-3.5 rounded-xl shadow-lg shadow-emerald-900/30 transition-all active:scale-[0.98] uppercase tracking-wide text-sm"
                                        >
                                            {editingId ? 'Actualizar Inspección' : 'Registrar Inspección'}
                                        </button>

                                        {editingId && (
                                            <button
                                                type="button"
                                                onClick={cancelEdit}
                                                className="w-full bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-3 rounded-xl transition-all uppercase tracking-wide text-xs"
                                            >
                                                Cancelar Edición
                                            </button>
                                        )}

                                    </form>
                                </CardContent>
                            </Card>
                        )}
                    </div>
                </main>
            )}


            {/* MODAL DE EVIDENCIA DE INSPECCIÓN */}
            {
                viewingEvidence && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200" onClick={() => setViewingEvidence(null)}>
                        <div className="relative bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl max-w-6xl w-full max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
                            <div className="flex justify-between items-center p-4 border-b border-slate-800 bg-slate-800/50">
                                <div>
                                    <h3 className="text-white font-bold flex items-center gap-2">
                                        <ImageIcon size={20} className="text-emerald-400" />
                                        Evidencia Fotográfica
                                    </h3>
                                    <p className="text-xs text-slate-400 mt-1">
                                        {viewingEvidence.inspectionType} - {viewingEvidence.zone}
                                    </p>
                                </div>
                                <button onClick={() => setViewingEvidence(null)} className="p-2 hover:bg-red-900/20 text-slate-400 hover:text-red-400 rounded-lg transition-colors">
                                    <X size={24} />
                                </button>
                            </div>
                            <div className="flex-1 overflow-auto bg-black/50 p-6">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {(viewingEvidence.evidenceImgs || []).map((img, idx) => (
                                        <div key={idx} className="group relative rounded-xl overflow-hidden border border-slate-700 bg-slate-950 h-64">
                                            <iframe
                                                src={getDriveViewerUrl(img, false)}
                                                title={`Evidencia ${idx + 1}`}
                                                className="w-full h-full border-0"
                                                allow="autoplay"
                                            />
                                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-4 translate-y-full group-hover:translate-y-0 transition-transform pointer-events-none">
                                                <a
                                                    href={img}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex items-center gap-2 text-xs font-bold text-white hover:text-emerald-400 transition-colors"
                                                >
                                                    <Download size={14} /> Descargar Original
                                                </a>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                {(!viewingEvidence.evidenceImgs || viewingEvidence.evidenceImgs.length === 0) && (
                                    <div className="text-center py-20 text-slate-500 italic">
                                        No hay imágenes adjuntas.
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )
            }
            {viewMode === 'digital' && (
                <main className="flex-1 overflow-auto p-4 md:p-8">
                    <div className="max-w-[1200px] mx-auto space-y-6">
                        <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
                            <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-900/80 backdrop-blur-sm">
                                <h2 className="text-3xl font-black text-white flex items-center gap-3">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-blue-500"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>
                                    Control de Inspecciones (Digitales)
                                </h2>
                                <button onClick={() => setViewMode('menu')} className="text-slate-400 hover:text-white flex items-center gap-2 font-medium">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
                                    Volver al Menú
                                </button>
                            </div>
                            <div className="p-6 overflow-y-auto">
                                <p className="text-slate-400 mb-6">Selecciona el tipo de inspección digital que deseas realizar o gestionar:</p>
                                <div className="grid grid-cols-3 gap-2 md:gap-4">
                                        {inspectionModules.map((mod, idx) => {
            if (!mod) return null;
            return (
            <div key={idx} className={`relative group ${mod.status === 'active' ? 'bg-gradient-to-b from-slate-900/90 to-slate-950/95 border-slate-800/80 hover:border-cyan-500/50 hover:shadow-[0_0_30px_-5px_rgba(6,182,212,0.25)]' : 'bg-slate-950/60 border-slate-800/50 border-dashed opacity-65'} border rounded-2xl p-5 flex flex-col items-center text-center transition-all duration-300 backdrop-blur-md`}>
                {(user?.role === 'developer' || user?.role === 'manager') && (
                    <button 
                        onClick={(e) => { e.preventDefault(); setTargetModule(mod.name); setFormatActionType(mod.status === 'active' ? 'update' : 'new'); setShowFormatOptionsModal(true); }}
                        className="absolute top-2.5 right-2.5 p-2 bg-slate-800/80 hover:bg-cyan-600/80 text-slate-400 hover:text-white rounded-xl border border-slate-700/50 transition-all z-20 shadow-md"
                        title="Opciones de Formato"
                    >
                        <Settings size={15} />
                    </button>
                )}
                <a href={mod.status === 'active' ? `/digital-inspections/${encodeURIComponent(mod.name || '')}/fill` : "#"} className="flex flex-col items-center w-full">
                    <div className="mb-4">
                        <ModuleVisualIcon 
                            name={mod.name} 
                            description={mod.description} 
                            icon={mod.icon} 
                            image={mod.image} 
                            isActive={mod.status === 'active'}
                        />
                    </div>
                    <h4 className={`font-bold mb-2 text-sm tracking-tight ${mod.status === 'active' ? 'text-white group-hover:text-cyan-300 transition-colors' : 'text-slate-300'}`}>{mod.name}</h4>
                    <p className="text-xs text-slate-400/80 leading-relaxed mb-4 line-clamp-2">{mod.description}</p>
                    {mod.status !== 'active' && <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-1 rounded-md font-bold uppercase tracking-wider mt-auto border border-slate-700/40">En Configuración</span>}
                </a>
            </div>
            );
        })}
        <button onClick={() => setShowCreateModuleModal(true)} className="relative group bg-slate-950/60 border border-slate-800/80 border-dashed hover:border-cyan-500/60 hover:shadow-[0_0_25px_-5px_rgba(6,182,212,0.2)] rounded-2xl p-5 flex flex-col items-center justify-center text-center transition-all duration-300 min-h-[220px]">
            <div className="w-16 h-16 bg-slate-900 border border-slate-700/60 text-slate-400 rounded-2xl flex items-center justify-center mb-4 group-hover:border-cyan-500/50 group-hover:text-cyan-400 group-hover:shadow-[0_0_20px_-3px_rgba(6,182,212,0.4)] transition-all">
                <Plus size={32} />
            </div>
            <h4 className="font-bold text-slate-300 mb-2 text-sm group-hover:text-cyan-300 transition-colors">Crear Nuevo Módulo</h4>
            <p className="text-xs text-slate-500">Añadir otra inspección (Arneses, Escaleras, etc.)</p>
        </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </main>
            )}
                    {showCreateModuleModal && (
                        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
                            <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md flex flex-col shadow-2xl p-6">
                                <div className="flex justify-between items-center mb-4">
                                    <h3 className="text-lg font-bold text-white">Crear Módulo</h3>
                                    <button onClick={() => setShowCreateModuleModal(false)} className="text-slate-400 hover:text-white"><X size={20}/></button>
                                </div>
                                <form onSubmit={handleCreateModule} className="flex flex-col gap-4">
                                    <input type="text" placeholder="Nombre" required value={newModuleData.name} onChange={e => setNewModuleData({...newModuleData, name: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-white" />
                                    <input type="text" placeholder="Descripción" required value={newModuleData.description} onChange={e => setNewModuleData({...newModuleData, description: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-white" />
                                    <button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 rounded-lg">Guardar Módulo</button>
                                </form>
                            </div>
                        </div>
                    )}
                    
{/* Modal Opciones de Formato */}
                    {showFormatOptionsModal && (
                        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
                            <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md flex flex-col shadow-2xl overflow-hidden">
                                <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-800/50">
                                    <h3 className="text-lg font-black text-white flex items-center gap-2">
                                        <Settings className="text-indigo-500" size={20} />
                                        Gestión de Formato: {targetModule}
                                    </h3>
                                    <button onClick={() => setShowFormatOptionsModal(false)} className="text-slate-400 hover:text-white transition-colors">
                                        <X size={20} />
                                    </button>
                                </div>
                                <div className="p-6 flex flex-col gap-4">
                                    <button 
                                        onClick={() => { 
                                            if (targetModule && targetModule.toLowerCase().includes('botiquin')) {
                                                const key = checkBotiquinAuthorization('ingresar formato');
                                                if (!key) return;
                                            }
                                            setFormatActionType('new'); 
                                            setShowFormatOptionsModal(false); 
                                            setViewMode('menu'); 
                                            setShowParserModal(true); 
                                        }}
                                        className="w-full bg-slate-950 border border-slate-800 hover:border-indigo-500 hover:bg-slate-800/50 p-4 rounded-xl text-left transition-all group"
                                    >
                                        <h4 className="text-white font-bold flex items-center gap-2 mb-1 group-hover:text-indigo-400">
                                            <span>✨</span> Ingresar Formato
                                        </h4>
                                        <p className="text-xs text-slate-500">Cargar una plantilla base desde cero para configurar la estructura de la base de datos por primera vez.</p>
                                    </button>

                                                                    <div className="flex flex-col gap-2 mt-4">
                                    <button 
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            const fileInput = document.createElement('input');
                                            fileInput.type = 'file';
                                            fileInput.accept = 'image/*';
                                            fileInput.onchange = async (ev: any) => {
                                                const file = ev.target?.files?.[0];
                                                if (!file) return;
                                                const reader = new FileReader();
                                                reader.onload = async (re: any) => {
                                                    const base64Img = re.target?.result as string;
                                                    try {
                                                        const res = await fetch('/api/modules', {
                                                            method: 'PUT',
                                                            headers: { 'Content-Type': 'application/json' },
                                                            body: JSON.stringify({ name: targetModule, image: base64Img })
                                                        });
                                                        if (res.ok) {
                                                            setInspectionModules(prev => prev.map(m => m.name === targetModule ? { ...m, image: base64Img } : m));
                                                            setShowFormatOptionsModal(false);
                                                            alert('✅ Imagen del módulo actualizada correctamente');
                                                        }
                                                    } catch(err) {
                                                        console.error(err);
                                                    }
                                                };
                                                reader.readAsDataURL(file);
                                            };
                                            fileInput.click();
                                        }}
                                        className="w-full bg-blue-950/40 border border-blue-800/50 hover:border-blue-500 hover:bg-blue-900/50 p-4 rounded-xl text-left transition-all group"
                                    >
                                        <h4 className="text-blue-400 font-bold flex items-center gap-2 mb-1 text-sm">
                                            <span>🖼️</span> Cambiar Imagen / Foto de Referencia
                                        </h4>
                                        <p className="text-[10px] text-blue-500/80">Sube una foto personalizada para este cajón (vehículo, extintor, botiquín, etc.).</p>
                                    </button>

                                    <button 
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (targetModule && targetModule.toLowerCase().includes('botiquin')) {
                                                const key = checkBotiquinAuthorization('cargar una plantilla maestra');
                                                if (!key) return;
                                            }
                                            const fileInput = document.createElement('input');
                                            fileInput.type = 'file';
                                            fileInput.accept = '.xlsx';
                                            fileInput.onchange = (ev: any) => handleMasterTemplateUpload(ev, targetModule);
                                            fileInput.click();
                                        }}
                                        className="w-full bg-emerald-950/40 border border-emerald-800/50 hover:border-emerald-500 hover:bg-emerald-900/50 p-4 rounded-xl text-left transition-all group"
                                    >
                                        <h4 className="text-emerald-400 font-bold flex items-center gap-2 mb-1 text-sm">
                                            <span>📥</span> Cargar Plantilla Maestra
                                        </h4>
                                        <p className="text-[10px] text-emerald-600/80">Sube el Excel base para usarlo como molde de la inspección.</p>
                                    </button>

                                    <button 
                                        onClick={() => { 
                                            if (targetModule && targetModule.toLowerCase().includes('botiquin')) {
                                                const key = checkBotiquinAuthorization('refactorizar el formulario');
                                                if (!key) return;
                                            }
                                            setFormatActionType('update'); 
                                            setShowFormatOptionsModal(false); 
                                            setViewMode('menu'); 
                                            setShowParserModal(true); 
                                        }}
                                        className="w-full bg-slate-950 border border-slate-800 hover:border-indigo-500 hover:bg-slate-800/50 p-4 rounded-xl text-left transition-all group"
                                    >
                                        <h4 className="text-white font-bold flex items-center gap-2 mb-1 group-hover:text-indigo-400 text-sm">
                                            <span>🔄</span> Refactorizar Formulario
                                        </h4>
                                        <p className="text-[10px] text-slate-500">Sube un Excel para que el motor reestructure las preguntas del formulario web.</p>
                                    </button>
                                </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Modal del Motor Analizador */}
                    {showParserModal && (
                        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
                            <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl flex flex-col shadow-2xl overflow-hidden">
                                <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-800/50">
                                    <h3 className="text-lg font-black text-white flex items-center gap-2">
                                        <Settings className="text-indigo-500" size={20} />
                                        {formatActionType === 'update' ? 'Actualización Comparativa: ' : 'Ingresando Formato: '} {targetModule}
                                    </h3>
                                    <button onClick={() => setShowParserModal(false)} className="text-slate-400 hover:text-white transition-colors">
                                        <X size={20} />
                                    </button>
                                </div>
                                
                                <div className="p-6">
                                    <div className="mb-6">
                                        <p className="text-slate-300 text-sm mb-4">
                                            {formatActionType === 'update' 
                                                ? 'Sube la versión modificada del Excel. El motor la cruzará con la estructura actual y te mostrará un resumen de los cambios detectados (versiones, filas agregadas/eliminadas).' 
                                                : 'Sube un documento Excel (.xlsx) limpio. El motor escaneará las filas para detectar automáticamente las opciones de checklist y crear la primera estructura base en la base de datos.'
                                            }
                                        </p>
                                        
                                        <div className="relative border-2 border-dashed border-slate-700 hover:border-indigo-500 bg-slate-950/50 rounded-xl p-8 text-center transition-colors">
                                            <input 
                                                type="file" 
                                                accept=".xlsx"
                                                onChange={handleParseTemplate}
                                                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                            />
                                            <div className="flex flex-col items-center gap-3">
                                                <div className="w-12 h-12 bg-indigo-500/20 text-indigo-500 rounded-full flex items-center justify-center">
                                                    <Download size={24} className="rotate-180" />
                                                </div>
                                                <div>
                                                    <p className="text-white font-bold">Haz clic o arrastra un archivo Excel aquí</p>
                                                    <p className="text-xs text-slate-500 mt-1">Solo archivos .xlsx permitidos</p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Loader */}
                                    {isParsing && (
                                        <div className="bg-slate-950 rounded-xl p-6 text-center border border-slate-800 animate-pulse">
                                            <Settings size={32} className="animate-spin text-indigo-500 mx-auto mb-3" />
                                            <p className="text-indigo-400 font-bold">Analizando estructura del documento...</p>
                                            <p className="text-xs text-slate-500 mt-1">Buscando patrones, columnas de opciones y extrayendo ítems.</p>
                                        </div>
                                    )}

                                    {/* Resultado del Escaneo */}
                                    {!isParsing && parserResult && (
                                        <div className={`rounded-xl p-6 border ${parserResult.success ? 'bg-emerald-950/30 border-emerald-500/30' : 'bg-red-950/30 border-red-500/30'}`}>
                                            {parserResult.success ? (
                                                <div>
                                                    <div className="flex items-center gap-2 text-emerald-400 font-black text-lg mb-2">
                                                        <CheckCircle size={20} /> Análisis Completado
                                                    </div>
                                                    <p className="text-sm text-slate-300 mb-4">{parserResult.data.message}</p>
                                                    
                                                    <div className="bg-slate-950 rounded-lg p-4 border border-slate-800 max-h-[400px] overflow-y-auto">
                                                        <div className="mb-4 bg-indigo-500/10 border border-indigo-500/20 p-4 rounded-lg">
                                                            <h5 className="text-xs font-bold text-indigo-400 uppercase tracking-wider mb-2">Clasificador Inteligente</h5>
                                                            <p className="text-xs text-slate-300 leading-relaxed">
                                                                El motor ha extraído todo el texto. Por defecto asume que todo son <b>preguntas</b>. 
                                                                Para mantener el orden en el celular de tus trabajadores, identifica cuáles son <b>Títulos de Sección</b> (Ej. "CHASIS") haciendo clic en el botón correspondiente. Usa el basurero solo para texto inservible.
                                                            </p>
                                                        </div>
                                                        <ul className="space-y-3">
                                                            {editableItems.map((item: any, i: number) => (
                                                                <li key={i} className={`text-sm flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-lg border transition-all ${item.type === 'title' ? 'bg-indigo-950/20 border-indigo-500/30' : 'bg-slate-900/50 border-slate-800/50'}`}>
                                                                    <div className="flex-1 flex items-start gap-2">
                                                                        <span className="text-indigo-500 font-mono text-xs mt-0.5 min-w-[20px]">{i+1}.</span> 
                                                                        <span className={`flex-1 font-medium ${item.type === 'title' ? 'text-indigo-300 uppercase tracking-wide' : 'text-slate-300'}`}>
                                                                            {item.text}
                                                                        </span>
                                                                    </div>
                                                                    
                                                                    <div className="flex items-center gap-1 self-end sm:self-auto bg-slate-950 p-1 rounded-lg border border-slate-800">
                                                                        <button 
                                                                            onClick={() => toggleItemType(i, 'question')}
                                                                            className={`px-3 py-1 text-xs rounded-md font-bold transition-colors ${item.type === 'question' ? 'bg-slate-700 text-white' : 'text-slate-500 hover:text-slate-300'}`}
                                                                        >
                                                                            ❓ Pregunta
                                                                        </button>
                                                                        <button 
                                                                            onClick={() => toggleItemType(i, 'title')}
                                                                            className={`px-3 py-1 text-xs rounded-md font-bold transition-colors ${item.type === 'title' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-300'}`}
                                                                        >
                                                                            📁 Título
                                                                        </button>
                                                                        <div className="w-px h-4 bg-slate-700 mx-1"></div>
                                                                        <button 
                                                                            onClick={() => handleRemoveEditableItem(i)}
                                                                            className="px-2 py-1 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-md transition-colors"
                                                                            title="Eliminar este ítem"
                                                                        >
                                                                            <Trash2 size={16} />
                                                                        </button>
                                                                    </div>
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    </div>
                                                    
                                                    <button 
                                                        onClick={handleSaveTemplate}
                                                        disabled={isSavingTemplate || editableItems.length === 0}
                                                        className="w-full mt-4 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-400 text-white py-3 rounded-lg font-bold transition-colors shadow-lg"
                                                    >
                                                        {isSavingTemplate ? <Settings className="animate-spin" size={20} /> : <CheckCircle size={20} />}
                                                        {isSavingTemplate ? 'Guardando...' : 'Guardar Configuración en Base de Datos'}
                                                    </button>
                                                </div>
                                            ) : (
                                                <div>
                                                    <div className="flex items-center gap-2 text-red-400 font-black text-lg mb-2">
                                                        <AlertCircle size={20} /> Error en el Análisis
                                                    </div>
                                                    <p className="text-sm text-slate-300">{parserResult.error}</p>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Modal de Detalle de Programa */}
                    {showProgramModal && (
                        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
                            <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl max-h-[80vh] flex flex-col shadow-2xl">
                                <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-800/50 rounded-t-2xl">
                                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                                        <Calendar size={20} className="text-indigo-500" />
                                        Programa Mensual Importado
                                    </h3>
                                    <button onClick={() => setShowProgramModal(false)} className="text-slate-400 hover:text-white transition-colors">
                                        <X size={24} />
                                    </button>
                                </div>
                                <div className="p-0 overflow-auto flex-1">
                                    {monthlyProgram.length === 0 ? (
                                        <div className="p-8 text-center text-slate-500">
                                            No hay datos importados. Sube un archivo Excel.
                                        </div>
                                    ) : (
                                        <table className="w-full text-left text-sm text-slate-300">
                                            <thead className="bg-slate-950 text-slate-500 uppercase text-xs sticky top-0">
                                                <tr>
                                                    <th className="px-4 py-3">Responsable</th>
                                                    <th className="px-4 py-3">Mes</th>
                                                    <th className="px-4 py-3 text-right">Cantidad</th>
                                                    <th className="px-4 py-3">Tipo</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-800">
                                                {monthlyProgram.map((item, idx) => (
                                                    <tr key={idx} className="hover:bg-slate-800/50">
                                                        <td className="px-4 py-2">{item.responsible}</td>
                                                        <td className="px-4 py-2 text-indigo-400">
                                                            {item.month >= 0 ? MONTH_NAMES[item.month] : 'Todos (Genérico)'}
                                                        </td>
                                                        <td className="px-4 py-2 text-right font-mono text-emerald-400 font-bold">{item.quantity}</td>
                                                        <td className="px-4 py-2 text-slate-500 text-xs">{item.type}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    )}
                                </div>
                                
                            </div>
                        </div>
                    )}

                    {/* SECTION: CONFIGURACIÓN DE METAS (Panel Desplegable) */}
                    {showQuotaSettings && user?.role === 'developer' && (
                        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 animate-in slide-in-from-top-4 duration-300 shadow-2xl mb-6">
                            <h3 className="text-white font-bold mb-4 flex items-center gap-2">
                                <Settings size={18} className="text-emerald-500" />
                                Configuración Manual de Metas (Fallback)
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {RESPONSIBLES.filter(r => r !== 'Jose Luis Cancino' && !r.toLowerCase().includes('gerencia')).map(resp => (
                                    <div key={resp} className="flex items-center justify-between bg-slate-950 p-3 rounded-xl border border-slate-800">
                                        <span className="text-sm text-slate-300 font-medium">{resp}</span>
                                        <div className="flex items-center gap-2">
                                            <button
                                                onClick={() => updateQuota(resp, false)}
                                                className="w-8 h-8 flex items-center justify-center bg-slate-800 hover:bg-red-500/20 hover:text-red-400 rounded-lg text-slate-400 transition-colors"
                                            >
                                                -
                                            </button>
                                            <span className="w-8 text-center font-mono font-bold text-white">
                                                {userQuotas[resp] !== undefined ? userQuotas[resp] : 4}
                                            </span>
                                            <button
                                                onClick={() => updateQuota(resp, true)}
                                                className="w-8 h-8 flex items-center justify-center bg-slate-800 hover:bg-emerald-500/20 hover:text-emerald-400 rounded-lg text-slate-400 transition-colors"
                                            >
                                                +
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
        </div >
    );
}







