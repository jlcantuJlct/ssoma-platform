export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { ensureInternalLicensesTable } from '@/app/api/virtual-training/licencias-internas/route';

export async function GET(
    _req: NextRequest,
    context: { params: Promise<{ dni: string }> }
) {
    try {
        await ensureInternalLicensesTable();
        const { dni } = await context.params;
        const cleanDni = String(dni || '').replace(/[^0-9]/g, '').trim();

        if (!cleanDni) {
            return NextResponse.json({ success: false, error: 'DNI inválido' }, { status: 400 });
        }

        const record = await db.fetchOne(
            `SELECT * FROM internal_licenses WHERE dni = ? ORDER BY id DESC LIMIT 1`,
            [cleanDni]
        );

        if (!record) {
            return NextResponse.json({ success: false, error: 'Licencia interna no encontrada' }, { status: 404 });
        }

        return NextResponse.json({ success: true, record });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
