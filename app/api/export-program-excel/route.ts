export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import ExcelJS from 'exceljs';
import fs from 'fs';
import path from 'path';

const MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SET', 'OCT', 'NOV', 'DIC'];

const INSPECCION_OBJS = ['obj3', 'obj6', 'obj8'];
const CAPACITACION_OBJS = ['obj2', 'obj7', 'obj9', 'obj10', 'obj11'];
const MIXED_OBJS = ['obj1'];

function findPEColumns(ws: ExcelJS.Worksheet, defaultStart: number = 7): { targetColsP: number[], targetColsE: number[] } {
    let targetColsP: number[] = [];
    let targetColsE: number[] = [];
    
    // Buscar la fila que contenga al menos 12 'P' y 12 'E'
    for (let r = 1; r <= 20; r++) {
        const row = ws.getRow(r);
        const pCols: number[] = [];
        const eCols: number[] = [];
        for(let c=1; c<=40; c++) {
            const cellValue = row.getCell(c).value;
            let val = '';
            if (cellValue && typeof cellValue === 'object' && 'richText' in cellValue) {
                val = (cellValue as any).richText.map((rt: any) => rt.text).join('').trim().toUpperCase();
            } else {
                val = String(cellValue || '').trim().toUpperCase();
            }
            if(val === 'P' || val === 'PROGRAMADO') pCols.push(c);
            if (val === 'E') eCols.push(c);
        }
        if (pCols.length >= 12 && eCols.length >= 12) {
            targetColsP = pCols.slice(0, 12);
            targetColsE = eCols.slice(0, 12);
            return { targetColsP, targetColsE };
        }
    }
    
    // Fallback
    for(let i=0; i<12; i++) {
        targetColsP.push(defaultStart + i*2);
        targetColsE.push(defaultStart + 1 + i*2);
    }
    return { targetColsP, targetColsE };
}

function getColLetter(colIdx: number) {
    let temp = 0;
    let letter = '';
    while (colIdx > 0) {
        temp = (colIdx - 1) % 26;
        letter = String.fromCharCode(temp + 65) + letter;
        colIdx = Math.floor((colIdx - temp - 1) / 26);
    }
    return letter;
}

async function getTemplateBuffer(tipo: string): Promise<Buffer | null> {
    try {
        const row = await db.fetchOne('SELECT file_data FROM program_templates WHERE tipo = ?', [tipo]);
        if (!row || !row.file_data) return null;
        return Buffer.from(row.file_data, 'base64');
    } catch {
        return null;
    }
}

async function getAllProgramData(): Promise<Record<string, any[]>> {
    const records = await db.fetchAll('SELECT * FROM annual_program');
    const programData: Record<string, any[]> = {};
    records.forEach((r: any) => {
        try {
            programData[r.objective_id] = r.data_json ? JSON.parse(r.data_json) : [];
        } catch {
            programData[r.objective_id] = [];
        }
    });
    return programData;
}

// ─────────────────────────────────────────────────────────────────────────────
// EXPORTAR CAPACITACIONES (F-SIG-066)
// ─────────────────────────────────────────────────────────────────────────────
async function exportCapacitaciones(matrixData: Record<string, any>): Promise<Buffer> {
    const templateBuffer = await getTemplateBuffer('capacitacion');
    const wb = new ExcelJS.Workbook();
    
    if (templateBuffer) {
        await wb.xlsx.load(templateBuffer as any);
    } else {
        const ws = wb.addWorksheet('Prog. Anual Capacitaciones');
        ws.addRow(['N°', 'TEMA', 'ÁREA', 'SEDE', 'TIPO', 'MODALIDAD']);
    }

    const targetSheets: ExcelJS.Worksheet[] = [];
    for (const sheet of wb.worksheets) {
        let isTemplate = false;
        for (let r = 1; r <= Math.min(20, sheet.rowCount); r++) {
            for (let c = 1; c <= 10; c++) {
                const cellValue = sheet.getRow(r).getCell(c).value;
                let val = '';
                if (cellValue && typeof cellValue === 'object' && 'richText' in cellValue) {
                    val = (cellValue as any).richText.map((rt: any) => rt.text).join('').toUpperCase();
                } else {
                    val = String(cellValue || '').toUpperCase();
                }
                if (val.includes('PROGRAMA ANUAL DE')) {
                    isTemplate = true;
                    break;
                }
            }
            if (isTemplate) break;
        }
        if (isTemplate) targetSheets.push(sheet);
    }
    if (targetSheets.length === 0) targetSheets.push(wb.worksheets[0]);

    const allActivities: any[] = [];

    const normalizeStr = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

    const extractData = (objs: string[], isMixed: boolean, targetTipo: string) => {
        objs.forEach(id => {
            const areaMap = matrixData[id] || {};
            Object.keys(areaMap).forEach(area => {
                Object.keys(areaMap[area]).forEach(desc => {
                    const item = areaMap[area][desc];
                    let actualTipo = item.tipo;
                    if (!desc || desc.trim().length < 2) return;
                    if (!actualTipo || actualTipo === 'otro') {
                        const dNorm = normalizeStr(desc);
                        if (dNorm.includes('capacitacion') || dNorm.includes('induccion') || dNorm.includes('charla')) actualTipo = 'capacitacion';
                        else if (dNorm.includes('inspeccion') || dNorm.includes('observacion')) actualTipo = 'inspeccion';
                    }
                    if (isMixed && normalizeStr(actualTipo) !== normalizeStr(targetTipo)) return;
                    
                    const monthsP = item.programmed;
                    const monthsE = item.executed;
                    const totalP = monthsP.reduce((a: number, b: number) => a + (Number(b) || 0), 0);
                    
                    allActivities.push({ 
                        act: { description: desc, area, subtype: 'Capacitación', modality: 'Interna', sede: 'Proyecto' }, 
                        monthsP, monthsE, totalP
                    });
                });
            });
        });
    };

    extractData(CAPACITACION_OBJS, false, '');
    extractData(MIXED_OBJS, true, 'capacitacion');

    for (const ws of targetSheets) {
        let startRow = 9; 
        for (let r = 1; r <= Math.min(25, ws.rowCount); r++) {
            const row = ws.getRow(r);
            let foundP = false;
            for (let c = 1; c <= 40; c++) {
                const cellValue = row.getCell(c).value;
                let val = '';
                if (cellValue && typeof cellValue === 'object' && 'richText' in cellValue) {
                    val = (cellValue as any).richText.map((rt: any) => rt.text).join('').trim().toUpperCase();
                } else {
                    val = String(cellValue || '').trim().toUpperCase();
                }
                if (val === 'P' || val === 'PROGRAMADO') foundP = true;
            }
            if (foundP) {
                startRow = r + 1;
                break;
            }
        }

        const refRow = ws.getRow(startRow);
        const styles: any[] = [];
        for(let c=1; c<=33; c++) {
            styles.push(JSON.parse(JSON.stringify(refRow.getCell(c).style)));
        }

        // Universal Shared Formula Sanitizer
        ws.eachRow((row) => {
            row.eachCell({ includeEmpty: true }, (cell) => {
                if (cell.type === ExcelJS.ValueType.Formula && cell.formula) {
                    cell.value = { formula: cell.formula, result: cell.result };
                }
            });
        });

        let footerRow = ws.rowCount;
        for (let r = startRow; r <= ws.rowCount; r++) {
            const val = String(ws.getRow(r).getCell(1).value || '') + String(ws.getRow(r).getCell(2).value || '');
            if (val.match(/Leyenda|Cumplimiento|TOTAL DE/i)) {
                footerRow = r;
                break;
            }
        }

        for (let r = startRow; r < footerRow; r++) {
            const row = ws.getRow(r);
            row.eachCell(cell => {
                if (cell.type === ExcelJS.ValueType.Formula) {
                    cell.value = cell.result !== undefined ? cell.result : null;
                }
            });
        }

        let currentRowIdx = startRow;
        let counter = 1;
        const { targetColsP, targetColsE } = findPEColumns(ws, 6);
        
        // Remove vertical merges in the data area so hidden rows aren't corrupted
        if (ws._merges) {
            const mergesToClear: string[] = [];
            for (const rangeStr of Object.keys(ws._merges)) {
                const m = ws._merges[rangeStr].model;
                if (m.top !== m.bottom && m.bottom >= startRow && m.top < footerRow) {
                    mergesToClear.push(rangeStr);
                }
            }
            mergesToClear.forEach(r => { try { ws.unMergeCells(r); } catch(e) {} });
        }

        allActivities.forEach((data) => {
            if (currentRowIdx >= footerRow) {
                ws.insertRow(currentRowIdx, []);
                footerRow++; 
            }

            const row = ws.getRow(currentRowIdx);
            row.hidden = false;
            // Removed row.height = 15 to allow auto-fit
            for(let col = 1; col <= 33; col++) {
                row.getCell(col).style = JSON.parse(JSON.stringify(styles[col - 1]));
                // Ensure alignment and borders are preserved
                if (styles[col - 1].alignment) row.getCell(col).alignment = { ...styles[col - 1].alignment, wrapText: true };
            }
            row.getCell(1).value = counter++;
            row.getCell(2).value = data.act.description;
            // Column 3 is merged with Column 2
            
            // Forcefully clear all merges intersecting with B and C on this row
            const mergesArr = Object.keys(ws._merges || {});
            for (const rangeStr of mergesArr) {
                const m = ws._merges[rangeStr].model;
                if (m.top <= currentRowIdx && m.bottom >= currentRowIdx && m.left <= 3 && m.right >= 2) {
                    try { ws.unMergeCells(rangeStr); } catch(e) {}
                }
            }
            try { ws.mergeCells(`B${currentRowIdx}:C${currentRowIdx}`); } catch(e) {}
            
            row.getCell(4).value = data.act.sede || 'Proyecto'; // LUGAR / SEDE
            row.getCell(5).value = data.act.area || 'Personal de Obra'; // PARTICIPANTES
            row.getCell(7).value = data.act.modality || 'Interna'; // CAPACITACIÓN, DIFUSIÓN, CHARLA

            for (let col = 2; col <= 5; col++) {
                row.getCell(col).font = { ...row.getCell(col).font, color: { argb: 'FF000000' } };
            }

            for (let i = 0; i < 12; i++) {
                row.getCell(targetColsP[i]).value = Number(data.monthsP[i]) || '';
                row.getCell(targetColsE[i]).value = Number(data.monthsE[i]) || '';
            }
            
            const lastCol = targetColsE[11] + 1; 
            row.getCell(lastCol).value = data.totalP;
            
            row.commit();
            currentRowIdx++;
        });

        for (let r = currentRowIdx; r < footerRow; r++) {
            const row = ws.getRow(r);
            for(let c=1; c<=33; c++) row.getCell(c).value = null;
        }

        // Update footer formulas to encompass the new row range
        for (let r = footerRow; r <= ws.rowCount; r++) {
            const fRow = ws.getRow(r);
            fRow.eachCell(cell => {
                if (cell.type === ExcelJS.ValueType.Formula && cell.formula) {
                    const newFormula = cell.formula.replace(/([A-Z]+)\d+:\1\d+/g, (match, col) => {
                        return `${col}${startRow}:${col}${currentRowIdx - 1}`;
                    });
                    cell.value = { formula: newFormula, result: cell.result };
                }
            });
        }

        // Specifically cap percentage row formulas
        let pRowIdx = -1;
        let eRowIdx = -1;
        let pctRowIdx = -1;
        for (let r = footerRow; r <= ws.rowCount; r++) {
            const valStr = String(ws.getRow(r).getCell(1).value || '') + String(ws.getRow(r).getCell(2).value || '');
            if (valStr.match(/TOTAL DE CAPACITACIONES PROGRAMADAS/i)) pRowIdx = r;
            if (valStr.match(/TOTAL DE CAPACITACIONES EJECUTADAS/i)) eRowIdx = r;
            if (valStr.match(/PORCENTAJE DE CUMPLIMIENTO/i)) pctRowIdx = r;
        }

        if (pRowIdx !== -1 && eRowIdx !== -1 && pctRowIdx !== -1) {
            const pctRow = ws.getRow(pctRowIdx);
            for (let i = 0; i < 12; i++) {
                const colP = targetColsP[i];
                const colE = targetColsE[i];
                const pCell = ws.getRow(pRowIdx).getCell(colP);
                const eCell = ws.getRow(eRowIdx).getCell(colP);
                const colLetter = pCell.address.replace(/[0-9]/g, '');
                
                // Calculate static totals in JS to apply row-level capping correctly
                let totalP = 0;
                let totalE = 0;
                let totalFulfilled = 0;
                
                for (let r = startRow; r < currentRowIdx; r++) {
                    const dataRow = ws.getRow(r);
                    const pVal = Number(dataRow.getCell(colP).value) || 0;
                    const eVal = Number(dataRow.getCell(colE).value) || 0;
                    
                    totalP += pVal;
                    totalE += eVal;
                    totalFulfilled += Math.min(pVal, eVal);
                }
                
                pCell.value = totalP;
                eCell.value = totalE;
                
                const percentage = totalP > 0 ? Math.round((totalFulfilled / totalP) * 100) : 0;
                pctRow.getCell(colP).value = percentage;
            }
        }
    }

    return Buffer.from(await wb.xlsx.writeBuffer());
}

// ─────────────────────────────────────────────────────────────────────────────
// EXPORTAR INSPECCIONES (F-SIG-067)
// ─────────────────────────────────────────────────────────────────────────────
async function exportInspecciones(matrixData: Record<string, any>): Promise<Buffer> {
    const templateBuffer = await getTemplateBuffer('inspeccion');
    const wb = new ExcelJS.Workbook();
    
    if (templateBuffer) {
        await wb.xlsx.load(templateBuffer as any);
    } else {
        wb.addWorksheet('Prog. Anual de Insp. SHO');
    }

    const sheetDataMap = [
        { name: 'Prog. Anual de Insp. SHO', objs: ['obj3'], mixed: true },
        { name: 'Prog. Anual Insp. Salud', objs: ['obj6'], mixed: false },
        { name: 'Prog. Anual de Insp. MA', objs: ['obj8'], mixed: false }
    ];

    sheetDataMap.forEach(mapData => {
        let ws = wb.getWorksheet(mapData.name);
        if (!ws) {
            ws = wb.worksheets[sheetDataMap.indexOf(mapData)];
            if (!ws) return;
        }

        // Determine data start and label column by looking for the "Responsable" cell
        let dataStart = 10;
        let labelCol = 2;
        for (let r = 1; r <= ws.rowCount; r++) {
            let found = false;
            for (let c = 1; c <= 10; c++) {
                const cell = ws.getRow(r).getCell(c);
                if (cell.value && String(cell.value).toLowerCase().includes('responsable')) {
                    dataStart = r;
                    labelCol = c;
                    found = true;
                    break;
                }
            }
            if (found) break;
        }
        const eneCol = labelCol + 1;
        const totalCol = eneCol + 12;

        const groupedActivities = new Map<string, any>();
        
        const normalizeStr = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

        const extractData = (objs: string[], isMixed: boolean) => {
            objs.forEach(id => {
                const areaMap = matrixData[id] || {};
                Object.keys(areaMap).forEach(area => {
                    Object.keys(areaMap[area]).forEach(desc => {
                        const item = areaMap[area][desc];
                        let actualTipo = item.tipo;
                        if (!actualTipo || actualTipo === 'otro') {
                            const dNorm = normalizeStr(desc);
                            if (dNorm.includes('capacitacion') || dNorm.includes('induccion') || dNorm.includes('charla')) actualTipo = 'capacitacion';
                            else if (dNorm.includes('inspeccion') || dNorm.includes('observacion')) actualTipo = 'inspeccion';
                        }
                        if (isMixed && normalizeStr(actualTipo) !== 'inspeccion') return;
                        
                        const resp = area || 'Prevencionistas';
                        const key = `${desc}_${resp}`;
                        if (!groupedActivities.has(key)) {
                            groupedActivities.set(key, { 
                                act: { description: desc }, 
                                resp,
                                mp: item.programmed, 
                                me: item.executed 
                            });
                        }
                    });
                });
            });
        };

        extractData(mapData.objs, false);
        
        // Also pull in any items from ALL OTHER objectives (Health, Environment, etc.) that have been explicitly typed as 'inspeccion' (or auto-detected)
        const allOtherObjs = Object.keys(matrixData).filter(o => !mapData.objs.includes(o));
        extractData(allOtherObjs, true);

        // Universal Shared Formula Sanitizer: Break all shared formula links to prevent ExcelJS crashes during row operations
        ws.eachRow((row) => {
            row.eachCell({ includeEmpty: true }, (cell) => {
                if (cell.type === ExcelJS.ValueType.Formula && cell.formula) {
                    cell.value = { formula: cell.formula, result: cell.result };
                }
            });
        });

        const refRow1 = ws.getRow(dataStart);
        const refRow2 = ws.getRow(dataStart + 1);
        const refRow3 = ws.getRow(dataStart + 2);
        const height1 = refRow1.height;
        const height2 = refRow2.height;
        const height3 = refRow3.height;
        
        const styles1: any[] = [];
        const styles2: any[] = [];
        const styles3: any[] = [];
        for(let c=1; c<=40; c++) {
            // Clone style and purge any corrupted number formatting from the template
            const s1 = { ...refRow1.getCell(c).style }; delete s1.numFmt;
            const s2 = { ...refRow2.getCell(c).style }; delete s2.numFmt;
            const s3 = { ...refRow3.getCell(c).style }; delete s3.numFmt;
            
            styles1.push(s1);
            styles2.push(s2);
            styles3.push(s3);
        }

        // Wipe EVERYTHING below dataStart to ensure no garbage or broken footers are left
        for (let r = ws.rowCount; r >= dataStart; r--) {
            try { 
                ws.spliceRows(r, 1); 
            } catch(e) {
                const row = ws.getRow(r);
                row.values = [];
                for(let c=1; c<=40; c++) row.getCell(c).style = {};
                row.hidden = true;
                row.height = 0;
            }
        }

        let currentRowIdx = dataStart;
        
        const startLetter = ws.getColumn(eneCol).letter;
        const endLetter = ws.getColumn(eneCol + 11).letter;

        // Rebuild exactly the number of rows needed for the activities
        const activitiesList = Array.from(groupedActivities.values());
        for (let i = 0; i < activitiesList.length; i++) {
            ws.insertRow(currentRowIdx, []);
            ws.insertRow(currentRowIdx + 1, []);
            ws.insertRow(currentRowIdx + 2, []);

            const r1 = ws.getRow(currentRowIdx);
            const r2 = ws.getRow(currentRowIdx + 1);
            const r3 = ws.getRow(currentRowIdx + 2);
            r1.hidden = false; r2.hidden = false; r3.hidden = false;
            if (height1) r1.height = height1;
            if (height2) r2.height = height2;
            if (height3) r3.height = height3;

            for(let c=1; c<=40; c++) {
                r1.getCell(c).style = styles1[c-1];
                r2.getCell(c).style = styles2[c-1];
                r3.getCell(c).style = styles3[c-1];
                
                if (c >= labelCol && c <= totalCol) {
                    r1.getCell(c).font = { ...r1.getCell(c).font, color: { argb: 'FF000000' } };
                    r2.getCell(c).font = { ...r2.getCell(c).font, color: { argb: 'FF000000' } };
                    r3.getCell(c).font = { ...r3.getCell(c).font, color: { argb: 'FF000000' } };
                }
            }

            // Unmerge previous columns
            for (let c = 1; c <= labelCol; c++) {
                const letter = ws.getColumn(c).letter;
                try { ws.unMergeCells(`${letter}${currentRowIdx}`); } catch {}
                try { ws.unMergeCells(`${letter}${currentRowIdx+1}`); } catch {}
                try { ws.unMergeCells(`${letter}${currentRowIdx+2}`); } catch {}
            }

            // Merge Description cells
            if (labelCol > 1) {
                try { ws.mergeCells(`A${currentRowIdx}:${ws.getColumn(labelCol - 1).letter}${currentRowIdx + 2}`); } catch {}
            } else {
                try { ws.mergeCells(`A${currentRowIdx}:A${currentRowIdx + 2}`); } catch {}
            }

            const group = activitiesList[i];
            
            const descCell = r1.getCell(1);
            descCell.value = group.act.description;
            descCell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

            r1.getCell(labelCol).value = 'Responsable';
            r2.getCell(labelCol).value = 'Programado';
            r3.getCell(labelCol).value = 'Ejecutado';

            for (let m = 0; m < 12; m++) {
                const colIdx = eneCol + m;
                const pVal = Number(group.mp[m]) || 0;
                const eVal = Number(group.me[m]) || 0;
                
                r1.getCell(colIdx).value = group.resp || 'Prevencionistas';
                r2.getCell(colIdx).value = pVal;
                r3.getCell(colIdx).value = eVal;
            }
            
            // Total Column
            const totalLetter = ws.getColumn(totalCol).letter;
            r1.getCell(totalCol).value = null; 
            r2.getCell(totalCol).value = { formula: `SUM(${startLetter}${currentRowIdx + 1}:${endLetter}${currentRowIdx + 1})` };
            
            let rowMinTerms = [];
            for (let m = 0; m < 12; m++) {
                const mLetter = ws.getColumn(eneCol + m).letter;
                rowMinTerms.push(`MIN(${mLetter}${currentRowIdx + 1},${mLetter}${currentRowIdx + 2})`);
            }
            r3.getCell(totalCol).value = { formula: `IF(${totalLetter}${currentRowIdx + 1}>0, (${rowMinTerms.join('+')})/${totalLetter}${currentRowIdx + 1}, 0)` };
            r3.getCell(totalCol).numFmt = '0%';

            currentRowIdx += 3;
        }

        // Add 1 blank separator row
        ws.insertRow(currentRowIdx, []);
        ws.getRow(currentRowIdx).height = 10;
        currentRowIdx++;

        // Add the Footer
        const pctRowIdx = currentRowIdx;
        const eRowIdx = currentRowIdx + 1;
        const pRowIdx = currentRowIdx + 2;

        ws.insertRow(pctRowIdx, []);
        ws.insertRow(eRowIdx, []);
        ws.insertRow(pRowIdx, []);

        const pctRow = ws.getRow(pctRowIdx);
        const eRow = ws.getRow(eRowIdx);
        const pRow = ws.getRow(pRowIdx);

        pctRow.height = height1 || 25;
        eRow.height = height2 || 25;
        pRow.height = height3 || 25;

        // Apply styles to footer
        const footerStyleBlue = {
            fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } },
            font: { bold: true, color: { argb: 'FF000000' } },
            border: { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} },
            alignment: { vertical: 'middle', horizontal: 'center', wrapText: true }
        } as Partial<ExcelJS.Style>;

        const footerStyleWhite = {
            fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } },
            font: { bold: true, color: { argb: 'FF000000' } },
            border: { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} },
            alignment: { vertical: 'middle', horizontal: 'center' }
        } as Partial<ExcelJS.Style>;
        
        for (let i = 1; i <= totalCol; i++) {
            pctRow.getCell(i).style = footerStyleBlue;
            if (i >= eneCol) {
                eRow.getCell(i).style = footerStyleWhite;
                pRow.getCell(i).style = footerStyleWhite;
            } else {
                eRow.getCell(i).style = footerStyleBlue;
                pRow.getCell(i).style = footerStyleBlue;
            }
        }

        try { ws.mergeCells(`A${pctRowIdx}:${ws.getColumn(labelCol).letter}${pctRowIdx}`); } catch {}
        try { ws.mergeCells(`A${eRowIdx}:${ws.getColumn(labelCol).letter}${eRowIdx}`); } catch {}
        try { ws.mergeCells(`A${pRowIdx}:${ws.getColumn(labelCol).letter}${pRowIdx}`); } catch {}

        pctRow.getCell(1).value = 'CUMPLIMIENTO EN PORCENTAJE';
        eRow.getCell(1).value = 'TOTAL POR MES EJECUTADO';
        pRow.getCell(1).value = 'TOTAL POR MES PROGRAMADO';

        for (let i = 0; i < 12; i++) {
            const colIdx = eneCol + i;
            const colLetter = ws.getColumn(colIdx).letter;
            
            let pRowSumCells = [];
            let eRowSumCells = [];
            
            let minTerms = [];
            for (let r = dataStart; r < pctRowIdx - 1; r += 3) {
                pRowSumCells.push(`${colLetter}${r + 1}`);
                eRowSumCells.push(`${colLetter}${r + 2}`);
                minTerms.push(`MIN(${colLetter}${r + 1},${colLetter}${r + 2})`);
            }
            
            if (pRowSumCells.length > 0) {
                pRow.getCell(colIdx).value = { formula: `SUM(${pRowSumCells.join(',')})` };
                eRow.getCell(colIdx).value = { formula: `SUM(${eRowSumCells.join(',')})` };
            } else {
                pRow.getCell(colIdx).value = 0;
                eRow.getCell(colIdx).value = 0;
            }
            
            const pctCell = pctRow.getCell(colIdx);
            if (minTerms.length > 0) {
                pctCell.value = { formula: `IF(${colLetter}${pRowIdx}>0, (${minTerms.join('+')})/${colLetter}${pRowIdx}, 0)` };
            } else {
                pctCell.value = 0;
            }
            pctCell.numFmt = '0%';
        }

        const totalLetter = ws.getColumn(totalCol).letter;
        const startTotalLetter = ws.getColumn(eneCol).letter;
        const endTotalLetter = ws.getColumn(eneCol + 11).letter;
        
        pRow.getCell(totalCol).value = { formula: `SUM(${startTotalLetter}${pRowIdx}:${endTotalLetter}${pRowIdx})` };
        pRow.getCell(totalCol).numFmt = '0';
        
        eRow.getCell(totalCol).value = { formula: `SUM(${startTotalLetter}${eRowIdx}:${endTotalLetter}${eRowIdx})` };
        eRow.getCell(totalCol).numFmt = '0';
        
        const grandPctCell = pctRow.getCell(totalCol);
        
        let allMinTerms = [];
        for (let m = 0; m < 12; m++) {
            const mLetter = ws.getColumn(eneCol + m).letter;
            for (let r = dataStart; r < pctRowIdx - 1; r += 3) {
                allMinTerms.push(`MIN(${mLetter}${r + 1},${mLetter}${r + 2})`);
            }
        }
        
        if (allMinTerms.length > 0) {
            grandPctCell.value = { formula: `IF(${totalLetter}${pRowIdx}>0, (${allMinTerms.join('+')})/${totalLetter}${pRowIdx}, 0)` };
        } else {
            grandPctCell.value = 0;
        }
        grandPctCell.numFmt = '0%';
    });

    return Buffer.from(await wb.xlsx.writeBuffer());
}

// ─────────────────────────────────────────────────────────────────────────────
// EXPORTAR ACTIVIDADES GENERAL (F-SIG-023 V03)
// ─────────────────────────────────────────────────────────────────────────────
const FSIG023_MONTH_RANGES = [
    { name: 'ENERO', startCol: 7, endCol: 16, pCol: 15, eCol: 16 },
    { name: 'FEBRERO', startCol: 17, endCol: 24, pCol: 23, eCol: 24 },
    { name: 'MARZO', startCol: 25, endCol: 32, pCol: 31, eCol: 32 },
    { name: 'ABRIL', startCol: 33, endCol: 42, pCol: 41, eCol: 42 },
    { name: 'MAYO', startCol: 43, endCol: 50, pCol: 49, eCol: 50 },
    { name: 'JUNIO', startCol: 51, endCol: 58, pCol: 57, eCol: 58 },
    { name: 'JULIO', startCol: 59, endCol: 68, pCol: 67, eCol: 68 },
    { name: 'AGOSTO', startCol: 69, endCol: 76, pCol: 75, eCol: 76 },
    { name: 'SETIEMBRE', startCol: 77, endCol: 84, pCol: 83, eCol: 84 },
    { name: 'OCTUBRE', startCol: 85, endCol: 94, pCol: 93, eCol: 94 },
    { name: 'NOVIEMBRE', startCol: 95, endCol: 102, pCol: 101, eCol: 102 },
    { name: 'DICIEMBRE', startCol: 103, endCol: 112, pCol: 111, eCol: 112 },
];

const OFFICIAL_OBJECTIVES = [
    { id: 'obj1', num: 1, fullTitle: '1. Asegurar la consulta, participación e información activa de los trabajadores y sus representantes' },
    { id: 'obj2', num: 2, fullTitle: '2. Asegurar la formación, capacitación y entrenamiento de los trabajadores en seguridad' },
    { id: 'obj3', num: 3, fullTitle: '3. Reducir y corregir la cantidad de condiciones inseguras mediante inspecciones continuas' },
    { id: 'obj4', num: 4, fullTitle: '4. Identificar y evaluar permanentemente los peligros y controlar los riesgos en el origen' },
    { id: 'obj5', num: 5, fullTitle: '5. Identificar y realizar el seguimiento al personal con enfermedades ocupacionales (Vigilancia de Salud)' },
    { id: 'obj6', num: 6, fullTitle: '6. Garantizar la preparación y respuesta oportuna ante emergencias en obra' },
    { id: 'obj7', num: 7, fullTitle: '7. Asegurar el cumplimiento ambiental, manejo de residuos sólidos y Plan de Manejo Ambiental (PMA)' },
    { id: 'obj8', num: 8, fullTitle: '8. Garantizar el cumplimiento y actualización de la matriz de requisitos legales aplicables en seguridad, salud ocupacional y medio ambiente.' },
    { id: 'obj9', num: 9, fullTitle: '9. Promover y ejecutar acciones de mejora continua derivados de inspecciones, auditorías, incidentes y revisiones del sistema de gestión SSTMA.' },
];

function normalizeActivityKey(str: string): string {
    return (str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

function getCellText(cell: ExcelJS.Cell): string {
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

async function getPhysicalActividadesTemplate(): Promise<Buffer | null> {
    const candidatePaths = [
        path.join(process.cwd(), 'public', 'templates', 'digital', 'F-SIG-023 Programa Anual de Gestión SSTMA B V03 20.11.2023.xlsx'),
        path.join(process.cwd(), 'public', 'templates', 'F-SIG-023 Programa Anual de Gestión SSTMA B V03 20.11.2023.xlsx'),
    ];
    for (const p of candidatePaths) {
        if (fs.existsSync(p)) {
            return fs.readFileSync(p);
        }
    }
    return null;
}

async function exportActividades(
    matrixData: Record<string, any> | null,
    activitiesInput?: any[],
    workspace?: string
): Promise<Buffer> {
    const physicalBuffer = await getPhysicalActividadesTemplate();
    const templateBuffer = physicalBuffer || (await getTemplateBuffer('actividades'));
    const wb = new ExcelJS.Workbook();

    if (templateBuffer) {
        await wb.xlsx.load(templateBuffer as any);
    } else {
        throw new Error('No se encontró la plantilla oficial F-SIG-023');
    }

    const ws =
        wb.getWorksheet('Prog. Gestión Anual SSTMA') ||
        wb.worksheets.find(s => s.name.toLowerCase().includes('prog')) ||
        wb.worksheets[0];

    // 1. Actualizar metadatos de cabecera (fecha de actualización y sede si aplica)
    const dateCell = ws.getCell('C10');
    dateCell.value = new Date();
    dateCell.numFmt = 'dd/mm/yyyy';
    if (workspace && !workspace.toLowerCase().includes('red vial 6')) {
        ws.getCell('C6').value = workspace.toUpperCase();
    }

    // 2. Detectar fila de inicio (16) y fila de pie (Leyenda, 33)
    const startRow = 16;
    let footerRow = 33;
    for (let r = startRow; r <= ws.rowCount; r++) {
        const aVal = getCellText(ws.getRow(r).getCell(1));
        const dVal = getCellText(ws.getRow(r).getCell(4));
        if (/leyenda/i.test(aVal) || /actividades programadas/i.test(dVal)) {
            footerRow = r;
            break;
        }
    }

    // 3. Extraer metadatos oficiales de las filas base de la plantilla (Frecuencia, Responsable, Aplicado en, Comentarios, Altura)
    const templateMetaList: Array<{
        normKey: string;
        desc: string;
        frequency: string;
        responsible: string;
        appliedIn: string;
        comments: string;
        height?: number;
    }> = [];

    for (let r = startRow; r < footerRow; r++) {
        const row = ws.getRow(r);
        const desc = getCellText(row.getCell(3));
        if (!desc) continue;
        templateMetaList.push({
            normKey: normalizeActivityKey(desc),
            desc,
            frequency: getCellText(row.getCell(4)) || 'Mensual',
            responsible: getCellText(row.getCell(5)) || 'Jefe de SSOMA',
            appliedIn: getCellText(row.getCell(6)) || 'Obra',
            comments: getCellText(row.getCell(118)) || '',
            height: row.height,
        });
    }

    const findTemplateMeta = (desc: string) => {
        const norm = normalizeActivityKey(desc);
        if (!norm) return null;
        // Exact match first
        let found = templateMetaList.find(m => m.normKey === norm);
        if (found) return found;
        // Prefix / substring match (first 25 chars)
        const prefix = norm.slice(0, 25);
        found = templateMetaList.find(
            m => m.normKey.includes(prefix) || norm.includes(m.normKey.slice(0, 25))
        );
        return found || null;
    };

    // 4. Clonar estilos de fila blanca (R17) y fila gris alternada (R19), más barras P (azul) y E (verde)
    const whiteRefRow = ws.getRow(17);
    const grayRefRow = ws.getRow(19);
    const whiteStyles: any[] = [];
    const grayStyles: any[] = [];
    for (let c = 1; c <= 120; c++) {
        const wsStyle = JSON.parse(JSON.stringify(whiteRefRow.getCell(c).style || {}));
        const gsStyle = JSON.parse(JSON.stringify(grayRefRow.getCell(c).style || {}));
        // Limpiar cualquier relleno azul heredado en las columnas de semanas (7..112)
        if (c >= 7 && c <= 112) {
            wsStyle.fill = { type: 'pattern', pattern: 'none' };
            gsStyle.fill = { type: 'pattern', pattern: 'none' };
            wsStyle.font = { name: 'Arial', size: 9, color: { argb: 'FF000000' } };
            gsStyle.font = { name: 'Arial', size: 9, color: { argb: 'FF000000' } };
            wsStyle.alignment = { vertical: 'middle', horizontal: 'center' };
            gsStyle.alignment = { vertical: 'middle', horizontal: 'center' };
        }
        whiteStyles.push(wsStyle);
        grayStyles.push(gsStyle);
    }

    const footerRow1Styles: any[] = [];
    const footerRow2Styles: any[] = [];
    const origFooter1 = ws.getRow(footerRow);
    const origFooter2 = ws.getRow(footerRow + 1);
    const footer1Height = origFooter1.height || 24;
    const footer2Height = origFooter2.height || 24;
    for (let c = 1; c <= 120; c++) {
        footerRow1Styles.push(JSON.parse(JSON.stringify(origFooter1.getCell(c).style || {})));
        footerRow2Styles.push(JSON.parse(JSON.stringify(origFooter2.getCell(c).style || {})));
    }

    // 5. Sanitizar fórmulas compartidas en toda la hoja para evitar errores de ExcelJS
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

    // 6. Construir lista ordenada de actividades agrupadas por objetivo (obj1..obj9)
    type ActivityExportItem = {
        objId: string;
        objNum: number;
        objTitle: string;
        desc: string;
        area: string;
        programmed: number[];
        executed: number[];
    };

    const orderedActivities: ActivityExportItem[] = [];

    if (Array.isArray(activitiesInput) && activitiesInput.length > 0) {
        const byObj = new Map<string, ActivityExportItem[]>();
        for (const obj of OFFICIAL_OBJECTIVES) byObj.set(obj.id, []);
        for (const act of activitiesInput) {
            const objDef =
                OFFICIAL_OBJECTIVES.find(o => o.id === act.objId) || OFFICIAL_OBJECTIVES[0];
            const list = byObj.get(objDef.id) || [];
            list.push({
                objId: objDef.id,
                objNum: objDef.num,
                objTitle: objDef.fullTitle,
                desc: act.desc || act.description || '',
                area: act.area || '',
                programmed: Array.from({ length: 12 }, (_, i) => Number(act.programmed?.[i]) || 0),
                executed: Array.from({ length: 12 }, (_, i) => Number(act.executed?.[i]) || 0),
            });
            byObj.set(objDef.id, list);
        }
        for (const obj of OFFICIAL_OBJECTIVES) {
            const list = byObj.get(obj.id) || [];
            orderedActivities.push(...list);
        }
    } else if (matrixData) {
        for (const obj of OFFICIAL_OBJECTIVES) {
            const areaMap = matrixData[obj.id] || {};
            Object.keys(areaMap).forEach(area => {
                Object.keys(areaMap[area] || {}).forEach(desc => {
                    const item = areaMap[area][desc];
                    orderedActivities.push({
                        objId: obj.id,
                        objNum: obj.num,
                        objTitle: obj.fullTitle,
                        desc,
                        area,
                        programmed: Array.from({ length: 12 }, (_, i) => Number(item.programmed?.[i]) || 0),
                        executed: Array.from({ length: 12 }, (_, i) => Number(item.executed?.[i]) || 0),
                    });
                });
            });
        }
    }

    if (orderedActivities.length === 0) {
        throw new Error('No hay actividades para exportar en el programa anual.');
    }

    // 7. Descombinar todas las celdas desde startRow hacia abajo antes de ajustar filas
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

    // 8. Ajustar cantidad exacta de filas de datos entre startRow y footerRow
    const existingDataRows = footerRow - startRow;
    const neededDataRows = orderedActivities.length;
    if (neededDataRows > existingDataRows) {
        const extra = neededDataRows - existingDataRows;
        for (let i = 0; i < extra; i++) {
            ws.insertRow(footerRow, []);
            footerRow++;
        }
    } else if (neededDataRows < existingDataRows) {
        const removeCount = existingDataRows - neededDataRows;
        ws.spliceRows(startRow + neededDataRows, removeCount);
        footerRow -= removeCount;
    }

    const lastDataRow = footerRow - 1;

    // 9. Escribir cada fila de actividad con el formato oficial F-SIG-023
    const rowPercents: number[] = [];
    const monthlySumP = new Array(12).fill(0);
    const monthlySumE = new Array(12).fill(0);
    const monthlySumFulfilled = new Array(12).fill(0);

    const objGroups: Array<{ objNum: number; start: number; end: number }> = [];

    orderedActivities.forEach((act, idx) => {
        const r = startRow + idx;
        const row = ws.getRow(r);
        row.hidden = false;

        // Track objective merge groups
        const lastGrp = objGroups[objGroups.length - 1];
        if (lastGrp && lastGrp.objNum === act.objNum) {
            lastGrp.end = r;
        } else {
            objGroups.push({ objNum: act.objNum, start: r, end: r });
        }

        const isGrayObj = act.objNum % 2 === 0;
        const rowStyles = isGrayObj ? grayStyles : whiteStyles;

        for (let c = 1; c <= 120; c++) {
            row.getCell(c).style = JSON.parse(JSON.stringify(rowStyles[c - 1]));
            row.getCell(c).value = null;
        }

        const meta = findTemplateMeta(act.desc);
        row.height = meta?.height || Math.max(36, Math.ceil(act.desc.length / 42) * 16 + 14);

        row.getCell(1).value = act.objNum;
        row.getCell(2).value = act.objTitle;
        row.getCell(3).value = act.desc;
        row.getCell(4).value = meta?.frequency || 'Mensual';
        row.getCell(5).value = meta?.responsible || (act.area ? `Jefe de SSOMA / ${act.area}` : 'Jefe de SSOMA');
        row.getCell(6).value = meta?.appliedIn || 'Obra';

        let actTotalP = 0;
        let actTotalE = 0;
        let actFulfilled = 0;

        for (let m = 0; m < 12; m++) {
            const pVal = act.programmed[m];
            const eVal = act.executed[m];
            const { pCol, eCol } = FSIG023_MONTH_RANGES[m];

            actTotalP += pVal;
            actTotalE += eVal;
            actFulfilled += Math.min(pVal, eVal);

            monthlySumP[m] += pVal;
            monthlySumE[m] += eVal;
            monthlySumFulfilled[m] += Math.min(pVal, eVal);

            if (pVal > 0) {
                const pCell = row.getCell(pCol);
                pCell.value = pVal;
                pCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0070C0' } };
                pCell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
                pCell.alignment = { vertical: 'middle', horizontal: 'center' };
            }

            if (eVal > 0) {
                const eCell = row.getCell(eCol);
                eCell.value = eVal;
                eCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00B050' } };
                eCell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
                eCell.alignment = { vertical: 'middle', horizontal: 'center' };
            }
        }

        // Fórmula y resultado de ESTADO DE CUMPLIMIENTO (DI:DL, col 113..116)
        const pRefs = FSIG023_MONTH_RANGES.map(mr => `${getColLetter(mr.pCol)}${r}`).join('+');
        const minRefs = FSIG023_MONTH_RANGES.map(
            mr => `MIN(${getColLetter(mr.pCol)}${r},${getColLetter(mr.eCol)}${r})`
        ).join('+');
        const actPct = actTotalP > 0 ? actFulfilled / actTotalP : (actTotalE > 0 ? 1 : 0);
        rowPercents.push(actPct);

        const diCell = row.getCell(113);
        diCell.value = {
            formula: `IF((${pRefs})>0, (${minRefs})/(${pRefs}), 0)`,
            result: actPct,
        };
        diCell.numFmt = '0.0%';

        // Comentarios (DN:DP, col 118..120)
        row.getCell(118).value = meta?.comments || '';

        // Combinar DI:DL y DN:DP en esta fila
        try { ws.mergeCells(r, 113, r, 116); } catch {}
        try { ws.mergeCells(r, 118, r, 120); } catch {}
    });

    // 10. Combinar por objetivo columnas A (Ítem), B (Objetivo Específico) y DM (% del objetivo)
    for (const grp of objGroups) {
        if (grp.end > grp.start) {
            try { ws.mergeCells(grp.start, 1, grp.end, 1); } catch {}
            try { ws.mergeCells(grp.start, 2, grp.end, 2); } catch {}
            try { ws.mergeCells(grp.start, 117, grp.end, 117); } catch {}
        }
        const slicePcts = rowPercents.slice(grp.start - startRow, grp.end - startRow + 1);
        const avgPct =
            slicePcts.length > 0
                ? slicePcts.reduce((a, b) => a + b, 0) / slicePcts.length
                : 0;
        const dmCell = ws.getRow(grp.start).getCell(117);
        dmCell.value = {
            formula:
                grp.end > grp.start
                    ? `AVERAGE(DI${grp.start}:DI${grp.end})`
                    : `DI${grp.start}`,
            result: avgPct,
        };
        dmCell.numFmt = '0.0%';
        dmCell.alignment = { vertical: 'middle', horizontal: 'center' };
    }

    // 11. Reconstruir filas de totales al pie (footerRow y footerRow + 1)
    const fRow1 = ws.getRow(footerRow);
    const fRow2 = ws.getRow(footerRow + 1);
    fRow1.hidden = false;
    fRow2.hidden = false;
    fRow1.height = footer1Height;
    fRow2.height = footer2Height;

    for (let c = 1; c <= 120; c++) {
        fRow1.getCell(c).style = JSON.parse(JSON.stringify(footerRow1Styles[c - 1]));
        fRow2.getCell(c).style = JSON.parse(JSON.stringify(footerRow2Styles[c - 1]));
        fRow1.getCell(c).value = null;
        fRow2.getCell(c).value = null;
    }

    fRow1.getCell(1).value = 'Leyenda:  P = Programado   E = Ejecutado   R = Reprogramado';
    fRow1.getCell(4).value = 'N° de Actividades Programadas y Ejecutadas';
    fRow2.getCell(4).value = '% Cumplimiento del Programa Mensual';

    try { ws.mergeCells(footerRow, 4, footerRow, 6); } catch {}
    try { ws.mergeCells(footerRow, 113, footerRow, 116); } catch {}
    try { ws.mergeCells(footerRow, 118, footerRow, 120); } catch {}
    try { ws.mergeCells(footerRow + 1, 4, footerRow + 1, 6); } catch {}

    // Sumas por cada columna semanal (G..DH, cols 7..112)
    for (let c = 7; c <= 112; c++) {
        const colLetter = getColLetter(c);
        let colSum = 0;
        for (let r = startRow; r <= lastDataRow; r++) {
            colSum += Number(ws.getRow(r).getCell(c).value) || 0;
        }
        fRow1.getCell(c).value = {
            formula: `SUM(${colLetter}${startRow}:${colLetter}${lastDataRow})`,
            result: colSum,
        };
    }

    // Porcentaje global en DI{footerRow}
    const allPRefsFooter = FSIG023_MONTH_RANGES.map(mr => `${getColLetter(mr.pCol)}${footerRow}`).join('+');
    const allERefsFooter = FSIG023_MONTH_RANGES.map(mr => `${getColLetter(mr.eCol)}${footerRow}`).join('+');
    const grandP = monthlySumP.reduce((a, b) => a + b, 0);
    const grandFulfilled = monthlySumFulfilled.reduce((a, b) => a + b, 0);
    const grandPct = grandP > 0 ? grandFulfilled / grandP : 0;

    const diFooterCell = fRow1.getCell(113);
    diFooterCell.value = {
        formula: `IF((${allPRefsFooter})>0, MIN((${allERefsFooter})/(${allPRefsFooter}), 1), 0)`,
        result: grandPct,
    };
    diFooterCell.numFmt = '0.00%';

    // Porcentajes mensuales en footerRow + 1 y barra superior verde (Fila 9)
    const topBarRow = ws.getRow(9);
    const monthlyPcts: number[] = [];

    for (let m = 0; m < 12; m++) {
        const mr = FSIG023_MONTH_RANGES[m];
        try { ws.mergeCells(footerRow + 1, mr.startCol, footerRow + 1, mr.endCol); } catch {}

        const pWeekCols: string[] = [];
        const eWeekCols: string[] = [];
        for (let c = mr.startCol; c <= mr.endCol; c += 2) {
            pWeekCols.push(`${getColLetter(c)}${footerRow}`);
            eWeekCols.push(`${getColLetter(c + 1)}${footerRow}`);
        }

        const mPct = monthlySumP[m] > 0
            ? Math.min(monthlySumFulfilled[m] / monthlySumP[m], 1)
            : (monthlySumE[m] > 0 ? 1 : 0);
        monthlyPcts.push(mPct);

        const f2Cell = fRow2.getCell(mr.startCol);
        f2Cell.value = {
            formula: `IF((${pWeekCols.join('+')})>0, MIN((${eWeekCols.join('+')})/(${pWeekCols.join('+')}), 1), 0)`,
            result: mPct,
        };
        f2Cell.numFmt = '0%';

        // Actualizar barra superior verde Fila 9 (G9, Q9, Y9, ...)
        const startLetter = getColLetter(mr.startCol);
        const topCell = topBarRow.getCell(mr.startCol);
        topCell.value = {
            formula: `(${startLetter}${footerRow + 1}/${startLetter}10)`,
            result: mPct,
        };
        topCell.numFmt = '0%';
    }

    // Actualizar DI9 (Estado de Cumplimiento Anual en barra superior verde)
    const avgMonthlyPct = monthlyPcts.reduce((a, b) => a + b, 0) / 12;
    const di9Cell = topBarRow.getCell(113);
    di9Cell.value = {
        formula: 'SUM(G9:DH9)/12',
        result: avgMonthlyPct,
    };
    di9Cell.numFmt = '0%';

    return Buffer.from(await wb.xlsx.writeBuffer());
}

// ─────────────────────────────────────────────────────────────────────────────
// POST HANDLER
// ─────────────────────────────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
    const tipo = req.nextUrl.searchParams.get('tipo');

    if (!tipo || !['actividades', 'capacitacion', 'inspeccion'].includes(tipo)) {
        return NextResponse.json(
            { error: 'Parámetro tipo requerido' },
            { status: 400 }
        );
    }

    try {
        const body = await req.json();
        const matrixData = body.matrixData || null;
        const activities = body.activities || null;
        const workspace = body.workspace || 'Red Vial 6';

        if (!matrixData && !activities) {
             return NextResponse.json({ error: 'Faltan datos de matriz o actividades' }, { status: 400 });
        }

        let buffer: Buffer;
        let filename: string;

        if (tipo === 'capacitacion') {
            buffer = await exportCapacitaciones(matrixData);
            filename = 'Programa_Anual_Capacitaciones_2026.xlsx';
        } else if (tipo === 'inspeccion') {
            buffer = await exportInspecciones(matrixData);
            filename = 'Programa_Anual_Inspecciones_2026.xlsx';
        } else {
            buffer = await exportActividades(matrixData, activities, workspace);
            const safeWs = String(workspace).replace(/\s+/g, '_');
            filename = `F-SIG-023_Programa_Anual_SSOMA_2026_${safeWs}.xlsx`;
        }

        return new NextResponse(buffer as unknown as BodyInit, {
            status: 200,
            headers: {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': `attachment; filename="${filename}"`,
                'Cache-Control': 'no-store',
            }
        });
    } catch (error: any) {
        console.error("Export Error:", error);
        return NextResponse.json({ error: error.message || 'Error desconocido' }, { status: 500 });
    }
}
 
