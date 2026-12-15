export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import { ROBOT_CREDENTIALS } from '@/lib/credentials';

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const fileId = (searchParams.get('id') || '').replace(/[^a-zA-Z0-9_-]/g, '');

    if (!fileId) {
        return new NextResponse('Missing id', { status: 400 });
    }

    // 1. Try authenticated Google Drive API (works even for private/domain-restricted files)
    try {
        if (ROBOT_CREDENTIALS?.client_email && ROBOT_CREDENTIALS?.private_key) {
            const auth = new google.auth.GoogleAuth({
                credentials: {
                    client_email: ROBOT_CREDENTIALS.client_email,
                    private_key: ROBOT_CREDENTIALS.private_key.replace(/\\n/g, '\n'),
                },
                scopes: ['https://www.googleapis.com/auth/drive.readonly'],
            });
            const drive = google.drive({ version: 'v3', auth });

            const meta = await drive.files.get({
                fileId,
                fields: 'mimeType',
                supportsAllDrives: true,
            });
            const media = await drive.files.get(
                { fileId, alt: 'media', supportsAllDrives: true },
                { responseType: 'arraybuffer' }
            );

            const buffer = Buffer.from(media.data as ArrayBuffer);
            return new NextResponse(buffer, {
                status: 200,
                headers: {
                    'Content-Type': meta.data.mimeType || 'image/jpeg',
                    'Cache-Control': 'public, max-age=86400',
                },
            });
        }
    } catch (driveErr) {
        console.warn('Drive API image fetch fallback for', fileId);
    }

    // 2. Fallback: public Googleusercontent / Drive download URL
    const candidates = [
        `https://lh3.googleusercontent.com/d/${fileId}=w1600`,
        `https://drive.google.com/uc?export=view&id=${fileId}`,
        `https://drive.google.com/thumbnail?id=${fileId}&sz=w1600`,
    ];

    for (const url of candidates) {
        try {
            const res = await fetch(url, { redirect: 'follow' });
            const contentType = res.headers.get('content-type') || '';
            if (res.ok && contentType.startsWith('image/')) {
                const buf = Buffer.from(await res.arrayBuffer());
                return new NextResponse(buf, {
                    status: 200,
                    headers: {
                        'Content-Type': contentType,
                        'Cache-Control': 'public, max-age=86400',
                    },
                });
            }
        } catch (e) {}
    }

    return new NextResponse('Image not accessible', { status: 404 });
}
