export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { smartSplit, extractDni, extractWorkerName } from '@/lib/sctrParser';

function stripDniPrefix(rawName: string, dni: string): string {
    return String(rawName || '')
        .replace(new RegExp(`^${dni}\\s*[-–:]?\\s*`, 'i'), '')
        .replace(/^\d{7,12}\s*[-–:]\s*/, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();
}

export async function GET() {
    try {
        // Obtenemos los últimos 10 registros de SCTR para cubrir diferentes empresas/contratistas
        const records = await db.fetchAll('SELECT personnel_list FROM sctr_monthly_records ORDER BY id DESC LIMIT 10');

        const allNames = new Set<string>();
        const workersByDni = new Map<string, { dni: string; name: string }>();

        records.forEach((r: any) => {
            if (!r.personnel_list) return;
            const lines = smartSplit(r.personnel_list);
            lines.forEach((line: string) => {
                const dni = extractDni(line);
                if (dni) {
                    const name = extractWorkerName(line, dni);
                    if (name && name.length > 5 && name.includes(' ')) {
                        allNames.add(name);
                        const cleanDni = String(dni).trim();
                        if (!workersByDni.has(cleanDni)) {
                            workersByDni.set(cleanDni, {
                                dni: cleanDni,
                                name: stripDniPrefix(name, cleanDni) || name.toUpperCase(),
                            });
                        }
                    }
                }
            });
        });

        const namesArray = Array.from(allNames).sort();
        const workersArray = Array.from(workersByDni.values()).sort((a, b) =>
            a.name.localeCompare(b.name, 'es')
        );

        return NextResponse.json({
            success: true,
            names: namesArray,
            workers: workersArray,
        });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
