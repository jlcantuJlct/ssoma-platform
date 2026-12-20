import jsPDF from 'jspdf';
import {
    DATA_CONSENT_CHECKBOX_LABEL,
    DATA_CONSENT_FULL_TEXT,
    DATA_CONSENT_SUBTITLE,
    DATA_CONSENT_TITLE,
    DATA_CONSENT_VERSION,
    formatConsentDateTime,
} from '@/lib/dataConsent';

export interface ConsentRecord {
    id?: number | string;
    user_name: string;
    user_dni: string;
    user_position?: string;
    user_phone?: string;
    user_email?: string;
    user_signature?: string;
    training_title?: string;
    workspace?: string;
    consent_accepted?: number | boolean;
    consent_accepted_at?: string;
    consent_version?: string;
    consent_text?: string;
    consent_drive_url?: string;
    created_at?: string;
}

export function buildConsentPdf(record: ConsentRecord): { doc: jsPDF; filename: string } {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    const contentW = pageWidth - margin * 2;

    const acceptedIso = record.consent_accepted_at || record.created_at || '';
    const dt = formatConsentDateTime(acceptedIso);
    const consentVersion = record.consent_version || DATA_CONSENT_VERSION;
    const declarationBody = (record.consent_text && record.consent_text.trim()) || DATA_CONSENT_FULL_TEXT;
    const isAccepted =
        record.consent_accepted === true ||
        record.consent_accepted === 1 ||
        String(record.consent_accepted) === '1';

    let y = 14;

    // --- 1. Header Box ---
    const hdrH = 22;
    const codeW = 38;
    const titleW = contentW - codeW;

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.4);
    doc.setFillColor(248, 250, 252);
    doc.rect(margin, y, contentW, hdrH, 'FD');
    doc.line(margin + titleW, y, margin + titleW, y + hdrH);
    doc.line(margin + titleW, y + hdrH / 2, margin + contentW, y + hdrH / 2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(30, 41, 59);
    const titleLines = doc.splitTextToSize(DATA_CONSENT_TITLE, titleW - 8);
    doc.text(titleLines, margin + titleW / 2, y + 8, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(DATA_CONSENT_SUBTITLE, margin + titleW / 2, y + 18.5, { align: 'center' });

    const codeX = margin + titleW;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('Código: DJ-SSOMA-DP', codeX + codeW / 2, y + 7, { align: 'center' });
    doc.text(`Versión: ${consentVersion}`, codeX + codeW / 2, y + 17.5, { align: 'center' });

    y += hdrH + 7;

    // --- 2. Datos del Participante ---
    doc.setFillColor(55, 48, 163);
    doc.rect(margin, y, contentW, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text('1. DATOS DEL PARTICIPANTE / TITULAR DE LOS DATOS', margin + 3, y + 4.8);
    y += 7;

    const rows: Array<[string, string, string, string]> = [
        ['Apellidos y Nombres:', record.user_name || '-', 'N.° de DNI:', record.user_dni || '-'],
        ['Puesto / Área:', record.user_position || '-', 'N.° de Celular:', record.user_phone || '-'],
        ['Correo Electrónico:', record.user_email || 'No registrado', 'Proyecto / Sede:', record.workspace || 'Red Vial 6'],
        ['Capacitación:', record.training_title || 'Ingreso general al portal', 'N.° de Registro:', record.id ? `#${record.id}` : '-'],
    ];

    const col1W = 36;
    const col2W = 66;
    const col3W = 32;
    const col4W = contentW - col1W - col2W - col3W;

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.25);

    rows.forEach(([l1, v1, l2, v2]) => {
        const rowH = 8;
        doc.setFillColor(241, 245, 249);
        doc.rect(margin, y, col1W, rowH, 'FD');
        doc.rect(margin + col1W, y, col2W, rowH, 'S');
        doc.rect(margin + col1W + col2W, y, col3W, rowH, 'FD');
        doc.rect(margin + col1W + col2W + col3W, y, col4W, rowH, 'S');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(30, 41, 59);
        doc.text(l1, margin + 2, y + 5.2);
        doc.text(l2, margin + col1W + col2W + 2, y + 5.2);

        doc.setFont('helvetica', 'normal');
        doc.setTextColor(15, 23, 42);
        const v1Trunc = doc.splitTextToSize(String(v1), col2W - 4)[0] || '-';
        const v2Trunc = doc.splitTextToSize(String(v2), col4W - 4)[0] || '-';
        doc.text(v1Trunc, margin + col1W + 2, y + 5.2);
        doc.text(v2Trunc, margin + col1W + col2W + col3W + 2, y + 5.2);

        y += rowH;
    });

    y += 7;

    // --- 3. Texto de la Declaración Jurada ---
    doc.setFillColor(55, 48, 163);
    doc.rect(margin, y, contentW, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text('2. DECLARACIÓN JURADA Y FINALIDAD DEL TRATAMIENTO DE DATOS', margin + 3, y + 4.8);
    y += 7;

    const paragraphs = declarationBody.split(/\n+/).filter((p) => p.trim().length > 0);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const wrappedBlocks = paragraphs.map((p) => doc.splitTextToSize(p.trim(), contentW - 8));
    const totalLines = wrappedBlocks.reduce((acc, b) => acc + b.length, 0);
    const textBoxH = Math.max(40, totalLines * 4.7 + (paragraphs.length - 1) * 3 + 10);

    doc.setDrawColor(148, 163, 184);
    doc.setFillColor(255, 255, 255);
    doc.rect(margin, y, contentW, textBoxH, 'FD');

    let textY = y + 6.5;
    doc.setTextColor(30, 41, 59);
    wrappedBlocks.forEach((lines, idx) => {
        doc.text(lines, margin + 4, textY);
        textY += lines.length * 4.7 + (idx < wrappedBlocks.length - 1 ? 3 : 0);
    });

    y += textBoxH + 7;

    // --- 4. Constancia de Aceptación Expresa (YO ACEPTO + Fecha + Hora) ---
    doc.setFillColor(22, 101, 52);
    doc.rect(margin, y, contentW, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text('3. CONSTANCIA DE ACEPTACIÓN EXPRESA', margin + 3, y + 4.8);
    y += 7;

    const acceptBoxH = 38;
    doc.setDrawColor(22, 163, 74);
    doc.setLineWidth(0.4);
    doc.setFillColor(240, 253, 244);
    doc.rect(margin, y, contentW, acceptBoxH, 'FD');

    // Checkbox graphic
    doc.setDrawColor(22, 101, 52);
    doc.setFillColor(22, 163, 74);
    doc.rect(margin + 5, y + 5, 5.5, 5.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text(isAccepted ? 'X' : ' ', margin + 6.7, y + 9.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(21, 128, 61);
    doc.text(
        isAccepted ? 'YO ACEPTO — AUTORIZACIÓN OTORGADA EXPRESAMENTE' : 'PENDIENTE DE REGISTRO DE ACEPTACIÓN',
        margin + 13,
        y + 9
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(30, 41, 59);
    const cbLines = doc.splitTextToSize(DATA_CONSENT_CHECKBOX_LABEL, contentW - 10);
    doc.text(cbLines, margin + 5, y + 15);

    // Date and Time stamp row inside acceptance box
    const stampY = y + 27;
    doc.setDrawColor(134, 239, 172);
    doc.line(margin + 4, stampY - 2, margin + contentW - 4, stampY - 2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(20, 83, 45);
    doc.text(`Fecha de aceptación: ${dt.fecha}`, margin + 5, stampY + 4);
    doc.text(`Hora de aceptación: ${dt.hora}`, margin + contentW / 2 - 5, stampY + 4);
    doc.text(`Versión: ${consentVersion}`, margin + contentW - 5, stampY + 4, { align: 'right' });

    y += acceptBoxH + 10;

    // --- 5. Firma Digital del Participante ---
    const sigBoxW = 92;
    const sigBoxH = 44;
    const sigX = margin + (contentW - sigBoxW) / 2;

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.setFillColor(255, 255, 255);
    doc.rect(sigX, y, sigBoxW, sigBoxH, 'FD');

    if (record.user_signature && record.user_signature.startsWith('data:image/')) {
        try {
            const ext = record.user_signature.includes('image/jpeg') ? 'JPEG' : 'PNG';
            doc.addImage(record.user_signature, ext, sigX + 10, y + 3, sigBoxW - 20, 22);
        } catch {}
    } else {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text('Sin firma digital registrada', sigX + sigBoxW / 2, y + 15, { align: 'center' });
    }

    doc.setDrawColor(51, 65, 85);
    doc.line(sigX + 8, y + 27, sigX + sigBoxW - 8, y + 27);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(record.user_name || '-', sigX + sigBoxW / 2, y + 32, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`DNI: ${record.user_dni || '-'}`, sigX + sigBoxW / 2, y + 36.5, { align: 'center' });
    doc.text('Firma Digital del Participante', sigX + sigBoxW / 2, y + 41, { align: 'center' });

    // --- Footer ---
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
        `Documento generado electrónicamente desde SCHOOL SSOMA — Registro #${record.id || '-'} | Aceptado: ${dt.full}`,
        pageWidth / 2,
        pageHeight - 10,
        { align: 'center' }
    );

    const safeDni = (record.user_dni || 'SIN_DNI').replace(/[^0-9A-Za-z_-]/g, '');
    const safeName = (record.user_name || 'PARTICIPANTE')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^0-9A-Za-z_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40);
    const filename = `Declaracion_Jurada_Datos_${safeDni}_${safeName}_${record.id || 'reg'}.pdf`;

    return { doc, filename };
}

export function generateConsentPdfBlob(record: ConsentRecord): { blob: Blob; filename: string } {
    const { doc, filename } = buildConsentPdf(record);
    const blob = doc.output('blob');
    return { blob, filename };
}

export function generateConsentPdf(
    record: ConsentRecord,
    mode: 'save' | 'print' = 'save'
) {
    const { doc, filename } = buildConsentPdf(record);

    if (mode === 'print') {
        doc.autoPrint();
        const blobUrl = doc.output('bloburl');
        window.open(blobUrl, '_blank');
    } else {
        doc.save(filename);
    }
}
