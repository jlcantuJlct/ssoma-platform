export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
    try {
        const id = params.id;
        const training = await db.fetchOne('SELECT * FROM virtual_trainings WHERE id = ?', [id]);
        
        if (!training) {
            return NextResponse.json({ success: false, error: 'Capacitación no encontrada' }, { status: 404 });
        }

        return NextResponse.json({ success: true, training });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
    try {
        const id = params.id;
        // Eliminar opciones relacionadas
        await db.execute('DELETE FROM virtual_training_options WHERE question_id IN (SELECT id FROM virtual_training_questions WHERE training_id = ?)', [id]);
        // Eliminar preguntas
        await db.execute('DELETE FROM virtual_training_questions WHERE training_id = ?', [id]);
        // Eliminar la capacitacion
        await db.execute('DELETE FROM virtual_trainings WHERE id = ?', [id]);
        
        return NextResponse.json({ success: true });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
    try {
        try { await db.execute("ALTER TABLE virtual_trainings ADD COLUMN video_url_backup TEXT"); } catch (e) {}

        const id = params.id;
        const { title, video_url, video_url_backup, category } = await req.json();
        const cleanVideoUrl = String(video_url || '').trim();
        const cleanBackupUrl = String(video_url_backup || '').trim();
        
        if (!title || (!cleanVideoUrl && !cleanBackupUrl)) {
            return NextResponse.json({ success: false, error: 'Faltan datos (título o enlace de video)' }, { status: 400 });
        }

        const finalCategory = category || 'Todos';

        await db.execute(
            'UPDATE virtual_trainings SET title = ?, video_url = ?, video_url_backup = ?, category = ? WHERE id = ?',
            [title, cleanVideoUrl, cleanBackupUrl || null, finalCategory, id]
        );

        return NextResponse.json({ success: true });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
