export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import db from '@/lib/db';
import { matchHhcRecordsForTopic, DEFAULT_SUBPROGRAM_GENERAL, DEFAULT_SUBPROGRAM_BRIGADISTAS } from '@/lib/trainingSubprogramsData';

export async function GET(req: NextRequest) {
    try {
        const url = req.nextUrl;
        const type = url.searchParams.get('type') || 'general';
        const cookieWs = req.cookies.get('ssoma_workspace')?.value;
        const queryWs = url.searchParams.get('workspace');
        const workspace = queryWs || (cookieWs ? decodeURIComponent(cookieWs) : 'Red Vial 6');

        const isBrig = type === 'brigadistas';
        const templateFileName = isBrig 
            ? 'template_f_sig_066_brigadistas.xlsx' 
            : 'template_f_sig_066_general.xlsx';
            
        const templatePath = path.join(process.cwd(), 'public', 'templates', templateFileName);
        
        if (!fs.existsSync(templatePath)) {
            return NextResponse.json({ error: 'Plantilla oficial no encontrada en el servidor' }, { status: 404 });
        }

        // Leer plantilla oficial preservando estilos, celdas combinadas y anchos de columna
        const templateBuffer = fs.readFileSync(templatePath);
        const wb = XLSX.read(templateBuffer, { type: 'buffer', cellStyles: true });

        // Obtener datos guardados de subprogramas desde la base de datos
        let subprograms: any = {};
        try {
            const rows = await db.fetchAll('SELECT subprogram_id, data_json FROM training_subprograms WHERE workspace = ?', [workspace]);
            rows.forEach((r: any) => {
                if (r.subprogram_id && r.data_json) {
                    try {
                        subprograms[r.subprogram_id] = JSON.parse(r.data_json);
                    } catch (e) {}
                }
            });
        } catch (e) {
            console.warn('Error fetching training_subprograms in export:', e);
        }

        // Obtener registros de Control de HHC para auto-alimentar el Ejecutado (E)
        let hhcRecords: any[] = [];
        try {
            hhcRecords = await db.fetchAll('SELECT * FROM hhc_records WHERE workspace = ? ORDER BY date DESC', [workspace]);
        } catch (e) {
            console.warn('Error fetching hhc_records in export:', e);
        }

        if (isBrig) {
            // Actualizar hoja de Brigadistas
            const targetSheetName = wb.SheetNames.find(n => n.toLowerCase().includes('brigad')) || wb.SheetNames[1];
            const ws = wb.Sheets[targetSheetName];
            if (ws) {
                const subprog = subprograms?.subprog_brigadistas || DEFAULT_SUBPROGRAM_BRIGADISTAS;
                const items = subprog.items || DEFAULT_SUBPROGRAM_BRIGADISTAS.items;

                const monthlyTotalsP = new Array(12).fill(0);
                const monthlyTotalsE = new Array(12).fill(0);

                items.forEach((it: any, idx: number) => {
                    const r = 11 + idx; // Fila 12 (0-indexed 11)
                    let itemTotP = 0;
                    let itemTotE = 0;

                    for (let m = 0; m < 12; m++) {
                        const pVal = it.programmed?.[m] || 0;
                        const matched = matchHhcRecordsForTopic(it.tema, it.item, true, m, hhcRecords);
                        // Regla oficial: Solo mostrar ejecutados en meses programados
                        const eVal = pVal > 0 ? (matched.length > 0 ? matched.length : (it.executed?.[m] || 0)) : 0;

                        monthlyTotalsP[m] += pVal;
                        monthlyTotalsE[m] += eVal;
                        itemTotP += pVal;
                        itemTotE += eVal;

                        const pAddr = XLSX.utils.encode_cell({ r, c: 7 + m * 2 });
                        const eAddr = XLSX.utils.encode_cell({ r, c: 8 + m * 2 });

                        ws[pAddr] = pVal > 0 ? { t: 'n', v: pVal } : undefined;
                        ws[eAddr] = eVal > 0 ? { t: 'n', v: eVal } : undefined;
                    }
                });

                // Actualizar filas de totales al pie de Brigadistas
                const totPRowIdx = 18; // Fila 19
                const totERowIdx = 19; // Fila 20
                const pctRowIdx = 20;  // Fila 21

                for (let m = 0; m < 12; m++) {
                    const p = monthlyTotalsP[m];
                    const e = monthlyTotalsE[m];
                    const pAddr = XLSX.utils.encode_cell({ r: totPRowIdx, c: 7 + m * 2 });
                    const eAddr = XLSX.utils.encode_cell({ r: totERowIdx, c: 8 + m * 2 });
                    const pctAddr = XLSX.utils.encode_cell({ r: pctRowIdx, c: 7 + m * 2 });

                    ws[pAddr] = { t: 'n', v: p };
                    ws[eAddr] = { t: 'n', v: e };
                    const pct = p > 0 ? Math.round((Math.min(p, e) / p) * 100) : 0;
                    ws[pctAddr] = { t: 'n', v: pct };
                }
            }
        } else {
            // Actualizar hojas de Personal General: 'Prog. Anual Capac. San clemente' y 'Prog. Anual Capac. Chinchaysull'
            const subprog = subprograms?.subprog_general || DEFAULT_SUBPROGRAM_GENERAL;
            const items = subprog.items || DEFAULT_SUBPROGRAM_GENERAL.items;

            // 1. Hoja San Clemente (Columnas de meses empiezan en columna H, índice 7)
            const wsSC = wb.Sheets['Prog. Anual Capac. San clemente'];
            if (wsSC) {
                const monthlyTotalsP = new Array(12).fill(0);
                const monthlyTotalsE = new Array(12).fill(0);

                items.forEach((it: any, idx: number) => {
                    const r = 11 + idx; // Fila 12 (0-indexed 11)
                    for (let m = 0; m < 12; m++) {
                        const pVal = it.programmed?.[m] || 0;
                        const matched = matchHhcRecordsForTopic(it.tema, it.item, false, m, hhcRecords);
                        // Regla oficial: Solo mostrar ejecutados en meses programados
                        const eVal = pVal > 0 ? (matched.length > 0 ? matched.length : (it.executed?.[m] || 0)) : 0;

                        monthlyTotalsP[m] += pVal;
                        monthlyTotalsE[m] += eVal;

                        const pAddr = XLSX.utils.encode_cell({ r, c: 7 + m * 2 });
                        const eAddr = XLSX.utils.encode_cell({ r, c: 8 + m * 2 });

                        wsSC[pAddr] = pVal > 0 ? { t: 'n', v: pVal } : undefined;
                        wsSC[eAddr] = eVal > 0 ? { t: 'n', v: eVal } : undefined;
                    }
                });

                // Totales al pie de San Clemente
                const totPRowIdx = 43; // Fila 44
                const totERowIdx = 44; // Fila 45
                const pctRowIdx = 45;  // Fila 46

                for (let m = 0; m < 12; m++) {
                    const p = monthlyTotalsP[m];
                    const e = monthlyTotalsE[m];
                    const pAddr = XLSX.utils.encode_cell({ r: totPRowIdx, c: 7 + m * 2 });
                    const eAddr = XLSX.utils.encode_cell({ r: totERowIdx, c: 8 + m * 2 });
                    const pctAddr = XLSX.utils.encode_cell({ r: pctRowIdx, c: 8 + m * 2 });

                    wsSC[pAddr] = { t: 'n', v: p };
                    wsSC[eAddr] = { t: 'n', v: e };
                    const pct = p > 0 ? Math.min(1, Math.round((e / p) * 100) / 100) : 0;
                    wsSC[pctAddr] = { t: 'n', v: pct, z: '0%' };
                }
            }

            // 2. Hoja Chinchaysuyo si existe en la plantilla (Meses empiezan en columna I, índice 8)
            const wsCC = wb.Sheets['Prog. Anual Capac. Chinchaysull'];
            if (wsCC) {
                items.forEach((it: any, idx: number) => {
                    const r = 11 + idx;
                    for (let m = 0; m < 12; m++) {
                        const pVal = it.programmed?.[m] || 0;
                        const matched = matchHhcRecordsForTopic(it.tema, it.item, false, m, hhcRecords);
                        const eVal = pVal > 0 ? (matched.length > 0 ? matched.length : (it.executed?.[m] || 0)) : 0;

                        const pAddr = XLSX.utils.encode_cell({ r, c: 8 + m * 2 });
                        const eAddr = XLSX.utils.encode_cell({ r, c: 9 + m * 2 });

                        wsCC[pAddr] = pVal > 0 ? { t: 'n', v: pVal } : undefined;
                        wsCC[eAddr] = eVal > 0 ? { t: 'n', v: eVal } : undefined;
                    }
                });
            }
        }

        // Generar archivo binario con formato completo
        const outputBuffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

        const downloadName = isBrig
            ? 'F-SIG-066_Programa_Anual_Capacitaciones_Brigadistas_Rev_01.xlsx'
            : 'F-SIG-066_Programa_Anual_Capacitaciones_SSOMA_Red_Vial_6_Rev_02.xlsx';

        return new NextResponse(outputBuffer, {
            status: 200,
            headers: {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': `attachment; filename="${downloadName}"`,
                'Cache-Control': 'no-store, max-age=0'
            }
        });

    } catch (error: any) {
        console.error('Error in export route:', error);
        return NextResponse.json({ error: error.message || 'Error al exportar Excel' }, { status: 500 });
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// POST: Exportar F-SIG-066 Oficial (ExcelJS sobre plantilla física oficial)
// ─────────────────────────────────────────────────────────────────────────────
function getColLetter066(colIdx: number): string {
    let temp = 0;
    let letter = '';
    while (colIdx > 0) {
        temp = (colIdx - 1) % 26;
        letter = String.fromCharCode(temp + 65) + letter;
        colIdx = Math.floor((colIdx - temp - 1) / 26);
    }
    return letter;
}

function getCellStr066(cell: ExcelJS.Cell): string {
    const val = cell.value;
    if (val === null || val === undefined) return '';
    if (typeof val === 'object' && 'richText' in val) {
        return (val as any).richText.map((rt: any) => rt.text).join('').trim();
    }
    if (typeof val === 'object' && 'result' in val) {
        return String((val as any).result ?? '').trim();
    }
    return String(val).trim();
}

const SHEET_SUBPROG_MAP = [
    { sheetName: 'Prog. Anual Capac. Seguridad', key: 'subprog_seguridad', mergedFooterMonths: false },
    { sheetName: 'Prog. Anual Capac. Salud', key: 'subprog_salud', mergedFooterMonths: false },
    { sheetName: 'Prog. Anual Capac. MA', key: 'subprog_ma', mergedFooterMonths: false },
    { sheetName: 'Prog. Anual Capac. Brigadas', key: 'subprog_brigadistas', mergedFooterMonths: true },
    { sheetName: 'Prog. Anual Capac. SCSST', key: 'subprog_scsst', mergedFooterMonths: false },
];

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const subprograms = body.subprograms || {};
        const workspace = body.workspace || 'Red Vial 6';

        const templatePath = path.join(
            process.cwd(),
            'public',
            'templates',
            'digital',
            'F-SIG-066_Programa_Anual_Capacitaciones_SSOMA_Red_Vial_6_Pisco_Rev 02.xlsx'
        );

        if (!fs.existsSync(templatePath)) {
            return NextResponse.json(
                { error: 'Plantilla oficial F-SIG-066 no encontrada en public/templates/digital/' },
                { status: 404 }
            );
        }

        const templateBuffer = fs.readFileSync(templatePath);
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(templateBuffer as any);

        const todayFormatted = new Date().toLocaleDateString('es-PE', {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
        });

        for (const cfg of SHEET_SUBPROG_MAP) {
            const ws = wb.getWorksheet(cfg.sheetName);
            const prog = subprograms[cfg.key];
            if (!ws || !prog || !Array.isArray(prog.items)) continue;

            // Sanitizar fórmulas compartidas en la hoja
            ws.eachRow(row => {
                row.eachCell({ includeEmpty: true }, cell => {
                    if (cell.type === ExcelJS.ValueType.Formula) {
                        const formula = (cell as any).formula;
                        if (formula) {
                            cell.value = { formula, result: (cell as any).result };
                        } else {
                            cell.value = (cell as any).result ?? null;
                        }
                    }
                });
            });

            // 1. Detectar fila de encabezados P/E y primera columna P
            let headerPERow = -1;
            let pStartCol = -1;
            for (let r = 1; r <= Math.min(20, ws.rowCount); r++) {
                const row = ws.getRow(r);
                let pCount = 0;
                let firstP = -1;
                for (let c = 1; c <= 35; c++) {
                    const txt = getCellStr066(row.getCell(c)).toUpperCase();
                    if (txt === 'P') {
                        if (firstP === -1) firstP = c;
                        pCount++;
                    }
                }
                if (pCount >= 12 && firstP !== -1) {
                    headerPERow = r;
                    pStartCol = firstP;
                    break;
                }
            }
            if (headerPERow === -1 || pStartCol === -1) continue;

            const itemCol = pStartCol - 7; // Col 1 (A) para Seguridad, Col 2 (B) para las demás
            const temaCol = itemCol + 1;
            const sedeCol = itemCol + 3;
            const dirCol = itemCol + 4;
            const tipoCol = itemCol + 5;
            const modCol = itemCol + 6;
            const horasCol = pStartCol + 24;
            const provCol = pStartCol + 26;
            const fechaCol = pStartCol + 27;

            const startRow = headerPERow + 1;

            // Actualizar fecha de actualización en cabecera
            for (let r = 1; r < headerPERow; r++) {
                const lbl = getCellStr066(ws.getRow(r).getCell(itemCol)).toUpperCase();
                if (lbl.includes('FECHA DE ACTUALIZ')) {
                    ws.getRow(r).getCell(sedeCol).value = todayFormatted;
                }
                if (lbl.includes('SEDE') && workspace && !workspace.toLowerCase().includes('red vial 6')) {
                    ws.getRow(r).getCell(sedeCol).value = workspace;
                }
            }

            // 2. Detectar fila de TOTAL DE CAPACITACIONES PROGRAMADAS
            let footerRow = -1;
            for (let r = startRow; r <= ws.rowCount; r++) {
                const row = ws.getRow(r);
                const txt = `${getCellStr066(row.getCell(itemCol))} ${getCellStr066(row.getCell(temaCol))}`.toUpperCase();
                if (txt.includes('TOTAL DE CAPACITACIONES PROGRAMADAS')) {
                    footerRow = r;
                    break;
                }
            }
            if (footerRow === -1) continue;

            // 3. Clonar estilos de la fila base de datos
            const refRow = ws.getRow(startRow);
            const refHeight = refRow.height || 39.6;
            const maxCol = Math.min(40, ws.columnCount || 37);
            const refStyles: any[] = [];
            for (let c = 1; c <= maxCol; c++) {
                const st = JSON.parse(JSON.stringify(refRow.getCell(c).style || {}));
                if (c >= pStartCol && c < pStartCol + 24) {
                    st.fill = { type: 'pattern', pattern: 'none' };
                }
                refStyles.push(st);
            }

            // 4. Ajustar filas solo si hay más ítems que los espacios existentes en la plantilla
            const items: any[] = prog.items;
            const existingRows = footerRow - startRow;
            if (items.length > existingRows) {
                const extra = items.length - existingRows;
                // Descombinar merges desde footerRow hacia abajo si se van a insertar filas
                // (ExcelJS inserta filas antes de footerRow)
                for (let i = 0; i < extra; i++) {
                    ws.insertRow(footerRow, []);
                    footerRow++;
                }
            }

            const lastDataRow = startRow + Math.max(items.length, existingRows) - 1;

            // 5. Escribir cada tema con sus valores P y E en vivo
            const monthlySumP = new Array(12).fill(0);
            const monthlySumE = new Array(12).fill(0);
            const monthlySumFulfilled = new Array(12).fill(0);

            for (let idx = 0; idx < Math.max(items.length, existingRows); idx++) {
                const r = startRow + idx;
                const row = ws.getRow(r);

                if (idx >= items.length) {
                    // Limpiar fila sobrante dentro del rango original sin romper el pie de tabla
                    for (let c = itemCol; c <= maxCol; c++) {
                        row.getCell(c).value = null;
                    }
                    continue;
                }

                const it = items[idx];
                row.hidden = false;
                if (!row.height) row.height = refHeight;

                // Asegurar estilos limpios en columnas de P y E y merge del tema (temaCol:temaCol+1)
                for (let c = 1; c <= maxCol; c++) {
                    if (idx >= existingRows) {
                        row.getCell(c).style = JSON.parse(JSON.stringify(refStyles[c - 1]));
                    }
                }
                try { ws.mergeCells(r, temaCol, r, temaCol + 1); } catch {}

                row.getCell(itemCol).value = idx + 1;
                row.getCell(temaCol).value = it.tema || '';
                if (it.sede) row.getCell(sedeCol).value = it.sede;
                if (it.dirigido) row.getCell(dirCol).value = it.dirigido;
                if (it.tipo) row.getCell(tipoCol).value = it.tipo;
                if (it.modalidad) row.getCell(modCol).value = it.modalidad;
                if (it.horas !== undefined && it.horas !== null && it.horas !== '') {
                    row.getCell(horasCol).value = Number(it.horas) || it.horas;
                }
                if (it.proveedor) row.getCell(provCol).value = it.proveedor;
                if (it.fechaCumplimiento) row.getCell(fechaCol).value = it.fechaCumplimiento;

                for (let m = 0; m < 12; m++) {
                    const pCol = pStartCol + m * 2;
                    const eCol = pCol + 1;
                    const pVal = Number(it.programmed?.[m]) || 0;
                    const eVal = Number(it.executed?.[m]) || 0;

                    monthlySumP[m] += pVal;
                    monthlySumE[m] += eVal;
                    monthlySumFulfilled[m] += Math.min(pVal, eVal);

                    const pCell = row.getCell(pCol);
                    const eCell = row.getCell(eCol);

                    if (pVal > 0) {
                        pCell.value = pVal;
                        pCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } };
                        pCell.font = { ...(pCell.font || {}), bold: true, color: { argb: 'FF1B365D' } };
                        pCell.alignment = { vertical: 'middle', horizontal: 'center' };
                    } else {
                        pCell.value = null;
                        pCell.fill = { type: 'pattern', pattern: 'none' };
                    }

                    if (eVal > 0) {
                        eCell.value = eVal;
                        eCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } };
                        eCell.font = { ...(eCell.font || {}), bold: true, color: { argb: 'FF006100' } };
                        eCell.alignment = { vertical: 'middle', horizontal: 'center' };
                    } else {
                        eCell.value = null;
                        eCell.fill = { type: 'pattern', pattern: 'none' };
                    }
                }
            }

            // 6. Actualizar las 3 filas de totales al pie (Programadas, Ejecutadas, % Cumplimiento)
            const fRowP = ws.getRow(footerRow);
            const fRowE = ws.getRow(footerRow + 1);
            const fRowPct = ws.getRow(footerRow + 2);

            for (let m = 0; m < 12; m++) {
                const pCol = pStartCol + m * 2;
                const eCol = pCol + 1;
                const pLet = getColLetter066(pCol);
                const eLet = getColLetter066(eCol);

                const totP = monthlySumP[m];
                const totE = monthlySumE[m];
                const pct = totP > 0 ? Math.min(monthlySumFulfilled[m] / totP, 1) : 0;

                // Programadas siempre van en pCol
                fRowP.getCell(pCol).value = {
                    formula: `SUM(${pLet}${startRow}:${pLet}${lastDataRow})`,
                    result: totP,
                };

                // Ejecutadas y % van en pCol si el pie tiene celdas combinadas por mes (Brigadas), o en eCol en el resto
                const targetECol = cfg.mergedFooterMonths ? pCol : eCol;
                const targetELet = getColLetter066(targetECol);

                fRowE.getCell(targetECol).value = {
                    formula: `SUM(${eLet}${startRow}:${eLet}${lastDataRow})`,
                    result: totE,
                };

                const pctCell = fRowPct.getCell(targetECol);
                pctCell.value = {
                    formula: `IFERROR(MIN(${targetELet}${footerRow + 1}/${pLet}${footerRow}, 1), 0)`,
                    result: pct,
                };
                pctCell.numFmt = '0%';
            }
        }

        const outBuffer = Buffer.from(await wb.xlsx.writeBuffer());
        const safeWs = String(workspace).replace(/\s+/g, '_');
        const filename = `F-SIG-066_Programa_Anual_Capacitaciones_2026_${safeWs}.xlsx`;

        return new NextResponse(outBuffer as unknown as BodyInit, {
            status: 200,
            headers: {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': `attachment; filename="${filename}"`,
                'Cache-Control': 'no-store, max-age=0',
            },
        });
    } catch (error: any) {
        console.error('Error in POST /api/training-subprograms/export:', error);
        return NextResponse.json(
            { error: error.message || 'Error al exportar F-SIG-066' },
            { status: 500 }
        );
    }
}
