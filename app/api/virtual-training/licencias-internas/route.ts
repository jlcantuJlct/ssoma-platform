export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';
import ExcelJS from 'exceljs';
import db from '@/lib/db';
import { getRequestWorkspace } from '@/lib/workspace';
import { uploadToDrive } from '@/lib/googleDrive';
import { evaluateWorkerLicenseTrainings } from '@/lib/licenseRequirements';

function extractDriveFileId(url: string): string | null {
    const m1 = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (m1) return m1[1];
    const m2 = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (m2) return m2[1];
    return null;
}

async function persistImageToDrive(
    value: string | undefined,
    folderPath: string,
    fileBaseName: string
): Promise<string> {
    if (!value || typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!trimmed) return '';
    // Already a Drive/HTTP URL — keep as-is
    if (!trimmed.startsWith('data:image/')) return trimmed;

    try {
        const match = trimmed.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
        if (!match) return '';
        const rawExt = match[1].toLowerCase();
        const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
        const mime = `image/${rawExt}`;
        const buffer = Buffer.from(match[2], 'base64');
        const fileName = `${fileBaseName}_${Date.now()}.${ext}`;
        const fileObj = new File([buffer], fileName, { type: mime });

        const uploaded = await uploadToDrive(fileObj, folderPath, fileName);
        const rawUrl = uploaded?.url || uploaded?.downloadUrl || '';
        const fileId = extractDriveFileId(rawUrl);
        if (fileId) {
            return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1600`;
        }
        return rawUrl || trimmed;
    } catch (err) {
        console.error(`Drive upload failed for ${fileBaseName}:`, err);
        // Fallback so user does not lose data if Drive is temporarily unreachable
        return trimmed;
    }
}

const FOP022_TEMPLATE_PATH = path.join(
    process.cwd(),
    'public',
    'templates',
    'digital',
    'F-OP-022 Control y Seguimiento de Licencia Interna V01 JAO.xlsx'
);

function cellToString(val: any): string {
    if (val === null || val === undefined) return '';
    if (val instanceof Date) {
        return val.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' });
    }
    if (typeof val === 'object') {
        if (Array.isArray(val.richText)) {
            return val.richText.map((t: any) => t.text || '').join('').trim();
        }
        if (val.result !== undefined) return cellToString(val.result);
        if (val.text !== undefined) return String(val.text).trim();
    }
    return String(val).trim();
}

async function seedFromFop022IfEmpty(workspace: string) {
    const existing = await db.fetchAll(
        `SELECT id FROM internal_licenses WHERE workspace = ? LIMIT 1`,
        [workspace]
    );
    if (existing.length > 0) return;

    if (!fs.existsSync(FOP022_TEMPLATE_PATH)) return;

    try {
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.readFile(FOP022_TEMPLATE_PATH);
        const ws = wb.worksheets[0];

        for (let r = 5; r <= ws.rowCount; r++) {
            const row = ws.getRow(r);
            const apellidos_nombres = cellToString(row.getCell(2).value);
            const dni = cellToString(row.getCell(3).value);
            if (!apellidos_nombres || !dni) continue;

            await db.execute(
                `INSERT INTO internal_licenses (
                    apellidos_nombres, dni, cargo, empresa, area,
                    fecha_emision, fecha_revalidacion,
                    tipo_licencia_actividad, categoria_licencia,
                    equipo_1, equipo_2, equipo_3,
                    record_conductor, clase_categoria_mtc, fecha_revalidacion_mtc,
                    restricciones, estatus, observaciones, workspace
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    apellidos_nombres,
                    dni,
                    cellToString(row.getCell(4).value),
                    cellToString(row.getCell(5).value) || 'CASA',
                    cellToString(row.getCell(6).value),
                    cellToString(row.getCell(7).value) || 'Pendiente',
                    cellToString(row.getCell(8).value) || 'Pendiente',
                    cellToString(row.getCell(9).value) || 'OPERACIONES',
                    cellToString(row.getCell(10).value) || 'CONDUCTOR',
                    cellToString(row.getCell(11).value),
                    cellToString(row.getCell(12).value) || 'x',
                    cellToString(row.getCell(13).value) || 'x',
                    cellToString(row.getCell(14).value),
                    cellToString(row.getCell(15).value),
                    cellToString(row.getCell(16).value),
                    cellToString(row.getCell(17).value) || 'S/R',
                    (cellToString(row.getCell(18).value) || 'VIGENTE').toUpperCase(),
                    cellToString(row.getCell(19).value),
                    workspace,
                ]
            );
        }
    } catch (err) {
        console.error('Error seeding internal_licenses from F-OP-022 template:', err);
    }
}

export async function ensureInternalLicensesTable() {
    await db.execute(`
        CREATE TABLE IF NOT EXISTS internal_licenses (
            id SERIAL PRIMARY KEY,
            apellidos_nombres VARCHAR(255) NOT NULL,
            dni VARCHAR(20) NOT NULL,
            cargo VARCHAR(255),
            empresa VARCHAR(255) DEFAULT 'CASA',
            area VARCHAR(255),
            fecha_emision VARCHAR(50),
            fecha_revalidacion VARCHAR(50),
            tipo_licencia_actividad VARCHAR(100) DEFAULT 'OPERACIONES',
            categoria_licencia VARCHAR(100) DEFAULT 'CONDUCTOR',
            equipo_1 VARCHAR(100),
            equipo_2 VARCHAR(100) DEFAULT 'x',
            equipo_3 VARCHAR(100) DEFAULT 'x',
            record_conductor VARCHAR(100),
            clase_categoria_mtc VARCHAR(100),
            fecha_revalidacion_mtc VARCHAR(100),
            restricciones VARCHAR(255) DEFAULT 'S/R',
            estatus VARCHAR(50) DEFAULT 'VIGENTE',
            observaciones TEXT,
            foto_url TEXT,
            qr_data TEXT,
            licencia_img_url TEXT,
            licencia_img_url_2 TEXT,
            dni_img_url TEXT,
            dni_img_url_2 TEXT,
            numero_licencia_mtc VARCHAR(50),
            tipo_marca_vehiculo VARCHAR(255),
            workspace VARCHAR(100) DEFAULT 'Red Vial 6',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    try { await db.execute('ALTER TABLE internal_licenses ADD COLUMN foto_url TEXT'); } catch (e) {}
    try { await db.execute('ALTER TABLE internal_licenses ADD COLUMN qr_data TEXT'); } catch (e) {}
    try { await db.execute('ALTER TABLE internal_licenses ADD COLUMN licencia_img_url TEXT'); } catch (e) {}
    try { await db.execute('ALTER TABLE internal_licenses ADD COLUMN licencia_img_url_2 TEXT'); } catch (e) {}
    try { await db.execute('ALTER TABLE internal_licenses ADD COLUMN dni_img_url TEXT'); } catch (e) {}
    try { await db.execute('ALTER TABLE internal_licenses ADD COLUMN dni_img_url_2 TEXT'); } catch (e) {}
    try { await db.execute('ALTER TABLE internal_licenses ADD COLUMN numero_licencia_mtc VARCHAR(50)'); } catch (e) {}
    try { await db.execute('ALTER TABLE internal_licenses ADD COLUMN tipo_marca_vehiculo VARCHAR(255)'); } catch (e) {}
}

export async function GET(req: NextRequest) {
    try {
        await ensureInternalLicensesTable();
        const workspace = getRequestWorkspace(req);
        await seedFromFop022IfEmpty(workspace);
        const records = await db.fetchAll(
            `SELECT * FROM internal_licenses WHERE workspace = ? ORDER BY id ASC`,
            [workspace]
        );

        let allResults: any[] = [];
        try {
            allResults = await db.fetchAll(
                `SELECT r.training_id, r.user_name, r.user_dni, r.score, r.passed, r.created_at, t.title as training_title
                 FROM virtual_training_results r
                 JOIN virtual_trainings t ON r.training_id = t.id
                 ORDER BY r.id DESC`
            );
        } catch (trainErr) {
            console.warn('No se pudieron cargar resultados de capacitaciones:', trainErr);
        }

        const enrichedRecords = records.map((rec: any) => {
            const evalResult = evaluateWorkerLicenseTrainings(rec, allResults);
            return {
                ...rec,
                approved_trainings: evalResult.approved_trainings,
                training_requirements: evalResult.requirements,
                missing_trainings: evalResult.missing_trainings,
                can_generate_license: evalResult.can_generate_license,
            };
        });

        return NextResponse.json({ success: true, records: enrichedRecords });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        await ensureInternalLicensesTable();
        const workspace = getRequestWorkspace(req);
        const body = await req.json();

        if (!body.apellidos_nombres || !body.dni) {
            return NextResponse.json(
                { success: false, error: 'Apellidos y Nombres y DNI son obligatorios' },
                { status: 400 }
            );
        }

        const cleanName = String(body.apellidos_nombres).trim();
        const cleanDni = String(body.dni).trim();
        const safeFolder = cleanName.replace(/[^a-zA-Z0-9\s_-]/g, '').replace(/\s+/g, '_').slice(0, 40);
        const driveFolder = `Licencias Internas F-OP-022/${cleanDni}_${safeFolder}`;

        const [fotoDriveUrl, lic1DriveUrl, lic2DriveUrl, dni1DriveUrl, dni2DriveUrl] = await Promise.all([
            persistImageToDrive(body.foto_url, driveFolder, `Foto_${cleanDni}`),
            persistImageToDrive(body.licencia_img_url, driveFolder, `Licencia_1_${cleanDni}`),
            persistImageToDrive(body.licencia_img_url_2, driveFolder, `Licencia_2_${cleanDni}`),
            persistImageToDrive(body.dni_img_url, driveFolder, `DNI_1_${cleanDni}`),
            persistImageToDrive(body.dni_img_url_2, driveFolder, `DNI_2_${cleanDni}`),
        ]);

        await db.execute(
            `INSERT INTO internal_licenses (
                apellidos_nombres, dni, cargo, empresa, area,
                fecha_emision, fecha_revalidacion,
                tipo_licencia_actividad, categoria_licencia,
                equipo_1, equipo_2, equipo_3,
                record_conductor, clase_categoria_mtc, fecha_revalidacion_mtc,
                restricciones, estatus, observaciones, foto_url, qr_data,
                licencia_img_url, licencia_img_url_2, dni_img_url, dni_img_url_2,
                numero_licencia_mtc, tipo_marca_vehiculo, workspace
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                cleanName,
                cleanDni,
                body.cargo || '',
                body.empresa || 'CASA',
                body.area || '',
                body.fecha_emision || 'Pendiente',
                body.fecha_revalidacion || 'Pendiente',
                body.tipo_licencia_actividad || 'OPERACIONES',
                body.categoria_licencia || 'CONDUCTOR',
                body.equipo_1 || '',
                body.equipo_2 || 'x',
                body.equipo_3 || 'x',
                body.record_conductor || '',
                body.clase_categoria_mtc || '',
                body.fecha_revalidacion_mtc || '',
                body.restricciones || 'S/R',
                body.estatus || 'VIGENTE',
                body.observaciones || '',
                fotoDriveUrl,
                body.qr_data || '',
                lic1DriveUrl,
                lic2DriveUrl,
                dni1DriveUrl,
                dni2DriveUrl,
                body.numero_licencia_mtc || '',
                body.tipo_marca_vehiculo || '',
                workspace,
            ]
        );

        return NextResponse.json({ success: true });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}

export async function PUT(req: NextRequest) {
    try {
        await ensureInternalLicensesTable();
        const body = await req.json();

        if (!body.id) {
            return NextResponse.json({ success: false, error: 'ID requerido' }, { status: 400 });
        }

        const cleanName = String(body.apellidos_nombres || '').trim();
        const cleanDni = String(body.dni || '').trim();
        const safeFolder = cleanName.replace(/[^a-zA-Z0-9\s_-]/g, '').replace(/\s+/g, '_').slice(0, 40);
        const driveFolder = `Licencias Internas F-OP-022/${cleanDni}_${safeFolder}`;

        const [fotoDriveUrl, lic1DriveUrl, lic2DriveUrl, dni1DriveUrl, dni2DriveUrl] = await Promise.all([
            persistImageToDrive(body.foto_url, driveFolder, `Foto_${cleanDni}`),
            persistImageToDrive(body.licencia_img_url, driveFolder, `Licencia_1_${cleanDni}`),
            persistImageToDrive(body.licencia_img_url_2, driveFolder, `Licencia_2_${cleanDni}`),
            persistImageToDrive(body.dni_img_url, driveFolder, `DNI_1_${cleanDni}`),
            persistImageToDrive(body.dni_img_url_2, driveFolder, `DNI_2_${cleanDni}`),
        ]);

        await db.execute(
            `UPDATE internal_licenses SET
                apellidos_nombres = ?,
                dni = ?,
                cargo = ?,
                empresa = ?,
                area = ?,
                fecha_emision = ?,
                fecha_revalidacion = ?,
                tipo_licencia_actividad = ?,
                categoria_licencia = ?,
                equipo_1 = ?,
                equipo_2 = ?,
                equipo_3 = ?,
                record_conductor = ?,
                clase_categoria_mtc = ?,
                fecha_revalidacion_mtc = ?,
                restricciones = ?,
                estatus = ?,
                observaciones = ?,
                foto_url = ?,
                qr_data = ?,
                licencia_img_url = ?,
                licencia_img_url_2 = ?,
                dni_img_url = ?,
                dni_img_url_2 = ?,
                numero_licencia_mtc = ?,
                tipo_marca_vehiculo = ?
             WHERE id = ?`,
            [
                cleanName,
                cleanDni,
                body.cargo || '',
                body.empresa || 'CASA',
                body.area || '',
                body.fecha_emision || 'Pendiente',
                body.fecha_revalidacion || 'Pendiente',
                body.tipo_licencia_actividad || 'OPERACIONES',
                body.categoria_licencia || 'CONDUCTOR',
                body.equipo_1 || '',
                body.equipo_2 || 'x',
                body.equipo_3 || 'x',
                body.record_conductor || '',
                body.clase_categoria_mtc || '',
                body.fecha_revalidacion_mtc || '',
                body.restricciones || 'S/R',
                body.estatus || 'VIGENTE',
                body.observaciones || '',
                fotoDriveUrl,
                body.qr_data || '',
                lic1DriveUrl,
                lic2DriveUrl,
                dni1DriveUrl,
                dni2DriveUrl,
                body.numero_licencia_mtc || '',
                body.tipo_marca_vehiculo || '',
                body.id,
            ]
        );

        return NextResponse.json({ success: true });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    try {
        await ensureInternalLicensesTable();
        const { searchParams } = new URL(req.url);
        const id = searchParams.get('id');

        if (!id) {
            return NextResponse.json({ success: false, error: 'ID requerido' }, { status: 400 });
        }

        await db.execute(`DELETE FROM internal_licenses WHERE id = ?`, [id]);
        return NextResponse.json({ success: true });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
