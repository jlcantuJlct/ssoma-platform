export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';
import ExcelJS from 'exceljs';
import db from '@/lib/db';
import { getRequestWorkspace } from '@/lib/workspace';
import { ensureRegistrationsTable } from '../registrations/route';
import { resolveDriveUrlToBase64 } from '@/lib/driveMedia';

const TEMPLATE_RELATIVE_PATH = path.join(
    'public',
    'templates',
    'digital',
    'F-SIG-056 Reg. Ind, Capac, Entren, Sim. Emerg. y otros V. 02 07.11.2022.xlsx'
);

const SSOMA_SIGNATURE_RELATIVE_PATH = path.join(
    'public',
    'templates',
    'digital',
    'Firma y Sello JCTB .png'
);

const OFFICIAL_LOGO_RELATIVE_PATH = path.join('public', 'logo_internas.jpg');

function normalizeText(value: string): string {
    return (value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .trim();
}

function formatProjectName(workspace: string): string {
    const norm = normalizeText(workspace);
    if (norm.includes('RED VIAL')) {
        return 'RED VIAL 6';
    }
    return workspace ? workspace.toUpperCase().trim() : 'RED VIAL 6';
}

function cleanWorkerName(rawName: string): string {
    return (rawName || '').replace(/^\d+\s*-\s*/, '').trim().toUpperCase();
}

function toLocalIsoDate(dateValue: string | Date): string {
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
}

export async function GET(req: NextRequest) {
    try {
        await ensureRegistrationsTable();
        try { await db.execute('ALTER TABLE virtual_training_results ADD COLUMN user_signature TEXT'); } catch (e) {}

        const workspace = getRequestWorkspace(req);
        const { searchParams } = new URL(req.url);
        const trainingId = searchParams.get('trainingId');
        const date = searchParams.get('date'); // YYYY-MM-DD
        const requestedEventType = (searchParams.get('eventType') || 'auto').toLowerCase();
        const customTopic = searchParams.get('tema') || '';
        const customTrainer = searchParams.get('capacitador') || 'Jose Luis Cancino Tueros';
        const outputFormat = (searchParams.get('format') || 'xlsx').toLowerCase();

        const templatePath = path.join(process.cwd(), TEMPLATE_RELATIVE_PATH);
        if (!fs.existsSync(templatePath)) {
            return NextResponse.json(
                { success: false, error: `No se encontró la plantilla F-SIG-056 en ${TEMPLATE_RELATIVE_PATH}` },
                { status: 404 }
            );
        }

        // 1. Fetch registrations (used for signature lookup and fallback if no passed exams yet)
        let regQuery = `
            SELECT *
            FROM virtual_training_registrations
            WHERE workspace = ?
        `;
        const regParams: any[] = [workspace];
        if (trainingId && trainingId !== 'all') {
            regQuery += ` AND training_id = ?`;
            regParams.push(trainingId);
        }
        regQuery += ` ORDER BY created_at ASC, id ASC`;

        let allRegistrations = await db.fetchAll(regQuery, regParams);
        // Also keep a map of latest non-empty signature per DNI/Name (prioritizing current workspace)
        const allWorkspaceRegs = await db.fetchAll(
            `SELECT user_dni, user_name, user_signature
             FROM virtual_training_registrations
             WHERE user_signature IS NOT NULL AND user_signature != ''
             ORDER BY CASE WHEN workspace = ? THEN 0 ELSE 1 END, id DESC`,
            [workspace]
        );
        const signatureByDni = new Map<string, string>();
        const signatureByName = new Map<string, string>();
        for (const r of allWorkspaceRegs) {
            if (r.user_signature && String(r.user_signature).trim()) {
                const dniKey = String(r.user_dni || '').trim();
                const nameKey = cleanWorkerName(r.user_name || '');
                if (dniKey && !signatureByDni.has(dniKey)) signatureByDni.set(dniKey, String(r.user_signature).trim());
                if (nameKey && !signatureByName.has(nameKey)) signatureByName.set(nameKey, String(r.user_signature).trim());
            }
        }

        // 2. Fetch PASSED exam results ordered chronologically (first to pass -> Row 1)
        let resQuery = `
            SELECT r.*, t.title as training_title
            FROM virtual_training_results r
            JOIN virtual_trainings t ON r.training_id = t.id
            WHERE (r.workspace = ? OR r.workspace IS NULL OR t.workspace = ?)
        `;
        const resParams: any[] = [workspace, workspace];
        if (trainingId && trainingId !== 'all') {
            resQuery += ` AND r.training_id = ?`;
            resParams.push(trainingId);
        }
        resQuery += ` ORDER BY r.created_at ASC, r.id ASC`;

        const rawResults = await db.fetchAll(resQuery, resParams);
        let passedResults = rawResults.filter(
            (r: any) => r.passed === true || r.passed === 1 || r.passed === '1' || r.passed === 'true'
        );

        if (date) {
            passedResults = passedResults.filter((r: any) => toLocalIsoDate(r.created_at) === date);
            allRegistrations = allRegistrations.filter((r: any) => toLocalIsoDate(r.created_at) === date);
        }

        // Never mix different trainings / inductions in the same F-SIG-056 attendance register
        if (!trainingId || trainingId === 'all') {
            const distinctTrainingIds = new Set(
                passedResults.map((r: any) => String(r.training_id || '')).filter(Boolean)
            );
            if (distinctTrainingIds.size > 1) {
                return NextResponse.json(
                    {
                        success: false,
                        error: 'No se pueden mezclar distintas capacitaciones o inducciones en un mismo registro F-SIG-056. Selecciona una Capacitación específica o usa el botón de descarga en la fila correspondiente.',
                    },
                    { status: 400 }
                );
            }
        }

        // Build final participant list:
        // Strictly workers who finished and PASSED the evaluation, ordered chronologically.
        const participants: Array<{
            user_name: string;
            user_dni: string;
            user_position: string;
            user_signature: string;
            training_title: string;
            created_at: string;
            score?: number;
        }> = [];

        const seenKeys = new Set<string>();

        for (const r of passedResults) {
            const cleanName = cleanWorkerName(r.user_name || '');
            const dni = String(r.user_dni || '').trim();
            const dedupKey = dni || cleanName;
            if (dedupKey && seenKeys.has(dedupKey)) continue;
            if (dedupKey) seenKeys.add(dedupKey);

            const sig =
                (r.user_signature && String(r.user_signature).trim()) ||
                (dni ? signatureByDni.get(dni) : '') ||
                (cleanName ? signatureByName.get(cleanName) : '') ||
                '';

            participants.push({
                user_name: cleanName,
                user_dni: dni,
                user_position: r.user_position || '',
                user_signature: sig,
                training_title: r.training_title || '',
                created_at: r.created_at,
                score: r.score,
            });
        }

        // Hydrate any Google Drive / HTTP signature URLs to Base64 data URLs so both Excel and PDF render them reliably
        await Promise.all(
            participants.map(async (p) => {
                if (p.user_signature && /^https?:\/\//i.test(p.user_signature)) {
                    p.user_signature = await resolveDriveUrlToBase64(p.user_signature);
                }
            })
        );

        // Resolve Tema (training title selected)
        let topicTitle = customTopic;
        if (!topicTitle && trainingId && trainingId !== 'all') {
            const training = await db.fetchOne('SELECT title FROM virtual_trainings WHERE id = ?', [trainingId]);
            if (training?.title) topicTitle = training.title;
        }
        if (!topicTitle) {
            const firstWithTitle = participants.find((p) => p.training_title);
            topicTitle = firstWithTitle?.training_title || 'Capacitación Virtual - SCHOOL SSOMA';
        }

        // Auto-detect Tipo de Evento based on topic:
        // "Inducción de hombre nuevo" (or any Inducción) -> induccion (2 horas)
        // Other trainings -> capacitacion (1 hora)
        const normalizedTopic = normalizeText(topicTitle);
        const isInductionTopic =
            normalizedTopic.includes('INDUCCION DE HOMBRE NUEVO') ||
            normalizedTopic.includes('INDUCCION');

        const effectiveEventType =
            requestedEventType === 'auto' || !requestedEventType
                ? (isInductionTopic ? 'induccion' : 'capacitacion')
                : requestedEventType;

        const totalHoursText = effectiveEventType === 'induccion' ? '2 horas' : '1 hora';

        const wb = new ExcelJS.Workbook();
        await wb.xlsx.readFile(templatePath);
        const ws = wb.worksheets[0];

        // Load official CASA logo (public/logo_internas.jpg)
        const officialLogoPath = path.join(process.cwd(), OFFICIAL_LOGO_RELATIVE_PATH);
        const officialLogoBase64 = fs.existsSync(officialLogoPath)
            ? fs.readFileSync(officialLogoPath).toString('base64')
            : null;

        // If JSON format requested (for client-side F-SIG-056 PDF generation), return all computed data + images
        if (outputFormat === 'json') {
            const refDateJson = date
                ? new Date(`${date}T12:00:00`)
                : participants[0]?.created_at
                    ? new Date(participants[0].created_at)
                    : new Date();
            const formattedEvalDateJson = refDateJson.toLocaleDateString('es-PE', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
            });

            // Use official CASA logo for PDF
            const logoDataUrl: string | null = officialLogoBase64
                ? `data:image/jpeg;base64,${officialLogoBase64}`
                : null;

            let ssomaSignatureDataUrl: string | null = null;
            const ssomaSigPathJson = path.join(process.cwd(), SSOMA_SIGNATURE_RELATIVE_PATH);
            if (fs.existsSync(ssomaSigPathJson)) {
                ssomaSignatureDataUrl = `data:image/png;base64,${fs.readFileSync(ssomaSigPathJson).toString('base64')}`;
            }

            return NextResponse.json({
                success: true,
                data: {
                    proyecto: formatProjectName(workspace),
                    direccion: 'Exfundo Las Rosas sin número, San Clemente, Pisco',
                    eventType: effectiveEventType,
                    tema: topicTitle,
                    totalHoras: totalHoursText,
                    fecha: formattedEvalDateJson,
                    hora: '7:30 am',
                    numTrabajadores: participants.length,
                    capacitador: customTrainer || 'Jose Luis Cancino Tueros',
                    responsableNombre: 'Jose Luis Cancino Tueros',
                    responsableCargo: 'Jefe de SSOMA',
                    responsableFecha: formattedEvalDateJson,
                    participants,
                    logoDataUrl,
                    ssomaSignatureDataUrl,
                },
            });
        }

        // Replace embedded template logo with official CASA logo (public/logo_internas.jpg) inside A1:B2
        if (officialLogoBase64) {
            try {
                if (Array.isArray((ws as any)._media)) {
                    (ws as any)._media = [];
                }
                if (Array.isArray((wb as any).media)) {
                    (wb as any).media = [];
                }
                const logoImgId = wb.addImage({
                    base64: officialLogoBase64,
                    extension: 'jpeg',
                });
                ws.addImage(logoImgId, {
                    tl: { col: 0.08, row: 0.28 },
                    br: { col: 1.92, row: 1.72 },
                    editAs: 'oneCell',
                } as any);
            } catch (logoErr) {
                console.error('Error replacing F-SIG-056 logo:', logoErr);
            }
        }

        // --- Header fields ---
        ws.getCell('C4').value = formatProjectName(workspace);
        ws.getCell('C6').value = 'Exfundo Las Rosas sin número, San Clemente, Pisco';

        // Clear all event-type checkboxes first, then mark selected
        ws.getCell('A10').value = '';
        ws.getCell('C10').value = '';
        ws.getCell('F10').value = '';
        ws.getCell('I10').value = '';
        ws.getCell('M10').value = '';

        const eventCellMap: Record<string, string> = {
            induccion: 'A10',
            capacitacion: 'C10',
            entrenamiento: 'F10',
            simulacro: 'I10',
            otros: 'M10',
        };
        const targetEventCell = ws.getCell(eventCellMap[effectiveEventType] || 'C10');
        targetEventCell.value = 'X';
        targetEventCell.alignment = { horizontal: 'center', vertical: 'middle' };

        // Tema & N° Total Horas
        ws.getCell('C16').value = topicTitle;
        ws.getCell('O16').value = totalHoursText;
        ws.getCell('O16').alignment = { horizontal: 'center', vertical: 'middle' };

        // Fecha del evento, Hora (7:30 am), N° Trabajadores
        const refDate = date
            ? new Date(`${date}T12:00:00`)
            : participants[0]?.created_at
                ? new Date(participants[0].created_at)
                : new Date();

        const formattedEvalDate = refDate.toLocaleDateString('es-PE', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        });

        ws.getCell('C19').value = formattedEvalDate;
        ws.getCell('I19').value = '7:30 am';
        ws.getCell('O19').value = participants.length;

        // Capacitador o Entrenador
        ws.getCell('C21').value = customTrainer || 'Jose Luis Cancino Tueros';

        // --- Participant rows (Row 24 to Row 43 = 20 rows built-in) ---
        const START_ROW = 24;
        const BUILTIN_ROWS = 20;
        let extraCount = 0;

        if (participants.length > BUILTIN_ROWS) {
            extraCount = participants.length - BUILTIN_ROWS;
            const templateRowNum = START_ROW + BUILTIN_ROWS - 1; // Row 43
            const templateRow = ws.getRow(templateRowNum);

            for (let i = 0; i < extraCount; i++) {
                const insertAt = START_ROW + BUILTIN_ROWS + i;
                ws.spliceRows(insertAt, 0, []);
                const newRow = ws.getRow(insertAt);
                newRow.height = templateRow.height || 38.25;
                for (let col = 1; col <= 16; col++) {
                    const srcCell = templateRow.getCell(col);
                    const dstCell = newRow.getCell(col);
                    dstCell.style = JSON.parse(JSON.stringify(srcCell.style || {}));
                }
                ws.mergeCells(`B${insertAt}:E${insertAt}`);
                ws.mergeCells(`F${insertAt}:G${insertAt}`);
                ws.mergeCells(`H${insertAt}:J${insertAt}`);
                ws.mergeCells(`K${insertAt}:M${insertAt}`);
                ws.mergeCells(`N${insertAt}:P${insertAt}`);
            }
        }

        // Ensure clean numbering 1..N
        const totalRowsToNumber = Math.max(BUILTIN_ROWS, participants.length);
        for (let idx = 0; idx < totalRowsToNumber; idx++) {
            const rowNum = START_ROW + idx;
            ws.getCell(rowNum, 1).value = idx + 1;
        }

        participants.forEach((p, idx) => {
            const rowNum = START_ROW + idx;
            const row = ws.getRow(rowNum);
            if (!row.height || row.height < 48) {
                row.height = 48; // >= 1.6 cm (~45.35 pt) for participant signature
            }

            ws.getCell(rowNum, 1).value = idx + 1;
            ws.getCell(rowNum, 2).value = p.user_name;
            ws.getCell(rowNum, 6).value = p.user_dni;
            ws.getCell(rowNum, 8).value = p.user_position;

            const obsText = p.score !== undefined ? `Aprobado (${p.score}/20)` : '';
            ws.getCell(rowNum, 14).value = obsText;

            // Embed worker signature PNG at exact 5.10 cm (193 px) x 1.60 cm (60 px) in K{rowNum}:M{rowNum}
            if (p.user_signature && typeof p.user_signature === 'string' && p.user_signature.startsWith('data:image/')) {
                try {
                    const match = p.user_signature.match(/^data:image\/(png|jpeg|jpg|gif);base64,(.+)$/i);
                    if (match) {
                        const rawExt = match[1].toLowerCase();
                        const ext = rawExt === 'png' ? 'png' : rawExt === 'gif' ? 'gif' : 'jpeg';
                        const base64Data = match[2];
                        const imageId = wb.addImage({
                            base64: base64Data,
                            extension: ext,
                        });
                        ws.addImage(imageId, {
                            tl: { col: 10.1, row: rowNum - 1 + 0.05 },
                            ext: { width: 193, height: 60 },
                            editAs: 'oneCell',
                        } as any);
                    }
                } catch (imgErr) {
                    console.error(`Error embedding signature for row ${rowNum}:`, imgErr);
                }
            }
        });

        // --- Responsable del Registro (Row 47 shifted by any extra inserted rows) ---
        const footerRow = 47 + extraCount;
        ws.getCell(`A${footerRow}`).value = 'Jose Luis Cancino Tueros';
        ws.getCell(`G${footerRow}`).value = 'Jefe de SSOMA';
        ws.getCell(`K${footerRow}`).value = formattedEvalDate;

        // Ensure rows 21 and footerRow are tall enough for 3.0 cm (~85 pt) signature height
        const trainerRowObj = ws.getRow(21);
        if (!trainerRowObj.height || trainerRowObj.height < 90) {
            trainerRowObj.height = 90;
        }
        const footerRowObj = ws.getRow(footerRow);
        if (!footerRowObj.height || footerRowObj.height < 90) {
            footerRowObj.height = 90;
        }

        // Embed default SSOMA signature & stamp at exact 4.3 cm (163 px) x 3.0 cm (113 px)
        const ssomaSigPath = path.join(process.cwd(), SSOMA_SIGNATURE_RELATIVE_PATH);
        if (fs.existsSync(ssomaSigPath)) {
            try {
                const sigBase64 = fs.readFileSync(ssomaSigPath).toString('base64');
                const ssomaImgId = wb.addImage({
                    base64: sigBase64,
                    extension: 'png',
                });

                // 1. Firma del Capacitador o Entrenador (N21:P21 -> 0-based col 13, row 20)
                ws.addImage(ssomaImgId, {
                    tl: { col: 13.15, row: 20.05 },
                    ext: { width: 163, height: 113 },
                    editAs: 'oneCell',
                } as any);

                // 2. Firma del Responsable del Registro (N{footerRow}:P{footerRow})
                ws.addImage(ssomaImgId, {
                    tl: { col: 13.15, row: footerRow - 1 + 0.05 },
                    ext: { width: 163, height: 113 },
                    editAs: 'oneCell',
                } as any);
            } catch (sigErr) {
                console.error('Error embedding SSOMA signature in F-SIG-056:', sigErr);
            }
        }

        const buffer = await wb.xlsx.writeBuffer();
        const fileDate = date || new Date().toISOString().slice(0, 10);
        const filename = `F-SIG-056_Registro_Capacitacion_${fileDate}.xlsx`;

        return new NextResponse(Buffer.from(buffer), {
            status: 200,
            headers: {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': `attachment; filename="${filename}"`,
            },
        });
    } catch (e: any) {
        console.error('Error generating F-SIG-056:', e);
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
