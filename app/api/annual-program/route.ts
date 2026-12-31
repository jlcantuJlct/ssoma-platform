export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { getRequestWorkspace, getRequestYear } from '@/lib/workspace';

// Crear tabla si no existe
async function ensureTable() {
    await db.execute(`
        CREATE TABLE IF NOT EXISTS annual_program (
            id SERIAL PRIMARY KEY,
            objective_id VARCHAR(20) NOT NULL,
            data_json TEXT,
            workspace VARCHAR(100) DEFAULT 'Red Vial 6',
            year INTEGER DEFAULT 2026,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    try { await db.execute("ALTER TABLE annual_program ADD COLUMN workspace VARCHAR(100) DEFAULT 'Red Vial 6'"); } catch (e) {}
    try { await db.execute("ALTER TABLE annual_program ADD COLUMN year INTEGER DEFAULT 2026"); } catch (e) {}
}

// GET - Obtener datos del programa anual filtrado por workspace y año
export async function GET(req: NextRequest) {
    try {
        await ensureTable();
        const workspace = getRequestWorkspace(req);
        const year = getRequestYear(req);

        let records: any[] = [];
        if (year === 2026) {
            records = await db.fetchAll(
                'SELECT * FROM annual_program WHERE workspace = ? AND (year = 2026 OR year IS NULL)',
                [workspace]
            );
            if (!records || records.length === 0) {
                records = await db.fetchAll(
                    "SELECT * FROM annual_program WHERE (workspace LIKE ? OR workspace = 'Red Vial 6') AND (year = 2026 OR year IS NULL)",
                    [`%${workspace}%`]
                );
            }
        } else {
            records = await db.fetchAll(
                'SELECT * FROM annual_program WHERE workspace = ? AND year = ?',
                [workspace, year]
            );
        }

        // Convertir a formato de objeto { obj1: [...], obj2: [...], ... }
        const programData: Record<string, any[]> = {};
        records.forEach((r: any) => {
            try {
                const parsed = r.data_json ? JSON.parse(r.data_json) : [];
                if (r.objective_id === 'obj8' && Array.isArray(parsed)) {
                    programData[r.objective_id] = parsed.map((item: any) => {
                        const descNorm = String(item?.description || '')
                            .toLowerCase()
                            .normalize('NFD')
                            .replace(/[\u0300-\u036f]/g, '');
                        if (descNorm.includes('requisitos legales') || descNorm.includes('requisito legal')) {
                            return { ...item, description: 'Revisión y actualización de la matriz de requisitos legales' };
                        }
                        return item;
                    });
                } else if (r.objective_id === 'obj9' && Array.isArray(parsed)) {
                    programData[r.objective_id] = parsed.map((item: any) => {
                        const descNorm = String(item?.description || '')
                            .toLowerCase()
                            .normalize('NFD')
                            .replace(/[\u0300-\u036f]/g, '');
                        if (descNorm.includes('auditoria interna del sistema integrado') || (descNorm.includes('auditoria') && descNorm.includes('revision por la direccion'))) {
                            return { ...item, description: 'Auditoría del Sistema de Gestión' };
                        }
                        return item;
                    });
                } else {
                    programData[r.objective_id] = parsed;
                }
            } catch (e) {
                programData[r.objective_id] = [];
            }
        });

        return NextResponse.json({ success: true, year, workspace, programData });
    } catch (error: any) {
        console.error('Error fetching annual program:', error);
        return NextResponse.json({ success: true, year: 2026, programData: {} });
    }
}

// POST - Guardar datos del programa anual o clonar estructura de un año anterior
export async function POST(req: NextRequest) {
    try {
        await ensureTable();
        const body = await req.json();
        const ws = body.workspace || getRequestWorkspace(req);
        const year = Number(body.year) || getRequestYear(req);

        // Acción especial: Clonar estructura base de año anterior (ej. 2026 -> 2027) con ejecutados en 0
        if (body.action === 'clone_from_year') {
            const sourceYear = Number(body.sourceYear) || year - 1;
            const sourceRecords = sourceYear === 2026
                ? await db.fetchAll(
                    'SELECT * FROM annual_program WHERE workspace = ? AND (year = 2026 OR year IS NULL)',
                    [ws]
                )
                : await db.fetchAll(
                    'SELECT * FROM annual_program WHERE workspace = ? AND year = ?',
                    [ws, sourceYear]
                );

            if (!sourceRecords || sourceRecords.length === 0) {
                return NextResponse.json(
                    { success: false, error: `No se encontraron actividades registradas en ${sourceYear} para clonar.` },
                    { status: 404 }
                );
            }

            let clonedObjectives = 0;
            for (const rec of sourceRecords) {
                let items: any[] = [];
                try {
                    items = rec.data_json ? JSON.parse(rec.data_json) : [];
                } catch (e) {
                    items = [];
                }

                const resetItems = items.map((item: any) => ({
                    ...item,
                    executed: Array.isArray(item.executed) ? item.executed.map(() => 0) : new Array(12).fill(0),
                    executedWeeks: Array.isArray(item.executedWeeks) ? item.executedWeeks.map(() => 0) : item.executedWeeks,
                    evidences: {},
                    status: 'Pendiente',
                }));

                await db.execute(
                    `DELETE FROM annual_program WHERE objective_id = ? AND workspace = ? AND year = ?`,
                    [rec.objective_id, ws, year]
                );
                await db.execute(
                    `INSERT INTO annual_program (objective_id, data_json, workspace, year) VALUES (?, ?, ?, ?)`,
                    [rec.objective_id, JSON.stringify(resetItems), ws, year]
                );
                clonedObjectives++;
            }

            return NextResponse.json({
                success: true,
                message: `Estructura clonada de ${sourceYear} a ${year} (${clonedObjectives} objetivos con ejecutados en 0).`,
                clonedObjectives,
            });
        }

        let updateData: Record<string, any[]> = {};
        if (body.objectiveId && Array.isArray(body.records)) {
            updateData[body.objectiveId] = body.records;
        } else if (body.programData && typeof body.programData === 'object') {
            updateData = body.programData;
        } else {
            return NextResponse.json({ success: false, error: 'Formato de datos no válido' }, { status: 400 });
        }

        const objIds = Object.keys(updateData);
        if (objIds.length > 0) {
            for (const objId of objIds) {
                if (year === 2026) {
                    await db.execute(
                        `DELETE FROM annual_program WHERE objective_id = ? AND workspace = ? AND (year = 2026 OR year IS NULL)`,
                        [objId, ws]
                    );
                } else {
                    await db.execute(
                        `DELETE FROM annual_program WHERE objective_id = ? AND workspace = ? AND year = ?`,
                        [objId, ws, year]
                    );
                }
                await db.execute(
                    `INSERT INTO annual_program (objective_id, data_json, workspace, year) VALUES (?, ?, ?, ?)`,
                    [objId, JSON.stringify(updateData[objId] || []), ws, year]
                );
            }
        }

        return NextResponse.json({ success: true, year, message: `Actualizado(s) ${objIds.length} objetivo(s) del año ${year} con éxito` });
    } catch (error: any) {
        console.error('Error saving annual program:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
