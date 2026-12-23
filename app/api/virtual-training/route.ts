export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { getRequestWorkspace } from '@/lib/workspace';

async function ensureTables() {
    await db.execute(`
        CREATE TABLE IF NOT EXISTS virtual_trainings (
            id SERIAL PRIMARY KEY,
            title VARCHAR(255) NOT NULL,
            video_url TEXT NOT NULL,
            video_url_backup TEXT,
            category TEXT DEFAULT 'Todos',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            is_active BOOLEAN DEFAULT true,
            workspace VARCHAR(100) DEFAULT 'Red Vial 6'
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS virtual_training_questions (
            id SERIAL PRIMARY KEY,
            training_id INTEGER,
            question_text TEXT NOT NULL
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS virtual_training_options (
            id SERIAL PRIMARY KEY,
            question_id INTEGER,
            option_text TEXT NOT NULL,
            is_correct BOOLEAN DEFAULT false
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS virtual_training_results (
            id SERIAL PRIMARY KEY,
            training_id INTEGER,
            user_name VARCHAR(255) NOT NULL,
            user_dni VARCHAR(20),
            user_position VARCHAR(255),
            score INTEGER NOT NULL,
            passed BOOLEAN NOT NULL,
            selected_options TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            workspace VARCHAR(100) DEFAULT 'Red Vial 6'
        )
    `);

    // Add columns if they don't exist (for existing tables)
    try { await db.execute("ALTER TABLE virtual_trainings ADD COLUMN workspace VARCHAR(100) DEFAULT 'Red Vial 6'"); } catch(e) {}
    try { await db.execute("ALTER TABLE virtual_trainings ADD COLUMN video_url_backup TEXT"); } catch(e) {}
    try { await db.execute("ALTER TABLE virtual_training_results ADD COLUMN workspace VARCHAR(100) DEFAULT 'Red Vial 6'"); } catch(e) {}
    try { await db.execute("ALTER TABLE virtual_training_results ADD COLUMN user_dni VARCHAR(20)"); } catch (e) {}
    try { await db.execute("ALTER TABLE virtual_training_results ADD COLUMN user_position VARCHAR(255)"); } catch (e) {}
}

export async function GET(req: NextRequest) {
    try {
        await ensureTables();
        const workspace = getRequestWorkspace(req);
        const trainings = await db.fetchAll('SELECT * FROM virtual_trainings WHERE workspace = ? ORDER BY id DESC', [workspace]);
        return NextResponse.json({ success: true, trainings });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        await ensureTables();
        const workspace = getRequestWorkspace(req);
        const { title, video_url, video_url_backup, category } = await req.json();
        const cleanVideoUrl = String(video_url || '').trim();
        const cleanBackupUrl = String(video_url_backup || '').trim();
        
        if (!title || (!cleanVideoUrl && !cleanBackupUrl)) {
            return NextResponse.json({ success: false, error: 'Faltan datos (título o enlace de video)' }, { status: 400 });
        }

        const finalCategory = category || 'Todos';

        const result = await db.execute(
            'INSERT INTO virtual_trainings (title, video_url, video_url_backup, category, workspace) VALUES (?, ?, ?, ?, ?)',
            [title, cleanVideoUrl, cleanBackupUrl || null, finalCategory, workspace]
        );

        return NextResponse.json({ success: true, id: result.rows?.[0]?.id });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
