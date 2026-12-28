export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { smartSplit, extractDni, extractWorkerName } from '@/lib/sctrParser';

const MONTH_INDEX: Record<string, number> = {
    enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
    julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
};

function parseMonthNumber(monthVal: any): number {
    if (monthVal === null || monthVal === undefined) return 0;
    const raw = String(monthVal).trim().toLowerCase();
    for (const [name, num] of Object.entries(MONTH_INDEX)) {
        if (raw.includes(name)) return num;
    }
    const numMatch = raw.match(/\d{1,2}/);
    if (numMatch) {
        const n = parseInt(numMatch[0], 10);
        if (n >= 1 && n <= 12) return n;
    }
    return 0;
}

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
        // Obtenemos los últimos 20 registros de SCTR para comparar el mes vigente contra meses anteriores
        const records = await db.fetchAll(
            'SELECT id, month, year, personnel_list FROM sctr_monthly_records ORDER BY id DESC LIMIT 20'
        );

        // Determinar el último periodo (año + mes) cargado en SCTR
        let latestRank = 0;
        let latestPeriodLabel = '';
        const enriched = records.map((r: any) => {
            const yr = Number(r.year) || 0;
            const mo = parseMonthNumber(r.month);
            const rank = yr * 100 + mo;
            if (rank > latestRank) {
                latestRank = rank;
                latestPeriodLabel = `${String(r.month || '').trim()} ${yr || ''}`.trim();
            }
            return { ...r, rank };
        });

        // Si ningún registro tiene año/mes parseable, usamos el registro más reciente por ID
        const fallbackLatestId = enriched.length > 0 ? enriched[0].id : null;

        const allNames = new Set<string>();
        const activeDnis = new Set<string>();
        const workersByDni = new Map<string, { dni: string; name: string; active: boolean }>();

        // Primero identificar todos los DNIs presentes en el mes vigente de SCTR
        enriched.forEach((r: any) => {
            const isCurrent = latestRank > 0 ? r.rank === latestRank : r.id === fallbackLatestId;
            if (!isCurrent || !r.personnel_list) return;
            const lines = smartSplit(r.personnel_list);
            lines.forEach((line: string) => {
                const dni = extractDni(line);
                if (dni) activeDnis.add(String(dni).trim());
            });
        });

        // Recorrer todos los registros (vigente + anteriores) para construir el padrón completo con estado Activo / De baja
        enriched.forEach((r: any) => {
            if (!r.personnel_list) return;
            const lines = smartSplit(r.personnel_list);
            lines.forEach((line: string) => {
                const dni = extractDni(line);
                if (dni) {
                    const name = extractWorkerName(line, dni);
                    if (name && name.length > 5 && name.includes(' ')) {
                        allNames.add(name);
                        const cleanDni = String(dni).trim();
                        const isActive = activeDnis.has(cleanDni);
                        if (!workersByDni.has(cleanDni)) {
                            workersByDni.set(cleanDni, {
                                dni: cleanDni,
                                name: stripDniPrefix(name, cleanDni) || name.toUpperCase(),
                                active: isActive,
                            });
                        } else if (isActive) {
                            workersByDni.get(cleanDni)!.active = true;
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
            latestPeriodLabel,
        });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
