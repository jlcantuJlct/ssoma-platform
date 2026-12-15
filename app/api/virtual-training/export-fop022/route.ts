export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';
import ExcelJS from 'exceljs';
import db from '@/lib/db';
import { getRequestWorkspace } from '@/lib/workspace';
import { ensureInternalLicensesTable } from '../licencias-internas/route';

const TEMPLATE_RELATIVE_PATH = path.join(
    'public',
    'templates',
    'digital',
    'F-OP-022 Control y Seguimiento de Licencia Interna V01 JAO.xlsx'
);

export async function GET(req: NextRequest) {
    try {
        await ensureInternalLicensesTable();
        const workspace = getRequestWorkspace(req);

        const templatePath = path.join(process.cwd(), TEMPLATE_RELATIVE_PATH);
        if (!fs.existsSync(templatePath)) {
            return NextResponse.json(
                { success: false, error: `No se encontró la plantilla F-OP-022 en ${TEMPLATE_RELATIVE_PATH}` },
                { status: 404 }
            );
        }

        const records = await db.fetchAll(
            `SELECT * FROM internal_licenses WHERE workspace = ? ORDER BY id ASC`,
            [workspace]
        );

        const wb = new ExcelJS.Workbook();
        await wb.xlsx.readFile(templatePath);
        const ws = wb.worksheets[0];

        const START_ROW = 5;
        const TEMPLATE_LAST_ROW = Math.max(ws.rowCount, 19);

        // Capture style from template row 5 (for cloning into extra rows)
        const templateRow = ws.getRow(START_ROW);
        const templateRowHeight = templateRow.height || 22;
        const templateStyles: Record<number, any> = {};
        for (let col = 1; col <= 25; col++) {
            templateStyles[col] = JSON.parse(JSON.stringify(templateRow.getCell(col).style || {}));
        }

        // Clear sample values in rows 5..TEMPLATE_LAST_ROW (columns A..S)
        for (let r = START_ROW; r <= TEMPLATE_LAST_ROW; r++) {
            const row = ws.getRow(r);
            for (let col = 1; col <= 19; col++) {
                row.getCell(col).value = null;
            }
        }

        // Populate records starting at row 5
        records.forEach((rec: any, idx: number) => {
            const rowNum = START_ROW + idx;
            const row = ws.getRow(rowNum);

            if (rowNum > TEMPLATE_LAST_ROW) {
                row.height = templateRowHeight;
                for (let col = 1; col <= 25; col++) {
                    row.getCell(col).style = JSON.parse(JSON.stringify(templateStyles[col] || {}));
                }
                try {
                    ws.mergeCells(`T${rowNum}:Y${rowNum}`);
                } catch (e) {}
            }

            row.getCell(1).value = idx + 1;                                 // A: ID
            row.getCell(2).value = rec.apellidos_nombres || '';             // B: APELLIDOS Y NOMBRES
            row.getCell(3).value = rec.dni || '';                           // C: DNI
            row.getCell(4).value = rec.cargo || '';                         // D: CARGO
            row.getCell(5).value = rec.empresa || 'CASA';                   // E: EMPRESA
            row.getCell(6).value = rec.area || '';                          // F: AREA
            row.getCell(7).value = rec.fecha_emision || 'Pendiente';        // G: F. EMISION
            row.getCell(8).value = rec.fecha_revalidacion || 'Pendiente';   // H: F. REVALIDACION
            row.getCell(9).value = rec.tipo_licencia_actividad || '';       // I: TIPO DE LICENCIA POR ACTIVIDAD
            row.getCell(10).value = rec.categoria_licencia || '';           // J: CATEGORIA DE TIPO DE LICENCIA
            row.getCell(11).value = rec.equipo_1 || '';                     // K: EQUIPO 1
            row.getCell(12).value = rec.equipo_2 || 'x';                    // L: EQUIPO 2
            row.getCell(13).value = rec.equipo_3 || 'x';                    // M: EQUIPO 3
            row.getCell(14).value = rec.record_conductor || '';             // N: RECORD DEL CONDUCTOR
            row.getCell(15).value = rec.clase_categoria_mtc || '';          // O: CLASE Y CATEGORIA DE LICENCIA - MTC
            row.getCell(16).value = rec.fecha_revalidacion_mtc || '';       // P: FECHA REVALIDACION - MTC
            row.getCell(17).value = rec.restricciones || 'S/R';             // Q: RESTRICCIONES
            row.getCell(18).value = rec.estatus || 'VIGENTE';               // R: ESTATUS
            row.getCell(19).value = rec.observaciones || '';                // S: OBSERVACIONES

            // Additional links at the END of the row (T:Y merged "Licencias") without altering A..S
            const docLinks = [
                rec.foto_url && !rec.foto_url.startsWith('data:') ? `Foto: ${rec.foto_url}` : '',
                rec.licencia_img_url && !rec.licencia_img_url.startsWith('data:') ? `Licencia 1: ${rec.licencia_img_url}` : '',
                rec.licencia_img_url_2 && !rec.licencia_img_url_2.startsWith('data:') ? `Licencia 2: ${rec.licencia_img_url_2}` : '',
                rec.dni_img_url && !rec.dni_img_url.startsWith('data:') ? `DNI 1: ${rec.dni_img_url}` : '',
                rec.dni_img_url_2 && !rec.dni_img_url_2.startsWith('data:') ? `DNI 2: ${rec.dni_img_url_2}` : '',
            ].filter(Boolean);
            if (docLinks.length > 0) {
                row.getCell(20).value = docLinks.join(' | ');
            }
        });

        const buffer = await wb.xlsx.writeBuffer();
        const fileDate = new Date().toISOString().slice(0, 10);
        const filename = `F-OP-022_Control_Licencia_Interna_${fileDate}.xlsx`;

        return new NextResponse(Buffer.from(buffer), {
            status: 200,
            headers: {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': `attachment; filename="${filename}"`,
            },
        });
    } catch (e: any) {
        console.error('Error generating F-OP-022:', e);
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
