export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { getRequestWorkspace, filterRecordsByRequestYear } from '@/lib/workspace';

async function ensureInformesTable() {
    const isPostgres = !!process.env.POSTGRES_URL;
    try {
        await db.execute(`
            CREATE TABLE IF NOT EXISTS informes_records (
                id ${isPostgres ? 'SERIAL' : 'INTEGER'} PRIMARY KEY ${isPostgres ? '' : 'AUTOINCREMENT'},
                date TEXT,
                month TEXT,
                audit_type TEXT,
                description TEXT,
                responsable TEXT,
                zona TEXT,
                file_url TEXT,
                file_urls TEXT,
                created_at ${isPostgres ? 'TIMESTAMP' : 'DATETIME'} DEFAULT CURRENT_TIMESTAMP,
                workspace VARCHAR(100) DEFAULT 'Red Vial 6'
            )
        `);
    } catch (e) {}
    try { await db.execute("ALTER TABLE informes_records ADD COLUMN workspace VARCHAR(100) DEFAULT 'Red Vial 6'"); } catch (e) {}
    try { await db.execute('ALTER TABLE informes_records ADD COLUMN audit_type TEXT'); } catch (e) {}
}

export async function GET(req: NextRequest) {
    try {
        await ensureInformesTable();

        const workspace = getRequestWorkspace(req);
        const records = await db.fetchAll(
            'SELECT * FROM informes_records WHERE (workspace = ? OR workspace IS NULL) ORDER BY date DESC, created_at DESC',
            [workspace]
        );

        const formattedRecords = records.map((r: any) => {
            let parsedUrls: string[] = [];
            try {
                parsedUrls = r.file_urls ? JSON.parse(r.file_urls) : (r.file_url ? [r.file_url] : []);
            } catch {
                parsedUrls = r.file_url ? [r.file_url] : [];
            }
            return {
                ...r,
                auditType: r.audit_type || 'Auditoría del Sistema de Gestión',
                fileUrls: parsedUrls,
            };
        });

        return NextResponse.json({ success: true, records: filterRecordsByRequestYear(formattedRecords, req) });
    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        await ensureInformesTable();
        const workspace = getRequestWorkspace(req);
        const body = await req.json();
        const records = Array.isArray(body) ? body : body.records;
        if (!records) return NextResponse.json({ success: false, error: 'No records provided' }, { status: 400 });

        let inserted = 0;
        let updated = 0;

        for (const record of records) {
            const fileUrlsArr = Array.isArray(record.fileUrls)
                ? record.fileUrls
                : (record.fileUrl ? [record.fileUrl] : []);
            const fileUrl = record.fileUrl || fileUrlsArr[0] || '';
            const auditType = record.auditType || record.audit_type || 'Auditoría del Sistema de Gestión';

            // If record already has a numeric DB id that exists in this workspace, update its fileUrls/fields
            let existingById: any = null;
            if (record.id && Number.isInteger(Number(record.id)) && Number(record.id) < 1000000000000) {
                existingById = await db.fetchOne(
                    'SELECT id FROM informes_records WHERE id = ? AND workspace = ?',
                    [Number(record.id), workspace]
                );
            }

            if (existingById) {
                await db.execute(
                    'UPDATE informes_records SET date = ?, month = ?, audit_type = ?, description = ?, responsable = ?, zona = ?, file_url = ?, file_urls = ? WHERE id = ? AND workspace = ?',
                    [
                        record.date || '',
                        record.month || '',
                        auditType,
                        record.description || '',
                        record.responsable || record.responsible || '',
                        record.zona || record.location || '',
                        fileUrl,
                        JSON.stringify(fileUrlsArr),
                        Number(record.id),
                        workspace,
                    ]
                );
                updated++;
                continue;
            }

            // Avoid duplicate inserts when same fileUrl + date already exists
            const existing = fileUrl
                ? await db.fetchAll(
                      'SELECT id FROM informes_records WHERE workspace = ? AND file_url = ? AND date = ?',
                      [workspace, fileUrl, record.date || '']
                  )
                : [];

            if (existing.length === 0) {
                await db.execute(
                    'INSERT INTO informes_records (date, month, audit_type, description, responsable, zona, file_url, file_urls, workspace) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [
                        record.date || '',
                        record.month || '',
                        auditType,
                        record.description || '',
                        record.responsable || record.responsible || '',
                        record.zona || record.location || '',
                        fileUrl,
                        JSON.stringify(fileUrlsArr),
                        workspace,
                    ]
                );
                inserted++;
            }
        }

        return NextResponse.json({ success: true, count: inserted, updated });
    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    try {
        await ensureInformesTable();
        const workspace = getRequestWorkspace(req);
        const { searchParams } = new URL(req.url);
        const id = searchParams.get('id');

        if (!id) {
            return NextResponse.json({ success: false, error: 'ID requerido' }, { status: 400 });
        }

        await db.execute('DELETE FROM informes_records WHERE id = ? AND workspace = ?', [Number(id), workspace]);
        return NextResponse.json({ success: true });
    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
