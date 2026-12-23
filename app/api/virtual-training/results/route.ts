export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { ensureRegistrationsTable } from '@/app/api/virtual-training/registrations/route';

export async function GET(req: NextRequest) {
    try {
        await ensureRegistrationsTable();
        const { searchParams } = new URL(req.url);
        const trainingId = searchParams.get('trainingId');
        const userName = searchParams.get('userName');
        const userDni = searchParams.get('userDni');

        let query = `
            SELECT r.*, t.title as training_title 
            FROM virtual_training_results r 
            JOIN virtual_trainings t ON r.training_id = t.id 
            WHERE 1=1
        `;
        let params: any[] = [];

        if (trainingId) {
            query += ` AND r.training_id = ?`;
            params.push(trainingId);
        }

        if (userName) {
            query += ` AND r.user_name = ?`;
            params.push(userName);
        }

        if (userDni) {
            query += ` AND r.user_dni = ?`;
            params.push(userDni);
        }

        query += ` ORDER BY r.id DESC`;

        const results = await db.fetchAll(query, params);

        // Traer las declaraciones juradas aceptadas para enlazar cada resultado con su constancia (y enlace de Drive)
        let consentsByDni = new Map<string, any>();
        let consentsByName = new Map<string, any>();
        try {
            const consentRows = await db.fetchAll(
                `SELECT id, user_name, user_dni, user_position, user_phone, user_email, user_signature,
                        training_id, training_title, workspace, consent_accepted, consent_accepted_at,
                        consent_version, consent_text, consent_drive_url, created_at
                 FROM virtual_training_registrations
                 WHERE consent_accepted = 1
                 ORDER BY id DESC`
            );
            for (const c of consentRows) {
                const dniKey = String(c.user_dni || '').trim();
                const nameKey = String(c.user_name || '').trim().toUpperCase();
                if (dniKey && !consentsByDni.has(dniKey)) {
                    consentsByDni.set(dniKey, c);
                }
                if (nameKey && !consentsByName.has(nameKey)) {
                    consentsByName.set(nameKey, c);
                }
            }
        } catch (consentErr) {
            console.warn('No se pudieron cruzar declaraciones juradas:', consentErr);
        }
        
        // Formatear parseando los JSON y adjuntando la declaración jurada si existe
        const parsedResults = results.map((r: any) => {
            const dniKey = String(r.user_dni || '').trim();
            const nameKey = String(r.user_name || '').trim().toUpperCase();
            const consentRecord =
                (dniKey ? consentsByDni.get(dniKey) : undefined) ||
                (nameKey ? consentsByName.get(nameKey) : undefined) ||
                null;
            return {
                ...r,
                selected_options: r.selected_options ? JSON.parse(r.selected_options) : {},
                consent_record: consentRecord,
            };
        });

        return NextResponse.json({ success: true, results: parsedResults });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const id = (searchParams.get('id') || '').trim();

        if (!id) {
            return NextResponse.json({ success: false, error: 'Se requiere el ID de la evaluación a eliminar' }, { status: 400 });
        }

        await db.execute('DELETE FROM virtual_training_results WHERE id = ?', [id]);
        return NextResponse.json({ success: true });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
