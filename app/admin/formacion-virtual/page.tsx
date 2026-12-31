"use client";

import { useState, useEffect } from "react";
import { Plus, Trash, Check, Video, List, X, Loader2, Edit, Download, FileText, Eye, CheckCircle, XCircle, Printer, ShieldCheck, Search, ExternalLink, CloudUpload, ClipboardCheck, Copy } from "lucide-react";
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { generatePrOp010Pdf, isConduccionSeguraTraining } from '@/lib/generatePrOp010Pdf';
import { generateFsig056Pdf } from '@/lib/generateFsig056Pdf';
import { generateConsentPdf, generateConsentPdfBlob } from '@/lib/generateConsentPdf';
import {
    DATA_CONSENT_CHECKBOX_LABEL,
    DATA_CONSENT_FULL_TEXT,
    DATA_CONSENT_SUBTITLE,
    DATA_CONSENT_TITLE,
    DATA_CONSENT_VERSION,
    formatConsentDateTime,
} from '@/lib/dataConsent';
import LicenciaInternaManager from '@/components/LicenciaInternaManager';

export default function AdminFormacionVirtual() {
    const [trainings, setTrainings] = useState<any[]>([]);
    const [results, setResults] = useState<any[]>([]);
    const [registrations, setRegistrations] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    
    // UI State
    const [activeTab, setActiveTab] = useState<'list' | 'create' | 'questions' | 'results' | 'registrations' | 'consents' | 'control' | 'licencias'>('list');
    const [selectedTrainingId, setSelectedTrainingId] = useState<number | null>(null);

    // Control de Capacitaciones State
    const [sctrWorkers, setSctrWorkers] = useState<Array<{ dni: string; name: string; active?: boolean }>>([]);
    const [sctrLatestPeriod, setSctrLatestPeriod] = useState<string>('');
    const [controlSearch, setControlSearch] = useState<string>('');
    const [controlFilter, setControlFilter] = useState<'all' | 'activos' | 'nuevos' | 'baja' | 'pendientes' | 'sin_ingreso' | 'induccion' | 'obligatoria' | 'comite' | 'brigadistas' | 'conduccion'>('all');

    // Declaraciones Juradas (Consentimientos) State
    const [consentSearch, setConsentSearch] = useState<string>('');
    const [consentDateFilter, setConsentDateFilter] = useState<string>('');
    const [viewingConsent, setViewingConsent] = useState<any>(null);
    const [uploadingConsentId, setUploadingConsentId] = useState<number | null>(null);
    const [deletingConsentKey, setDeletingConsentKey] = useState<string | null>(null);

    // F-SIG-056 Filter State
    const [regFilterTraining, setRegFilterTraining] = useState<string>('all');
    const [regFilterDate, setRegFilterDate] = useState<string>('');
    const [regEventType, setRegEventType] = useState<string>('auto');
    const [regTrainer, setRegTrainer] = useState<string>('Jose Luis Cancino Tueros');
    const [downloadingFsig, setDownloadingFsig] = useState<boolean>(false);
    const [downloadingFsigPdf, setDownloadingFsigPdf] = useState<boolean>(false);
    const [downloadingRowKey, setDownloadingRowKey] = useState<string | null>(null);

    // Individual Evaluation Evidence / Viewer State
    const [exportingResultId, setExportingResultId] = useState<number | null>(null);
    const [deletingResultId, setDeletingResultId] = useState<number | null>(null);
    const [viewingEvalDetail, setViewingEvalDetail] = useState<any>(null);
    const [viewingLogoUrl, setViewingLogoUrl] = useState<string | null>(null);
    const [viewingSsomaSigUrl, setViewingSsomaSigUrl] = useState<string | null>(null);
    const [loadingEvalDetail, setLoadingEvalDetail] = useState<boolean>(false);

    // Form State
    const [title, setTitle] = useState("");
    const [videoUrl, setVideoUrl] = useState("");
    const [videoUrlBackup, setVideoUrlBackup] = useState("");
    const [category, setCategory] = useState<string[]>(["Todos"]);
    
    // Questions State (20 by default)
    const [questions, setQuestions] = useState<any[]>([]);
    
    // Bulk Load State
    const [bulkText, setBulkText] = useState("");

    // Results filter
    const [selectedFilterTraining, setSelectedFilterTraining] = useState<string>('all');
    
    const filteredResults = selectedFilterTraining === 'all' 
        ? results 
        : results.filter(r => r.training_id.toString() === selectedFilterTraining);

    useEffect(() => {
        if (activeTab === 'list') {
            fetchTrainings();
        } else if (activeTab === 'results') {
            fetchResults();
        } else if (activeTab === 'registrations') {
            fetchAttendanceData();
        } else if (activeTab === 'consents') {
            fetchRegistrations();
        } else if (activeTab === 'control') {
            fetchControlData();
        }
    }, [activeTab]);

    const fetchAttendanceData = async () => {
        setLoading(true);
        try {
            const [resR, resReg, resT] = await Promise.all([
                fetch("/api/virtual-training/results"),
                fetch("/api/virtual-training/registrations"),
                trainings.length === 0 ? fetch("/api/virtual-training") : Promise.resolve(null),
            ]);
            const [dataR, dataReg, dataT] = await Promise.all([
                resR.json(),
                resReg.json(),
                resT ? resT.json() : Promise.resolve(null),
            ]);
            if (dataR.success) setResults(dataR.results || []);
            if (dataReg.success) setRegistrations(dataReg.registrations || []);
            if (dataT?.success) setTrainings(dataT.trainings || []);
        } catch (error) {
            console.error(error);
        }
        setLoading(false);
    };

    const fetchControlData = async () => {
        setLoading(true);
        try {
            const [resT, resR, resReg, resSctr] = await Promise.all([
                fetch("/api/virtual-training"),
                fetch("/api/virtual-training/results"),
                fetch("/api/virtual-training/registrations"),
                fetch("/api/sctr-names"),
            ]);
            const [dataT, dataR, dataReg, dataSctr] = await Promise.all([
                resT.json(),
                resR.json(),
                resReg.json(),
                resSctr.json(),
            ]);
            if (dataT.success) setTrainings(dataT.trainings || []);
            if (dataR.success) setResults(dataR.results || []);
            if (dataReg.success) setRegistrations(dataReg.registrations || []);
            if (dataSctr.success && Array.isArray(dataSctr.workers)) {
                setSctrWorkers(dataSctr.workers);
                if (dataSctr.latestPeriodLabel) setSctrLatestPeriod(dataSctr.latestPeriodLabel);
            }
        } catch (error) {
            console.error(error);
        }
        setLoading(false);
    };

    const fetchTrainings = async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/virtual-training");
            const data = await res.json();
            if (data.success) {
                setTrainings(data.trainings);
            }
        } catch (error) {
            console.error(error);
        }
        setLoading(false);
    };

    const fetchResults = async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/virtual-training/results");
            const data = await res.json();
            if (data.success) {
                setResults(data.results);
            }
        } catch (error) {
            console.error(error);
        }
        setLoading(false);
    };

    const fetchRegistrations = async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/virtual-training/registrations");
            const data = await res.json();
            if (data.success) {
                setRegistrations(data.registrations || []);
            }
        } catch (error) {
            console.error(error);
        }
        setLoading(false);
    };

    // Mapa de firmas por DNI / Nombre (respaldo para evaluaciones antiguas sin user_signature)
    const signatureByDniMap = new Map<string, string>();
    const signatureByNameMap = new Map<string, string>();
    registrations.forEach((reg) => {
        if (!reg?.user_signature) return;
        const dniKey = String(reg.user_dni || '').trim();
        const nameKey = String(reg.user_name || '').replace(/^\d+\s*-\s*/, '').trim().toUpperCase();
        if (dniKey && !signatureByDniMap.has(dniKey)) signatureByDniMap.set(dniKey, reg.user_signature);
        if (nameKey && !signatureByNameMap.has(nameKey)) signatureByNameMap.set(nameKey, reg.user_signature);
    });

    const toPeruIsoDate = (dateValue?: string | Date | null): string => {
        if (!dateValue) return '';
        const d = new Date(dateValue);
        if (isNaN(d.getTime())) return '';
        try {
            return new Intl.DateTimeFormat('en-CA', {
                timeZone: 'America/Lima',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
            }).format(d);
        } catch {
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        }
    };

    // Asistencia F-SIG-056: solo trabajadores que culminaron y APROBARON su evaluación (1 fila por DNI + capacitación)
    const approvedAttendanceList = (() => {
        const seen = new Set<string>();
        const list: any[] = [];
        for (const r of results) {
            const isPassed = r.passed === true || r.passed === 1 || String(r.passed) === '1' || String(r.passed) === 'true';
            if (!isPassed) continue;
            if (regFilterTraining !== 'all' && String(r.training_id || '') !== regFilterTraining) {
                continue;
            }
            const isoDate = toPeruIsoDate(r.created_at);
            if (regFilterDate && isoDate && isoDate !== regFilterDate) {
                continue;
            }
            const cleanName = String(r.user_name || '').replace(/^\d+\s*-\s*/, '').trim().toUpperCase();
            const dniKey = String(r.user_dni || '').trim();
            const dedupKey = `${dniKey || cleanName}::${r.training_id || ''}`;
            if (seen.has(dedupKey)) continue;
            seen.add(dedupKey);

            const resolvedSignature =
                r.user_signature ||
                (dniKey ? signatureByDniMap.get(dniKey) : '') ||
                (cleanName ? signatureByNameMap.get(cleanName) : '') ||
                '';

            const displayDate = isoDate
                ? `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}/${isoDate.slice(0, 4)}`
                : '';

            list.push({
                ...r,
                clean_user_name: cleanName || r.user_name,
                resolved_signature: resolvedSignature,
                iso_date: isoDate,
                display_date: displayDate,
            });
        }
        return list;
    })();

    // Conteo de asistentes agrupados por capacitación + fecha (para descarga por fila)
    const attendanceGroupCounts = (() => {
        const counts = new Map<string, number>();
        for (const r of approvedAttendanceList) {
            if (!r.iso_date) continue;
            const key = `${r.training_id || ''}::${r.iso_date}`;
            counts.set(key, (counts.get(key) || 0) + 1);
        }
        return counts;
    })();

    const isConsentAcceptedRecord = (r: any) =>
        r?.consent_accepted === true || r?.consent_accepted === 1 || String(r?.consent_accepted) === '1';

    const handleDeleteConsent = async (record: any) => {
        if (!record) return;
        const dni = String(record.user_dni || '').trim();
        const name = String(record.user_name || 'este trabajador').trim();
        if (!window.confirm(`¿Estás seguro de eliminar la Declaración Jurada de ${name} (DNI: ${dni || '-'})?\n\nEsto quitará su constancia de aceptación sin borrar sus asistencias ni evaluaciones.`)) {
            return;
        }
        const key = dni || String(record.id || '');
        setDeletingConsentKey(key);
        try {
            const qs = dni
                ? `dni=${encodeURIComponent(dni)}`
                : `id=${encodeURIComponent(String(record.id || ''))}`;
            const res = await fetch(`/api/virtual-training/registrations?${qs}`, {
                method: 'DELETE',
            });
            const data = await res.json();
            if (res.ok && data.success) {
                setRegistrations((prev) =>
                    prev.map((reg) => {
                        const match = dni
                            ? String(reg.user_dni || '').trim() === dni
                            : reg.id === record.id;
                        if (!match) return reg;
                        return {
                            ...reg,
                            consent_accepted: 0,
                            consent_accepted_at: null,
                            consent_version: null,
                            consent_text: null,
                            consent_drive_url: null,
                        };
                    })
                );
            } else {
                alert('Error al eliminar la Declaración Jurada: ' + (data.error || 'Error desconocido'));
            }
        } catch (err) {
            console.error(err);
            alert('Error de conexión al eliminar la Declaración Jurada.');
        } finally {
            setDeletingConsentKey(null);
        }
    };

    const handleDeleteResult = async (resultRow: any) => {
        if (!resultRow?.id) return;
        const name = String(resultRow.user_name || 'este colaborador').trim();
        const title = String(resultRow.training_title || 'esta capacitación').trim();
        if (!window.confirm(`¿Estás seguro de eliminar esta evaluación?\n\nColaborador: ${name}\nCapacitación: ${title}\nNota: ${resultRow.score} / 20`)) {
            return;
        }
        setDeletingResultId(resultRow.id);
        try {
            const res = await fetch(`/api/virtual-training/results?id=${encodeURIComponent(String(resultRow.id))}`, {
                method: 'DELETE',
            });
            const data = await res.json();
            if (res.ok && data.success) {
                setResults((prev) => prev.filter((item) => item.id !== resultRow.id));
            } else {
                alert('Error al eliminar la evaluación: ' + (data.error || 'Error desconocido'));
            }
        } catch (err) {
            console.error(err);
            alert('Error de conexión al eliminar la evaluación.');
        } finally {
            setDeletingResultId(null);
        }
    };

    const handleOpenConsentDrivePdf = async (record: any) => {
        if (!record) return;
        if (record.consent_drive_url) {
            window.open(record.consent_drive_url, '_blank', 'noopener,noreferrer');
            return;
        }
        if (!record.id) {
            generateConsentPdf(record, 'print');
            return;
        }
        setUploadingConsentId(Number(record.id));
        try {
            const { blob, filename } = generateConsentPdfBlob(record);
            const fd = new FormData();
            fd.append('file', new File([blob], filename, { type: 'application/pdf' }));
            fd.append('registrationId', String(record.id));
            fd.append('userDni', String(record.user_dni || ''));
            fd.append('userName', String(record.user_name || ''));

            const res = await fetch('/api/virtual-training/upload-consent', {
                method: 'POST',
                body: fd,
            });
            const data = await res.json();
            if (res.ok && data.success && data.url) {
                setRegistrations((prev) =>
                    prev.map((reg) =>
                        reg.id === record.id ? { ...reg, consent_drive_url: data.url } : reg
                    )
                );
                setResults((prev) =>
                    prev.map((resItem) =>
                        resItem.consent_record?.id === record.id
                            ? {
                                  ...resItem,
                                  consent_record: {
                                      ...resItem.consent_record,
                                      consent_drive_url: data.url,
                                  },
                              }
                            : resItem
                    )
                );
                setViewingConsent((prev: any) =>
                    prev && prev.id === record.id
                        ? { ...prev, consent_drive_url: data.url }
                        : prev
                );
                window.open(data.url, '_blank', 'noopener,noreferrer');
            } else {
                generateConsentPdf(record, 'print');
            }
        } catch (err) {
            console.error(err);
            generateConsentPdf(record, 'print');
        } finally {
            setUploadingConsentId(null);
        }
    };

    // Deduplicar declaraciones juradas: 1 sola constancia por DNI (priorizando la que tiene enlace de Drive y fecha original)
    const uniqueConsentMap = new Map<string, any>();
    registrations.forEach((r) => {
        if (!isConsentAcceptedRecord(r)) return;
        const dniKey = String(r.user_dni || '').trim() || String(r.user_name || '').trim().toUpperCase();
        if (!dniKey) return;
        const existing = uniqueConsentMap.get(dniKey);
        if (!existing) {
            uniqueConsentMap.set(dniKey, r);
        } else {
            // Preferir el registro que tenga enlace en Drive; si ambos tienen (o ninguno), conservar el primero (id menor)
            const existingHasDrive = Boolean(existing.consent_drive_url);
            const currentHasDrive = Boolean(r.consent_drive_url);
            if (!existingHasDrive && currentHasDrive) {
                uniqueConsentMap.set(dniKey, r);
            } else if (existingHasDrive === currentHasDrive && Number(r.id || 0) < Number(existing.id || 0)) {
                uniqueConsentMap.set(dniKey, r);
            }
        }
    });

    const filteredConsents = Array.from(uniqueConsentMap.values()).filter((r) => {
        if (consentSearch.trim()) {
            const q = consentSearch.trim().toLowerCase();
            const matchName = String(r.user_name || '').toLowerCase().includes(q);
            const matchDni = String(r.user_dni || '').toLowerCase().includes(q);
            const matchPhone = String(r.user_phone || '').toLowerCase().includes(q);
            const matchEmail = String(r.user_email || '').toLowerCase().includes(q);
            if (!matchName && !matchDni && !matchPhone && !matchEmail) return false;
        }
        if (consentDateFilter) {
            const rawDate = r.consent_accepted_at || r.created_at;
            if (!rawDate) return false;
            const d = new Date(rawDate);
            const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            if (iso !== consentDateFilter) return false;
        }
        return true;
    });

    // Agrupar capacitaciones activas en columnas de matriz:
    // 1. Inducción | 2. Capacitación Obligatoria (Todos) | 3. Subcomité / Comité y Vigía | 4. Brigadistas | 5. Conducción Segura / Operadores
    const activeMatrixTrainings = trainings.filter((t) => t.is_active !== false && t.is_active !== 0);

    const classifyTrainingGroup = (t: any): 'induccion' | 'obligatoria' | 'comite' | 'brigadistas' | 'conduccion' => {
        const normTitle = String(t?.title || '').toLowerCase();
        const normCat = String(t?.category || '').toLowerCase();
        if (/inducci[oó]n/.test(normTitle)) return 'induccion';
        if (/comit[eé]|sub\s*comit|vig[ií]a/.test(normTitle) || /comit[eé]|sub\s*comit|vig[ií]a/.test(normCat)) {
            return 'comite';
        }
        if (/brigadista|lucha\s+contra\s+incendio|evacuaci[oó]n|primeros\s+auxilios/.test(normTitle) || /brigadista/.test(normCat)) {
            return 'brigadistas';
        }
        if (!normCat.trim() || normCat.includes('todos')) return 'obligatoria';
        return 'conduccion';
    };

    const matrixGroups = {
        induccion: activeMatrixTrainings.filter((t) => classifyTrainingGroup(t) === 'induccion'),
        obligatoria: activeMatrixTrainings.filter((t) => classifyTrainingGroup(t) === 'obligatoria'),
        comite: activeMatrixTrainings.filter((t) => classifyTrainingGroup(t) === 'comite'),
        brigadistas: activeMatrixTrainings.filter((t) => classifyTrainingGroup(t) === 'brigadistas'),
        conduccion: activeMatrixTrainings.filter((t) => classifyTrainingGroup(t) === 'conduccion'),
    };

    const allMatrixCourses = [
        ...matrixGroups.induccion,
        ...matrixGroups.obligatoria,
        ...matrixGroups.comite,
        ...matrixGroups.brigadistas,
        ...matrixGroups.conduccion,
    ];

    const stripDniFromName = (rawName: string, dniVal?: string): string => {
        let out = String(rawName || '').trim();
        if (dniVal && dniVal !== '-') {
            out = out.replace(new RegExp(`^${dniVal}\\s*[-–:]?\\s*`, 'i'), '');
        }
        return out.replace(/^\d{7,12}\s*[-–:]\s*/, '').replace(/\s+/g, ' ').trim().toUpperCase();
    };

    const doesCourseApplyToWorker = (course: any, workerPosition: string): boolean => {
        const rawCat = String(course?.category || 'Todos').trim();
        if (!rawCat || rawCat.toLowerCase().includes('todos')) return true;
        const pos = String(workerPosition || '').trim().toLowerCase();
        if (!pos || pos === '-' || pos.includes('sin especificar')) return false;
        const cats = rawCat.split(',').map((c) => c.trim().toLowerCase()).filter(Boolean);
        return cats.some((c) => pos.includes(c) || c.includes(pos));
    };

    const personnelControlMap = new Map<string, {
        key: string;
        dni: string;
        name: string;
        position: string;
        fromSctr: boolean;
        isActiveInSctr: boolean;
        hasEnteredPortal: boolean;
        passedByTrainingId: Map<number, { title: string; date: string; score: number }>;
        passedByTitle: Map<string, { title: string; date: string; score: number }>;
        induccionCount: number;
        obligatoriaCount: number;
        comiteCount: number;
        brigadistasCount: number;
        conduccionCount: number;
        lastDate: string;
    }>();

    // 1. Precargar toda la relación de personal vigente del SCTR (DNI + Apellidos y Nombres + Activo/De baja)
    sctrWorkers.forEach((w) => {
        const cleanDni = String(w.dni || '').trim();
        const cleanName = stripDniFromName(w.name, cleanDni);
        const key = cleanDni || cleanName;
        if (!key) return;
        if (!personnelControlMap.has(key)) {
            personnelControlMap.set(key, {
                key,
                dni: cleanDni || '-',
                name: cleanName || '-',
                position: 'Sin especificar (SCTR)',
                fromSctr: true,
                isActiveInSctr: w.active !== false,
                hasEnteredPortal: false,
                passedByTrainingId: new Map(),
                passedByTitle: new Map(),
                induccionCount: 0,
                obligatoriaCount: 0,
                comiteCount: 0,
                brigadistasCount: 0,
                conduccionCount: 0,
                lastDate: '',
            });
        }
    });

    // 2. Cruzar con los registros del portal de formación (actualiza cargo/puesto apenas ingresan)
    registrations.forEach((reg) => {
        const cleanDni = String(reg.user_dni || '').trim();
        const cleanName = stripDniFromName(reg.user_name, cleanDni);
        const key = cleanDni || cleanName;
        if (!key) return;

        const regPos = String(reg.user_position || reg.role || '').trim();
        if (!personnelControlMap.has(key)) {
            personnelControlMap.set(key, {
                key,
                dni: cleanDni || '-',
                name: cleanName || '-',
                position: regPos || 'Sin especificar',
                fromSctr: false,
                isActiveInSctr: false,
                hasEnteredPortal: true,
                passedByTrainingId: new Map(),
                passedByTitle: new Map(),
                induccionCount: 0,
                obligatoriaCount: 0,
                comiteCount: 0,
                brigadistasCount: 0,
                conduccionCount: 0,
                lastDate: reg.created_at || '',
            });
        } else {
            const entry = personnelControlMap.get(key)!;
            entry.hasEnteredPortal = true;
            if (regPos && (!entry.position || entry.position === '-' || entry.position.includes('Sin especificar'))) {
                entry.position = regPos;
            }
            if (cleanName && (!entry.name || entry.name === '-')) {
                entry.name = cleanName;
            }
        }
    });

    // 3. Cruzar con los resultados de evaluaciones (marca aprobados con fecha y nota)
    results.forEach((r) => {
        const cleanDni = String(r.user_dni || '').trim();
        const cleanName = stripDniFromName(r.user_name, cleanDni);
        const key = cleanDni || cleanName;
        if (!key) return;

        const resPos = String(r.user_position || '').trim();
        if (!personnelControlMap.has(key)) {
            personnelControlMap.set(key, {
                key,
                dni: cleanDni || '-',
                name: cleanName || '-',
                position: resPos || 'Sin especificar',
                fromSctr: false,
                isActiveInSctr: false,
                hasEnteredPortal: true,
                passedByTrainingId: new Map(),
                passedByTitle: new Map(),
                induccionCount: 0,
                obligatoriaCount: 0,
                comiteCount: 0,
                brigadistasCount: 0,
                conduccionCount: 0,
                lastDate: r.created_at || '',
            });
        }
        const entry = personnelControlMap.get(key)!;
        entry.hasEnteredPortal = true;
        if (resPos && (!entry.position || entry.position === '-' || entry.position.includes('Sin especificar'))) {
            entry.position = resPos;
        }
        if (r.created_at && (!entry.lastDate || new Date(r.created_at) > new Date(entry.lastDate))) {
            entry.lastDate = r.created_at;
        }

        const isPassed = r.passed === true || r.passed === 1 || String(r.passed) === '1';
        if (!isPassed) return;

        const tId = Number(r.training_id);
        const courseTitle = String(r.training_title || '').trim();
        const normTitleKey = courseTitle.toLowerCase();
        const dateLabel = r.created_at ? new Date(r.created_at).toLocaleDateString('es-PE') : '-';
        const item = { title: courseTitle, date: dateLabel, score: Number(r.score || 0) };

        const alreadyRecorded =
            (!isNaN(tId) && entry.passedByTrainingId.has(tId)) ||
            entry.passedByTitle.has(normTitleKey);

        if (!isNaN(tId) && !entry.passedByTrainingId.has(tId)) {
            entry.passedByTrainingId.set(tId, item);
        }
        if (normTitleKey && !entry.passedByTitle.has(normTitleKey)) {
            entry.passedByTitle.set(normTitleKey, item);
        }

        if (!alreadyRecorded) {
            const matchedCourse = activeMatrixTrainings.find((t) => Number(t.id) === tId);
            const grp = classifyTrainingGroup(matchedCourse || { title: courseTitle, category: '' });
            if (grp === 'induccion') entry.induccionCount += 1;
            else if (grp === 'comite') entry.comiteCount += 1;
            else if (grp === 'brigadistas') entry.brigadistasCount += 1;
            else if (grp === 'conduccion') entry.conduccionCount += 1;
            else entry.obligatoriaCount += 1;
        }
    });

    const getWorkerCourseStatus = (
        worker: {
            position: string;
            passedByTrainingId: Map<number, { title: string; date: string; score: number }>;
            passedByTitle: Map<string, { title: string; date: string; score: number }>;
        },
        course: any
    ): { status: 'passed' | 'pending' | 'na'; info?: { title: string; date: string; score: number } } => {
        const info =
            worker.passedByTrainingId.get(Number(course.id)) ||
            worker.passedByTitle.get(String(course.title || '').trim().toLowerCase());
        if (info) return { status: 'passed', info };
        if (!doesCourseApplyToWorker(course, worker.position)) return { status: 'na' };
        return { status: 'pending' };
    };

    const getWorkerProgress = (worker: {
        position: string;
        passedByTrainingId: Map<number, { title: string; date: string; score: number }>;
        passedByTitle: Map<string, { title: string; date: string; score: number }>;
    }) => {
        let applicable = 0;
        let passed = 0;
        allMatrixCourses.forEach((course) => {
            const st = getWorkerCourseStatus(worker, course);
            if (st.status === 'passed') {
                applicable += 1;
                passed += 1;
            } else if (st.status === 'pending') {
                applicable += 1;
            }
        });
        const pct = applicable > 0 ? Math.round((passed / applicable) * 100) : 0;
        return { passed, applicable, pct };
    };

    // Regla de negocio:
    // - ACTIVO (en el SCTR del mes vigente) -> siempre figura.
    // - NUEVO (ingresó al portal, aún no figura en SCTR) -> siempre figura como "Nuevo" hasta que entre al SCTR del mes siguiente.
    // - DE BAJA (estuvo en SCTR anterior y ya no está en el vigente) -> solo figura si aprobó al menos 1 curso.
    const personnelControlList = Array.from(personnelControlMap.values())
        .filter((p) => p.isActiveInSctr || !p.fromSctr || p.passedByTitle.size > 0)
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));

    const getActualidadStatus = (p: { fromSctr: boolean; isActiveInSctr: boolean }): 'activo' | 'nuevo' | 'baja' => {
        if (p.isActiveInSctr) return 'activo';
        if (!p.fromSctr) return 'nuevo';
        return 'baja';
    };

    const filteredControlList = personnelControlList.filter((p) => {
        const actStatus = getActualidadStatus(p);
        if (controlFilter === 'activos' && actStatus !== 'activo') return false;
        if (controlFilter === 'nuevos' && actStatus !== 'nuevo') return false;
        if (controlFilter === 'baja' && actStatus !== 'baja') return false;
        if (controlFilter === 'sin_ingreso' && p.hasEnteredPortal) return false;
        if (controlFilter === 'pendientes') {
            const prog = getWorkerProgress(p);
            if (prog.applicable === 0 || prog.passed >= prog.applicable) return false;
        }
        if (controlFilter === 'induccion' && p.induccionCount === 0) return false;
        if (controlFilter === 'obligatoria' && p.obligatoriaCount === 0) return false;
        if (controlFilter === 'comite' && p.comiteCount === 0) return false;
        if (controlFilter === 'brigadistas' && p.brigadistasCount === 0) return false;
        if (controlFilter === 'conduccion' && p.conduccionCount === 0) return false;
        if (controlSearch.trim()) {
            const q = controlSearch.trim().toLowerCase();
            const matchDni = p.dni.toLowerCase().includes(q);
            const matchName = p.name.toLowerCase().includes(q);
            const matchPos = p.position.toLowerCase().includes(q);
            const statusText = actStatus === 'activo' ? 'activo' : actStatus === 'nuevo' ? 'nuevo ingreso' : 'de baja inactivo';
            const matchStatus = statusText.includes(q);
            if (!matchDni && !matchName && !matchPos && !matchStatus) return false;
        }
        return true;
    });

    const exportControlToExcel = () => {
        if (filteredControlList.length === 0) {
            alert('No hay registros para exportar');
            return;
        }
        const rows = filteredControlList.map((p) => {
            const prog = getWorkerProgress(p);
            const actStatus = getActualidadStatus(p);
            const row: Record<string, any> = {
                'DNI': p.dni,
                'Apellidos y Nombres': p.name,
                'Puesto / Área': p.position,
                'Actualidad (SCTR)': actStatus === 'activo' ? 'ACTIVO' : actStatus === 'nuevo' ? 'NUEVO INGRESO' : 'DE BAJA',
                'Estado Portal': p.hasEnteredPortal ? 'Ingresó al Portal' : 'Pendiente de Ingreso (SCTR)',
            };
            allMatrixCourses.forEach((course) => {
                const st = getWorkerCourseStatus(p, course);
                row[course.title] =
                    st.status === 'passed'
                        ? `APROBADO (${st.info?.date || '-'})`
                        : st.status === 'na'
                            ? 'N/A'
                            : 'PENDIENTE';
            });
            row['Aprobadas / Aplicables'] = `${prog.passed}/${prog.applicable}`;
            row['% Avance'] = `${prog.pct}%`;
            return row;
        });
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Control_Capacitaciones');
        XLSX.writeFile(wb, `Control_Capacitaciones_${new Date().toISOString().slice(0, 10)}.xlsx`);
    };

    const exportToFSIG056 = async (overrideTrainingId?: string, overrideDate?: string, rowLoadingKey?: string) => {
        const tId = overrideTrainingId !== undefined ? overrideTrainingId : regFilterTraining;
        const effectiveDate = overrideDate !== undefined ? overrideDate : regFilterDate;

        if ((!tId || tId === 'all') && overrideTrainingId === undefined) {
            const distinctTrainings = new Set(
                approvedAttendanceList.map((r) => String(r.training_id || '')).filter(Boolean)
            );
            if (distinctTrainings.size > 1) {
                alert('No se pueden mezclar distintas capacitaciones o inducciones en un mismo registro F-SIG-056. Selecciona una Capacitación específica o usa el botón de descarga en la fila correspondiente.');
                return;
            }
        }

        if (rowLoadingKey) {
            setDownloadingRowKey(rowLoadingKey);
        } else {
            setDownloadingFsig(true);
        }
        try {
            const params = new URLSearchParams();
            if (tId && tId !== 'all') params.set('trainingId', tId);
            if (effectiveDate) params.set('date', effectiveDate);
            if (regEventType) params.set('eventType', regEventType);
            if (regTrainer.trim()) params.set('capacitador', regTrainer.trim());

            const res = await fetch(`/api/virtual-training/export-fsig056?${params.toString()}`);
            if (!res.ok) {
                const err = await res.json().catch(() => ({ error: 'Error al generar el formato F-SIG-056' }));
                alert(err.error || 'Error al generar el formato F-SIG-056');
                return;
            }
            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            const dateSuffix = effectiveDate || new Date().toISOString().slice(0, 10);
            a.download = `F-SIG-056_Registro_Capacitacion_${dateSuffix}.xlsx`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch (error) {
            console.error(error);
            alert('Ocurrió un error al descargar el formato F-SIG-056.');
        } finally {
            if (rowLoadingKey) {
                setDownloadingRowKey(null);
            } else {
                setDownloadingFsig(false);
            }
        }
    };

    const exportToFSIG056Pdf = async (overrideTrainingId?: string, overrideDate?: string, rowLoadingKey?: string) => {
        const tId = overrideTrainingId !== undefined ? overrideTrainingId : regFilterTraining;
        const effectiveDate = overrideDate !== undefined ? overrideDate : regFilterDate;

        if ((!tId || tId === 'all') && overrideTrainingId === undefined) {
            const distinctTrainings = new Set(
                approvedAttendanceList.map((r) => String(r.training_id || '')).filter(Boolean)
            );
            if (distinctTrainings.size > 1) {
                alert('No se pueden mezclar distintas capacitaciones o inducciones en un mismo registro F-SIG-056. Selecciona una Capacitación específica o usa el botón de descarga en la fila correspondiente.');
                return;
            }
        }

        if (rowLoadingKey) {
            setDownloadingRowKey(rowLoadingKey);
        } else {
            setDownloadingFsigPdf(true);
        }
        try {
            const params = new URLSearchParams();
            if (tId && tId !== 'all') params.set('trainingId', tId);
            if (effectiveDate) params.set('date', effectiveDate);
            if (regEventType) params.set('eventType', regEventType);
            if (regTrainer.trim()) params.set('capacitador', regTrainer.trim());
            params.set('format', 'json');

            const res = await fetch(`/api/virtual-training/export-fsig056?${params.toString()}`);
            const json = await res.json();
            if (!res.ok || !json.success || !json.data) {
                alert(json.error || 'Error al generar el PDF F-SIG-056');
                return;
            }
            generateFsig056Pdf(json.data);
        } catch (error) {
            console.error(error);
            alert('Ocurrió un error al descargar el PDF F-SIG-056.');
        } finally {
            if (rowLoadingKey) {
                setDownloadingRowKey(null);
            } else {
                setDownloadingFsigPdf(false);
            }
        }
    };

    const handleExportPrOp010 = async (resultId: number) => {
        setExportingResultId(resultId);
        try {
            const res = await fetch(`/api/virtual-training/result-detail?id=${resultId}`);
            const data = await res.json();
            if (!data.success || !data.detail) {
                alert(data.error || 'No se pudo cargar el detalle de la evaluación.');
                return;
            }
            generatePrOp010Pdf(data.detail, data.logoDataUrl, data.ssomaSignatureDataUrl);
        } catch (error) {
            console.error(error);
            alert('Ocurrió un error al generar el PDF PR-OP-010.');
        } finally {
            setExportingResultId(null);
        }
    };

    const handleViewEvaluation = async (resultId: number) => {
        setLoadingEvalDetail(true);
        try {
            const res = await fetch(`/api/virtual-training/result-detail?id=${resultId}`);
            const data = await res.json();
            if (!data.success || !data.detail) {
                alert(data.error || 'No se pudo cargar la evaluación.');
                return;
            }
            setViewingEvalDetail(data.detail);
            setViewingLogoUrl(data.logoDataUrl || null);
            setViewingSsomaSigUrl(data.ssomaSignatureDataUrl || null);
        } catch (error) {
            console.error(error);
            alert('Error al cargar el detalle de evaluación.');
        } finally {
            setLoadingEvalDetail(false);
        }
    };

    const fetchQuestions = async (tId: number) => {
        setLoading(true);
        try {
            const res = await fetch(`/api/virtual-training/questions?trainingId=${tId}`);
            const data = await res.json();
            if (data.success) {
                if (data.quiz && data.quiz.length > 0) {
                    setQuestions(data.quiz);
                } else {
                    // Inicializar 20 preguntas
                    const initialQuestions = Array.from({ length: 20 }, (_, i) => ({
                        question_text: "",
                        options: [
                            { option_text: "", is_correct: true }, // A (marcamos una correcta por defecto para evitar errores)
                            { option_text: "", is_correct: false }, // B
                            { option_text: "", is_correct: false }, // C
                            { option_text: "", is_correct: false }, // D
                        ]
                    }));
                    setQuestions(initialQuestions);
                }
            }
        } catch (error) {
            console.error(error);
        }
        setLoading(false);
    };

    const handleCreateTraining = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!videoUrl.trim() && !videoUrlBackup.trim()) {
            alert("Debes ingresar al menos un enlace de video (YouTube/Drive o SharePoint/OneDrive).");
            return;
        }
        try {
            const url = selectedTrainingId && activeTab === 'create' ? `/api/virtual-training/${selectedTrainingId}` : "/api/virtual-training";
            const method = selectedTrainingId && activeTab === 'create' ? "PUT" : "POST";

            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    title,
                    video_url: videoUrl.trim(),
                    video_url_backup: videoUrlBackup.trim(),
                    category: category.join(', ')
                }),
            });
            const data = await res.json();
            if (data.success) {
                alert(selectedTrainingId && activeTab === 'create' ? "Capacitación actualizada" : "Capacitación creada");
                setTitle("");
                setVideoUrl("");
                setVideoUrlBackup("");
                setCategory(["Todos"]);
                setSelectedTrainingId(null);
                setActiveTab('list');
            } else {
                alert("Error: " + data.error);
            }
        } catch (error) {
            console.error(error);
        }
    };

    const handleDeleteTraining = async (id: number) => {
        if (!window.confirm("¿Estás seguro de eliminar esta capacitación y todas sus preguntas?")) return;
        
        try {
            const res = await fetch(`/api/virtual-training/${id}`, {
                method: 'DELETE'
            });
            const data = await res.json();
            if (data.success) {
                fetchTrainings();
            } else {
                alert("Error: " + data.error);
            }
        } catch (error) {
            console.error(error);
        }
    };

    const handleSaveQuestions = async () => {
        // Validación básica
        for (let i = 0; i < questions.length; i++) {
            if (!questions[i].question_text) {
                alert(`La pregunta ${i + 1} está vacía`);
                return;
            }
            const hasCorrect = questions[i].options.some((o: any) => o.is_correct);
            if (!hasCorrect) {
                alert(`La pregunta ${i + 1} no tiene una opción correcta seleccionada`);
                return;
            }
        }

        try {
            const res = await fetch("/api/virtual-training/questions", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ trainingId: selectedTrainingId, questions }),
            });
            const data = await res.json();
            if (data.success) {
                alert("Preguntas guardadas correctamente");
                setActiveTab('list');
            } else {
                alert("Error: " + data.error);
            }
        } catch (error) {
            console.error(error);
        }
    };

    const setCorrectOption = (qIndex: number, oIndex: number) => {
        const newQ = [...questions];
        newQ[qIndex].options.forEach((o: any, idx: number) => {
            o.is_correct = idx === oIndex;
        });
        setQuestions(newQ);
    };

    const handleBulkPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
        const html = e.clipboardData.getData("text/html");
        if (!html) return; // Plain text paste proceeds normally

        try {
            const doc = new DOMParser().parseFromString(html, "text/html");

            // Leer únicamente la propiedad CSS exacta "font-weight"
            // (evita falsos positivos/negativos con "mso-bidi-font-weight" de Microsoft Word)
            const getInlineFontWeight = (el: Element): string | null => {
                const style = el.getAttribute("style");
                if (!style) return null;
                const decls = style.split(";");
                let found: string | null = null;
                for (const decl of decls) {
                    const colonIdx = decl.indexOf(":");
                    if (colonIdx === -1) continue;
                    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
                    if (prop === "font-weight") {
                        found = decl.slice(colonIdx + 1).replace(/!important/gi, "").trim().toLowerCase();
                    }
                }
                return found;
            };

            const isElementBold = (el: Element | null): boolean => {
                let cur: Element | null = el;
                while (cur && cur !== doc.body) {
                    const fw = getInlineFontWeight(cur);
                    if (fw !== null) {
                        if (fw === "bold" || fw === "bolder") return true;
                        if (fw === "normal" || fw === "lighter") return false;
                        const num = parseInt(fw, 10);
                        if (!isNaN(num)) {
                            return num >= 600;
                        }
                    }
                    const tag = cur.tagName.toUpperCase();
                    const idAttr = (cur.getAttribute("id") || "").toLowerCase();
                    // Google Docs envuelve el contenido copiado en <b id="docs-internal-guid-..." style="font-weight:normal;">
                    if ((tag === "B" || tag === "STRONG") && !idAttr.startsWith("docs-internal-guid")) {
                        return true;
                    }
                    cur = cur.parentElement;
                }
                return false;
            };

            const blocks = Array.from(doc.body.querySelectorAll("p, li, div, tr"));
            const leafBlocks = blocks.filter((b) => !b.querySelector("p, li, div, tr"));
            if (leafBlocks.length === 0) return;

            type TextSeg = { text: string; bold: boolean };
            const extractedLines: string[] = [];

            for (const block of leafBlocks) {
                // Dividir líneas separadas por <br> dentro del mismo bloque
                const linesInBlock: TextSeg[][] = [[]];
                const collectSegments = (node: Node) => {
                    if (node.nodeType === Node.TEXT_NODE) {
                        const txt = (node.textContent || "").replace(/\u00a0/g, " ");
                        if (txt) {
                            linesInBlock[linesInBlock.length - 1].push({
                                text: txt,
                                bold: isElementBold(node.parentElement),
                            });
                        }
                    } else if (node.nodeType === Node.ELEMENT_NODE) {
                        const tag = (node as Element).tagName.toUpperCase();
                        if (tag === "BR") {
                            linesInBlock.push([]);
                        } else if (tag !== "STYLE" && tag !== "SCRIPT") {
                            node.childNodes.forEach(collectSegments);
                        }
                    }
                };
                collectSegments(block);

                for (const segs of linesInBlock) {
                    const joined = segs.map((s) => s.text).join("");
                    const rawText = joined.replace(/\s+/g, " ").trim();
                    if (!rawText) continue;

                    // Verificar si la línea es una alternativa (ej: A) ..., B. ...)
                    const prefixMatch = joined.match(/^(\s*[-\s*•]*[A-Z][\)\.]\s+)/i);
                    let lineIsBold = false;
                    if (prefixMatch) {
                        // Evaluar negrita sobre el texto de la alternativa (excluyendo el prefijo "A) ")
                        let remainingPrefix = prefixMatch[1].length;
                        let totalChars = 0;
                        let boldChars = 0;

                        for (const seg of segs) {
                            let part = seg.text;
                            if (remainingPrefix > 0) {
                                if (part.length <= remainingPrefix) {
                                    remainingPrefix -= part.length;
                                    continue;
                                }
                                part = part.slice(remainingPrefix);
                                remainingPrefix = 0;
                            }
                            const nonSpace = part.replace(/\s+/g, "");
                            if (!nonSpace) continue;
                            totalChars += nonSpace.length;
                            if (seg.bold) {
                                boldChars += nonSpace.length;
                            }
                        }

                        // Considerar la alternativa en negrita si >= 60% de su contenido está en negrita
                        if (totalChars > 0 && boldChars / totalChars >= 0.6) {
                            lineIsBold = true;
                        }
                    }

                    if (lineIsBold && !/\(\s*CORRECT[AO]\s*\)/i.test(rawText)) {
                        extractedLines.push(`${rawText} (CORRECTA)`);
                    } else {
                        extractedLines.push(rawText);
                    }
                }
            }

            if (extractedLines.length > 0) {
                e.preventDefault();
                const formatted = extractedLines.join("\n");
                const target = e.currentTarget;
                const start = target.selectionStart ?? bulkText.length;
                const end = target.selectionEnd ?? bulkText.length;
                setBulkText((prev) => prev.slice(0, start) + formatted + prev.slice(end));
            }
        } catch (err) {
            console.warn("HTML paste parsing fallback to plain text:", err);
        }
    };

    const handleBulkLoad = () => {
        if (!bulkText.trim()) return;

        // Separar bloques por "Pregunta 1:", "**Pregunta 1:**", "1.", "**1." al inicio de línea
        const normalized = bulkText.replace(/\r\n/g, "\n");
        const blocks = normalized
            .split(/(?=^(?:\s*\*{0,2}Pregunta\s+\d+\s*:?\*{0,2}|\s*\*{0,2}\d+\s*[\)\.]\s+))/gim)
            .map((b) => b.trim())
            .filter((b) => b !== "");

        const parsedQuestions: Array<{ question_text: string; options: Array<{ option_text: string; is_correct: boolean }> }> = [];

        blocks.forEach((block) => {
            const lines = block
                .split("\n")
                .map((l) => l.trim())
                .filter((l) => l !== "" && !/^\*{3,}$/.test(l));
            if (lines.length < 2) return;

            // Limpiar prefijo de número en la primera línea (pregunta)
            const qText = lines[0]
                .replace(/^\*{0,2}(?:Pregunta\s+\d+\s*:?|\d+\s*[\)\.])\s*\*{0,2}\s*/i, "")
                .replace(/^\*{1,2}|\*{1,2}$/g, "")
                .trim();

            const parsedOptions: Array<{ option_text: string; is_correct: boolean }> = [];

            for (let i = 1; i < lines.length; i++) {
                const rawLine = lines[i];
                // Detectar opciones A) .. Z) o A. .. Z., incluso si vienen en negrita Markdown (**A) ...**)
                const optMatch = rawLine.match(/^(\*{0,2})[-\s•]*([A-Z])[\)\.]\s*(.+)$/i);
                if (!optMatch) continue;

                const leadingStars = optMatch[1] || "";
                const bodyRaw = optMatch[3].trim();

                const hasCorrectTag =
                    /\(\s*CORRECT[AO]\s*\)/i.test(rawLine) ||
                    /[✓✔]/.test(rawLine) ||
                    /\[X\]/i.test(rawLine);

                // Negrita Markdown: "**A) texto**" o "A) **texto**"
                const isMarkdownBold =
                    (leadingStars.length >= 2 && /\*{2}\s*$/.test(rawLine)) ||
                    (/^\*{2}[^*]+\*{2}$/.test(bodyRaw));

                const isCorrect = hasCorrectTag || isMarkdownBold;

                const cleanOptText = bodyRaw
                    .replace(/\s*\*{0,2}\(\s*CORRECT[AO]\s*\)\*{0,2}/gi, "")
                    .replace(/\s*[✓✔]\s*/g, "")
                    .replace(/^\*{1,2}|\*{1,2}$/g, "")
                    .trim();

                parsedOptions.push({
                    option_text: cleanOptText,
                    is_correct: isCorrect,
                });
            }

            if (parsedOptions.length > 0) {
                // Garantizar exactamente UNA opción correcta por pregunta
                const firstCorrectIdx = parsedOptions.findIndex((o) => o.is_correct);
                if (firstCorrectIdx === -1) {
                    parsedOptions[0].is_correct = true;
                } else {
                    parsedOptions.forEach((o, idx) => {
                        o.is_correct = idx === firstCorrectIdx;
                    });
                }

                parsedQuestions.push({
                    question_text: qText,
                    options: parsedOptions,
                });
            }
        });

        if (parsedQuestions.length === 0) {
            alert("No se detectaron preguntas con alternativas válidas (A), B), C)...).");
            return;
        }

        // Limpiar por completo las preguntas anteriores y reemplazar solo con las nuevas
        setQuestions(parsedQuestions);
        setBulkText("");
        alert(`Se limpiaron las preguntas anteriores y se cargaron ${parsedQuestions.length} preguntas con éxito.`);
    };

    const [originUrl, setOriginUrl] = useState("");
    const [copiedPortalLink, setCopiedPortalLink] = useState(false);
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const host = window.location.hostname || '';
            const isLocal = host === 'localhost' || host === '127.0.0.1' || host.startsWith('192.168.') || host.startsWith('10.');
            const base = isLocal ? 'https://ssoma-platform.vercel.app' : window.location.origin;
            setOriginUrl(`${base}/formacion-virtual?public=1`);
        }
    }, []);

    const handleCopyPortalLink = async () => {
        if (!originUrl) return;
        try {
            await navigator.clipboard.writeText(originUrl);
            setCopiedPortalLink(true);
            setTimeout(() => setCopiedPortalLink(false), 2500);
        } catch {
            window.prompt("Copia este enlace del Portal de Formación:", originUrl);
        }
    };

    const exportToExcel = () => {
        if (filteredResults.length === 0) {
            alert("No hay resultados para exportar");
            return;
        }
        
        const dataToExport = filteredResults.map(r => ({
            "Fecha": new Date(r.created_at).toLocaleDateString('es-PE'),
            "Capacitación": r.training_title,
            "DNI": r.user_dni || '-',
            "Colaborador": r.user_name,
            "Puesto de Trabajo": r.user_position || '-',
            "Nota": `${r.score} / 20`,
            "Estado": r.passed ? 'APROBADO' : 'DESAPROBADO'
        }));

        const ws = XLSX.utils.json_to_sheet(dataToExport);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Resultados");
        XLSX.writeFile(wb, "Reporte_Evaluaciones.xlsx");
    };

    const exportToPDF = () => {
        if (filteredResults.length === 0) {
            alert("No hay resultados para exportar");
            return;
        }

        const doc = new jsPDF();
        
        const tableColumn = ["Fecha", "Capacitación", "DNI", "Colaborador", "Puesto", "Nota", "Estado"];
        const tableRows: any[] = [];

        filteredResults.forEach(r => {
            const rowData = [
                new Date(r.created_at).toLocaleDateString('es-PE'),
                r.training_title,
                r.user_dni || '-',
                r.user_name,
                r.user_position || '-',
                `${r.score} / 20`,
                r.passed ? 'APROBADO' : 'DESAPROBADO'
            ];
            tableRows.push(rowData);
        });

        doc.text("Reporte de Evaluaciones", 14, 15);
        
        (doc as any).autoTable({
            head: [tableColumn],
            body: tableRows,
            startY: 20,
            styles: { fontSize: 8 },
            headStyles: { fillColor: [79, 70, 229] }
        });

        doc.save("Reporte_Evaluaciones.pdf");
    };

    return (
        <div className={activeTab === 'control' ? 'p-3 sm:p-4 max-w-full mx-auto' : 'p-6 max-w-[96rem] mx-auto'}>
            <div className="flex justify-between items-center mb-8">
                <div>
                    <h1 className="text-3xl font-black text-slate-800">Administración de SCHOOL SSOMA</h1>
                    <p className="text-slate-500 mt-1">Crea y gestiona las capacitaciones para el personal</p>
                </div>
                <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex items-center">
                    {originUrl ? (
                        <>
                            <img 
                                src={`https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=${encodeURIComponent(originUrl)}`} 
                                alt="QR Portal" 
                                className="w-16 h-16 mr-3 border border-slate-100 rounded"
                            />
                            <div className="text-sm flex flex-col">
                                <p className="font-bold text-slate-800">QR de Acceso</p>
                                <p className="text-slate-500 text-xs mb-2">Solo Portal de Formación</p>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <a 
                                        href={`https://api.qrserver.com/v1/create-qr-code/?size=500x500&data=${encodeURIComponent(originUrl)}`}
                                        target="_blank"
                                        download="QR_Formacion.png"
                                        className="text-indigo-600 font-bold hover:underline text-xs"
                                    >
                                        Ampliar / Guardar
                                    </a>
                                    <span className="text-slate-300">|</span>
                                    <button
                                        type="button"
                                        onClick={handleCopyPortalLink}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                                            copiedPortalLink
                                                ? "bg-emerald-100 text-emerald-700 border border-emerald-300"
                                                : "bg-indigo-600 hover:bg-indigo-700 text-white"
                                        }`}
                                        title={`Copiar enlace directo: ${originUrl}`}
                                    >
                                        {copiedPortalLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                        {copiedPortalLink ? "¡Enlace copiado!" : "Copiar Enlace"}
                                    </button>
                                </div>
                            </div>
                        </>
                    ) : (
                        <div className="w-16 h-16 mr-3 bg-slate-100 rounded animate-pulse" />
                    )}
                </div>
            </div>

            <div className="flex items-center gap-1.5 mb-6 border-b border-slate-200 pb-2 overflow-x-auto">
                <button 
                    onClick={() => setActiveTab('list')}
                    className={`px-3 py-2 text-sm font-medium rounded-t-lg whitespace-nowrap shrink-0 ${activeTab === 'list' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                    Lista de Capacitaciones
                </button>
                <button 
                    onClick={() => {
                        setTitle("");
                        setVideoUrl("");
                        setVideoUrlBackup("");
                        setCategory(["Todos"]);
                        setSelectedTrainingId(null);
                        setActiveTab('create');
                    }}
                    className={`px-3 py-2 text-sm font-medium rounded-t-lg whitespace-nowrap shrink-0 ${activeTab === 'create' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                    <Plus className="inline w-4 h-4 mr-1" /> Nueva Capacitación
                </button>
                <button 
                    onClick={() => setActiveTab('results')}
                    className={`px-3 py-2 text-sm font-medium rounded-t-lg whitespace-nowrap shrink-0 ${activeTab === 'results' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                    Reporte de Resultados
                </button>
                <button 
                    onClick={() => setActiveTab('registrations')}
                    className={`px-3 py-2 text-sm font-medium rounded-t-lg whitespace-nowrap shrink-0 ${activeTab === 'registrations' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                    Asistencia F-SIG-056
                </button>
                <button 
                    onClick={() => setActiveTab('control')}
                    className={`px-3 py-2 text-sm font-medium rounded-t-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${activeTab === 'control' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                    <ClipboardCheck className="w-4 h-4" />
                    Control de Capacitaciones
                </button>
                <button 
                    onClick={() => setActiveTab('consents')}
                    className={`px-3 py-2 text-sm font-medium rounded-t-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${activeTab === 'consents' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                    <ShieldCheck className="w-4 h-4" />
                    Declaraciones Juradas
                </button>
                <button 
                    onClick={() => setActiveTab('licencias')}
                    className={`px-3 py-2 text-sm font-medium rounded-t-lg whitespace-nowrap shrink-0 ${activeTab === 'licencias' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                    Control de Licencias
                </button>
            </div>

            {loading && <div className="flex justify-center my-12"><Loader2 className="animate-spin text-indigo-600 w-8 h-8" /></div>}

            {!loading && activeTab === 'list' && (() => {
                const validCategories = [
                    "Todos",
                    "Conductor operador",
                    "Trabajador administrativo",
                    "Trabajador de OC",
                    "Trabajador de Planta de concreto",
                    "Trabajador de planta de asfalto",
                    "Trabajador de Planta agregados",
                    "Sub comite",
                    "Brigadistas",
                ];

                const getTrainingCategories = (rawCategory?: string): string[] => {
                    if (!rawCategory || !rawCategory.trim()) return ["Todos"];
                    const parsed = rawCategory
                        .split(",")
                        .map((c) => c.trim())
                        .filter((c) => c.length > 0);
                    if (parsed.length === 0) return ["Todos"];
                    return Array.from(new Set(parsed));
                };

                const groupedMap = new Map<string, any[]>();
                trainings.forEach((t) => {
                    const cats = getTrainingCategories(t.category);
                    cats.forEach((cat) => {
                        if (!groupedMap.has(cat)) {
                            groupedMap.set(cat, []);
                        }
                        groupedMap.get(cat)!.push(t);
                    });
                });

                const orderedColumns = Array.from(groupedMap.entries()).sort(([catA], [catB]) => {
                    const idxA = validCategories.indexOf(catA);
                    const idxB = validCategories.indexOf(catB);
                    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                    if (idxA !== -1) return -1;
                    if (idxB !== -1) return 1;
                    return catA.localeCompare(catB, "es");
                });

                if (trainings.length === 0) {
                    return <p className="text-slate-500">No hay capacitaciones creadas.</p>;
                }

                return (
                    <div className="flex flex-col lg:flex-row gap-6 items-start overflow-x-auto pb-4">
                        {orderedColumns.map(([catName, catTrainings]) => (
                            <div
                                key={catName}
                                className="w-full lg:min-w-[340px] lg:flex-1 bg-slate-100/95 border border-slate-200 rounded-2xl p-4 flex flex-col gap-4"
                            >
                                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 shrink-0" />
                                        <h2 className="font-extrabold text-slate-800 text-base truncate" title={catName === "Todos" ? "Todos (General)" : catName}>
                                            {catName === "Todos" ? "Todos (General)" : catName}
                                        </h2>
                                    </div>
                                    <span className="bg-indigo-100 text-indigo-800 text-xs font-bold px-2.5 py-1 rounded-full shrink-0 ml-2">
                                        {catTrainings.length}
                                    </span>
                                </div>

                                <div className="flex flex-col gap-4">
                                    {catTrainings.map((t) => {
                                        const cats = getTrainingCategories(t.category);
                                        return (
                                            <div key={`${catName}-${t.id}`} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col hover:shadow-md transition-shadow">
                                                <div className="flex justify-between items-start gap-2 mb-2">
                                                    <h3 className="font-bold text-base text-slate-800 leading-tight">{t.title}</h3>
                                                    <span className="bg-indigo-100 text-indigo-800 text-xs px-2 py-1 rounded-full font-semibold text-center leading-tight shrink-0">
                                                        {cats.join(", ")}
                                                    </span>
                                                </div>
                                                <p className="text-xs font-medium text-slate-500 mb-3">
                                                    {t.is_active ? "Activa" : "Inactiva"}
                                                </p>
                                                <div className="flex flex-col gap-1.5 mb-4">
                                                    {t.video_url && (
                                                        <a href={t.video_url} target="_blank" rel="noopener noreferrer" className="text-sm text-indigo-600 hover:underline flex items-center">
                                                            <Video className="w-4 h-4 mr-1.5 shrink-0" /> Ver Video Principal
                                                        </a>
                                                    )}
                                                    {t.video_url_backup && (
                                                        <a href={t.video_url_backup} target="_blank" rel="noopener noreferrer" className="text-sm text-emerald-700 hover:underline flex items-center">
                                                            <ExternalLink className="w-4 h-4 mr-1.5 shrink-0" /> Ver Respaldo (SharePoint / OneDrive)
                                                        </a>
                                                    )}
                                                </div>
                                                <div className="flex gap-2 mt-auto">
                                                    <button
                                                        onClick={() => {
                                                            setSelectedTrainingId(t.id);
                                                            setActiveTab("questions");
                                                            fetchQuestions(t.id);
                                                        }}
                                                        className="flex-1 bg-slate-100 text-slate-700 hover:bg-slate-200 py-2 rounded-lg text-sm font-semibold flex justify-center items-center"
                                                    >
                                                        <List className="w-4 h-4 mr-1" /> Gestionar Examen
                                                    </button>
                                                    <button
                                                        onClick={() => {
                                                            setSelectedTrainingId(t.id);
                                                            setTitle(t.title);
                                                            setVideoUrl(t.video_url || "");
                                                            setVideoUrlBackup(t.video_url_backup || "");
                                                            const cleanCategories = t.category
                                                                ? t.category.split(", ").filter((c: string) => validCategories.includes(c))
                                                                : ["Todos"];
                                                            setCategory(cleanCategories.length > 0 ? cleanCategories : ["Todos"]);
                                                            setActiveTab("create");
                                                        }}
                                                        className="bg-amber-50 text-amber-600 hover:bg-amber-100 py-2 px-3 rounded-lg flex justify-center items-center transition-colors"
                                                        title="Editar Capacitación"
                                                    >
                                                        <Edit className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => handleDeleteTraining(t.id)}
                                                        className="bg-red-50 text-red-600 hover:bg-red-100 py-2 px-3 rounded-lg flex justify-center items-center transition-colors"
                                                        title="Eliminar"
                                                    >
                                                        <Trash className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                );
            })()}

            {!loading && activeTab === 'create' && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl shadow-sm">
                    <h2 className="text-xl font-bold mb-4">
                        {selectedTrainingId ? "Editar Capacitación" : "Crear Nueva Capacitación"}
                    </h2>
                    <form onSubmit={handleCreateTraining} className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Título de la Capacitación</label>
                            <input name="title" 
                                type="text" 
                                required 
                                value={title}
                                onChange={e => setTitle(e.target.value)}
                                className="w-full border border-slate-300 rounded-lg p-2.5 focus:ring-2 focus:ring-indigo-500 outline-none"
                                placeholder="Ej: Inducción SSOMA 2026"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                                Enlace del Video Principal (YouTube o Drive)
                            </label>
                            <input name="videoUrl" 
                                type="url" 
                                required={!videoUrlBackup.trim()}
                                value={videoUrl}
                                onChange={e => setVideoUrl(e.target.value)}
                                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 outline-none"
                                placeholder="Ej: https://www.youtube.com/watch?v=..."
                            />
                            <p className="text-xs text-slate-500 mt-1">
                                Se reproduce integrado dentro de la plataforma (ideal para celulares y redes sin bloqueo).
                            </p>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                                Enlace Alternativo / Respaldo (SharePoint o OneDrive) <span className="text-slate-400 font-normal">(Opcional)</span>
                            </label>
                            <input name="videoUrlBackup" 
                                type="url" 
                                value={videoUrlBackup}
                                onChange={e => setVideoUrlBackup(e.target.value)}
                                className="w-full px-4 py-2 border border-emerald-300 rounded-lg focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 outline-none"
                                placeholder="Ej: https://empresa-my.sharepoint.com/:v:/..."
                            />
                            <p className="text-xs text-slate-500 mt-1">
                                Si el trabajador está en la red de la empresa y YouTube está bloqueado, verá un botón destacado para abrir este enlace.
                            </p>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-2">Puesto Dirigido (Puedes seleccionar varios)</label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                                {["Todos", "Conductor operador", "Trabajador administrativo", "Trabajador de OC", "Trabajador de Planta de concreto", "Trabajador de planta de asfalto", "Trabajador de Planta agregados", "Sub comite", "Brigadistas"].map(op => (
                                    <label key={op} className="flex items-center space-x-3 cursor-pointer">
                                        <input name="input_63076" 
                                            type="checkbox"
                                            className="w-5 h-5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                                            checked={category.includes(op)}
                                            onChange={(e) => {
                                                if (e.target.checked) {
                                                    // Si selecciona "Todos", limpiamos los demás
                                                    if (op === "Todos") setCategory(["Todos"]);
                                                    else setCategory(prev => [...prev.filter(c => c !== "Todos"), op]);
                                                } else {
                                                    setCategory(prev => prev.filter(c => c !== op));
                                                }
                                            }}
                                        />
                                        <span className="text-slate-700 text-sm font-medium">{op === "Todos" ? "Todos (General)" : op}</span>
                                    </label>
                                ))}
                            </div>
                            {category.length === 0 && <p className="text-xs text-red-500 mt-1">Debes seleccionar al menos un puesto.</p>}
                        </div>
                        <div className="flex gap-4 pt-4">
                        <button type="submit" className="bg-indigo-600 text-white font-bold py-2.5 px-6 rounded-lg hover:bg-indigo-700 transition-colors">
                            Guardar y Continuar
                        </button>
                        </div>
                    </form>
                </div>
            )}

            {!loading && activeTab === 'questions' && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                    <div className="flex justify-between items-center mb-6">
                        <h2 className="text-xl font-bold">Gestionar Examen (20 Preguntas)</h2>
                        <button onClick={() => setActiveTab('list')} className="text-slate-500 hover:text-slate-800"><X className="w-6 h-6" /></button>
                    </div>

                    <div className="mb-8 p-4 bg-indigo-50 border border-indigo-100 rounded-xl">
                        <h3 className="font-bold text-indigo-800 mb-2">Carga Rápida (Masiva)</h3>
                        <p className="text-sm text-indigo-600 mb-3">
                            Pega aquí tus preguntas y alternativas (desde Word, Google Docs o texto). Las opciones resaltadas en <strong>negrita</strong> o con <code>(CORRECTA)</code> se marcarán automáticamente como respuesta correcta.
                        </p>
                        <textarea name="bulkText" 
                            value={bulkText}
                            onChange={(e) => setBulkText(e.target.value)}
                            onPaste={handleBulkPaste}
                            rows={4}
                            className="w-full p-3 border border-indigo-200 rounded-lg text-sm mb-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                            placeholder="Pega las preguntas aquí (con respuestas correctas en negrita o con (CORRECTA))..."
                        />
                        <button 
                            onClick={handleBulkLoad}
                            className="bg-indigo-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-indigo-700 text-sm"
                        >
                            Procesar y Llenar
                        </button>
                    </div>

                    <div className="space-y-8">
                        {questions.map((q, qIndex) => (
                            <div key={qIndex} className="bg-slate-50 p-5 rounded-lg border border-slate-200">
                                <div className="font-bold text-slate-700 mb-2">Pregunta {qIndex + 1}</div>
                                <input name="q_question_text" 
                                    type="text" 
                                    placeholder="Escribe la pregunta aquí..."
                                    value={q.question_text}
                                    onChange={(e) => {
                                        const newQ = [...questions];
                                        newQ[qIndex].question_text = e.target.value;
                                        setQuestions(newQ);
                                    }}
                                    className="w-full border border-slate-300 rounded-lg p-2 mb-4 font-medium"
                                />
                                
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {q.options.map((opt: any, oIndex: number) => {
                                        const optionLetter = String.fromCharCode(65 + oIndex);
                                        return (
                                            <div key={oIndex} className={`flex items-center p-2 rounded-lg border ${opt.is_correct ? 'border-green-500 bg-green-50' : 'border-slate-300 bg-white'}`}>
                                                <div className="font-bold text-slate-500 w-6 text-center shrink-0">{optionLetter}</div>
                                                <input name="opt_option_text" 
                                                    type="text" 
                                                    placeholder={`Opción ${optionLetter}`}
                                                    value={opt.option_text}
                                                    onChange={(e) => {
                                                        const newQ = [...questions];
                                                        newQ[qIndex].options[oIndex].option_text = e.target.value;
                                                        setQuestions(newQ);
                                                    }}
                                                    className="flex-1 bg-transparent outline-none ml-2 text-sm"
                                                />
                                                <button 
                                                    onClick={() => setCorrectOption(qIndex, oIndex)}
                                                    className={`ml-2 p-1.5 rounded-full ${opt.is_correct ? 'bg-green-500 text-white' : 'bg-slate-200 text-slate-400 hover:bg-slate-300'}`}
                                                    title="Marcar como correcta"
                                                >
                                                    <Check className="w-4 h-4" />
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="mt-8 flex justify-end">
                        <button 
                            onClick={handleSaveQuestions}
                            className="bg-indigo-600 text-white font-bold py-3 px-8 rounded-lg hover:bg-indigo-700 transition-colors shadow-md"
                        >
                            Guardar Examen
                        </button>
                    </div>
                </div>
            )}

            {!loading && activeTab === 'results' && (
                <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden p-6">
                    <div className="flex flex-col md:flex-row justify-between items-center mb-6 gap-4">
                        <h2 className="text-xl font-bold">Reporte de Evaluaciones</h2>
                        <div className="flex items-center gap-4 w-full md:w-auto">
                            <select 
                                value={selectedFilterTraining}
                                onChange={(e) => setSelectedFilterTraining(e.target.value)}
                                className="flex-1 md:w-64 border border-slate-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                            >
                                <option value="all">Todas las capacitaciones</option>
                                {trainings.map(t => (
                                    <option key={t.id} value={t.id.toString()}>{t.title}</option>
                                ))}
                            </select>
                            <div className="flex gap-2">
                                <button 
                                    onClick={() => exportToFSIG056(selectedFilterTraining)}
                                    disabled={downloadingFsig}
                                    className="bg-indigo-600 text-white px-4 py-2 rounded-lg font-semibold hover:bg-indigo-700 flex items-center text-sm disabled:opacity-50"
                                >
                                    {downloadingFsig ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />} F-SIG-056
                                </button>
                                <button 
                                    onClick={exportToExcel}
                                    className="bg-green-600 text-white px-4 py-2 rounded-lg font-semibold hover:bg-green-700 flex items-center text-sm"
                                >
                                    <Download className="w-4 h-4 mr-2" /> Excel
                                </button>
                                <button 
                                    onClick={exportToPDF}
                                    className="bg-red-600 text-white px-4 py-2 rounded-lg font-semibold hover:bg-red-700 flex items-center text-sm"
                                >
                                    <Download className="w-4 h-4 mr-2" /> PDF
                                </button>
                            </div>
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-100 text-slate-600 text-sm uppercase tracking-wider">
                                    <th className="p-4 font-semibold border-b border-slate-200">Fecha</th>
                                    <th className="p-4 font-semibold border-b border-slate-200">Capacitación</th>
                                    <th className="p-4 font-semibold border-b border-slate-200">DNI</th>
                                    <th className="p-4 font-semibold border-b border-slate-200">Colaborador</th>
                                    <th className="p-4 font-semibold border-b border-slate-200">Puesto</th>
                                    <th className="p-4 font-semibold border-b border-slate-200">Nota</th>
                                    <th className="p-4 font-semibold border-b border-slate-200">Estado</th>
                                    <th className="p-4 font-semibold border-b border-slate-200">Evidencia</th>
                                    <th className="p-4 font-semibold border-b border-slate-200">Aceptación Uso de Datos (SSOMA)</th>
                                    <th className="p-4 font-semibold border-b border-slate-200 text-center">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredResults.map((r, i) => {
                                    const isPrOp010 = isConduccionSeguraTraining(r.training_title);
                                    const consentRec = r.consent_record;
                                    const consentDt = consentRec
                                        ? formatConsentDateTime(consentRec.consent_accepted_at || consentRec.created_at)
                                        : null;
                                    return (
                                        <tr key={r.id || i} className="border-b border-slate-100 hover:bg-slate-50">
                                            <td className="p-4 text-sm text-slate-500 whitespace-nowrap">{new Date(r.created_at).toLocaleDateString('es-PE')}</td>
                                            <td className="p-4 text-sm font-medium text-slate-800">{r.training_title}</td>
                                            <td className="p-4 text-sm text-slate-600 whitespace-nowrap">{r.user_dni || '-'}</td>
                                            <td className="p-4 text-sm text-slate-600">{r.user_name}</td>
                                            <td className="p-4 text-sm text-slate-600">{r.user_position || '-'}</td>
                                            <td className="p-4 text-sm font-bold whitespace-nowrap">{r.score} / 20</td>
                                            <td className="p-4 whitespace-nowrap">
                                                <span className={`px-3 py-1 rounded-full text-xs font-bold ${r.passed ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                                    {r.passed ? 'APROBADO' : 'DESAPROBADO'}
                                                </span>
                                            </td>
                                            <td className="p-4 whitespace-nowrap">
                                                {isPrOp010 ? (
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            onClick={() => handleExportPrOp010(r.id)}
                                                            disabled={exportingResultId === r.id}
                                                            className="inline-flex items-center gap-1.5 bg-indigo-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-indigo-700 transition-colors disabled:opacity-50"
                                                            title="Exportar evidencia en formato oficial PR-OP-010"
                                                        >
                                                            {exportingResultId === r.id ? (
                                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                            ) : (
                                                                <FileText className="w-3.5 h-3.5" />
                                                            )}
                                                            PDF PR-OP-010
                                                        </button>
                                                        <button
                                                            onClick={() => handleViewEvaluation(r.id)}
                                                            disabled={loadingEvalDetail}
                                                            className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-slate-200 transition-colors"
                                                            title="Ver evaluación"
                                                        >
                                                            <Eye className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <button
                                                        onClick={() => handleViewEvaluation(r.id)}
                                                        disabled={loadingEvalDetail}
                                                        className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-slate-200 transition-colors"
                                                    >
                                                        <Eye className="w-3.5 h-3.5" />
                                                        Ver Evaluación
                                                    </button>
                                                )}
                                            </td>
                                            <td className="p-3.5 whitespace-nowrap">
                                                {consentRec ? (
                                                    <div className="flex flex-col gap-1">
                                                        {consentRec.consent_drive_url ? (
                                                            <a
                                                                href={consentRec.consent_drive_url}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors w-fit"
                                                                title="Ver Constancia PDF en Google Drive"
                                                            >
                                                                <ExternalLink className="w-3.5 h-3.5" />
                                                                Ver PDF
                                                            </a>
                                                        ) : (
                                                            <button
                                                                onClick={() => handleOpenConsentDrivePdf(consentRec)}
                                                                disabled={uploadingConsentId === consentRec.id}
                                                                className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-50 w-fit"
                                                                title="Ver Constancia PDF en Google Drive"
                                                            >
                                                                {uploadingConsentId === consentRec.id ? (
                                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                                ) : (
                                                                    <ExternalLink className="w-3.5 h-3.5" />
                                                                )}
                                                                Ver PDF
                                                            </button>
                                                        )}
                                                        <span className="text-[11px] font-semibold text-emerald-700">
                                                            ✓ YO ACEPTO · {consentDt?.full}
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-slate-400">Sin constancia</span>
                                                )}
                                            </td>
                                            <td className="p-3.5 whitespace-nowrap text-center">
                                                <button
                                                    onClick={() => handleDeleteResult(r)}
                                                    disabled={deletingResultId === r.id}
                                                    className="inline-flex items-center gap-1 bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-50"
                                                    title="Eliminar evaluación"
                                                >
                                                    {deletingResultId === r.id ? (
                                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                    ) : (
                                                        <Trash className="w-3.5 h-3.5" />
                                                    )}
                                                    Eliminar
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                                {filteredResults.length === 0 && (
                                    <tr>
                                        <td colSpan={10} className="p-6 text-center text-slate-500">No hay evaluaciones registradas para esta capacitación.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {!loading && activeTab === 'registrations' && (
                <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden p-6">
                    <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4">
                        <div>
                            <h2 className="text-xl font-bold text-slate-800">Registro de Asistencia — Formato F-SIG-056</h2>
                            <p className="text-xs text-slate-500 mt-1">
                                Trabajadores que culminaron y aprobaron su evaluación en SCHOOL SSOMA, con su firma digital.
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <button
                                onClick={() => exportToFSIG056()}
                                disabled={downloadingFsig}
                                className="bg-indigo-600 text-white px-5 py-2.5 rounded-lg font-bold hover:bg-indigo-700 flex items-center text-sm shadow-sm disabled:opacity-50"
                            >
                                {downloadingFsig ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
                                Descargar F-SIG-056 (.xlsx)
                            </button>
                            <button
                                onClick={() => exportToFSIG056Pdf()}
                                disabled={downloadingFsigPdf}
                                className="bg-rose-600 text-white px-5 py-2.5 rounded-lg font-bold hover:bg-rose-700 flex items-center text-sm shadow-sm disabled:opacity-50"
                            >
                                {downloadingFsigPdf ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileText className="w-4 h-4 mr-2" />}
                                Descargar F-SIG-056 (.pdf)
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-6 bg-slate-50 p-4 rounded-xl border border-slate-200">
                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Capacitación</label>
                            <select
                                value={regFilterTraining}
                                onChange={(e) => setRegFilterTraining(e.target.value)}
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                                <option value="all">Todas</option>
                                {trainings.map(t => (
                                    <option key={t.id} value={t.id.toString()}>{t.title}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Fecha</label>
                            <input
                                type="date"
                                value={regFilterDate}
                                onChange={(e) => setRegFilterDate(e.target.value)}
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Tipo de Evento</label>
                            <select
                                value={regEventType}
                                onChange={(e) => setRegEventType(e.target.value)}
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                                <option value="auto">Automático (Inducción 2h / Capacitación 1h)</option>
                                <option value="induccion">Inducción (2 horas)</option>
                                <option value="capacitacion">Capacitación (1 hora)</option>
                                <option value="entrenamiento">Entrenamiento (1 hora)</option>
                                <option value="otros">Otros</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Capacitador (opcional)</label>
                            <input
                                type="text"
                                placeholder="Nombre del capacitador"
                                value={regTrainer}
                                onChange={(e) => setRegTrainer(e.target.value)}
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-100 text-slate-600 text-sm uppercase tracking-wider">
                                    <th className="p-4 font-semibold border-b border-slate-200">Fecha y Hora</th>
                                    <th className="p-4 font-semibold border-b border-slate-200">DNI</th>
                                    <th className="p-4 font-semibold border-b border-slate-200">Apellidos y Nombres</th>
                                    <th className="p-4 font-semibold border-b border-slate-200">Área / Puesto</th>
                                    <th className="p-4 font-semibold border-b border-slate-200">Capacitación</th>
                                    <th className="p-4 font-semibold border-b border-slate-200">Nota</th>
                                    <th className="p-4 font-semibold border-b border-slate-200">Firma</th>
                                    <th className="p-4 font-semibold border-b border-slate-200 text-center whitespace-nowrap">Descargar Asistencia</th>
                                </tr>
                            </thead>
                            <tbody>
                                {approvedAttendanceList.map((r, i) => {
                                    const rowId = String(r.id || i);
                                    const groupKey = `${r.training_id || ''}::${r.iso_date || ''}`;
                                    const groupCount = r.iso_date ? (attendanceGroupCounts.get(groupKey) || 1) : 1;
                                    const xlsxKey = `${rowId}:xlsx`;
                                    const pdfKey = `${rowId}:pdf`;
                                    const isDownloadingThisXlsx = downloadingRowKey === xlsxKey;
                                    const isDownloadingThisPdf = downloadingRowKey === pdfKey;
                                    const tooltipText = r.display_date
                                        ? `Descargar F-SIG-056 del ${r.display_date} (${groupCount} ${groupCount === 1 ? 'asistente' : 'asistentes'} en esta capacitación)`
                                        : 'Descargar F-SIG-056 de esta capacitación';
                                    const rowPalette = [
                                        'bg-sky-50/80 border-l-4 border-l-sky-400 hover:bg-sky-100/80',
                                        'bg-amber-50/75 border-l-4 border-l-amber-400 hover:bg-amber-100/80',
                                        'bg-emerald-50/75 border-l-4 border-l-emerald-400 hover:bg-emerald-100/80',
                                        'bg-violet-50/75 border-l-4 border-l-violet-400 hover:bg-violet-100/80',
                                    ];
                                    const rowColorClass = rowPalette[i % rowPalette.length];

                                    return (
                                    <tr key={r.id || i} className={`border-b border-slate-200 transition-colors ${rowColorClass}`}>
                                        <td className="p-4 text-sm text-slate-500 whitespace-nowrap">
                                            {r.created_at ? new Date(r.created_at).toLocaleString('es-PE') : '-'}
                                        </td>
                                        <td className="p-4 text-sm text-slate-700 font-medium whitespace-nowrap">{r.user_dni || '-'}</td>
                                        <td className="p-4 text-sm font-semibold text-slate-800">{r.clean_user_name}</td>
                                        <td className="p-4 text-sm text-slate-600">{r.user_position || '-'}</td>
                                        <td className="p-4 text-sm text-slate-600">{r.training_title || '-'}</td>
                                        <td className="p-4 text-sm whitespace-nowrap">
                                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-green-100 text-green-700">
                                                {r.score} / 20 · APROBADO
                                            </span>
                                        </td>
                                        <td className="p-3">
                                            {r.resolved_signature ? (
                                                <img
                                                    src={r.resolved_signature}
                                                    alt={`Firma de ${r.clean_user_name}`}
                                                    className="h-10 max-w-[140px] object-contain border border-slate-200 rounded bg-white p-1"
                                                />
                                            ) : (
                                                <span className="text-xs text-slate-400">Sin firma</span>
                                            )}
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            <div className="flex flex-col items-center gap-1">
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => exportToFSIG056(String(r.training_id || ''), r.iso_date || '', xlsxKey)}
                                                        disabled={downloadingRowKey !== null}
                                                        title={tooltipText}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm transition-colors disabled:opacity-50"
                                                    >
                                                        {isDownloadingThisXlsx ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                                                        Excel
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => exportToFSIG056Pdf(String(r.training_id || ''), r.iso_date || '', pdfKey)}
                                                        disabled={downloadingRowKey !== null}
                                                        title={tooltipText}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 shadow-sm transition-colors disabled:opacity-50"
                                                    >
                                                        {isDownloadingThisPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                                                        PDF
                                                    </button>
                                                </div>
                                                {r.display_date && (
                                                    <span className="text-[11px] text-slate-500 font-medium">
                                                        {r.display_date} · {groupCount} {groupCount === 1 ? 'asistente' : 'asistentes'}
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                    );
                                })}
                                {approvedAttendanceList.length === 0 && (
                                    <tr>
                                        <td colSpan={8} className="p-6 text-center text-slate-500">
                                            No hay trabajadores con evaluación aprobada para los filtros seleccionados.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {!loading && activeTab === 'control' && (() => {
                const groupDefs = [
                    {
                        key: 'induccion',
                        label: 'Inducción',
                        headerBg: 'bg-indigo-700 text-white',
                        subBg: 'bg-indigo-50 text-indigo-900',
                        courses: matrixGroups.induccion,
                    },
                    {
                        key: 'obligatoria',
                        label: 'Capacitación Obligatoria',
                        headerBg: 'bg-emerald-700 text-white',
                        subBg: 'bg-emerald-50 text-emerald-900',
                        courses: matrixGroups.obligatoria,
                    },
                    {
                        key: 'comite',
                        label: 'Subcomité / Comité y Vigía',
                        headerBg: 'bg-amber-600 text-white',
                        subBg: 'bg-amber-50 text-amber-900',
                        courses: matrixGroups.comite,
                    },
                    {
                        key: 'brigadistas',
                        label: 'Brigadistas',
                        headerBg: 'bg-rose-700 text-white',
                        subBg: 'bg-rose-50 text-rose-900',
                        courses: matrixGroups.brigadistas,
                    },
                    {
                        key: 'conduccion',
                        label: 'Conducción Segura / Operadores',
                        headerBg: 'bg-violet-700 text-white',
                        subBg: 'bg-violet-50 text-violet-900',
                        courses: matrixGroups.conduccion,
                    },
                ];

                const totalMatrixCols =
                    5 + groupDefs.reduce((acc, g) => acc + Math.max(1, g.courses.length), 0);

                return (
                <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden p-4">
                    <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-4 gap-3">
                        <div>
                            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                                <ClipboardCheck className="w-6 h-6 text-indigo-600" />
                                Control de Capacitaciones del Personal
                            </h2>
                            <p className="text-xs text-slate-500 mt-1">
                                Matriz por curso: <span className="font-bold text-emerald-700">✓ Aprobado</span> · <span className="font-bold text-rose-700">✕ Pendiente</span> · <span className="font-bold text-slate-500">N/A No aplica</span>
                                {sctrLatestPeriod ? <> · <span className="font-bold text-indigo-700">SCTR vigente: {sctrLatestPeriod}</span></> : null}
                            </p>
                        </div>
                        <button
                            onClick={exportControlToExcel}
                            className="bg-emerald-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-emerald-700 inline-flex items-center gap-2 text-xs shadow-sm"
                        >
                            <Download className="w-4 h-4" /> Exportar Control (.xlsx)
                        </button>
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                            <p className="text-[11px] font-bold uppercase text-slate-500">Total Personal (SCTR + Portal)</p>
                            <p className="text-2xl font-black text-slate-800 mt-0.5">{personnelControlList.length}</p>
                            <p className="text-[11px] text-slate-500">
                                <span className="text-emerald-700 font-bold">{personnelControlList.filter((p) => p.isActiveInSctr).length} activos</span> · <span className="text-indigo-700 font-bold">{personnelControlList.filter((p) => p.hasEnteredPortal).length} ingresaron</span>
                            </p>
                        </div>
                        <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3">
                            <p className="text-[11px] font-bold uppercase text-indigo-700">Con Inducción</p>
                            <p className="text-2xl font-black text-indigo-900 mt-0.5">
                                {personnelControlList.filter((p) => p.induccionCount > 0).length}
                            </p>
                        </div>
                        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                            <p className="text-[11px] font-bold uppercase text-emerald-700">Capacitación Obligatoria</p>
                            <p className="text-2xl font-black text-emerald-900 mt-0.5">
                                {personnelControlList.filter((p) => p.obligatoriaCount > 0).length}
                            </p>
                        </div>
                        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3">
                            <p className="text-[11px] font-bold uppercase text-rose-700">Sin Ingresar al Portal</p>
                            <p className="text-2xl font-black text-rose-900 mt-0.5">
                                {personnelControlList.filter((p) => !p.hasEnteredPortal).length}
                            </p>
                            <p className="text-[11px] text-rose-600">Pendientes de registrar cargo</p>
                        </div>
                    </div>

                    <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 mb-4 bg-slate-50 p-3 rounded-xl border border-slate-200">
                        <div className="flex flex-wrap items-center gap-1.5">
                            {[
                                { key: 'all', label: 'Todos' },
                                { key: 'activos', label: 'Activos' },
                                { key: 'nuevos', label: 'Nuevos' },
                                { key: 'baja', label: 'De baja' },
                                { key: 'sin_ingreso', label: 'Sin ingresar (SCTR)' },
                                { key: 'pendientes', label: 'Con pendientes' },
                                { key: 'induccion', label: 'Inducción' },
                                { key: 'obligatoria', label: 'Obligatoria' },
                                { key: 'comite', label: 'Subcomité' },
                                { key: 'brigadistas', label: 'Brigadistas' },
                                { key: 'conduccion', label: 'Conducción' },
                            ].map((opt) => (
                                <button
                                    key={opt.key}
                                    onClick={() => setControlFilter(opt.key as any)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                                        controlFilter === opt.key
                                            ? 'bg-indigo-600 text-white shadow-sm'
                                            : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative md:w-56">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={controlSearch}
                                    onChange={(e) => setControlSearch(e.target.value)}
                                    placeholder="Buscar DNI, nombre, estado..."
                                    className="w-full pl-8 pr-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="w-full overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full table-fixed text-left border-collapse">
                            <thead>
                                <tr>
                                    <th rowSpan={2} className="w-[66px] px-1.5 py-2 font-bold text-[10px] uppercase tracking-tight bg-slate-100 text-slate-700 border-b border-r border-slate-300">
                                        DNI
                                    </th>
                                    <th rowSpan={2} className="w-[14%] px-2 py-2 font-bold text-[10px] uppercase tracking-tight bg-slate-100 text-slate-700 border-b border-r border-slate-300">
                                        Apellidos y Nombres
                                    </th>
                                    <th rowSpan={2} className="w-[8%] px-1.5 py-2 font-bold text-[10px] uppercase tracking-tight bg-slate-100 text-slate-700 border-b border-r border-slate-300">
                                        Puesto / Área
                                    </th>
                                    <th rowSpan={2} className="w-[78px] px-1.5 py-2 font-bold text-[10px] uppercase tracking-tight bg-slate-100 text-slate-700 border-b border-r border-slate-300 text-center whitespace-nowrap">
                                        Actualidad
                                    </th>
                                    {groupDefs.map((g) => (
                                        <th
                                            key={g.key}
                                            colSpan={Math.max(1, g.courses.length)}
                                            className={`px-1 py-1.5 text-center font-black text-[9px] uppercase tracking-tight leading-tight border-b border-r border-slate-300 ${g.headerBg}`}
                                        >
                                            {g.label}
                                        </th>
                                    ))}
                                    <th rowSpan={2} className="w-[52px] px-1 py-2 font-bold text-[10px] uppercase tracking-tight bg-slate-800 text-white border-b border-slate-300 text-center">
                                        Avance
                                    </th>
                                </tr>
                                <tr>
                                    {groupDefs.map((g) =>
                                        g.courses.length > 0 ? (
                                            g.courses.map((course: any) => (
                                                <th
                                                    key={course.id}
                                                    className={`px-1 py-1.5 text-center font-bold text-[9px] leading-[1.15] border-b border-r border-slate-300 break-words ${g.subBg}`}
                                                    title={`${course.title} (${course.category || 'Todos'})`}
                                                >
                                                    {course.title}
                                                </th>
                                            ))
                                        ) : (
                                            <th
                                                key={`${g.key}-empty`}
                                                className={`px-1 py-1.5 text-center font-medium text-[9px] italic border-b border-r border-slate-300 ${g.subBg} opacity-75`}
                                            >
                                                Sin cursos
                                            </th>
                                        )
                                    )}
                                </tr>
                            </thead>
                            <tbody>
                                {filteredControlList.map((p) => (
                                    <tr key={p.key} className={`border-b border-slate-200 hover:bg-slate-50 ${!p.isActiveInSctr ? 'bg-slate-50/60' : ''}`}>
                                        <td className="px-1.5 py-2 text-[10px] font-bold text-slate-700 border-r border-slate-200 whitespace-nowrap">
                                            {p.dni}
                                        </td>
                                        <td className="px-2 py-2 text-[10px] font-bold text-slate-800 border-r border-slate-200 leading-tight break-words">
                                            {p.name}
                                        </td>
                                        <td className="px-1.5 py-2 text-[10px] text-slate-600 border-r border-slate-200 leading-tight break-words">
                                            {p.position.includes('Sin especificar') ? (
                                                <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-50 text-amber-700 border border-amber-200 leading-tight">
                                                    Sin especificar
                                                </span>
                                            ) : (
                                                <span className="font-medium text-slate-700">{p.position}</span>
                                            )}
                                        </td>
                                        <td className="px-1 py-2 text-center border-r border-slate-200 align-middle">
                                            {getActualidadStatus(p) === 'activo' ? (
                                                <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[9px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300 whitespace-nowrap">
                                                    Activo
                                                </span>
                                            ) : getActualidadStatus(p) === 'nuevo' ? (
                                                <span
                                                    className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[9px] font-black bg-sky-100 text-sky-800 border border-sky-300 whitespace-nowrap"
                                                    title="Personal nuevo en el portal (aún no figura en el SCTR del mes vigente)"
                                                >
                                                    Nuevo
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[9px] font-black bg-slate-200 text-slate-600 border border-slate-300 whitespace-nowrap">
                                                    De baja
                                                </span>
                                            )}
                                        </td>
                                        {groupDefs.map((g) =>
                                            g.courses.length > 0 ? (
                                                g.courses.map((course: any) => {
                                                    const cell = getWorkerCourseStatus(p, course);
                                                    return (
                                                        <td
                                                            key={`${p.key}-${course.id}`}
                                                            className="px-0.5 py-1.5 text-center border-r border-slate-200 align-middle"
                                                        >
                                                            {cell.status === 'passed' ? (
                                                                <div
                                                                    className="inline-flex flex-col items-center justify-center"
                                                                    title={`Aprobado el ${cell.info?.date} — Nota: ${cell.info?.score}/20`}
                                                                >
                                                                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-500 text-white shadow-sm">
                                                                        <Check className="w-3 h-3 stroke-[3]" />
                                                                    </span>
                                                                    <span className="text-[8px] font-semibold text-emerald-700 mt-0.5 leading-none">
                                                                        {cell.info?.date}
                                                                    </span>
                                                                </div>
                                                            ) : cell.status === 'pending' ? (
                                                                <span
                                                                    className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-rose-500 text-white shadow-sm"
                                                                    title={`Pendiente: ${course.title}`}
                                                                >
                                                                    <X className="w-3 h-3 stroke-[3]" />
                                                                </span>
                                                            ) : (
                                                                <span
                                                                    className="inline-flex items-center justify-center px-1 h-5 rounded bg-white border border-slate-200 text-slate-400 text-[9px] font-bold"
                                                                    title={`No aplica para el puesto ${p.position}`}
                                                                >
                                                                    N/A
                                                                </span>
                                                            )}
                                                        </td>
                                                    );
                                                })
                                            ) : (
                                                <td
                                                    key={`${p.key}-${g.key}-empty`}
                                                    className="px-0.5 py-1.5 text-center border-r border-slate-200"
                                                >
                                                    <span className="text-[10px] text-slate-300">-</span>
                                                </td>
                                            )
                                        )}
                                        <td className="px-1 py-1.5 text-center whitespace-nowrap">
                                            {(() => {
                                                const prog = getWorkerProgress(p);
                                                const badgeCls =
                                                    prog.pct === 100
                                                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                                        : prog.pct > 0
                                                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                                                            : 'bg-rose-100 text-rose-800 border-rose-300';
                                                return (
                                                    <div className="inline-flex flex-col items-center gap-0.5">
                                                        <span className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded-full border text-[10px] font-black ${badgeCls}`}>
                                                            {prog.pct}%
                                                        </span>
                                                        <span className="text-[9px] font-bold text-slate-500">
                                                            {prog.passed}/{prog.applicable}
                                                        </span>
                                                    </div>
                                                );
                                            })()}
                                        </td>
                                    </tr>
                                ))}
                                {filteredControlList.length === 0 && (
                                    <tr>
                                        <td colSpan={totalMatrixCols} className="p-8 text-center text-slate-500">
                                            No se encontró personal evaluado con los filtros seleccionados.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
                );
            })()}

            {!loading && activeTab === 'consents' && (
                <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden p-6">
                    <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4">
                        <div>
                            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                                <ShieldCheck className="w-6 h-6 text-emerald-600" />
                                Declaraciones Juradas de Uso de Datos Personales
                            </h2>
                            <p className="text-xs text-slate-500 mt-1">
                                Constancias firmadas de aceptación (&ldquo;YO ACEPTO&rdquo;) con fecha y hora exacta listas para imprimir o descargar en PDF ante cualquier consulta o auditoría.
                            </p>
                        </div>
                        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2 rounded-xl text-xs font-bold">
                            Total aceptaciones registradas: {filteredConsents.length}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6 bg-slate-50 p-4 rounded-xl border border-slate-200">
                        <div className="md:col-span-2">
                            <label className="block text-xs font-bold text-slate-600 mb-1">Buscar por DNI, Nombre, Celular o Correo</label>
                            <div className="relative">
                                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={consentSearch}
                                    onChange={(e) => setConsentSearch(e.target.value)}
                                    placeholder="Ej: 72345678 o PEREZ GOMEZ..."
                                    className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">Filtrar por Fecha</label>
                            <input
                                type="date"
                                value={consentDateFilter}
                                onChange={(e) => setConsentDateFilter(e.target.value)}
                                className="w-full border border-slate-300 rounded-lg p-2 text-sm bg-white outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-100 text-slate-600 text-xs uppercase tracking-wider">
                                    <th className="p-3.5 font-semibold border-b border-slate-200">Fecha y Hora de Aceptación</th>
                                    <th className="p-3.5 font-semibold border-b border-slate-200">DNI</th>
                                    <th className="p-3.5 font-semibold border-b border-slate-200">Apellidos y Nombres</th>
                                    <th className="p-3.5 font-semibold border-b border-slate-200">Contacto</th>
                                    <th className="p-3.5 font-semibold border-b border-slate-200">Estado</th>
                                    <th className="p-3.5 font-semibold border-b border-slate-200">Firma</th>
                                    <th className="p-3.5 font-semibold border-b border-slate-200">Constancia</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredConsents.map((r, i) => {
                                    const dt = formatConsentDateTime(r.consent_accepted_at || r.created_at);
                                    return (
                                        <tr key={r.id || i} className="border-b border-slate-100 hover:bg-slate-50">
                                            <td className="p-3.5 text-xs whitespace-nowrap">
                                                <div className="font-bold text-slate-800">{dt.fecha}</div>
                                                <div className="text-slate-500">{dt.hora}</div>
                                            </td>
                                            <td className="p-3.5 text-sm font-semibold text-slate-700 whitespace-nowrap">{r.user_dni}</td>
                                            <td className="p-3.5 text-sm">
                                                <div className="font-semibold text-slate-800">{r.user_name}</div>
                                                <div className="text-xs text-slate-500">{r.user_position || '-'}</div>
                                            </td>
                                            <td className="p-3.5 text-xs text-slate-600">
                                                <div>{r.user_phone || '-'}</div>
                                                <div className="text-slate-400">{r.user_email || 'Sin correo'}</div>
                                            </td>
                                            <td className="p-3.5 whitespace-nowrap">
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                                                    <CheckCircle className="w-3.5 h-3.5" />
                                                    YO ACEPTO ({r.consent_version || DATA_CONSENT_VERSION})
                                                </span>
                                            </td>
                                            <td className="p-3">
                                                {r.user_signature ? (
                                                    <img
                                                        src={r.user_signature}
                                                        alt={`Firma de ${r.user_name}`}
                                                        className="h-10 max-w-[130px] object-contain border border-slate-200 rounded bg-white p-1"
                                                    />
                                                ) : (
                                                    <span className="text-xs text-slate-400">Sin firma</span>
                                                )}
                                            </td>
                                            <td className="p-3.5 whitespace-nowrap">
                                                <div className="inline-flex items-center gap-2">
                                                    {r.consent_drive_url ? (
                                                        <a
                                                            href={r.consent_drive_url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"
                                                            title="Ver Constancia PDF en Google Drive"
                                                        >
                                                            <ExternalLink className="w-3.5 h-3.5" /> Ver PDF
                                                        </a>
                                                    ) : (
                                                        <button
                                                            onClick={() => handleOpenConsentDrivePdf(r)}
                                                            disabled={uploadingConsentId === r.id}
                                                            className="inline-flex items-center gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-50"
                                                            title="Ver Constancia PDF en Google Drive"
                                                        >
                                                            {uploadingConsentId === r.id ? (
                                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                            ) : (
                                                                <ExternalLink className="w-3.5 h-3.5" />
                                                            )}
                                                            Ver PDF
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={() => handleDeleteConsent(r)}
                                                        disabled={deletingConsentKey === (String(r.user_dni || '').trim() || String(r.id || ''))}
                                                        className="inline-flex items-center gap-1 bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-50"
                                                        title="Eliminar Declaración Jurada"
                                                    >
                                                        {deletingConsentKey === (String(r.user_dni || '').trim() || String(r.id || '')) ? (
                                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                        ) : (
                                                            <Trash className="w-3.5 h-3.5" />
                                                        )}
                                                        Eliminar
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                                {filteredConsents.length === 0 && (
                                    <tr>
                                        <td colSpan={7} className="p-8 text-center text-slate-500">
                                            No hay declaraciones juradas registradas con los filtros seleccionados.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {!loading && activeTab === 'licencias' && (
                <LicenciaInternaManager />
            )}

            {/* Modal para Ver Evaluación Individual */}
            {viewingEvalDetail && (
                <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
                        <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                            <div>
                                <h3 className="text-lg font-black text-slate-800">{viewingEvalDetail.training_title}</h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {viewingEvalDetail.user_dni} — {viewingEvalDetail.user_name} ({viewingEvalDetail.user_position || '-'})
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                {isConduccionSeguraTraining(viewingEvalDetail.training_title) && (
                                    <button
                                        onClick={() => generatePrOp010Pdf(viewingEvalDetail, viewingLogoUrl, viewingSsomaSigUrl)}
                                        className="inline-flex items-center gap-1.5 bg-indigo-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-indigo-700"
                                    >
                                        <FileText className="w-3.5 h-3.5" />
                                        Exportar PDF PR-OP-010
                                    </button>
                                )}
                                <button
                                    onClick={() => setViewingEvalDetail(null)}
                                    className="p-1.5 text-slate-500 hover:bg-slate-200 rounded-lg"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>

                        <div className="p-5 overflow-y-auto space-y-4">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-sm">
                                <div>
                                    <span className="block text-[11px] font-bold uppercase text-slate-400">Fecha</span>
                                    <span className="font-bold text-slate-800">
                                        {viewingEvalDetail.created_at ? new Date(viewingEvalDetail.created_at).toLocaleDateString('es-PE') : '-'}
                                    </span>
                                </div>
                                <div>
                                    <span className="block text-[11px] font-bold uppercase text-slate-400">Área / Proyecto</span>
                                    <span className="font-bold text-slate-800">{viewingEvalDetail.workspace || 'RED VIAL 6'}</span>
                                </div>
                                <div>
                                    <span className="block text-[11px] font-bold uppercase text-slate-400">Nota</span>
                                    <span className="font-black text-slate-800">{viewingEvalDetail.score} / 20</span>
                                </div>
                                <div>
                                    <span className="block text-[11px] font-bold uppercase text-slate-400">Estado</span>
                                    <span className={`font-bold ${viewingEvalDetail.passed ? 'text-green-600' : 'text-red-600'}`}>
                                        {viewingEvalDetail.passed ? 'APROBADO' : 'DESAPROBADO'}
                                    </span>
                                </div>
                            </div>

                            {viewingEvalDetail.questions.map((q: any, idx: number) => {
                                const selectedOpt = q.options.find((o: any) => o.id == q.selectedOptionId);
                                const correctOpt = q.options.find((o: any) => o.is_correct === true || o.is_correct == 1);
                                const isCorrect = Boolean(selectedOpt && correctOpt && selectedOpt.id == correctOpt.id);
                                return (
                                    <div key={q.id} className={`p-4 rounded-xl border ${isCorrect ? 'border-green-200 bg-green-50/30' : 'border-red-200 bg-red-50/30'}`}>
                                        <div className="flex items-start justify-between gap-2 mb-2">
                                            <p className="font-bold text-sm text-slate-800">{idx + 1}. {q.question_text}</p>
                                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold shrink-0 ${isCorrect ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                                {isCorrect ? <CheckCircle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                                                {isCorrect ? 'Correcta' : 'Incorrecta'}
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-700">
                                            <span className="font-bold">Marcó:</span> {selectedOpt ? selectedOpt.option_text : 'No respondida'}
                                        </p>
                                        {!isCorrect && correctOpt && (
                                            <p className="text-xs text-green-700 mt-1">
                                                <span className="font-bold">Correcta:</span> {correctOpt.option_text}
                                            </p>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}
            {/* Modal para Ver / Imprimir Declaración Jurada de Uso de Datos */}
            {viewingConsent && (() => {
                const dt = formatConsentDateTime(viewingConsent.consent_accepted_at || viewingConsent.created_at);
                const textBody = (viewingConsent.consent_text && viewingConsent.consent_text.trim()) || DATA_CONSENT_FULL_TEXT;
                const paragraphs = textBody.split(/\n+/).filter((p: string) => p.trim().length > 0);
                return (
                    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                        <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden">
                            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50 gap-3">
                                <div>
                                    <h3 className="text-base sm:text-lg font-black text-slate-800">
                                        Constancia de Declaración Jurada — Uso de Datos
                                    </h3>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Registro #{viewingConsent.id || '-'} | {viewingConsent.user_dni} — {viewingConsent.user_name}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <button
                                        onClick={() => handleOpenConsentDrivePdf(viewingConsent)}
                                        disabled={uploadingConsentId === viewingConsent.id}
                                        className="inline-flex items-center gap-1.5 bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-emerald-700 disabled:opacity-50"
                                    >
                                        {uploadingConsentId === viewingConsent.id ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                            <ExternalLink className="w-3.5 h-3.5" />
                                        )}
                                        Ver PDF en Drive
                                    </button>
                                    <button
                                        onClick={() => setViewingConsent(null)}
                                        className="p-1.5 text-slate-500 hover:bg-slate-200 rounded-lg"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>
                            </div>

                            <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
                                <div className="border-2 border-slate-800 rounded-lg overflow-hidden">
                                    <div className="grid grid-cols-1 sm:grid-cols-4 bg-slate-100 border-b border-slate-800">
                                        <div className="sm:col-span-3 p-3 text-center sm:border-r border-slate-800">
                                            <p className="font-black text-xs sm:text-sm text-slate-900 leading-tight">{DATA_CONSENT_TITLE}</p>
                                            <p className="text-[11px] text-slate-600 mt-1">{DATA_CONSENT_SUBTITLE}</p>
                                        </div>
                                        <div className="p-2.5 flex flex-col justify-center items-center text-[11px] font-bold text-slate-800">
                                            <span>Código: DJ-SSOMA-DP</span>
                                            <span>Versión: {viewingConsent.consent_version || DATA_CONSENT_VERSION}</span>
                                        </div>
                                    </div>

                                    <div className="p-4 space-y-4">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                                            <div>
                                                <span className="text-slate-500 font-semibold block">Apellidos y Nombres:</span>
                                                <span className="font-bold text-slate-900">{viewingConsent.user_name}</span>
                                            </div>
                                            <div>
                                                <span className="text-slate-500 font-semibold block">Número de DNI:</span>
                                                <span className="font-bold text-slate-900">{viewingConsent.user_dni}</span>
                                            </div>
                                            <div>
                                                <span className="text-slate-500 font-semibold block">Puesto / Área:</span>
                                                <span className="font-semibold text-slate-800">{viewingConsent.user_position || '-'}</span>
                                            </div>
                                            <div>
                                                <span className="text-slate-500 font-semibold block">Número de Celular:</span>
                                                <span className="font-semibold text-slate-800">{viewingConsent.user_phone || '-'}</span>
                                            </div>
                                            <div>
                                                <span className="text-slate-500 font-semibold block">Correo Electrónico:</span>
                                                <span className="font-semibold text-slate-800">{viewingConsent.user_email || 'No registrado'}</span>
                                            </div>
                                            <div>
                                                <span className="text-slate-500 font-semibold block">Capacitación:</span>
                                                <span className="font-semibold text-slate-800">{viewingConsent.training_title || 'Ingreso general al portal'}</span>
                                            </div>
                                        </div>

                                        <div className="space-y-2.5 text-xs sm:text-sm text-slate-700 leading-relaxed border border-slate-200 rounded-lg p-4">
                                            {paragraphs.map((p: string, idx: number) => (
                                                <p key={idx}>{p}</p>
                                            ))}
                                        </div>

                                        <div className="bg-emerald-50 border-2 border-emerald-500 rounded-xl p-4">
                                            <div className="flex items-center gap-2 text-emerald-800 font-black text-sm mb-1.5">
                                                <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                                                <span>YO ACEPTO — AUTORIZACIÓN REGISTRADA EXPRESAMENTE</span>
                                            </div>
                                            <p className="text-xs text-slate-700 mb-3">{DATA_CONSENT_CHECKBOX_LABEL}</p>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2.5 border-t border-emerald-200 text-xs font-bold text-emerald-900">
                                                <div>Fecha de aceptación: <span className="font-black">{dt.fecha}</span></div>
                                                <div>Hora de aceptación: <span className="font-black">{dt.hora}</span></div>
                                            </div>
                                        </div>

                                        <div className="flex justify-center pt-2">
                                            <div className="border border-slate-300 rounded-xl p-4 w-72 text-center bg-white">
                                                {viewingConsent.user_signature ? (
                                                    <img
                                                        src={viewingConsent.user_signature}
                                                        alt={`Firma de ${viewingConsent.user_name}`}
                                                        className="h-20 mx-auto object-contain mb-2"
                                                    />
                                                ) : (
                                                    <div className="h-20 flex items-center justify-center text-xs text-slate-400 italic mb-2">
                                                        Sin firma digital
                                                    </div>
                                                )}
                                                <div className="border-t border-slate-500 pt-2">
                                                    <p className="text-xs font-bold text-slate-900">{viewingConsent.user_name}</p>
                                                    <p className="text-[11px] text-slate-600">DNI: {viewingConsent.user_dni}</p>
                                                    <p className="text-[10px] text-slate-400 mt-0.5">Firma Digital del Participante</p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })()}
        </div>
    );
}
