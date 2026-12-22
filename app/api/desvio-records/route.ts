export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { logActivity } from '@/app/actions';
import { getRequestWorkspace, filterRecordsByRequestYear } from '@/lib/workspace';

async function ensureTable() {
    await db.execute(`
        CREATE TABLE IF NOT EXISTS desvio_evidence_records (
            id SERIAL PRIMARY KEY,
            record_id VARCHAR(100),
            date VARCHAR(20),
            responsible VARCHAR(100),
            category VARCHAR(100),
            description TEXT,
            location VARCHAR(100),
            images TEXT, -- Stored as JSON array string
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            workspace VARCHAR(100) DEFAULT 'Red Vial 6'
        )
    `);
    try { await db.execute("ALTER TABLE desvio_evidence_records ADD COLUMN workspace VARCHAR(100) DEFAULT 'Red Vial 6'"); } catch(e) {}
}

export async function GET(req: NextRequest) {
    try {
        await ensureTable();
        const workspace = getRequestWorkspace(req);
        const records = await db.fetchAll('SELECT * FROM desvio_evidence_records WHERE workspace = ? ORDER BY created_at DESC', [workspace]);
        return NextResponse.json({ success: true, records: filterRecordsByRequestYear(records, req) });
    } catch (error: any) {
        console.error('Error fetching Desvio records:', error);
        return NextResponse.json({ success: true, records: [] });
    }
}

export async function POST(req: NextRequest) {
    try {
        await ensureTable();
        const body = await req.json();
        const { records, userName, action, id } = body;
        const actingUser = userName || 'Usuario';
        const workspace = getRequestWorkspace(req);

        if (action === 'delete' && id !== undefined && id !== null) {
            const rid = String(id);
            const numericId = !isNaN(Number(rid)) ? Number(rid) : 0;
            const isValidPgInt = Number.isInteger(numericId) && numericId > 0 && numericId <= 2147483647;
            if (isValidPgInt) {
                await db.execute('DELETE FROM desvio_evidence_records WHERE record_id = ? OR id = ?', [rid, numericId]);
            } else {
                await db.execute('DELETE FROM desvio_evidence_records WHERE record_id = ?', [rid]);
            }
            return NextResponse.json({ success: true });
        }

        if (!Array.isArray(records)) {
            return NextResponse.json({ success: false, error: 'Records must be an array' }, { status: 400 });
        }

        for (const r of records) {
            const rid = String(r.id);

            // ANTI-CLONE SECURITY: If 'rid' is a small number (not a timestamp), it's a deleted clone from an old cache.
            if (!isNaN(Number(rid)) && Number(rid) > 0 && Number(rid) < 1000000000000) {
                // To be safe, ONLY skip if it doesn't actually exist in DB (meaning it was deleted)
                const checkExist = await db.fetchAll('SELECT id FROM desvio_evidence_records WHERE id = ?', [Number(rid)]);
                if (checkExist.length === 0) continue; 
            }

            // Check if it already exists (avoid passing 64-bit Date.now() timestamp to 32-bit SERIAL id column in Postgres)
            const numericId = !isNaN(Number(rid)) ? Number(rid) : 0;
            const isValidPgInt = Number.isInteger(numericId) && numericId > 0 && numericId <= 2147483647;
            const existing = isValidPgInt
                ? await db.fetchAll('SELECT id FROM desvio_evidence_records WHERE record_id = ? OR id = ?', [rid, numericId])
                : await db.fetchAll('SELECT id FROM desvio_evidence_records WHERE record_id = ?', [rid]);
            if (existing.length === 0) {
                await db.execute(
                    `INSERT INTO desvio_evidence_records (record_id, date, responsible, category, description, location, images, workspace)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        rid,
                        r.date || '',
                        r.responsible || '',
                        r.category || '',
                        r.description || '',
                        r.location || '',
                        JSON.stringify(r.images || []),
                        workspace
                    ]
                );
            } else {
                await db.execute(
                    `UPDATE desvio_evidence_records
                     SET date = ?, responsible = ?, category = ?, description = ?, location = ?, images = ?
                     WHERE id = ?`,
                    [
                        r.date || '',
                        r.responsible || '',
                        r.category || '',
                        r.description || '',
                        r.location || '',
                        JSON.stringify(r.images || []),
                        existing[0].id
                    ]
                );
            }
        }

        if (records.length > 0) {
            await logActivity(actingUser, `SINCRONIZACIÓN DESVÍOS: ${records.length} items`, 'Desvío', `Última carga`);
        }

        return NextResponse.json({ success: true, count: records.length });
    } catch (error: any) {
        console.error('Error saving Desvio records:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
