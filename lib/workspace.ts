import { NextRequest } from 'next/server';

/**
 * Extrae el espacio de trabajo activo de una solicitud API
 * Prioridad:
 * 1. Query param ?workspace=...
 * 2. Cookie 'ssoma_workspace'
 * 3. Header 'cookie'
 * 4. Por defecto: 'Red Vial 6'
 */
export function getRequestWorkspace(req?: NextRequest | Request | null): string {
    if (!req) return 'Red Vial 6';

    try {
        if ('nextUrl' in req && req.nextUrl?.searchParams) {
            const param = req.nextUrl.searchParams.get('workspace');
            if (param && param.trim()) return param.trim();
        }

        if ('cookies' in req && typeof (req as any).cookies?.get === 'function') {
            const cookieVal = (req as any).cookies.get('ssoma_workspace')?.value;
            if (cookieVal) return decodeURIComponent(cookieVal).trim();
        }

        const cookieHeader = req.headers?.get('cookie') || '';
        const match = cookieHeader.match(/ssoma_workspace=([^;]+)/);
        if (match && match[1]) {
            return decodeURIComponent(match[1]).trim();
        }
    } catch (e) {
        console.warn('Error reading workspace from request:', e);
    }

    return 'Red Vial 6';
}

export const AVAILABLE_YEARS = [2026, 2027, 2028] as const;
export const DEFAULT_YEAR = 2026;

/**
 * Extrae el año de gestión activo de una solicitud API
 * Prioridad:
 * 1. Query param ?year=...
 * 2. Cookie 'ssoma_year'
 * 3. Header 'cookie'
 * 4. Por defecto: 2026
 */
export function getRequestYear(req?: NextRequest | Request | null): number {
    if (!req) return DEFAULT_YEAR;

    try {
        if ('nextUrl' in req && req.nextUrl?.searchParams) {
            const param = req.nextUrl.searchParams.get('year');
            const parsed = param ? parseInt(param, 10) : NaN;
            if (!isNaN(parsed) && parsed >= 2020 && parsed <= 2050) return parsed;
        }

        if ('cookies' in req && typeof (req as any).cookies?.get === 'function') {
            const cookieVal = (req as any).cookies.get('ssoma_year')?.value;
            const parsed = cookieVal ? parseInt(cookieVal, 10) : NaN;
            if (!isNaN(parsed) && parsed >= 2020 && parsed <= 2050) return parsed;
        }

        const cookieHeader = req.headers?.get('cookie') || '';
        const match = cookieHeader.match(/ssoma_year=(\d{4})/);
        if (match && match[1]) {
            const parsed = parseInt(match[1], 10);
            if (!isNaN(parsed) && parsed >= 2020 && parsed <= 2050) return parsed;
        }
    } catch (e) {
        console.warn('Error reading year from request:', e);
    }

    return DEFAULT_YEAR;
}

/**
 * Indica si el usuario solicitó explícitamente ver información histórica del año anterior
 * mientras trabaja en un año nuevo (ej. ver 2026 estando en 2027).
 */
export function getRequestIncludePreviousYear(req?: NextRequest | Request | null): boolean {
    if (!req) return false;
    try {
        if ('nextUrl' in req && req.nextUrl?.searchParams) {
            const p = req.nextUrl.searchParams.get('includePreviousYear');
            if (p === '1' || p === 'true') return true;
            if (p === '0' || p === 'false') return false;
        }
        if ('cookies' in req && typeof (req as any).cookies?.get === 'function') {
            const c = (req as any).cookies.get('ssoma_show_prev_year')?.value;
            if (c === '1' || c === 'true') return true;
        }
        const cookieHeader = req.headers?.get('cookie') || '';
        if (/ssoma_show_prev_year=(1|true)/i.test(cookieHeader)) return true;
    } catch (e) {}
    return false;
}

const DEFAULT_DATE_FIELDS = [
    'date',
    'fecha',
    'issue_date',
    'issueDate',
    'fecha_emision',
    'fecha_inspeccion',
    'fecha_acta',
    'fecha_entrega',
    'fecha_evaluacion',
    'fecha_monitoreo',
    'period',
    'month',
    'created_at',
    'createdAt',
];

function extractYearFromValue(val: any): number | null {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number' && val >= 2020 && val <= 2050) return Math.trunc(val);
    if (val instanceof Date && !isNaN(val.getTime())) {
        const y = val.getFullYear();
        return y >= 2020 && y <= 2050 ? y : null;
    }
    const str = String(val).trim();
    if (!str) return null;
    // Match YYYY-MM-DD or YYYY/MM/DD or YYYY-MM
    const iso = str.match(/\b(20[2-4]\d)[-/]\d{1,2}/);
    if (iso) return parseInt(iso[1], 10);
    // Match DD/MM/YYYY or DD-MM-YYYY
    const pe = str.match(/\b\d{1,2}[-/]\d{1,2}[-/](20[2-4]\d)\b/);
    if (pe) return parseInt(pe[1], 10);
    // Match standalone 4-digit year
    const anyYear = str.match(/\b(20[2-4]\d)\b/);
    if (anyYear) return parseInt(anyYear[1], 10);
    return null;
}

export function extractRecordYear(record: any, preferredFields?: string[]): number | null {
    if (!record || typeof record !== 'object') return null;
    if (record.year !== undefined) {
        const y = extractYearFromValue(record.year);
        if (y) return y;
    }
    if (record.anio !== undefined) {
        const y = extractYearFromValue(record.anio);
        if (y) return y;
    }
    const fields = preferredFields ? [...preferredFields, ...DEFAULT_DATE_FIELDS] : DEFAULT_DATE_FIELDS;
    for (const f of fields) {
        if (record[f] !== undefined && record[f] !== null && record[f] !== '') {
            const y = extractYearFromValue(record[f]);
            if (y) return y;
        }
    }
    return null;
}

/**
 * Filtra una lista de registros estrictamente por el año de gestión activo (ssoma_year).
 * Si el usuario activó la consulta histórica del año anterior (ssoma_show_prev_year=1),
 * incluye también los registros de (activeYear - 1) etiquetados con _fromPreviousYear: true.
 */
export function filterRecordsByRequestYear<T extends Record<string, any>>(
    records: T[],
    req?: NextRequest | Request | null,
    preferredFields?: string[]
): T[] {
    if (!Array.isArray(records)) return [];
    const activeYear = getRequestYear(req);
    const includePrev = activeYear > 2026 && getRequestIncludePreviousYear(req);

    const out: T[] = [];
    for (const rec of records) {
        const recYear = extractRecordYear(rec, preferredFields) ?? DEFAULT_YEAR;
        if (recYear === activeYear) {
            out.push(rec);
        } else if (includePrev && recYear === activeYear - 1) {
            out.push({ ...rec, _fromPreviousYear: true, _recordYear: recYear });
        }
    }
    return out;
}
