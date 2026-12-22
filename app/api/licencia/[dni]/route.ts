export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { ensureInternalLicensesTable } from '@/app/api/virtual-training/licencias-internas/route';
import { evaluateWorkerLicenseTrainings } from '@/lib/licenseRequirements';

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

        let allResults: any[] = [];
        try {
            allResults = await db.fetchAll(
                `SELECT r.training_id, r.user_name, r.user_dni, r.score, r.passed, r.created_at, t.title as training_title
                 FROM virtual_training_results r
                 JOIN virtual_trainings t ON r.training_id = t.id
                 ORDER BY r.id DESC`
            );
        } catch (trainErr) {
            console.warn('No se pudieron cargar resultados de capacitaciones para QR:', trainErr);
        }

        const trainingEvaluation = evaluateWorkerLicenseTrainings(record, allResults);

        return NextResponse.json({
            success: true,
            record: {
                ...record,
                approved_trainings: trainingEvaluation.approved_trainings,
                training_requirements: trainingEvaluation.requirements,
                missing_trainings: trainingEvaluation.missing_trainings,
                can_generate_license: trainingEvaluation.can_generate_license,
            },
        });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
