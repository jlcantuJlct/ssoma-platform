export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { logActivity } from '@/app/actions';
import { getRequestWorkspace, filterRecordsByRequestYear } from '@/lib/workspace';

// Crear tabla si no existe
async function ensureTable() {
    await db.execute(`
        CREATE TABLE IF NOT EXISTS petar_records (
            id SERIAL PRIMARY KEY,
            date VARCHAR(20) NOT NULL,
            responsible VARCHAR(100),
            location VARCHAR(200),
            type VARCHAR(50),
            file_url TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            workspace VARCHAR(100) DEFAULT 'Red Vial 6'
        )
    `);
    try { await db.execute("ALTER TABLE petar_records ADD COLUMN workspace VARCHAR(100) DEFAULT 'Red Vial 6'"); } catch(e) {}
}

// GET - Obtener todos los registros PETAR
export async function GET(req: NextRequest) {
    try {
        await ensureTable();
        const workspace = getRequestWorkspace(req);
        const records = await db.fetchAll('SELECT * FROM petar_records WHERE workspace = ? ORDER BY date DESC, id DESC', [workspace]);

        // Mapear nombres de columnas a camelCase para el frontend
        const parsed = records.map((r: any) => ({
            id: r.id,
            date: r.date,
            responsible: r.responsible,
            location: r.location,
            type: r.type,
            fileUrl: r.file_url || ''
        }));

        return NextResponse.json({ success: true, records: filterRecordsByRequestYear(parsed, req) });
    } catch (error: any) {
        console.error('Error fetching PETAR records:', error);
        // Return empty array instead of error to prevent client crash
        return NextResponse.json({ success: true, records: [] });
    }
}

// POST - Guardar registros con acciones CRUD
export async function POST(req: NextRequest) {
    try {
        await ensureTable();
        const body = await req.json();

        // MODO ACCIONES
        const { action, data, id, userName } = body;
        const actingUser = userName || (data && data.responsible) || 'Usuario';
        const workspace = data?.workspace || getRequestWorkspace(req);

        if (action === 'create') {
            // VALIDACIÓN: Requiere archivo adjunto
            if (!data.fileUrl || data.fileUrl.trim() === '') {
                return NextResponse.json({ 
                    success: false, 
                    error: '⚠️ No se puede registrar sin archivo. Adjunte el PDF del PETAR.' 
                }, { status: 400 });
            }

            const res = await db.execute(
                `INSERT INTO petar_records (date, responsible, location, type, file_url, workspace)
                 VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
                [
                    data.date || '',
                    data.responsible || '',
                    data.location || '',
                    data.type || 'Caliente',
                    data.fileUrl || '',
                    workspace
                ]
            );
            await logActivity(actingUser, `NUEVO PETAR: ${data.type}`, 'PETAR', `Lugar: ${data.location}`);
            return NextResponse.json({ success: true, id: res.rows?.[0]?.id || 0 });
        }

        if (action === 'update') {
            if (!id) return NextResponse.json({ success: false, error: 'ID required for update' }, { status: 400 });

            await db.execute(
                `UPDATE petar_records SET 
                    date=?, responsible=?, location=?, type=?, file_url=?
                 WHERE id=?`,
                [
                    data.date,
                    data.responsible,
                    data.location,
                    data.type,
                    data.fileUrl,
                    id
                ]
            );
            await logActivity(actingUser, `ACTUALIZACIÓN PETAR: ${data.type}`, 'PETAR', `ID: ${id}`);
            return NextResponse.json({ success: true });
        }

        if (action === 'delete') {
            if (!id) return NextResponse.json({ success: false, error: 'ID required for delete' }, { status: 400 });
            await db.execute('DELETE FROM petar_records WHERE id=?', [id]);
            await logActivity(actingUser, `ELIMINACIÓN PETAR`, 'PETAR', `ID: ${id}`);
            return NextResponse.json({ success: true });
        }

        if (action === 'bulk-create') {
            if (!Array.isArray(data)) return NextResponse.json({ success: false, error: 'Data must be array' }, { status: 400 });
            let count = 0;
            for (const r of data) {
                await db.execute(
                    `INSERT INTO petar_records (date, responsible, location, type, file_url)
                     VALUES (?, ?, ?, ?, ?)`,
                    [
                        r.date || '',
                        r.responsible || '',
                        r.location || '',
                        r.type || 'Caliente',
                        r.fileUrl || ''
                    ]
                );
                count++;
            }
            return NextResponse.json({ success: true, count });
        }

        return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });

    } catch (error: any) {
        console.error('Error saving PETAR records:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
