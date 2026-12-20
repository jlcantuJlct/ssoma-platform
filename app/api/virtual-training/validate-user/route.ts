export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';

function normalizeStr(val: string): string {
    return (val || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/\s+/g, ' ')
        .trim();
}

export async function POST(req: NextRequest) {
    try {
        const { fullName, dni, personnelType } = await req.json();
        
        if (!fullName || !String(fullName).trim()) {
            return NextResponse.json({ success: false, error: 'Debe ingresar sus apellidos y nombres.' }, { status: 400 });
        }

        const inputName = normalizeStr(fullName);
        const inputWords = inputName.split(' ').filter((w) => w.length >= 2);
        const cleanDni = String(dni || '').replace(/[^0-9]/g, '').trim();

        // Personal Nuevo (Nuevo Ingreso / Reingreso): no requiere estar registrado aún en el SCTR
        if (personnelType === 'nuevo') {
            if (cleanDni.length !== 8) {
                return NextResponse.json({
                    success: true,
                    valid: false,
                    error: 'Para Personal Nuevo / Reingreso, ingrese un número de DNI válido de 8 dígitos.'
                });
            }
            if (inputWords.length < 2) {
                return NextResponse.json({
                    success: true,
                    valid: false,
                    error: 'Por favor, ingrese sus apellidos y nombres completos según su DNI.'
                });
            }
            return NextResponse.json({ success: true, valid: true, personnelType: 'nuevo' });
        }

        // Personal de Casa: validar contra la relación activa del SCTR
        const records = await db.fetchAll('SELECT personnel_list FROM sctr_monthly_records ORDER BY id DESC LIMIT 5');
        
        let found = false;

        for (const r of records) {
            if (!r.personnel_list) continue;
            const rawText = String(r.personnel_list);
            const normText = normalizeStr(rawText);
            
            // 1. Coincidencia directa o por DNI
            if (normText.includes(inputName) || (cleanDni.length === 8 && rawText.includes(cleanDni))) {
                found = true;
                break;
            }

            // 2. Coincidencia sin importar el orden de nombres y apellidos en la misma línea
            if (inputWords.length >= 2) {
                const lines = rawText.split(/\r?\n/);
                for (const line of lines) {
                    const normLine = normalizeStr(line);
                    if (inputWords.every((w) => normLine.includes(w))) {
                        found = true;
                        break;
                    }
                }
                if (found) break;
            }
        }

        if (found) {
            return NextResponse.json({ success: true, valid: true });
        } else {
            return NextResponse.json({ 
                success: true, 
                valid: false, 
                error: 'No se encontró el nombre en la relación activa del SCTR. Verifique que lo haya escrito correctamente.' 
            });
        }
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
