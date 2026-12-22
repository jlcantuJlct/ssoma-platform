export interface ApprovedTrainingItem {
    training_id?: number;
    title: string;
    score: number;
    date: string;
}

export interface RequirementStatus {
    id: string;
    label: string;
    completed: boolean;
    matchedTitle?: string;
    score?: number;
    date?: string;
}

export interface LicenseTrainingEvaluation {
    approved_trainings: ApprovedTrainingItem[];
    requirements: RequirementStatus[];
    missing_trainings: string[];
    can_generate_license: boolean;
}

export const REQUIRED_LICENSE_TRAININGS: {
    id: string;
    label: string;
    matches: (normalizedTitle: string) => boolean;
}[] = [
    {
        id: 'induccion_hombre_nuevo',
        label: 'Inducción hombre nuevo - inducción de seguridad',
        matches: (t) =>
            t.includes('induccion') &&
            (t.includes('hombre nuevo') || t.includes('seguridad')),
    },
    {
        id: 'conduccion_operacion_segura',
        label: 'Conducción y Operación Segura – Manejo defensivo para obtener licencia',
        matches: (t) =>
            (t.includes('conduccion') && t.includes('operacion segura')) ||
            (t.includes('manejo defensivo') && t.includes('obtener licencia')) ||
            (t.includes('conduccion') && t.includes('obtener licencia')),
    },
    {
        id: 'ats_conduccion',
        label: 'ATS Análisis seguro de trabajo para conducción de vehículos',
        matches: (t) =>
            t.includes('ats') ||
            (t.includes('analisis seguro') &&
                (t.includes('conduccion') || t.includes('vehiculo') || t.includes('trabajo'))),
    },
    {
        id: 'manejo_defensivo',
        label: 'Manejo defensivo',
        matches: (t) =>
            t.includes('manejo defensivo') &&
            !t.includes('obtener licencia') &&
            !t.includes('operacion segura'),
    },
];

export function normalizeText(str?: string | null): string {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function isPassedResult(val: any): boolean {
    if (val === true || val === 1) return true;
    const s = String(val ?? '').trim().toLowerCase();
    return s === 'true' || s === '1' || s === 't' || s === 'yes';
}

function formatResultDate(val: any): string {
    if (!val) return '';
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    return d.toLocaleDateString('es-PE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });
}

/**
 * Matches passed virtual_training_results rows belonging to a specific worker (by DNI or normalized name)
 * and evaluates the 4 mandatory trainings required before generating an internal license.
 */
export function evaluateWorkerLicenseTrainings(
    worker: { dni?: string | null; apellidos_nombres?: string | null },
    allPassedRows: any[]
): LicenseTrainingEvaluation {
    const cleanDni = String(worker.dni || '').replace(/[^0-9]/g, '').trim();
    const normWorkerName = normalizeText(worker.apellidos_nombres);

    const matchedRows = (allPassedRows || []).filter((row) => {
        if (!isPassedResult(row.passed)) return false;

        const rowDni = String(row.user_dni || '').replace(/[^0-9]/g, '').trim();
        const rowNameRaw = String(row.user_name || '');
        const normRowName = normalizeText(rowNameRaw.replace(/^\d+\s*-\s*/, ''));

        if (cleanDni && rowDni && rowDni === cleanDni) return true;
        if (cleanDni && rowNameRaw.includes(cleanDni)) return true;
        if (normWorkerName && normRowName && normWorkerName === normRowName) return true;
        return false;
    });

    // Deduplicate by normalized training title (keeping highest score / latest attempt)
    const uniqueByTitle = new Map<string, ApprovedTrainingItem>();
    for (const row of matchedRows) {
        const title = String(row.training_title || row.title || '').trim();
        if (!title) continue;
        const key = normalizeText(title);
        const item: ApprovedTrainingItem = {
            training_id: row.training_id ? Number(row.training_id) : undefined,
            title,
            score: Number(row.score || 0),
            date: formatResultDate(row.created_at),
        };
        const existing = uniqueByTitle.get(key);
        if (!existing || item.score > existing.score) {
            uniqueByTitle.set(key, item);
        }
    }

    const approved_trainings = Array.from(uniqueByTitle.values());

    const requirements: RequirementStatus[] = REQUIRED_LICENSE_TRAININGS.map((req) => {
        const found = approved_trainings.find((t) => req.matches(normalizeText(t.title)));
        return {
            id: req.id,
            label: req.label,
            completed: Boolean(found),
            matchedTitle: found?.title,
            score: found?.score,
            date: found?.date,
        };
    });

    const missing_trainings = requirements
        .filter((r) => !r.completed)
        .map((r) => r.label);

    return {
        approved_trainings,
        requirements,
        missing_trainings,
        can_generate_license: missing_trainings.length === 0,
    };
}

/**
 * Determina si el trabajador corresponde al perfil de Conductor u Operador
 * (ya sea por su cargo/puesto o porque ha llevado cursos de conducción/manejo defensivo).
 */
export function isConductorOrOperador(
    role?: string | null,
    courseTitles: string[] = []
): boolean {
    const r = normalizeText(role);
    const driverKeywords = [
        'conductor',
        'chofer',
        'operador',
        'volquete',
        'camion',
        'camioneta',
        'maquinaria',
        'grua',
        'excavadora',
        'retroexcavadora',
        'cargador',
        'tractor',
        'motoniveladora',
        'rodillo',
        'cisterna',
        'transporte',
        'vehiculo',
    ];
    if (r && driverKeywords.some((kw) => r.includes(kw))) {
        return true;
    }

    // También aplica si llevó alguno de los 3 cursos de conducción/operación segura
    const drivingReqs = REQUIRED_LICENSE_TRAININGS.filter((req) => req.id !== 'induccion_hombre_nuevo');
    for (const title of courseTitles) {
        const norm = normalizeText(title);
        if (norm && drivingReqs.some((req) => req.matches(norm))) {
            return true;
        }
    }
    return false;
}
