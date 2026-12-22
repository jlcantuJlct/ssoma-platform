export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { logActivity } from '@/app/actions';
import { getRequestWorkspace, filterRecordsByRequestYear } from '@/lib/workspace';

// Crear tabla si no existe
async function ensureTable() {
    await db.execute(`
        CREATE TABLE IF NOT EXISTS brigadista_records (
            id SERIAL PRIMARY KEY,
            date VARCHAR(20) NOT NULL,
            responsible VARCHAR(100),
            brigadista_type VARCHAR(100),
            location VARCHAR(200),
            file_url TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            workspace VARCHAR(100) DEFAULT 'Red Vial 6'
        )
    `);
    try { await db.execute("ALTER TABLE brigadista_records ADD COLUMN workspace VARCHAR(100) DEFAULT 'Red Vial 6'"); } catch(e) {}
}

// GET - Obtener todos los registros de brigadistas
export async function GET(req: NextRequest) {
    try {
        await ensureTable();
        const workspace = getRequestWorkspace(req);
        const records = await db.fetchAll('SELECT * FROM brigadista_records WHERE workspace = ? ORDER BY date DESC, id DESC', [workspace]);

        const parsed = records.map((r: any) => ({
            id: r.id,
            date: r.date,
            responsible: r.responsible,
            brigadistaType: r.brigadista_type,
            location: r.location,
            fileUrl: r.file_url || ''
        }));

        return NextResponse.json({ success: true, records: filterRecordsByRequestYear(parsed, req) });
    } catch (error: any) {
        console.error('Error fetching brigadista records:', error);
        return NextResponse.json({ success: true, records: [] });
    }
}

// POST - CRUD
export async function POST(req: NextRequest) {
    try {
        await ensureTable();
        const body = await req.json();
        const { action, data, id, userName } = body;
        const actingUser = userName || (data && data.responsible) || 'Usuario';
        const workspace = data?.workspace || getRequestWorkspace(req);

        if (action === 'create') {
            const existing = await db.fetchAll(
                `SELECT id FROM brigadista_records
                 WHERE date = ? AND responsible = ? AND brigadista_type = ? AND location = ? AND file_url = ? AND workspace = ?
                 LIMIT 1`,
                [
                    data.date || '',
                    data.responsible || '',
                    data.brigadistaType || '',
                    data.location || '',
                    data.fileUrl || '',
                    workspace
                ]
            );
            if (existing && existing.length > 0) {
                return NextResponse.json({ success: true, id: existing[0].id, duplicate: true });
            }

            const res = await db.execute(
                `INSERT INTO brigadista_records (date, responsible, brigadista_type, location, file_url, workspace)
                 VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
                [
                    data.date || '',
                    data.responsible || '',
                    data.brigadistaType || '',
                    data.location || '',
                    data.fileUrl || '',
                    workspace
                ]
            );
            await logActivity(actingUser, `NUEVO BRIGADISTA: ${data.brigadistaType}`, 'Brigadistas', `Lugar: ${data.location}`);
            return NextResponse.json({ success: true, id: res.rows?.[0]?.id || 0 });
        }

        if (action === 'update') {
            if (!id) return NextResponse.json({ success: false, error: 'ID required' }, { status: 400 });
            await db.execute(
                `UPDATE brigadista_records SET 
                    date=?, responsible=?, brigadista_type=?, location=?, file_url=?
                 WHERE id=?`,
                [
                    data.date,
                    data.responsible,
                    data.brigadistaType,
                    data.location,
                    data.fileUrl,
                    id
                ]
            );
            await logActivity(actingUser, `ACTUALIZACIÓN BRIGADISTA: ${data.brigadistaType}`, 'Brigadistas', `ID: ${id}`);
            return NextResponse.json({ success: true });
        }

        if (action === 'delete') {
            if (!id) return NextResponse.json({ success: false, error: 'ID required' }, { status: 400 });
            await db.execute('DELETE FROM brigadista_records WHERE id=?', [id]);
            await logActivity(actingUser, `ELIMINACIÓN BRIGADISTA`, 'Brigadistas', `ID: ${id}`);
            return NextResponse.json({ success: true });
        }

        return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });

    } catch (error: any) {
        console.error('Error saving brigadista records:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
