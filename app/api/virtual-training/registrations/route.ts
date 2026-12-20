export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { getRequestWorkspace } from '@/lib/workspace';

export async function ensureRegistrationsTable() {
    await db.execute(`
        CREATE TABLE IF NOT EXISTS virtual_training_registrations (
            id SERIAL PRIMARY KEY,
            user_name VARCHAR(255) NOT NULL,
            user_dni VARCHAR(20) NOT NULL,
            user_position VARCHAR(255),
            user_phone VARCHAR(30),
            user_email VARCHAR(255),
            user_signature TEXT,
            training_id INTEGER,
            training_title VARCHAR(255),
            workspace VARCHAR(100) DEFAULT 'Red Vial 6',
            consent_accepted INTEGER DEFAULT 0,
            consent_accepted_at VARCHAR(64),
            consent_version VARCHAR(32),
            consent_text TEXT,
            consent_drive_url TEXT,
            personnel_type VARCHAR(32) DEFAULT 'casa',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    try { await db.execute('ALTER TABLE virtual_training_registrations ADD COLUMN user_phone VARCHAR(30)'); } catch (e) {}
    try { await db.execute('ALTER TABLE virtual_training_registrations ADD COLUMN user_email VARCHAR(255)'); } catch (e) {}
    try { await db.execute('ALTER TABLE virtual_training_registrations ADD COLUMN consent_accepted INTEGER DEFAULT 0'); } catch (e) {}
    try { await db.execute('ALTER TABLE virtual_training_registrations ADD COLUMN consent_accepted_at VARCHAR(64)'); } catch (e) {}
    try { await db.execute('ALTER TABLE virtual_training_registrations ADD COLUMN consent_version VARCHAR(32)'); } catch (e) {}
    try { await db.execute('ALTER TABLE virtual_training_registrations ADD COLUMN consent_text TEXT'); } catch (e) {}
    try { await db.execute('ALTER TABLE virtual_training_registrations ADD COLUMN consent_drive_url TEXT'); } catch (e) {}
    try { await db.execute("ALTER TABLE virtual_training_registrations ADD COLUMN personnel_type VARCHAR(32) DEFAULT 'casa'"); } catch (e) {}
}

export async function GET(req: NextRequest) {
    try {
        await ensureRegistrationsTable();
        const workspace = getRequestWorkspace(req);
        const { searchParams } = new URL(req.url);
        const trainingId = searchParams.get('trainingId');
        const date = searchParams.get('date'); // YYYY-MM-DD

        let query = `
            SELECT *
            FROM virtual_training_registrations
            WHERE workspace = ?
        `;
        const params: any[] = [workspace];

        if (trainingId && trainingId !== 'all') {
            query += ` AND training_id = ?`;
            params.push(trainingId);
        }

        query += ` ORDER BY id DESC`;

        let registrations = await db.fetchAll(query, params);

        if (date) {
            registrations = registrations.filter((r: any) => {
                if (!r.created_at) return false;
                const d = new Date(r.created_at);
                const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                return iso === date;
            });
        }

        return NextResponse.json({ success: true, registrations });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        await ensureRegistrationsTable();
        const workspace = getRequestWorkspace(req);
        const {
            userName,
            userDni,
            userPosition,
            userPhone,
            userEmail,
            userSignature,
            trainingId,
            trainingTitle,
            consentAccepted,
            consentAcceptedAt,
            consentVersion,
            consentText,
            personnelType
        } = await req.json();

        if (!userName || !userDni) {
            return NextResponse.json({ success: false, error: 'Nombre y DNI son obligatorios' }, { status: 400 });
        }

        const acceptedFlag = consentAccepted ? 1 : 0;
        const acceptedTimestamp = acceptedFlag
            ? (consentAcceptedAt || new Date().toISOString())
            : null;
        const normalizedPersonnelType = personnelType === 'nuevo' ? 'nuevo' : 'casa';

        const result = await db.execute(
            `INSERT INTO virtual_training_registrations
                (user_name, user_dni, user_position, user_phone, user_email, user_signature, training_id, training_title, workspace, consent_accepted, consent_accepted_at, consent_version, consent_text, personnel_type)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                userName.toUpperCase().trim(),
                String(userDni).trim(),
                userPosition || '',
                userPhone ? String(userPhone).trim() : '',
                userEmail ? String(userEmail).trim() : '',
                userSignature || '',
                trainingId || null,
                trainingTitle || null,
                workspace,
                acceptedFlag,
                acceptedTimestamp,
                acceptedFlag ? (consentVersion || 'v1.0') : null,
                acceptedFlag ? (consentText || '') : null,
                normalizedPersonnelType
            ]
        );

        // Fetch latest inserted ID compatibly across SQLite & Postgres
        let insertedId = result.rows?.[0]?.id;
        if (!insertedId) {
            const latest = await db.fetchOne(
                `SELECT id FROM virtual_training_registrations WHERE user_dni = ? AND workspace = ? ORDER BY id DESC LIMIT 1`,
                [String(userDni).trim(), workspace]
            );
            insertedId = latest?.id || null;
        }

        return NextResponse.json({ success: true, id: insertedId });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}

export async function PATCH(req: NextRequest) {
    try {
        await ensureRegistrationsTable();
        const { id, trainingId, trainingTitle } = await req.json();

        if (!id) {
            return NextResponse.json({ success: false, error: 'ID requerido' }, { status: 400 });
        }

        await db.execute(
            `UPDATE virtual_training_registrations SET training_id = ?, training_title = ? WHERE id = ?`,
            [trainingId || null, trainingTitle || null, id]
        );

        return NextResponse.json({ success: true });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
