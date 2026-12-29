export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { getRequestWorkspace } from '@/lib/workspace';
import { uploadBase64ToDrive } from '@/lib/driveMedia';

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
            user_photo TEXT,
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
    try { await db.execute('ALTER TABLE virtual_training_registrations ADD COLUMN user_photo TEXT'); } catch (e) {}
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
        const checkConsentDni = searchParams.get('checkConsentDni');

        // Verificar si un DNI ya aceptó la Declaración Jurada y/o ya registró su perfil anteriormente
        if (checkConsentDni) {
            const cleanDni = String(checkConsentDni).replace(/[^0-9]/g, '').trim();
            if (!cleanDni) {
                return NextResponse.json({ success: true, hasConsent: false, consent: null, hasProfile: false, profile: null });
            }
            const existingRows = await db.fetchAll(
                `SELECT id, user_name, user_dni, consent_accepted, consent_accepted_at, consent_version, consent_text, consent_drive_url, created_at
                 FROM virtual_training_registrations
                 WHERE user_dni = ? AND consent_accepted = 1
                 ORDER BY CASE WHEN consent_drive_url IS NOT NULL AND consent_drive_url != '' THEN 0 ELSE 1 END, id ASC
                 LIMIT 1`,
                [cleanDni]
            );
            const existing = existingRows[0] || null;

            // Obtener los datos más recientes del perfil registrado para ese DNI
            const profileRows = await db.fetchAll(
                `SELECT id, user_name, user_dni, user_position, user_phone, user_email, user_signature, user_photo, personnel_type, consent_accepted, consent_accepted_at, created_at
                 FROM virtual_training_registrations
                 WHERE user_dni = ?
                 ORDER BY id DESC
                 LIMIT 10`,
                [cleanDni]
            );
            let profile: any = null;
            if (profileRows.length > 0) {
                const latest = profileRows[0];
                const bestPhoto = profileRows.find((r: any) => r.user_photo && String(r.user_photo).trim())?.user_photo || '';
                const bestSignature = profileRows.find((r: any) => r.user_signature && String(r.user_signature).trim())?.user_signature || '';
                const bestPhone = profileRows.find((r: any) => r.user_phone && String(r.user_phone).trim())?.user_phone || '';
                const bestEmail = profileRows.find((r: any) => r.user_email && String(r.user_email).trim())?.user_email || '';
                const bestPosition = profileRows.find((r: any) => r.user_position && String(r.user_position).trim())?.user_position || '';
                const bestPersonnelType = profileRows.find((r: any) => r.personnel_type && String(r.personnel_type).trim())?.personnel_type || 'casa';

                profile = {
                    id: latest.id,
                    user_name: latest.user_name || '',
                    user_dni: latest.user_dni || cleanDni,
                    user_position: bestPosition,
                    user_phone: bestPhone,
                    user_email: bestEmail,
                    user_signature: bestSignature,
                    user_photo: bestPhoto,
                    personnel_type: bestPersonnelType,
                    consent_accepted: Boolean(existing) || Boolean(latest.consent_accepted),
                    consent_accepted_at: existing?.consent_accepted_at || latest.consent_accepted_at || latest.created_at || '',
                };
            }

            const hasCompleteProfile = Boolean(
                profile &&
                profile.user_name &&
                profile.user_position &&
                profile.user_phone &&
                profile.user_signature &&
                profile.consent_accepted
            );

            return NextResponse.json({
                success: true,
                hasConsent: Boolean(existing),
                consent: existing,
                hasProfile: hasCompleteProfile,
                profile,
            });
        }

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
            userPhoto,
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

        const cleanDni = String(userDni).trim();

        // Revisar si este DNI ya aceptó previamente la Declaración Jurada y/o tiene foto previa
        const prevConsentRows = await db.fetchAll(
            `SELECT id, consent_accepted_at, consent_version, consent_text, consent_drive_url
             FROM virtual_training_registrations
             WHERE user_dni = ? AND consent_accepted = 1
             ORDER BY CASE WHEN consent_drive_url IS NOT NULL AND consent_drive_url != '' THEN 0 ELSE 1 END, id ASC
             LIMIT 1`,
            [cleanDni]
        );
        const prevConsent = prevConsentRows[0] || null;
        const alreadyConsented = Boolean(prevConsent);

        let finalPhoto = userPhoto ? String(userPhoto).trim() : '';
        if (!finalPhoto) {
            const prevPhotoRows = await db.fetchAll(
                `SELECT user_photo FROM virtual_training_registrations
                 WHERE user_dni = ? AND user_photo IS NOT NULL AND user_photo != ''
                 ORDER BY id DESC LIMIT 1`,
                [cleanDni]
            );
            finalPhoto = prevPhotoRows[0]?.user_photo || '';
        }

        // Subir foto y firma a Google Drive para evitar acumulación de Base64 en Supabase
        if (finalPhoto && finalPhoto.startsWith('data:')) {
            finalPhoto = await uploadBase64ToDrive(finalPhoto, 'Portal_Formacion_SSOMA/Fotos', `foto_${cleanDni}`);
        }
        let finalSignature = userSignature ? String(userSignature).trim() : '';
        if (finalSignature && finalSignature.startsWith('data:')) {
            finalSignature = await uploadBase64ToDrive(finalSignature, 'Portal_Formacion_SSOMA/Firmas', `firma_${cleanDni}`);
        }

        const acceptedFlag = (alreadyConsented || consentAccepted) ? 1 : 0;
        const acceptedTimestamp = alreadyConsented
            ? (prevConsent.consent_accepted_at || new Date().toISOString())
            : (acceptedFlag ? (consentAcceptedAt || new Date().toISOString()) : null);
        const finalVersion = alreadyConsented
            ? (prevConsent.consent_version || 'v1.0')
            : (acceptedFlag ? (consentVersion || 'v1.0') : null);
        const finalText = alreadyConsented
            ? (prevConsent.consent_text || '')
            : (acceptedFlag ? (consentText || '') : null);
        const finalDriveUrl = alreadyConsented ? (prevConsent.consent_drive_url || null) : null;
        const normalizedPersonnelType = personnelType === 'nuevo' ? 'nuevo' : personnelType === 'visita' ? 'visita' : 'casa';

        const result = await db.execute(
            `INSERT INTO virtual_training_registrations
                (user_name, user_dni, user_position, user_phone, user_email, user_signature, user_photo, training_id, training_title, workspace, consent_accepted, consent_accepted_at, consent_version, consent_text, consent_drive_url, personnel_type)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                userName.toUpperCase().trim(),
                cleanDni,
                userPosition || '',
                userPhone ? String(userPhone).trim() : '',
                userEmail ? String(userEmail).trim() : '',
                userSignature ? finalSignature : '',
                finalPhoto,
                trainingId || null,
                trainingTitle || null,
                workspace,
                acceptedFlag,
                acceptedTimestamp,
                finalVersion,
                finalText,
                finalDriveUrl,
                normalizedPersonnelType
            ]
        );

        // Fetch latest inserted ID compatibly across SQLite & Postgres
        let insertedId = result.rows?.[0]?.id;
        if (!insertedId) {
            const latest = await db.fetchOne(
                `SELECT id FROM virtual_training_registrations WHERE user_dni = ? AND workspace = ? ORDER BY id DESC LIMIT 1`,
                [cleanDni, workspace]
            );
            insertedId = latest?.id || null;
        }

        return NextResponse.json({
            success: true,
            id: insertedId,
            alreadyConsented,
            consentDriveUrl: finalDriveUrl,
        });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}

export async function PATCH(req: NextRequest) {
    try {
        await ensureRegistrationsTable();
        const { id, userDni, userPhoto, trainingId, trainingTitle } = await req.json();

        // Actualizar foto del participante (subiendo Base64 a Google Drive para no ocupar espacio en Supabase)
        if (userPhoto !== undefined && (id || userDni)) {
            const cleanDniForPhoto = userDni ? String(userDni).replace(/[^0-9]/g, '').trim() : String(id || 'user');
            let storedPhoto = String(userPhoto || '').trim();
            if (storedPhoto.startsWith('data:')) {
                storedPhoto = await uploadBase64ToDrive(storedPhoto, 'Portal_Formacion_SSOMA/Fotos', `foto_${cleanDniForPhoto}`);
            }
            if (id) {
                await db.execute(
                    `UPDATE virtual_training_registrations SET user_photo = ? WHERE id = ?`,
                    [storedPhoto, id]
                );
            }
            if (userDni) {
                const cleanDni = String(userDni).replace(/[^0-9]/g, '').trim();
                if (cleanDni) {
                    await db.execute(
                        `UPDATE virtual_training_registrations SET user_photo = ? WHERE user_dni = ?`,
                        [storedPhoto, cleanDni]
                    );
                }
            }
            if (trainingId === undefined && trainingTitle === undefined) {
                return NextResponse.json({ success: true, userPhoto: storedPhoto });
            }
        }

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

export async function DELETE(req: NextRequest) {
    try {
        await ensureRegistrationsTable();
        const workspace = getRequestWorkspace(req);
        const { searchParams } = new URL(req.url);
        const dni = (searchParams.get('dni') || '').trim();
        const id = (searchParams.get('id') || '').trim();

        if (!dni && !id) {
            return NextResponse.json({ success: false, error: 'Se requiere DNI o ID para eliminar la declaración jurada' }, { status: 400 });
        }

        if (dni) {
            await db.execute(
                `UPDATE virtual_training_registrations
                 SET consent_accepted = 0,
                     consent_accepted_at = NULL,
                     consent_version = NULL,
                     consent_text = NULL,
                     consent_drive_url = NULL
                 WHERE user_dni = ? AND workspace = ?`,
                [dni, workspace]
            );
        } else {
            await db.execute(
                `UPDATE virtual_training_registrations
                 SET consent_accepted = 0,
                     consent_accepted_at = NULL,
                     consent_version = NULL,
                     consent_text = NULL,
                     consent_drive_url = NULL
                 WHERE id = ? AND workspace = ?`,
                [id, workspace]
            );
        }

        return NextResponse.json({ success: true });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
