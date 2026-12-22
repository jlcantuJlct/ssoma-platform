export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { logActivity } from '@/app/actions';

import { getRequestWorkspace, filterRecordsByRequestYear } from '@/lib/workspace';

async function ensureTable() {
    await db.execute(`
        CREATE TABLE IF NOT EXISTS accidentes_records (
            id SERIAL PRIMARY KEY,
            date VARCHAR(20) NOT NULL,
            time VARCHAR(10) NOT NULL,
            location VARCHAR(200),
            type VARCHAR(100),
            description TEXT,
            involved_person VARCHAR(200),
            files JSONB DEFAULT '[]'::jsonb,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            workspace VARCHAR(100) DEFAULT 'Red Vial 6'
        )
    `);
    try { await db.execute("ALTER TABLE accidentes_records ADD COLUMN workspace VARCHAR(100) DEFAULT 'Red Vial 6'"); } catch(e) {}
}

export async function GET(req: NextRequest) {
    try {
        await ensureTable();
        const workspace = getRequestWorkspace(req);
        const records = await db.fetchAll('SELECT * FROM accidentes_records WHERE workspace = ? ORDER BY date DESC, time DESC, id DESC', [workspace]);

        const parsed = records.map((r: any) => ({
            id: r.id,
            date: r.date,
            time: r.time,
            location: r.location,
            type: r.type,
            description: r.description,
            involvedPerson: r.involved_person,
            files: r.files ? (typeof r.files === 'string' ? JSON.parse(r.files) : r.files) : []
        }));

        return NextResponse.json({ success: true, records: filterRecordsByRequestYear(parsed, req) });
    } catch (error: any) {
        console.error('Error fetching accidentes records:', error);
        return NextResponse.json({ success: true, records: [] });
    }
}

export async function POST(req: NextRequest) {
    try {
        await ensureTable();
        const workspace = getRequestWorkspace(req);
        const body = await req.json();

        // 1. MODO ACCION (Delta Sync)
        if (body.action) {
            if (body.action === 'CREATE') {
                const r = body.record;
                if (!r) throw new Error('Falta el record para CREATE');

                const res = await db.execute(
                    `INSERT INTO accidentes_records (date, time, location, type, description, involved_person, files, workspace)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
                    [
                        r.date || '',
                        r.time || '',
                        r.location || '',
                        r.type || '',
                        r.description || '',
                        r.involvedPerson || r.involved_person || '',
                        JSON.stringify(r.files || []),
                        workspace
                    ]
                );
                const newId = res.rows?.[0]?.id || res.rows?.[0]?.lastInsertRowid;
                return NextResponse.json({ success: true, id: newId });
            }

            if (body.action === 'UPDATE') {
                const r = body.record;
                if (!r || !r.id) throw new Error('Falta el record o su ID para UPDATE');

                await db.execute(
                    `UPDATE accidentes_records 
                     SET date = ?, time = ?, location = ?, type = ?, description = ?, involved_person = ?, files = ?
                     WHERE id = ?`,
                    [
                        r.date || '',
                        r.time || '',
                        r.location || '',
                        r.type || '',
                        r.description || '',
                        r.involvedPerson || r.involved_person || '',
                        JSON.stringify(r.files || []),
                        r.id
                    ]
                );
                return NextResponse.json({ success: true });
            }

            if (body.action === 'DELETE') {
                const id = body.id || (body.record && body.record.id);
                if (!id) throw new Error('Falta el ID para DELETE');
                
                const actingUser = body.userName || 'Usuario';
                const { canDeleteRecord } = await import('@/lib/security');
                const check = await canDeleteRecord('accidentes_records', id, actingUser, 'involved_person');
                
                if (!check.success) {
                    return NextResponse.json({ success: false, error: check.error }, { status: 403 });
                }

                await db.execute('DELETE FROM accidentes_records WHERE id = ?', [id]);
                return NextResponse.json({ success: true });
            }
        }

        // MODO ARRAY (para guardado rápido / compatibilidad)
        if (body.records && Array.isArray(body.records)) {
            await db.execute('TRUNCATE TABLE accidentes_records RESTART IDENTITY');
            let count = 0;
            for (const r of body.records) {
                await db.execute(
                    `INSERT INTO accidentes_records (date, time, location, type, description, involved_person, files)
                     VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [
                        r.date || '',
                        r.time || '',
                        r.location || '',
                        r.type || '',
                        r.description || '',
                        r.involvedPerson || '',
                        JSON.stringify(r.files || [])
                    ]
                );
                count++;
            }
            return NextResponse.json({ success: true, count });
        }

        return NextResponse.json({ success: false, error: 'Invalid payload' }, { status: 400 });
    } catch (error: any) {
        console.error('Error saving accidentes records:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
