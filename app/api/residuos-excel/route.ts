export const dynamic = 'force-dynamic';
export const maxDuration = 60;

import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import path from 'path';
import fs from 'fs';
import db from '@/lib/db';
import { getRequestWorkspace } from '@/lib/workspace';

const TEMPLATE_FILENAME = 'F-SIG-031 V04 20.09.19 control de residuos.xlsx';
const TEMPLATE_DIR = path.join(process.cwd(), 'public', 'templates', 'digital');
const TEMPLATE_PATH = path.join(TEMPLATE_DIR, TEMPLATE_FILENAME);

const MONTH_NAMES_ES = [
    'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
    'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'
];

type WasteCategoryDef = {
    id: string;
    label: string;
    type: 'No Peligroso' | 'Peligroso' | 'RAEE';
    reaprovechable: boolean;
    unit: string;
};

const WASTE_CATEGORIES: WasteCategoryDef[] = [
    { id: 'metalicos', label: 'RESIDUOS METALICOS', type: 'No Peligroso', reaprovechable: true, unit: 'Ton' },
    { id: 'papel_carton', label: 'PAPELES Y CARTONES', type: 'No Peligroso', reaprovechable: true, unit: 'Ton' },
    { id: 'plasticos', label: 'PLASTICOS', type: 'No Peligroso', reaprovechable: true, unit: 'Ton' },
    { id: 'vidrio', label: 'VIDRIO', type: 'No Peligroso', reaprovechable: true, unit: 'Ton' },
    { id: 'comida', label: 'RESIDUOS DE COMIDA', type: 'No Peligroso', reaprovechable: true, unit: 'Ton' },
    { id: 'madera', label: 'RESIDUOS DE MADERA', type: 'No Peligroso', reaprovechable: true, unit: 'Ton' },
    { id: 'no_aprovechable', label: 'RESIDUOS NO APROVECHABLE', type: 'No Peligroso', reaprovechable: false, unit: 'Ton' },
    { id: 'trapos', label: 'TRAPOS INDUSTRIALES', type: 'Peligroso', reaprovechable: false, unit: 'Ton' },
    { id: 'tierra', label: 'TIERRA CONTAMINADA', type: 'Peligroso', reaprovechable: false, unit: 'Ton' },
    { id: 'solidos_p', label: 'RESIDUOS SOLIDOS (PEL)', type: 'Peligroso', reaprovechable: false, unit: 'Ton' },
    { id: 'liquidos_p', label: 'RESIDUOS LIQUIDOS', type: 'Peligroso', reaprovechable: false, unit: 'cilindro' },
    { id: 'topico', label: 'RESIDUOS DE TOPICO', type: 'Peligroso', reaprovechable: false, unit: 'Ton' },
    { id: 'raees', label: 'RAEEs', type: 'RAEE', reaprovechable: false, unit: 'Ton' },
];

function normalizeText(s: string): string {
    return (s || '')
        .toString()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

function getCellText(cell: ExcelJS.Cell): string {
    const val = cell.value;
    if (val === null || val === undefined) return '';
    if (val instanceof Date) {
        const y = val.getUTCFullYear();
        const m = String(val.getUTCMonth() + 1).padStart(2, '0');
        const d = String(val.getUTCDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    if (typeof val === 'object') {
        if ('richText' in val && Array.isArray((val as any).richText)) {
            return (val as any).richText.map((t: any) => t.text || '').join('').trim();
        }
        if ('result' in val && (val as any).result !== undefined && (val as any).result !== null) {
            return String((val as any).result).trim();
        }
        if ('text' in val) {
            return String((val as any).text).trim();
        }
        return '';
    }
    return String(val).trim();
}

function parseExcelDate(cell: ExcelJS.Cell): string | null {
    const val = cell.value;
    if (val === null || val === undefined || val === '') return null;

    if (val instanceof Date && !isNaN(val.getTime())) {
        const y = val.getUTCFullYear();
        const m = String(val.getUTCMonth() + 1).padStart(2, '0');
        const d = String(val.getUTCDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    if (typeof val === 'number' && val > 20000 && val < 90000) {
        // Excel serial date
        const epoch = new Date(Date.UTC(1899, 11, 30));
        const d = new Date(epoch.getTime() + val * 86400000);
        if (!isNaN(d.getTime())) {
            const y = d.getUTCFullYear();
            const m = String(d.getUTCMonth() + 1).padStart(2, '0');
            const day = String(d.getUTCDate()).padStart(2, '0');
            return `${y}-${m}-${day}`;
        }
    }

    const str = getCellText(cell);
    if (!str) return null;

    // YYYY-MM-DD
    const iso = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (iso) {
        return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
    }

    // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YY
    const dmy = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
    if (dmy) {
        const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
        const day = dmy[1].padStart(2, '0');
        const month = dmy[2].padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    return null;
}

function formatDateDMY(isoDate: string): string {
    if (!isoDate) return '';
    const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    return isoDate;
}

function mapDescriptionToCategory(
    desc: string,
    flags: { npR: boolean; npNR: boolean; pR: boolean; pNR: boolean; raee: boolean }
): { wasteType: string; category: 'No Peligroso' | 'Peligroso' | 'RAEE'; unit: string; matched: boolean } {
    const n = normalizeText(desc);

    // Exact match with dashboard labels first
    for (const cat of WASTE_CATEGORIES) {
        if (normalizeText(cat.label) === n) {
            return { wasteType: cat.label, category: cat.type, unit: cat.unit, matched: true };
        }
    }

    // Keyword / F-SIG-031 template mappings
    if (n.includes('metal')) return { wasteType: 'RESIDUOS METALICOS', category: 'No Peligroso', unit: 'Ton', matched: true };
    if (n.includes('papel') || n.includes('carton')) return { wasteType: 'PAPELES Y CARTONES', category: 'No Peligroso', unit: 'Ton', matched: true };
    if (n.includes('plastic')) return { wasteType: 'PLASTICOS', category: 'No Peligroso', unit: 'Ton', matched: true };
    if (n.includes('vidrio')) return { wasteType: 'VIDRIO', category: 'No Peligroso', unit: 'Ton', matched: true };
    if (n.includes('organic') || n.includes('comida') || n.includes('comedor') || n.includes('alimento')) {
        return { wasteType: 'RESIDUOS DE COMIDA', category: 'No Peligroso', unit: 'Ton', matched: true };
    }
    if (n.includes('madera')) return { wasteType: 'RESIDUOS DE MADERA', category: 'No Peligroso', unit: 'Ton', matched: true };
    if (n.includes('no reaprob') || n.includes('no reaprov') || n.includes('no aprov') || n.includes('comun')) {
        return { wasteType: 'RESIDUOS NO APROVECHABLE', category: 'No Peligroso', unit: 'Ton', matched: true };
    }
    if (n.includes('trapo')) return { wasteType: 'TRAPOS INDUSTRIALES', category: 'Peligroso', unit: 'Ton', matched: true };
    if (n.includes('suelo') || n.includes('tierra')) return { wasteType: 'TIERRA CONTAMINADA', category: 'Peligroso', unit: 'Ton', matched: true };
    if (n.includes('filtro') || n.includes('empaque') || n.includes('solido')) {
        return { wasteType: 'RESIDUOS SOLIDOS (PEL)', category: 'Peligroso', unit: 'Ton', matched: true };
    }
    if (n.includes('liquid') || n.includes('aceite')) {
        return { wasteType: 'RESIDUOS LIQUIDOS', category: 'Peligroso', unit: 'cilindro', matched: true };
    }
    if (n.includes('biocontamin') || n.includes('topico') || n.includes('mascarilla') || n.includes('medico')) {
        return { wasteType: 'RESIDUOS DE TOPICO', category: 'Peligroso', unit: 'Ton', matched: true };
    }
    if (n.includes('electronic') || n.includes('electric') || n.includes('raee')) {
        return { wasteType: 'RAEEs', category: 'RAEE', unit: 'Ton', matched: true };
    }

    // Fallback based on X marks
    if (flags.raee) return { wasteType: 'RAEEs', category: 'RAEE', unit: 'Ton', matched: false };
    if (flags.pR || flags.pNR) return { wasteType: 'RESIDUOS SOLIDOS (PEL)', category: 'Peligroso', unit: 'Ton', matched: false };
    return { wasteType: 'RESIDUOS NO APROVECHABLE', category: 'No Peligroso', unit: 'Ton', matched: false };
}

function getCategoryDef(wasteType: string, fallbackCategory?: string): WasteCategoryDef {
    const found = WASTE_CATEGORIES.find(c => normalizeText(c.label) === normalizeText(wasteType));
    if (found) return found;
    if (fallbackCategory === 'RAEE') {
        return { id: 'raees', label: wasteType || 'RAEEs', type: 'RAEE', reaprovechable: false, unit: 'Ton' };
    }
    if (fallbackCategory === 'Peligroso') {
        return { id: 'solidos_p', label: wasteType || 'RESIDUOS SOLIDOS (PEL)', type: 'Peligroso', reaprovechable: false, unit: 'Ton' };
    }
    return { id: 'no_aprovechable', label: wasteType || 'RESIDUOS NO APROVECHABLE', type: 'No Peligroso', reaprovechable: false, unit: 'Ton' };
}

function cloneCellStyle(source: ExcelJS.Cell, target: ExcelJS.Cell) {
    if (source.font) target.font = JSON.parse(JSON.stringify(source.font));
    if (source.alignment) target.alignment = JSON.parse(JSON.stringify(source.alignment));
    if (source.border) target.border = JSON.parse(JSON.stringify(source.border));
    if (source.fill) target.fill = JSON.parse(JSON.stringify(source.fill));
    if (source.numFmt) target.numFmt = source.numFmt;
}

async function generateFSIG031Workbook(options: {
    records: Array<{
        id?: number;
        date: string;
        wasteType: string;
        weight: number;
        location: string;
        category: string;
    }>;
    proyecto: string;
    elaboradoPor: string;
    actualizadoAl: string;
}): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();

    if (fs.existsSync(TEMPLATE_PATH)) {
        await workbook.xlsx.readFile(TEMPLATE_PATH);
    } else {
        throw new Error(`Plantilla oficial no encontrada: ${TEMPLATE_FILENAME}`);
    }

    const ws = workbook.getWorksheet('F-SIG-031') || workbook.worksheets[0];

    // Fill header metadata
    ws.getCell('C4').value = options.proyecto || 'Red Vial 6';
    ws.getCell('C5').value = options.elaboradoPor || 'SSOMA';
    ws.getCell('C6').value = options.actualizadoAl || formatDateDMY(new Date().toISOString().split('T')[0]);

    const sortedRecords = [...options.records].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const startRow = 12;
    const baseTemplateEndRow = 25;
    const footerRowOriginal = 26;
    const footerText = getCellText(ws.getCell(`B${footerRowOriginal}`)) ||
        '(*) El destino final debe ser acorde a la normativa legal vigente DL 1278 Ley de gestión integral de residuos y a la DS N° 014-2017-MINAM. Asimismo, deberá presentar el sustento del destino final.';
    const footerFont = ws.getCell(`B${footerRowOriginal}`).font
        ? JSON.parse(JSON.stringify(ws.getCell(`B${footerRowOriginal}`).font))
        : { name: 'Arial', size: 8 };

    // Capture template styles from row 12 (columns 1..16)
    const templateRowStyles: Array<ExcelJS.Cell> = [];
    for (let c = 1; c <= 16; c++) {
        templateRowStyles.push(ws.getRow(startRow).getCell(c));
    }

    const totalDataRows = Math.max(sortedRecords.length, baseTemplateEndRow - startRow + 1);
    const neededEndRow = startRow + totalDataRows - 1;

    // If we need more rows than the template's 14 rows, clear row 26 and extend table cleanly
    if (neededEndRow > baseTemplateEndRow) {
        ws.getCell(`B${footerRowOriginal}`).value = null;
        for (let r = baseTemplateEndRow + 1; r <= neededEndRow; r++) {
            const row = ws.getRow(r);
            row.height = 25.5;
            for (let c = 1; c <= 16; c++) {
                cloneCellStyle(templateRowStyles[c - 1], row.getCell(c));
            }
            try { ws.mergeCells(`H${r}:I${r}`); } catch {}
            try { ws.mergeCells(`N${r}:P${r}`); } catch {}
        }
        const newFooterRow = neededEndRow + 1;
        ws.getRow(newFooterRow).height = 15;
        ws.getCell(`B${newFooterRow}`).value = footerText;
        ws.getCell(`B${newFooterRow}`).font = footerFont;
    }

    // Clear all data rows first (12 .. neededEndRow)
    for (let r = startRow; r <= neededEndRow; r++) {
        const row = ws.getRow(r);
        row.getCell(1).value = r - startRow + 1;
        row.getCell(2).value = null;
        row.getCell(3).value = null;
        row.getCell(4).value = null;
        row.getCell(5).value = null;
        row.getCell(6).value = null;
        row.getCell(7).value = null;
        row.getCell(8).value = null;
        row.getCell(10).value = null;
        row.getCell(11).value = null;
        row.getCell(12).value = null;
        row.getCell(13).value = null;
        row.getCell(14).value = null;
    }

    // Populate records
    sortedRecords.forEach((rec, idx) => {
        const r = startRow + idx;
        const row = ws.getRow(r);
        const catDef = getCategoryDef(rec.wasteType, rec.category);

        row.getCell(1).value = idx + 1;
        row.getCell(2).value = formatDateDMY(rec.date);
        row.getCell(3).value = rec.wasteType;

        // Mark classification X
        if (catDef.type === 'RAEE') {
            row.getCell(8).value = 'X';
        } else if (catDef.type === 'Peligroso') {
            if (catDef.reaprovechable) {
                row.getCell(6).value = 'X';
            } else {
                row.getCell(7).value = 'X';
            }
        } else {
            // No Peligroso
            if (catDef.reaprovechable) {
                row.getCell(4).value = 'X';
            } else {
                row.getCell(5).value = 'X';
            }
        }

        row.getCell(10).value = Number(rec.weight) || 0;
        row.getCell(10).numFmt = '#,##0.00';
        row.getCell(10).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(11).value = catDef.unit;
        row.getCell(11).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(12).value = '-';
        row.getCell(12).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(13).value = '-';
        row.getCell(13).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(14).value = rec.location ? `Sede: ${rec.location}` : '';
        row.getCell(14).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    });

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
}

export async function GET(req: NextRequest) {
    try {
        const action = req.nextUrl.searchParams.get('action') || 'status';

        if (action === 'status') {
            const exists = fs.existsSync(TEMPLATE_PATH);
            let stats = null;
            if (exists) {
                const st = fs.statSync(TEMPLATE_PATH);
                stats = {
                    size: st.size,
                    modifiedAt: st.mtime.toISOString(),
                };
            }
            return NextResponse.json({
                success: true,
                exists,
                filename: TEMPLATE_FILENAME,
                stats,
            });
        }

        if (action === 'template') {
            if (!fs.existsSync(TEMPLATE_PATH)) {
                return NextResponse.json({ success: false, error: 'Plantilla F-SIG-031 no encontrada' }, { status: 404 });
            }
            const fileBuffer = fs.readFileSync(TEMPLATE_PATH);
            return new NextResponse(fileBuffer, {
                status: 200,
                headers: {
                    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    'Content-Disposition': `attachment; filename="${TEMPLATE_FILENAME}"`,
                },
            });
        }

        if (action === 'export') {
            const workspace = getRequestWorkspace(req);
            const monthParam = req.nextUrl.searchParams.get('month') || ''; // e.g. '2026-01'
            const yearParam = req.nextUrl.searchParams.get('year') || '';
            const locationParam = req.nextUrl.searchParams.get('location') || '';
            const elaboradoPor = req.nextUrl.searchParams.get('elaboradoPor') || 'SSOMA';

            const allRows = await db.fetchAll(
                'SELECT * FROM pesaje_records WHERE workspace = ? ORDER BY date ASC, id ASC',
                [workspace]
            );

            let filtered = allRows.map((r: any) => ({
                id: r.id,
                date: r.date || '',
                wasteType: r.waste_type || '',
                weight: Number(r.weight) || 0,
                location: r.location || '',
                category: r.category || 'No Peligroso',
            }));

            if (monthParam) {
                filtered = filtered.filter(r => r.date.startsWith(monthParam));
            } else if (yearParam) {
                filtered = filtered.filter(r => r.date.startsWith(yearParam));
            }
            if (locationParam) {
                filtered = filtered.filter(r => r.location === locationParam);
            }

            let periodLabel = formatDateDMY(new Date().toISOString().split('T')[0]);
            let fileSuffix = yearParam || new Date().getFullYear().toString();
            if (monthParam) {
                const [y, m] = monthParam.split('-');
                const mIdx = parseInt(m, 10) - 1;
                const mName = MONTH_NAMES_ES[mIdx] || m;
                periodLabel = `${mName} ${y}`;
                fileSuffix = `${mName}_${y}`;
            }

            const proyecto = locationParam ? `${workspace} - ${locationParam}` : workspace;
            const buffer = await generateFSIG031Workbook({
                records: filtered,
                proyecto,
                elaboradoPor,
                actualizadoAl: periodLabel,
            });

            const outFilename = `F-SIG-031_Control_Residuos_${fileSuffix}.xlsx`;
            return new NextResponse(new Uint8Array(buffer), {
                status: 200,
                headers: {
                    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    'Content-Disposition': `attachment; filename="${outFilename}"`,
                },
            });
        }

        return NextResponse.json({ success: false, error: 'Acción no válida' }, { status: 400 });
    } catch (error: any) {
        console.error('Error in GET /api/residuos-excel:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const contentType = req.headers.get('content-type') || '';

        // 1. Multipart form-data: upload-template OR import
        if (contentType.includes('multipart/form-data')) {
            const formData = await req.formData();
            const action = String(formData.get('action') || 'import');
            const file = formData.get('file') as File | null;

            if (!file) {
                return NextResponse.json({ success: false, error: 'No se recibió ningún archivo Excel.' }, { status: 400 });
            }

            const arrayBuffer = await file.arrayBuffer();
            const buffer = Buffer.from(arrayBuffer);

            // Validate workbook readable by ExcelJS
            const wb = new ExcelJS.Workbook();
            await wb.xlsx.load(buffer as any);
            if (wb.worksheets.length === 0) {
                return NextResponse.json({ success: false, error: 'El archivo Excel no contiene hojas válidas.' }, { status: 400 });
            }

            if (action === 'upload-template') {
                if (!fs.existsSync(TEMPLATE_DIR)) {
                    fs.mkdirSync(TEMPLATE_DIR, { recursive: true });
                }
                fs.writeFileSync(TEMPLATE_PATH, buffer);
                const st = fs.statSync(TEMPLATE_PATH);
                return NextResponse.json({
                    success: true,
                    message: 'Plantilla Excel F-SIG-031 actualizada correctamente.',
                    filename: TEMPLATE_FILENAME,
                    uploadedName: file.name,
                    stats: {
                        size: st.size,
                        modifiedAt: st.mtime.toISOString(),
                    },
                });
            }

            if (action === 'import') {
                const ws = wb.getWorksheet('F-SIG-031') || wb.worksheets[0];

                const proyecto = getCellText(ws.getCell('C4'));
                const elaboradoPor = getCellText(ws.getCell('C5'));
                const actualizadoAlDate = parseExcelDate(ws.getCell('C6'));
                const actualizadoAlText = getCellText(ws.getCell('C6'));

                // Find data start row (default 12, or locate header row containing "Descripción del residuo")
                let startRow = 12;
                for (let r = 1; r <= Math.min(ws.rowCount, 20); r++) {
                    const cText = normalizeText(getCellText(ws.getRow(r).getCell(3)));
                    if (cText.includes('descripcion del residuo')) {
                        // F-SIG-031 header spans 3 rows (r, r+1, r+2)
                        startRow = r + 3;
                        break;
                    }
                }

                const parsedRows: Array<{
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
                }> = [];

                const warnings: string[] = [];
                const todayIso = new Date().toISOString().split('T')[0];

                for (let r = startRow; r <= ws.rowCount; r++) {
                    const row = ws.getRow(r);
                    const colBText = getCellText(row.getCell(2));
                    const desc = getCellText(row.getCell(3));

                    // Stop at legal footer note
                    if (colBText.startsWith('(*)') || desc.startsWith('(*)')) break;

                    // Parse quantity (Col J = 10)
                    const rawQtyVal = row.getCell(10).value;
                    let qty = NaN;
                    if (typeof rawQtyVal === 'number') {
                        qty = rawQtyVal;
                    } else if (rawQtyVal && typeof rawQtyVal === 'object' && 'result' in rawQtyVal) {
                        qty = Number((rawQtyVal as any).result);
                    } else {
                        const qtyStr = getCellText(row.getCell(10)).replace(/,/g, '.').replace(/[^0-9.-]/g, '');
                        if (qtyStr) qty = Number(qtyStr);
                    }

                    if (!desc || isNaN(qty) || qty <= 0) continue;

                    const flags = {
                        npR: Boolean(getCellText(row.getCell(4))),
                        npNR: Boolean(getCellText(row.getCell(5))),
                        pR: Boolean(getCellText(row.getCell(6))),
                        pNR: Boolean(getCellText(row.getCell(7))),
                        raee: Boolean(getCellText(row.getCell(8)) || getCellText(row.getCell(9))),
                    };

                    const mapped = mapDescriptionToCategory(desc, flags);
                    const rawUnit = getCellText(row.getCell(11)) || mapped.unit;
                    const normUnit = normalizeText(rawUnit);

                    let finalWeight = qty;
                    let unitConverted = false;
                    if (normUnit === 'tm' || normUnit === 't' || normUnit === 'ton' || normUnit.includes('tonelada')) {
                        finalWeight = Number((qty * 1000).toFixed(2));
                        unitConverted = true;
                    }

                    const parsedDate = parseExcelDate(row.getCell(2));
                    const finalDate = parsedDate || actualizadoAlDate || todayIso;
                    const dateIsFallback = !parsedDate;

                    const obs = getCellText(row.getCell(14));
                    let detectedLocation = '';
                    const sedeMatch = obs.match(/sede\s*:\s*([^|;\n]+)/i);
                    if (sedeMatch && sedeMatch[1]) {
                        detectedLocation = sedeMatch[1].trim();
                    } else if (proyecto) {
                        const parts = proyecto.split(' - ');
                        detectedLocation = parts.length > 1 ? parts.slice(1).join(' - ').trim() : '';
                    }

                    if (!mapped.matched) {
                        warnings.push(`Fila ${r} ("${desc}"): asignado a "${mapped.wasteType}" — verifica la categoría antes de importar.`);
                    }

                    parsedRows.push({
                        rowNumber: r,
                        date: finalDate,
                        dateIsFallback,
                        originalDescription: desc,
                        wasteType: mapped.wasteType,
                        category: mapped.category,
                        weight: finalWeight,
                        originalQuantity: qty,
                        unit: rawUnit,
                        unitConverted,
                        location: detectedLocation,
                        observations: obs,
                        matched: mapped.matched,
                    });
                }

                return NextResponse.json({
                    success: true,
                    metadata: {
                        sheetName: ws.name,
                        proyecto,
                        elaboradoPor,
                        actualizadoAl: actualizadoAlDate || actualizadoAlText,
                        filename: file.name,
                    },
                    rows: parsedRows,
                    warnings,
                });
            }

            return NextResponse.json({ success: false, error: 'Acción no reconocida' }, { status: 400 });
        }

        // 2. JSON body: export custom/filtered records
        const body = await req.json();
        if (body.action === 'export') {
            const workspace = getRequestWorkspace(req);
            const records = Array.isArray(body.records) ? body.records : [];
            const proyecto = body.proyecto || workspace;
            const elaboradoPor = body.elaboradoPor || 'SSOMA';
            const actualizadoAl = body.actualizadoAl || formatDateDMY(new Date().toISOString().split('T')[0]);
            const fileSuffix = body.fileSuffix || new Date().toISOString().split('T')[0];

            const buffer = await generateFSIG031Workbook({
                records,
                proyecto,
                elaboradoPor,
                actualizadoAl,
            });

            return new NextResponse(new Uint8Array(buffer), {
                status: 200,
                headers: {
                    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    'Content-Disposition': `attachment; filename="F-SIG-031_Control_Residuos_${fileSuffix}.xlsx"`,
                },
            });
        }

        return NextResponse.json({ success: false, error: 'Solicitud inválida' }, { status: 400 });
    } catch (error: any) {
        console.error('Error in POST /api/residuos-excel:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
