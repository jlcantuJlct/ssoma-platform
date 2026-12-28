export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { logActivity } from '@/app/actions';
import { getRequestWorkspace, filterRecordsByRequestYear } from '@/lib/workspace';

// Crear tabla si no existe
async function ensureTable() {
    await db.execute(`
        CREATE TABLE IF NOT EXISTS training_program (
            id SERIAL PRIMARY KEY,
            date VARCHAR(20) NOT NULL,
            tema TEXT,
            area VARCHAR(50) DEFAULT 'seguridad',
            tipo VARCHAR(50) DEFAULT 'capacitacion',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            workspace VARCHAR(100) DEFAULT 'Red Vial 6'
        )
    `);
    try { await db.execute("ALTER TABLE training_program ADD COLUMN workspace VARCHAR(100) DEFAULT 'Red Vial 6'"); } catch(e) {}
}

// GET - Obtener programa de formación
export async function GET(req: NextRequest) {
    try {
        await ensureTable();
        const workspace = getRequestWorkspace(req);
        const records = await db.fetchAll('SELECT * FROM training_program WHERE workspace = ? ORDER BY date ASC', [workspace]);
        return NextResponse.json({ success: true, records: filterRecordsByRequestYear(records, req) });
    } catch (error: any) {
        console.error('Error fetching training program:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

// POST - Guardar programa de formación con acciones CRUD
export async function POST(req: NextRequest) {
    try {
        await ensureTable();
        const workspace = getRequestWorkspace(req);
        const body = await req.json();
        const { action, data, id, userName } = body;
        const actingUser = userName || 'Admin';

        // 1. MODO LEGADO
        if (body.records && Array.isArray(body.records) && !action) {
            const newRecords = body.records.filter((r: any) => !r.id);
            let insertedCount = 0;
            for (const r of newRecords) {
                await db.execute(
                    `INSERT INTO training_program (date, tema, area, tipo, workspace) VALUES (?, ?, ?, ?, ?)`,
                    [r.date || '', r.tema || '', r.area || 'seguridad', r.tipo || 'capacitacion', workspace]
                );
                insertedCount++;
            }
            if (insertedCount > 0) {
                await logActivity(actingUser, `SINCRONIZACIÓN PROGRAMA FORMACIÓN: ${insertedCount} items`, 'Formación');
            }
            return NextResponse.json({ success: true, message: "Legacy Sync: Appended new records", count: insertedCount });
        }

        // 2. MODO ACCIONES
        if (action === 'create') {
            const res = await db.execute(
                `INSERT INTO training_program (date, tema, area, tipo, workspace) VALUES (?, ?, ?, ?, ?) RETURNING id`,
                [data.date || '', data.tema || '', data.area || 'seguridad', data.tipo || 'capacitacion', workspace]
            );
            await logActivity(actingUser, `NUEVO TEMA FORMACIÓN: ${data.tema}`, 'Formación', `Fecha: ${data.date}`);
            return NextResponse.json({ success: true, id: res.rows?.[0]?.id || 0 });
        }

        if (action === 'update') {
            if (!id) return NextResponse.json({ success: false, error: 'ID required' }, { status: 400 });
            await db.execute(
                `UPDATE training_program SET date=?, tema=?, area=?, tipo=? WHERE id=?`,
                [data.date, data.tema, data.area, data.tipo, id]
            );
            await logActivity(actingUser, `ACTUALIZACIÓN TEMA FORMACIÓN: ${data.tema}`, 'Formación', `ID: ${id}`);
            return NextResponse.json({ success: true });
        }

        if (action === 'delete') {
            if (!id) return NextResponse.json({ success: false, error: 'ID required' }, { status: 400 });
            await db.execute('DELETE FROM training_program WHERE id=?', [id]);
            await logActivity(actingUser, `ELIMINACIÓN TEMA FORMACIÓN`, 'Formación', `ID: ${id}`);
            return NextResponse.json({ success: true });
        }

        if (action === 'delete-month') {
            const { month, year } = data;
            if (month === undefined || !year) return NextResponse.json({ success: false, error: 'Month and Year required' }, { status: 400 });

            const monthStr = String(month + 1).padStart(2, '0');
            const pattern = `${year}-${monthStr}-%`;

            await db.execute('DELETE FROM training_program WHERE date LIKE ? AND workspace = ?', [pattern, workspace]);
            await logActivity(actingUser, `LIMPIEZA MES PROGRAMA`, 'Formación', `Mes: ${monthStr}, Año: ${year}`);
            return NextResponse.json({ success: true });
        }

        if (action === 'bulk-create') {
            if (!Array.isArray(data)) return NextResponse.json({ success: false, error: 'Data must be array' }, { status: 400 });
            let count = 0;
            for (const r of data) {
                await db.execute(
                    `INSERT INTO training_program (date, tema, area, tipo, workspace) VALUES (?, ?, ?, ?, ?)`,
                    [r.date || '', r.tema || '', r.area || 'seguridad', r.tipo || 'capacitacion', workspace]
                );
                count++;
            }
            await logActivity(actingUser, `BULK CREATE PROGRAMA: ${count} items`, 'Formación');
            return NextResponse.json({ success: true, count });
        }

        return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });
    } catch (error: any) {
        console.error('Error saving training program:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
