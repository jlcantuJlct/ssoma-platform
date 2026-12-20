export const DATA_CONSENT_VERSION = 'v1.0';

export const DATA_CONSENT_TITLE =
    'DECLARACIÓN JURADA DE AUTORIZACIÓN Y CONSENTIMIENTO DE USO DE DATOS PERSONALES';

export const DATA_CONSENT_SUBTITLE = 'Portal de Formaciones — SCHOOL SSOMA';

export const DATA_CONSENT_PARAGRAPHS: string[] = [
    'Declaro bajo juramento que autorizo de manera libre, previa, expresa, inequívoca e informada al Portal de Formaciones SCHOOL SSOMA para recolectar, almacenar y tratar mis datos personales proporcionados en esta plataforma, tales como: Número de DNI, Apellidos y Nombres, Puesto / Área de trabajo, Número de Celular, Correo Electrónico y Firma Digital.',
    'Comprendo y acepto expresamente que dichos datos personales serán utilizados única y exclusivamente para gestionar mi registro, asistencia, evaluaciones, certificaciones, comunicaciones e información relacionada con las formaciones y capacitaciones del Portal de Formaciones SCHOOL SSOMA, en cumplimiento de la Ley N.° 29733 (Ley de Protección de Datos Personales) y su reglamento.',
    'Asimismo, dejo constancia de que esta declaración jurada de aceptación quedará registrada y archivada dentro de la plataforma junto con la fecha, hora exacta y mi firma digital como respaldo verificable de mi autorización.'
];

export const DATA_CONSENT_FULL_TEXT = DATA_CONSENT_PARAGRAPHS.join('\n\n');

export const DATA_CONSENT_CHECKBOX_LABEL =
    'YO ACEPTO la presente Declaración Jurada y autorizo que mis datos personales (DNI, nombres, puesto, número telefónico, correo electrónico y firma) sean utilizados únicamente para información y gestión de las formaciones del portal SCHOOL SSOMA.';

export function formatConsentDateTime(isoString?: string | null): {
    fecha: string;
    hora: string;
    full: string;
} {
    if (!isoString) {
        return { fecha: '-', hora: '-', full: '-' };
    }
    const date = new Date(isoString);
    if (isNaN(date.getTime())) {
        return { fecha: '-', hora: '-', full: String(isoString) };
    }
    try {
        const fecha = date.toLocaleDateString('es-PE', {
            timeZone: 'America/Lima',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        });
        const hora = date.toLocaleTimeString('es-PE', {
            timeZone: 'America/Lima',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true,
        });
        return { fecha, hora, full: `${fecha} — ${hora}` };
    } catch {
        const fecha = date.toLocaleDateString('es-PE');
        const hora = date.toLocaleTimeString('es-PE');
        return { fecha, hora, full: `${fecha} — ${hora}` };
    }
}
