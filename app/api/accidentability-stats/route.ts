export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { getRequestWorkspace, getRequestYear } from '@/lib/workspace';

async function ensureTable() {
    await db.execute(`
        CREATE TABLE IF NOT EXISTS accidentability_stats (
            id SERIAL PRIMARY KEY,
            workspace VARCHAR(100) NOT NULL DEFAULT 'Red Vial 6',
            year INTEGER NOT NULL DEFAULT 2026,
            data_json TEXT NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
}

export async function GET(req: NextRequest) {
    try {
        await ensureTable();
        const workspace = getRequestWorkspace(req);
        const year = getRequestYear(req);

        const row = await db.fetchOne(
            'SELECT * FROM accidentability_stats WHERE workspace = ? AND year = ? ORDER BY id DESC LIMIT 1',
            [workspace, year]
        );

        if (!row || !row.data_json) {
            return NextResponse.json({ success: true, workspace, year, data: null });
        }

        let parsed = null;
        try {
            parsed = JSON.parse(row.data_json);
        } catch {
            parsed = null;
        }

        return NextResponse.json({ success: true, workspace, year, data: parsed });
    } catch (error: any) {
        console.error('Error fetching accidentability stats:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        await ensureTable();
        const body = await req.json();
        const workspace = body.workspace || getRequestWorkspace(req);
        const year = Number(body.year) || getRequestYear(req);
        const data = body.data;

        if (!data || typeof data !== 'object') {
            return NextResponse.json({ success: false, error: 'Missing data payload' }, { status: 400 });
        }

        const existing = await db.fetchOne(
            'SELECT id FROM accidentability_stats WHERE workspace = ? AND year = ? ORDER BY id DESC LIMIT 1',
            [workspace, year]
        );

        if (existing?.id) {
            await db.execute(
                'UPDATE accidentability_stats SET data_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
                [JSON.stringify(data), existing.id]
            );
        } else {
            await db.execute(
                'INSERT INTO accidentability_stats (workspace, year, data_json) VALUES (?, ?, ?)',
                [workspace, year, JSON.stringify(data)]
            );
        }

        return NextResponse.json({ success: true, workspace, year });
    } catch (error: any) {
        console.error('Error saving accidentability stats:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
