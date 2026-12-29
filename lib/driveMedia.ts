import { uploadToDrive } from '@/lib/googleDrive';

/**
 * Extrae el FILE_ID de cualquier enlace estándar de Google Drive.
 */
export function extractDriveFileId(url: string): string | null {
    if (!url || typeof url !== 'string') return null;
    const m1 = url.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
    if (m1) return m1[1];
    const m2 = url.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
    if (m2) return m2[1];
    return null;
}

/**
 * Convierte un enlace de Google Drive en URL directa renderizable en <img src="..." />.
 */
export function toDirectDriveImageUrl(url: string): string {
    const id = extractDriveFileId(url);
    if (!id) return url;
    return `https://lh3.googleusercontent.com/d/${id}`;
}

/**
 * Sube una cadena Base64 (`data:image/...;base64,...` o `data:application/pdf;base64,...`)
 * directamente a Google Drive y retorna el enlace público en Drive (evitando llenar Supabase).
 * Si el valor ya es una URL (http/https) o está vacío, lo retorna sin cambios.
 */
export async function uploadBase64ToDrive(
    value: string,
    folderName: string,
    fileNamePrefix: string
): Promise<string> {
    if (!value || typeof value !== 'string') return value || '';
    const trimmed = value.trim();
    if (!trimmed.startsWith('data:')) return trimmed;

    const match = trimmed.match(/^data:([^;]+);base64,(.+)$/s);
    if (!match) return trimmed;

    const mimeType = match[1].toLowerCase();
    const base64Data = match[2];
    const ext = mimeType.includes('png')
        ? 'png'
        : mimeType.includes('webp')
            ? 'webp'
            : mimeType.includes('pdf')
                ? 'pdf'
                : 'jpg';

    const safePrefix = String(fileNamePrefix || 'archivo')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .slice(0, 60);
    const fileName = `${safePrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`;

    try {
        const buffer = Buffer.from(base64Data, 'base64');
        const blob = new Blob([buffer], { type: mimeType });
        const file = new File([blob], fileName, { type: mimeType });

        const uploaded = await uploadToDrive(file, folderName, fileName);
        if (uploaded && !uploaded.error && uploaded.url) {
            return mimeType.startsWith('image/')
                ? toDirectDriveImageUrl(uploaded.url)
                : uploaded.url;
        }
        console.warn('uploadBase64ToDrive: fallo Drive, manteniendo original:', uploaded?.errorMessage);
        return trimmed;
    } catch (err: any) {
        console.warn('uploadBase64ToDrive: excepción subiendo a Drive:', err?.message || err);
        return trimmed;
    }
}

/**
 * Recorre un mapa de fotos ({ [key]: string | string[] }) y sube cualquier Base64 a Google Drive.
 */
export async function uploadBase64MapToDrive(
    input: Record<string, string | string[]>,
    folderName: string,
    prefix: string
): Promise<Record<string, string | string[]>> {
    const out: Record<string, string | string[]> = {};
    let idx = 0;
    for (const [key, val] of Object.entries(input || {})) {
        if (Array.isArray(val)) {
            const uploadedArr: string[] = [];
            for (const item of val) {
                idx++;
                uploadedArr.push(await uploadBase64ToDrive(String(item || ''), folderName, `${prefix}_${idx}`));
            }
            out[key] = uploadedArr;
        } else if (typeof val === 'string') {
            idx++;
            out[key] = await uploadBase64ToDrive(val, folderName, `${prefix}_${idx}`);
        } else {
            out[key] = val;
        }
    }
    return out;
}

/**
 * Descarga en memoria una URL de imagen de Google Drive (https://lh3.googleusercontent.com/d/...)
 * y la convierte temporalmente a Data URL Base64 solo cuando se regenera un Excel de inspección.
 */
export async function resolveDriveUrlToBase64(value: string): Promise<string> {
    if (!value || typeof value !== 'string') return value || '';
    const trimmed = value.trim();
    if (trimmed.startsWith('data:') || !/^https?:\/\//i.test(trimmed)) return trimmed;

    const fetchUrl = trimmed.includes('drive.google.com')
        ? toDirectDriveImageUrl(trimmed)
        : trimmed;

    try {
        const res = await fetch(fetchUrl, { redirect: 'follow' });
        if (!res.ok) return trimmed;
        const ct = res.headers.get('content-type') || 'image/jpeg';
        if (!ct.startsWith('image/')) return trimmed;
        const buf = Buffer.from(await res.arrayBuffer());
        return `data:${ct.split(';')[0]};base64,${buf.toString('base64')}`;
    } catch {
        return trimmed;
    }
}

/**
 * Hidrata en memoria un mapa de fotos ({ [key]: url | url[] }) o un string JSON de evidencias
 * convirtiendo las URLs de Google Drive a Base64 para ExcelJS sin guardarlas en Supabase.
 */
export async function resolveDriveMapToBase64(
    input: Record<string, any> | null | undefined
): Promise<Record<string, any> | null> {
    if (!input || typeof input !== 'object') return input ?? null;
    const out: Record<string, any> = {};
    for (const [key, val] of Object.entries(input)) {
        if (Array.isArray(val)) {
            out[key] = await Promise.all(val.map((item) => resolveDriveUrlToBase64(String(item || ''))));
        } else if (typeof val === 'string') {
            out[key] = await resolveDriveUrlToBase64(val);
        } else {
            out[key] = val;
        }
    }
    return out;
}

export async function resolveDriveEvidenceToBase64(evidence: string | null | undefined): Promise<string> {
    if (!evidence || typeof evidence !== 'string') return evidence || '';
    const trimmed = evidence.trim();
    if (trimmed.startsWith('{')) {
        try {
            const parsed = JSON.parse(trimmed);
            const hydrated = await resolveDriveMapToBase64(parsed);
            return JSON.stringify(hydrated || parsed);
        } catch {
            return trimmed;
        }
    }
    return resolveDriveUrlToBase64(trimmed);
}

