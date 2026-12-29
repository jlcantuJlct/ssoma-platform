import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { POST as generateExcel } from '@/app/api/export-excel/route';
import { uploadBase64ToDrive, uploadBase64MapToDrive, resolveDriveMapToBase64, resolveDriveEvidenceToBase64 } from '@/lib/driveMedia';

export const dynamic = 'force-dynamic';

// GET: datos públicos del hallazgo (acceso por token seguro, sin login)
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
    try {
        const { token } = await ctx.params;
        const row: any = await db.fetchOne(
            `SELECT token, module_name, description, riesgo, categoria, responsable, responsable_email, fecha_prog, status, template_json, answers_json, hallazgo_index, comentario, closed_at, evidence, fotos_defectos_json, inspection_record_id
             FROM hallazgo_levantamientos WHERE token = ?`,
            [token]
        );
        if (!row) {
            return NextResponse.json({ success: false, error: 'Enlace inválido o expirado' }, { status: 404 });
        }

        // Recuperar la foto de evidencia inicial del hallazgo (solo si sigue abierto)
        let evidencia_inicial = '';
        try {
            if (row.template_json) {
                const template = JSON.parse(row.template_json);
                const answers = JSON.parse(row.answers_json);
                const idx = Array.isArray(template) ? template.findIndex((t: any) => (t.text || '').trim() === 'Hallazgos:') : -1;
                if (idx !== -1 && answers[idx]) {
                    const hallazgos = JSON.parse(answers[idx].text || '[]');
                    evidencia_inicial = hallazgos[row.hallazgo_index]?.evidencia || '';
                }
            }
        } catch (e) {
            console.warn('No se pudo recuperar la evidencia inicial:', e);
        }

        let driveUrl = '';
        if (row.inspection_record_id) {
            try {
                const rec: any = await db.fetchOne('SELECT evidence_pdf FROM inspection_records WHERE id = ?', [row.inspection_record_id]);
                if (rec && rec.evidence_pdf) driveUrl = rec.evidence_pdf;
            } catch(e) {}
        }

        const url = new URL(req.url);
        if (url.searchParams.get('download') === 'excel' && row.status === 'Cerrado') {
            const isMach = row.module_name === 'Maquinaria' || row.module_name?.toLowerCase().includes('maquinaria');
            const isVeh = row.module_name?.toLowerCase().includes('vehículo') || row.module_name?.toLowerCase().includes('vehiculo');
            const template = JSON.parse(row.template_json || '[]');
            const answers = JSON.parse(row.answers_json || '[]');
            const checklistData = (isMach || isVeh || (typeof template === 'object' && !Array.isArray(template))) ? template : undefined;
            const metaData = (isMach || isVeh || row.module_name === 'Extintores' || row.module_name === 'Kit Antiderrame') ? answers : undefined;

            const rawFotosDefectos = row.fotos_defectos_json ? JSON.parse(row.fotos_defectos_json) : (answers?.fotosDefectos || null);
            const hydratedFotosDefectos = await resolveDriveMapToBase64(rawFotosDefectos);
            const hydratedEvidenciaLev = await resolveDriveEvidenceToBase64(row.evidence);

            const mockReq = new Request(new URL('/api/export-excel', req.url).toString(), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    moduleName: row.module_name, 
                    template, 
                    answers, 
                    checklist: checklistData,
                    meta: metaData,
                    isMachineryMatrix: isMach,
                    isVehicleMatrix: isVeh,
                    firmas: answers?.firmas,
                    observaciones: answers?.observaciones,
                    extinguishers: row.module_name === 'Extintores' ? template : undefined, 
                    isExtinguisherMatrix: row.module_name === 'Extintores', 
                    kits: row.module_name === 'Kit Antiderrame' ? template : undefined,
                    isKitAntiderrameMatrix: row.module_name === 'Kit Antiderrame',
                    saveToDrive: false,
                    fotosDefectos: hydratedFotosDefectos,
                    evidenciaLevantamiento: hydratedEvidenciaLev,
                    comentarioLevantamiento: row.comentario
                }),
            });
            return await generateExcel(mockReq);
        }

        return NextResponse.json({
            success: true,
            finding: {
                moduleName: row.module_name,
                description: row.description,
                riesgo: row.riesgo,
                categoria: row.categoria,
                responsable: row.responsable,
                responsableEmail: row.responsable_email,
                fechaProg: row.fecha_prog,
                status: row.status,
                evidencia: evidencia_inicial,
                evidenciaLevantamiento: row.evidence || '',
                comentario: row.comentario || '',
                driveUrl: driveUrl,
                closedAt: row.closed_at || null,
                fotosDefectos: row.fotos_defectos_json ? JSON.parse(row.fotos_defectos_json) : {},
            },
        });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}

// POST: el responsable levanta la observación (evidencia + comentario)
export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
    try {
        const { token } = await ctx.params;
        const { evidence, comentario } = await req.json();

        if (!evidence) {
            return NextResponse.json({ success: false, error: 'La evidencia fotográfica es obligatoria' }, { status: 400 });
        }

        const row: any = await db.fetchOne(
            'SELECT * FROM hallazgo_levantamientos WHERE token = ? AND status = ?',
            [token, 'Abierto']
        );
        if (!row) {
            return NextResponse.json({ success: false, error: 'Este hallazgo ya fue levantado o el enlace no es válido' }, { status: 404 });
        }

        const isKit = row.module_name?.toLowerCase().includes('kit antiderrame');
        const lines = (row.description || '').split(isKit ? '\n\n' : '\n').filter((l: string) => l.trim().length > 0);
        let numRequired = lines.length;
        if (numRequired === 0) numRequired = 1;

        let numProvided = 1;
        if (numRequired > 1 && evidence.startsWith('{')) {
            try {
                const map = JSON.parse(evidence);
                // only count those with valid base64 strings
                numProvided = Object.values(map).filter((v: any) => v && v.length > 50).length;
            } catch(e){}
        }

        const isParcial = numProvided < numRequired;
        const finalStatus = isParcial ? 'Abierto' : 'Cerrado';
        
        // 1. Marcar el hallazgo como Cerrado en las respuestas guardadas
        const template = JSON.parse(row.template_json || '[]');
        const answers = JSON.parse(row.answers_json || '[]');
        const idx = Array.isArray(template) ? template.findIndex((t: any) => (t.text || '').trim() === 'Hallazgos:') : -1;
        if (idx !== -1 && answers[idx]) {
            const hallazgos = JSON.parse(answers[idx].text || '[]');
            
            if (numRequired > 1 && evidence.startsWith('{')) {
                try {
                    const evMap = JSON.parse(evidence);
                    const comMap = comentario.startsWith('{') ? JSON.parse(comentario) : {};
                    for (const h of hallazgos) {
                        if (h.responsableEmail === row.responsable_email) {
                            const key = h.descripcion || 'Observación';
                            let matchEv = evMap[key];
                            let matchCom = comMap[key];
                            if (!matchEv) {
                                const foundK = Object.keys(evMap).find(k => k.trim() === key.trim() || k.includes(key) || key.includes(k));
                                if (foundK) {
                                    matchEv = evMap[foundK];
                                    matchCom = comMap[foundK];
                                }
                            }
                            if (matchEv && matchEv.length > 50) {
                                h.estado = 'Cerrado';
                                h.evidenciaLevantamiento = matchEv;
                                h.comentario = matchCom || comentario;
                            }
                        }
                    }
                } catch(e) {}
            } else {
                if (hallazgos[row.hallazgo_index]) {
                    hallazgos[row.hallazgo_index].estado = 'Cerrado';
                    hallazgos[row.hallazgo_index].evidenciaLevantamiento = evidence;
                    hallazgos[row.hallazgo_index].comentario = comentario;
                }
            }
            
            answers[idx].text = JSON.stringify(hallazgos);
        }

        // 2. Regenerar el Excel con la observación levantada y subirlo a Drive
        let driveUrl = '';
        let fileBase64 = '';
        try {
            const isMach = row.module_name === 'Maquinaria' || row.module_name?.toLowerCase().includes('maquinaria');
            const isVeh = row.module_name?.toLowerCase().includes('vehículo') || row.module_name?.toLowerCase().includes('vehiculo');
            const checklistData = (isMach || isVeh || (typeof template === 'object' && !Array.isArray(template))) ? template : undefined;
            const metaData = (isMach || isVeh || row.module_name === 'Extintores' || row.module_name === 'Kit Antiderrame') ? answers : undefined;

            const mockReq = new Request(new URL('/api/export-excel', req.url).toString(), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    moduleName: row.module_name, 
                    template, 
                    answers, 
                    checklist: checklistData,
                    meta: metaData,
                    isMachineryMatrix: isMach,
                    isVehicleMatrix: isVeh,
                    firmas: answers?.firmas,
                    observaciones: answers?.observaciones,
                    extinguishers: row.module_name === 'Extintores' ? template : undefined, 
                    isExtinguisherMatrix: row.module_name === 'Extintores', 
                    kits: row.module_name === 'Kit Antiderrame' ? template : undefined,
                    isKitAntiderrameMatrix: row.module_name === 'Kit Antiderrame',
                    saveToDrive: true,
                    fotosDefectos: await resolveDriveMapToBase64(row.fotos_defectos_json ? JSON.parse(row.fotos_defectos_json) : (answers?.fotosDefectos || null)),
                    evidenciaLevantamiento: await resolveDriveEvidenceToBase64(evidence),
                    comentarioLevantamiento: comentario
                }),
            });
            const res = await generateExcel(mockReq);
            const data = await res.json();
            if (!data.success) require('fs').writeFileSync('export_error.log', JSON.stringify(data));
            driveUrl = data.driveUrl || '';
            fileBase64 = data.fileBase64 || '';
        } catch (e) {
            console.error('Error regenerando Excel:', e);
        }

        // 2.5. Actualizar el registro de Control de Inspecciones con el nuevo enlace
        //      (el mismo registro pasa a apuntar al Excel actualizado con el levantamiento)
        if (row.inspection_record_id && driveUrl) {
            try {
                await db.execute(
                    'UPDATE inspection_records SET evidence_pdf = ?, status = ?, updated_at = ? WHERE id = ?',
                    [driveUrl, finalStatus, Date.now(), row.inspection_record_id]
                );
            } catch (e) {
                console.error('Error actualizando registro de Control de Inspecciones:', e);
            }
        }

        // 3. Subir evidencia Base64 a Google Drive antes de guardar en Supabase (evita llenar la BD)
        let storedEvidence = evidence;
        try {
            if (typeof evidence === 'string' && evidence.trim().startsWith('{')) {
                const parsedEv = JSON.parse(evidence);
                const uploadedMap = await uploadBase64MapToDrive(
                    parsedEv,
                    'Levantamientos_Hallazgos/Evidencias',
                    `evidencia_${token.slice(0, 8)}`
                );
                storedEvidence = JSON.stringify(uploadedMap);
            } else if (typeof evidence === 'string' && evidence.trim().startsWith('data:')) {
                storedEvidence = await uploadBase64ToDrive(
                    evidence,
                    'Levantamientos_Hallazgos/Evidencias',
                    `evidencia_${token.slice(0, 8)}`
                );
            }
        } catch (upErr) {
            console.warn('No se pudo subir evidencia de levantamiento a Drive, usando valor original:', upErr);
        }

        // Registrar el levantamiento en la base de datos
        await db.execute(
            `UPDATE hallazgo_levantamientos SET status = ?, evidence = ?, comentario = ?, answers_json = ?, closed_at = ${isParcial ? 'NULL' : 'CURRENT_TIMESTAMP'} WHERE token = ?`,
            [finalStatus, storedEvidence, comentario || '', JSON.stringify(answers), token]
        );

        // 4. Notificar a SSOMA por correo
        try {
            const smtpUser = process.env.SMTP_USER || process.env.GMAIL_USER;
            if (smtpUser) {
                await fetch(new URL('/api/send-email', req.url), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        to: [smtpUser, 'jcancino@casacontratistas.com'],
                        subject: `✅ Hallazgo levantado - ${row.module_name}`,
                        text: `El responsable ${row.responsable} levantó la observación:\n\n"${row.description}"\n\nComentario: ${comentario || '-'}\n\nReporte actualizado: ${driveUrl || 'Pendiente'}`,
                        html: `<p>El responsable <b>${row.responsable}</b> levantó la siguiente observación:</p><p style="background:#fef3c7;padding:12px;border-radius:8px;"><i>"${row.description}"</i></p><p><b>Comentario del responsable:</b> ${comentario || '-'}</p>${driveUrl ? `<p>📄 <a href="${driveUrl}" style="color:#1a73e8;font-weight:bold;">Ver reporte actualizado en Drive</a></p>` : ''}`,
                    }),
                });
            }
        } catch (e) {
            console.error('Error notificando a SSOMA:', e);
        }

        return NextResponse.json({ success: true, driveUrl, isParcial, fileBase64 });
    } catch (e: any) {
        console.error('Error en levantamiento:', e);
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}



