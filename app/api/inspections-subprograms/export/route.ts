export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import ExcelJS from 'exceljs';

function getColLetter067(colIdx: number): string {
    let temp = 0;
    let letter = '';
    while (colIdx > 0) {
        temp = (colIdx - 1) % 26;
        letter = String.fromCharCode(temp + 65) + letter;
        colIdx = Math.floor((colIdx - temp - 1) / 26);
    }
    return letter;
}

function getCellStr067(cell: ExcelJS.Cell): string {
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

const SHEET_INSP_MAP = [
    { sheetName: 'Prog. Anual Insp. Segur.', key: 'subprog_insp_seguridad', defaultResp: 'Prevencionistas' },
    { sheetName: 'Prog. Anual de Insp. MA', key: 'subprog_insp_ma', defaultResp: 'Asistente MA' },
    { sheetName: 'Prog. Anual Insp. Salud', key: 'subprog_insp_salud', defaultResp: 'Lic. Enfermeria' },
    { sheetName: 'Prog. Anual Insp. SCSST', key: 'subprog_insp_scsst', defaultResp: 'SCSST' },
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
            'F-SIG-067_Programa_Anual_Inspecciones_SSOMA_Red_Vial_6_Pisco_Rev. 03.xlsx'
        );

        if (!fs.existsSync(templatePath)) {
            return NextResponse.json(
                { error: 'Plantilla oficial F-SIG-067 no encontrada en public/templates/digital/' },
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

        for (const cfg of SHEET_INSP_MAP) {
            const ws = wb.getWorksheet(cfg.sheetName);
            const prog = subprograms[cfg.key];
            if (!ws || !prog || !Array.isArray(prog.items) || prog.items.length === 0) continue;

            // 1. Sanitizar fórmulas compartidas para evitar errores de ExcelJS
            ws.eachRow(row => {
                row.eachCell({ includeEmpty: true }, cell => {
                    if (cell.type === ExcelJS.ValueType.Formula) {
                        const formula = (cell as any).formula;
                        if (formula && !formula.includes('#REF!')) {
                            cell.value = { formula, result: (cell as any).result };
                        } else {
                            cell.value = null;
                        }
                    }
                });
            });

            // 2. Detectar fila de meses (ENE..DIC) y columnas base
            let monthRow = -1;
            let eneCol = -1;
            for (let r = 1; r <= Math.min(20, ws.rowCount); r++) {
                const row = ws.getRow(r);
                for (let c = 1; c <= 20; c++) {
                    if (getCellStr067(row.getCell(c)).toUpperCase() === 'ENE') {
                        monthRow = r;
                        eneCol = c;
                        break;
                    }
                }
                if (monthRow !== -1) break;
            }
            if (monthRow === -1 || eneCol === -1) continue;

            const labelCol = eneCol - 1;
            const totalCol = eneCol + 12;
            const startRow = monthRow + 1;

            // Detectar titleCol (Col 1 para Segur/MA/Salud, Col 2 para SCSST)
            let titleCol = 1;
            for (let r = 1; r < monthRow; r++) {
                for (let c = 1; c <= 3; c++) {
                    const txt = getCellStr067(ws.getRow(r).getCell(c)).toUpperCase();
                    if (txt.includes('SEDE / PROYECTO') || txt.includes('MATRIZ DE INSPECCI')) {
                        titleCol = c;
                        break;
                    }
                }
            }

            // Actualizar Fecha de Actualización y Sede en cabecera
            for (let r = 1; r < monthRow; r++) {
                const lbl = getCellStr067(ws.getRow(r).getCell(titleCol)).toUpperCase();
                if (lbl.includes('FECHA DE ACTUALIZ')) {
                    ws.getRow(r).getCell(titleCol + 1).value = todayFormatted;
                }
                if (lbl.includes('SEDE') && workspace && !workspace.toLowerCase().includes('red vial 6')) {
                    ws.getRow(r).getCell(titleCol + 1).value = workspace;
                }
            }

            // 3. Detectar fila inicial del bloque de totales al pie
            let footerRow = -1;
            for (let r = startRow; r <= ws.rowCount; r++) {
                const row = ws.getRow(r);
                const txt = `${getCellStr067(row.getCell(titleCol))} ${getCellStr067(row.getCell(labelCol))}`.toUpperCase();
                if (txt.includes('TOTAL POR MES') || txt.includes('CUMPLIMIENTO EN %')) {
                    footerRow = r;
                    break;
                }
            }
            if (footerRow === -1) footerRow = ws.rowCount + 1;

            // 4. Clonar estilos de bloque de 3 filas (Responsable, Programado, Ejecutado) y 3 filas de pie
            const refR1 = ws.getRow(startRow);
            const refR2 = ws.getRow(startRow + 1);
            const refR3 = ws.getRow(startRow + 2);
            const h1 = refR1.height || 22;
            const h2 = refR2.height || 22;
            const h3 = refR3.height || 22;

            const s1: any[] = [];
            const s2: any[] = [];
            const s3: any[] = [];
            for (let c = 1; c <= totalCol; c++) {
                const c1 = JSON.parse(JSON.stringify(refR1.getCell(c).style || {}));
                const c2 = JSON.parse(JSON.stringify(refR2.getCell(c).style || {}));
                const c3 = JSON.parse(JSON.stringify(refR3.getCell(c).style || {}));
                if (c >= eneCol && c <= totalCol) {
                    delete c1.numFmt;
                    c2.numFmt = '0';
                    c3.numFmt = '0';
                }
                s1.push(c1);
                s2.push(c2);
                s3.push(c3);
            }

            const fRef1 = ws.getRow(footerRow);
            const fRef2 = ws.getRow(footerRow + 1);
            const fRef3 = ws.getRow(footerRow + 2);
            const fh1 = fRef1.height || 23;
            const fh2 = fRef2.height || 23;
            const fh3 = fRef3.height || 23;
            const fs1: any[] = [];
            const fs2: any[] = [];
            const fs3: any[] = [];
            for (let c = 1; c <= totalCol; c++) {
                fs1.push(JSON.parse(JSON.stringify(fRef1.getCell(c).style || {})));
                fs2.push(JSON.parse(JSON.stringify(fRef2.getCell(c).style || {})));
                fs3.push(JSON.parse(JSON.stringify(fRef3.getCell(c).style || {})));
            }

            // 5. Descombinar celdas desde startRow hacia abajo
            if ((ws as any)._merges) {
                const mergesToClear: string[] = [];
                for (const rangeStr of Object.keys((ws as any)._merges)) {
                    const m = (ws as any)._merges[rangeStr].model;
                    if (m.top >= startRow) {
                        mergesToClear.push(rangeStr);
                    }
                }
                mergesToClear.forEach(r => {
                    try { ws.unMergeCells(r); } catch {}
                });
            }

            // 6. Limpiar contenido y estilos previos desde startRow hacia abajo (sin usar insertRow para evitar filas duplicadas al final)
            const origRowCount = Math.max(ws.rowCount, ws.actualRowCount || 0);
            for (let r = startRow; r <= origRowCount; r++) {
                const row = ws.getRow(r);
                row.values = [];
                for (let c = 1; c <= totalCol + 2; c++) {
                    row.getCell(c).value = null;
                    row.getCell(c).style = {};
                }
            }

            // 7. Reconstruir bloques de 3 filas por cada inspección
            const items: any[] = prog.items;
            const pRowIndices: number[] = [];
            const eRowIndices: number[] = [];
            const monthlySumP = new Array(12).fill(0);
            const monthlySumE = new Array(12).fill(0);
            const monthlySumFulfilled = new Array(12).fill(0);

            const eneLet = getColLetter067(eneCol);
            const dicLet = getColLetter067(eneCol + 11);

            let curRow = startRow;
            for (const it of items) {
                const r1 = ws.getRow(curRow);
                const r2 = ws.getRow(curRow + 1);
                const r3 = ws.getRow(curRow + 2);
                r1.hidden = false;
                r2.hidden = false;
                r3.hidden = false;
                r1.height = h1;
                r2.height = h2;
                r3.height = h3;

                for (let c = 1; c <= totalCol; c++) {
                    r1.getCell(c).style = JSON.parse(JSON.stringify(s1[c - 1]));
                    r2.getCell(c).style = JSON.parse(JSON.stringify(s2[c - 1]));
                    r3.getCell(c).style = JSON.parse(JSON.stringify(s3[c - 1]));
                }

                // Título combinado verticalmente (3 filas) y horizontalmente si hay columnas entre titleCol y labelCol
                const titleEndCol = Math.max(titleCol, labelCol - 1);
                try { ws.mergeCells(curRow, titleCol, curRow + 2, titleEndCol); } catch {}

                const fullTitle = it.formCode && !String(it.title || '').includes(it.formCode)
                    ? `${it.title}\n${it.formCode}`
                    : (it.title || '');
                const titleCell = r1.getCell(titleCol);
                titleCell.value = fullTitle;
                titleCell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

                r1.getCell(labelCol).value = 'Responsable';
                r2.getCell(labelCol).value = 'Programado';
                r3.getCell(labelCol).value = 'Ejecutado';

                const respText = it.responsable || cfg.defaultResp;
                let itemTotP = 0;
                let itemTotE = 0;

                for (let m = 0; m < 12; m++) {
                    const colIdx = eneCol + m;
                    const pVal = Number(it.programmed?.[m]) || 0;
                    const eVal = Number(it.executed?.[m]) || 0;

                    itemTotP += pVal;
                    itemTotE += eVal;
                    monthlySumP[m] += pVal;
                    monthlySumE[m] += eVal;
                    monthlySumFulfilled[m] += Math.min(pVal, eVal);

                    r1.getCell(colIdx).value = respText;

                    const pCell = r2.getCell(colIdx);
                    pCell.value = pVal;
                    if (pVal > 0) {
                        pCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } };
                        pCell.font = { ...(pCell.font || {}), bold: true, color: { argb: 'FF1B365D' } };
                    }

                    const eCell = r3.getCell(colIdx);
                    eCell.value = eVal;
                    if (eVal > 0) {
                        eCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } };
                        eCell.font = { ...(eCell.font || {}), bold: true, color: { argb: 'FF006100' } };
                    }
                }

                // Columna TOTAL
                r1.getCell(totalCol).value = null;
                r2.getCell(totalCol).value = {
                    formula: `SUM(${eneLet}${curRow + 1}:${dicLet}${curRow + 1})`,
                    result: itemTotP,
                };
                r3.getCell(totalCol).value = {
                    formula: `SUM(${eneLet}${curRow + 2}:${dicLet}${curRow + 2})`,
                    result: itemTotE,
                };

                pRowIndices.push(curRow + 1);
                eRowIndices.push(curRow + 2);
                curRow += 3;
            }

            // Fila separadora en blanco
            const sepRow = ws.getRow(curRow);
            sepRow.hidden = false;
            sepRow.height = 10;
            curRow++;

            // 8. Reconstruir las 3 filas de totales al pie (sin #REF!)
            const fPIdx = curRow;
            const fEIdx = curRow + 1;
            const fPctIdx = curRow + 2;

            const fP = ws.getRow(fPIdx);
            const fE = ws.getRow(fEIdx);
            const fPct = ws.getRow(fPctIdx);
            fP.hidden = false;
            fE.hidden = false;
            fPct.hidden = false;
            fP.height = fh1;
            fE.height = fh2;
            fPct.height = fh3;

            for (let c = 1; c <= totalCol; c++) {
                fP.getCell(c).style = JSON.parse(JSON.stringify(fs1[c - 1]));
                fE.getCell(c).style = JSON.parse(JSON.stringify(fs2[c - 1]));
                fPct.getCell(c).style = JSON.parse(JSON.stringify(fs3[c - 1]));
            }

            try { ws.mergeCells(fPIdx, titleCol, fPIdx, labelCol); } catch {}
            try { ws.mergeCells(fEIdx, titleCol, fEIdx, labelCol); } catch {}
            try { ws.mergeCells(fPctIdx, titleCol, fPctIdx, labelCol); } catch {}

            fP.getCell(titleCol).value = 'TOTAL POR MES PROGRAMADO';
            fE.getCell(titleCol).value = 'TOTAL POR MES EJECUTADO';
            fPct.getCell(titleCol).value = 'CUMPLIMIENTO EN %';

            for (let m = 0; m < 12; m++) {
                const colIdx = eneCol + m;
                const colLet = getColLetter067(colIdx);

                const pRefs = pRowIndices.map(rIdx => `${colLet}${rIdx}`).join(',');
                const eRefs = eRowIndices.map(rIdx => `${colLet}${rIdx}`).join(',');
                const mPct = monthlySumP[m] > 0 ? Math.min(monthlySumFulfilled[m] / monthlySumP[m], 1) : 0;

                fP.getCell(colIdx).value = { formula: `SUM(${pRefs})`, result: monthlySumP[m] };
                fP.getCell(colIdx).numFmt = '0';

                fE.getCell(colIdx).value = { formula: `SUM(${eRefs})`, result: monthlySumE[m] };
                fE.getCell(colIdx).numFmt = '0';

                fPct.getCell(colIdx).value = {
                    formula: `IFERROR(MIN(${colLet}${fEIdx}/${colLet}${fPIdx}, 1), 0)`,
                    result: mPct,
                };
                fPct.getCell(colIdx).numFmt = '0%';
            }

            const grandP = monthlySumP.reduce((a, b) => a + b, 0);
            const grandE = monthlySumE.reduce((a, b) => a + b, 0);
            const grandFulfilled = monthlySumFulfilled.reduce((a, b) => a + b, 0);
            const grandPct = grandP > 0 ? Math.min(grandFulfilled / grandP, 1) : 0;
            const totLet = getColLetter067(totalCol);

            fP.getCell(totalCol).value = { formula: `SUM(${eneLet}${fPIdx}:${dicLet}${fPIdx})`, result: grandP };
            fP.getCell(totalCol).numFmt = '0';

            fE.getCell(totalCol).value = { formula: `SUM(${eneLet}${fEIdx}:${dicLet}${fEIdx})`, result: grandE };
            fE.getCell(totalCol).numFmt = '0';

            fPct.getCell(totalCol).value = {
                formula: `IFERROR(MIN(${totLet}${fEIdx}/${totLet}${fPIdx}, 1), 0)`,
                result: grandPct,
            };
            fPct.getCell(totalCol).numFmt = '0%';

            // 9. Eliminar cualquier fila sobrante debajo del pie de tabla y ajustar área de impresión
            const maxExistingRow = Math.max(ws.rowCount, origRowCount);
            if (maxExistingRow > fPctIdx) {
                ws.spliceRows(fPctIdx + 1, maxExistingRow - fPctIdx);
            }
            ws.pageSetup = {
                ...(ws.pageSetup || {}),
                printArea: `${getColLetter067(titleCol)}1:${totLet}${fPctIdx}`,
            };
        }

        const outBuffer = Buffer.from(await wb.xlsx.writeBuffer());
        const safeWs = String(workspace).replace(/\s+/g, '_');
        const filename = `F-SIG-067_Programa_Anual_Inspecciones_2026_${safeWs}.xlsx`;

        return new NextResponse(outBuffer as unknown as BodyInit, {
            status: 200,
            headers: {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': `attachment; filename="${filename}"`,
                'Cache-Control': 'no-store, max-age=0',
            },
        });
    } catch (error: any) {
        console.error('Error in POST /api/inspections-subprograms/export:', error);
        return NextResponse.json(
            { error: error.message || 'Error al exportar F-SIG-067' },
            { status: 500 }
        );
    }
}
