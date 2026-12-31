export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { getRequestWorkspace } from '@/lib/workspace';
import { uploadBase64ToDrive } from '@/lib/driveMedia';

async function ensureChatTable() {
    const isPostgres = !!process.env.POSTGRES_URL;
    try {
        await db.execute(`
            CREATE TABLE IF NOT EXISTS internal_chat_messages (
                id ${isPostgres ? 'SERIAL' : 'INTEGER'} PRIMARY KEY ${isPostgres ? '' : 'AUTOINCREMENT'},
                sender_username VARCHAR(100) NOT NULL,
                sender_name VARCHAR(200) NOT NULL,
                recipient_username VARCHAR(100) NOT NULL,
                recipient_name VARCHAR(200) NOT NULL,
                message TEXT DEFAULT '',
                image_url TEXT DEFAULT '',
                is_read INTEGER DEFAULT 0,
                workspace VARCHAR(100) DEFAULT 'Red Vial 6',
                created_at ${isPostgres ? 'TIMESTAMP' : 'DATETIME'} DEFAULT CURRENT_TIMESTAMP
            )
        `);
    } catch (e) {}
}

const RETENTION_MS = 24 * 60 * 60 * 1000; // 24 horas

function getCutoffIso(): string {
    return new Date(Date.now() - RETENTION_MS).toISOString();
}

async function purgeExpiredChatMessages() {
    try {
        const cutoff = getCutoffIso();
        await db.execute(
            `DELETE FROM internal_chat_messages WHERE created_at < ?`,
            [cutoff]
        );
    } catch (e) {
        // Fallback for Postgres TIMESTAMP comparison if needed
        try {
            await db.execute(
                `DELETE FROM internal_chat_messages WHERE created_at < NOW() - INTERVAL '24 hours'`
            );
        } catch {}
    }
}

export async function GET(req: NextRequest) {
    try {
        await ensureChatTable();
        await purgeExpiredChatMessages();
        const cutoff = getCutoffIso();
        const { searchParams } = new URL(req.url);
        const mode = searchParams.get('mode') || 'conversation';
        const username = String(searchParams.get('username') || '').trim();
        const peer = String(searchParams.get('peer') || '').trim();

        if (!username) {
            return NextResponse.json({ success: false, error: 'username requerido' }, { status: 400 });
        }

        if (mode === 'unread') {
            const unreadRows = await db.fetchAll(
                `SELECT id, sender_username, sender_name, message, image_url, created_at
                 FROM internal_chat_messages
                 WHERE recipient_username = ? AND (is_read = 0 OR is_read IS NULL) AND created_at >= ?
                 ORDER BY id DESC
                 LIMIT 50`,
                [username, cutoff]
            );

            const unreadBySender: Record<string, number> = {};
            for (const row of unreadRows) {
                const s = String(row.sender_username || '');
                if (s) unreadBySender[s] = (unreadBySender[s] || 0) + 1;
            }

            return NextResponse.json({
                success: true,
                unreadBySender,
                totalUnread: unreadRows.length,
                latestUnread: unreadRows[0] || null,
            });
        }

        if (!peer) {
            return NextResponse.json({ success: false, error: 'peer requerido' }, { status: 400 });
        }

        // Mark incoming messages from peer as read
        try {
            await db.execute(
                `UPDATE internal_chat_messages
                 SET is_read = 1
                 WHERE sender_username = ? AND recipient_username = ? AND (is_read = 0 OR is_read IS NULL)`,
                [peer, username]
            );
        } catch (e) {}

        const rows = await db.fetchAll(
            `SELECT *
             FROM (
                 SELECT id, sender_username, sender_name, recipient_username, recipient_name, message, image_url, is_read, created_at
                 FROM internal_chat_messages
                 WHERE ((sender_username = ? AND recipient_username = ?)
                    OR (sender_username = ? AND recipient_username = ?))
                   AND created_at >= ?
                 ORDER BY id DESC
                 LIMIT 80
             ) sub
             ORDER BY id ASC`,
            [username, peer, peer, username, cutoff]
        );

        return NextResponse.json({ success: true, messages: rows });
    } catch (error: any) {
        console.error('Error in GET /api/internal-chat:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        await ensureChatTable();
        await purgeExpiredChatMessages();
        const workspace = getRequestWorkspace(req);
        const body = await req.json();

        const senderUsername = String(body.senderUsername || '').trim();
        const senderName = String(body.senderName || senderUsername).trim();
        const recipientUsername = String(body.recipientUsername || '').trim();
        const recipientName = String(body.recipientName || recipientUsername).trim();
        const message = String(body.message || '').trim();
        const imageBase64 = String(body.imageBase64 || '').trim();
        let imageUrl = String(body.imageUrl || '').trim();

        if (!senderUsername || !recipientUsername) {
            return NextResponse.json({ success: false, error: 'Remitente y destinatario son obligatorios' }, { status: 400 });
        }

        if (!message && !imageBase64 && !imageUrl) {
            return NextResponse.json({ success: false, error: 'El mensaje o imagen no puede estar vacío' }, { status: 400 });
        }

        if (imageBase64 && imageBase64.startsWith('data:image/')) {
            imageUrl = await uploadBase64ToDrive(
                imageBase64,
                'Chat_Interno_SSOMA',
                `chat_${senderUsername}_${recipientUsername}`
            );
        }

        const nowIso = new Date().toISOString();
        await db.execute(
            `INSERT INTO internal_chat_messages
                (sender_username, sender_name, recipient_username, recipient_name, message, image_url, is_read, workspace, created_at)
             VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
            [senderUsername, senderName, recipientUsername, recipientName, message, imageUrl, workspace, nowIso]
        );

        const inserted = await db.fetchOne(
            `SELECT id, sender_username, sender_name, recipient_username, recipient_name, message, image_url, is_read, created_at
             FROM internal_chat_messages
             WHERE sender_username = ? AND recipient_username = ?
             ORDER BY id DESC
             LIMIT 1`,
            [senderUsername, recipientUsername]
        );

        return NextResponse.json({ success: true, record: inserted });
    } catch (error: any) {
        console.error('Error in POST /api/internal-chat:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
