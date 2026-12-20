export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { uploadToDrive } from '@/lib/googleDrive';
import { getRequestWorkspace } from '@/lib/workspace';
import { ensureRegistrationsTable } from '@/app/api/virtual-training/registrations/route';

export async function POST(req: NextRequest) {
    try {
        await ensureRegistrationsTable();
        const formData = await req.formData();
        const file = formData.get('file') as File | null;
        const registrationId = formData.get('registrationId') as string | null;
        const userDni = String(formData.get('userDni') || '').trim();
        const userName = String(formData.get('userName') || '').trim();
        const workspace = getRequestWorkspace(req);

        if (!file) {
            return NextResponse.json(
                { success: false, error: 'Archivo PDF requerido' },
                { status: 400 }
            );
        }

        const safeDni = (userDni || 'SIN_DNI').replace(/[^0-9A-Za-z_-]/g, '');
        const safeName = (userName || 'PARTICIPANTE')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^0-9A-Za-z_-]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 40);

        const fileName =
            file.name && file.name.toLowerCase().endsWith('.pdf')
                ? file.name
                : `Declaracion_Jurada_Datos_${safeDni}_${safeName}_${registrationId || Date.now()}.pdf`;

        const folderPath = `SCHOOL SSOMA/Declaraciones Juradas de Datos/${workspace}`;
        const uploadResult = await uploadToDrive(file, folderPath, fileName);

        // Para PDFs en Drive, el enlace de visualización directa /file/d/{id}/view abre el visor PDF con opción de imprimir y descargar
        const driveViewUrl =
            uploadResult.id && uploadResult.id !== 'drive-bridge-file'
                ? `https://drive.google.com/file/d/${uploadResult.id}/view`
                : uploadResult.url;

        if (registrationId) {
            await db.execute(
                `UPDATE virtual_training_registrations SET consent_drive_url = ? WHERE id = ?`,
                [driveViewUrl, Number(registrationId)]
            );
        }

        return NextResponse.json({
            success: true,
            url: driveViewUrl,
            downloadUrl: uploadResult.downloadUrl || driveViewUrl,
            fileId: uploadResult.id,
        });
    } catch (e: any) {
        console.error('Error subiendo Declaración Jurada a Drive:', e);
        return NextResponse.json(
            { success: false, error: e.message || 'Error al subir PDF a Google Drive' },
            { status: 500 }
        );
    }
}
