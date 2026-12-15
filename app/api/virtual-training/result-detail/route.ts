export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';
import PizZip from 'pizzip';
import db from '@/lib/db';

const DOCX_TEMPLATE_PATH = path.join(
    process.cwd(),
    'public',
    'templates',
    'digital',
    '1.1. Examen_Conduccion_Segura_PR-OP-010_20_Preguntas (003).docx'
);

const SSOMA_SIGNATURE_PATH = path.join(
    process.cwd(),
    'public',
    'templates',
    'digital',
    'Firma y Sello JCTB .png'
);

function getSsomaSignatureDataUrl(): string | null {
    try {
        if (!fs.existsSync(SSOMA_SIGNATURE_PATH)) return null;
        const base64 = fs.readFileSync(SSOMA_SIGNATURE_PATH).toString('base64');
        return `data:image/png;base64,${base64}`;
    } catch (e) {
        console.error('Error loading SSOMA signature:', e);
        return null;
    }
}

function getPrOp010LogoDataUrl(): string | null {
    try {
        if (!fs.existsSync(DOCX_TEMPLATE_PATH)) return null;
        const zip = new PizZip(fs.readFileSync(DOCX_TEMPLATE_PATH));
        const imgFile = zip.files['word/media/image1.png'];
        if (!imgFile) return null;
        const base64 = imgFile.asNodeBuffer().toString('base64');
        return `data:image/png;base64,${base64}`;
    } catch (e) {
        console.error('Error extracting PR-OP-010 logo:', e);
        return null;
    }
}

export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const resultId = searchParams.get('id');
        const logoOnly = searchParams.get('logoOnly');

        if (logoOnly === '1') {
            return NextResponse.json({
                success: true,
                logoDataUrl: getPrOp010LogoDataUrl(),
                ssomaSignatureDataUrl: getSsomaSignatureDataUrl(),
            });
        }

        if (!resultId) {
            return NextResponse.json({ success: false, error: 'id requerido' }, { status: 400 });
        }

        const result = await db.fetchOne(
            `SELECT r.*, t.title as training_title
             FROM virtual_training_results r
             JOIN virtual_trainings t ON r.training_id = t.id
             WHERE r.id = ?`,
            [resultId]
        );

        if (!result) {
            return NextResponse.json({ success: false, error: 'Evaluación no encontrada' }, { status: 404 });
        }

        const selectedOptions: Record<string, any> = result.selected_options
            ? (typeof result.selected_options === 'string' ? JSON.parse(result.selected_options) : result.selected_options)
            : {};

        const allQuestions = await db.fetchAll(
            'SELECT * FROM virtual_training_questions WHERE training_id = ? ORDER BY id ASC',
            [result.training_id]
        );
        const allOptions = await db.fetchAll(
            'SELECT o.* FROM virtual_training_options o JOIN virtual_training_questions q ON o.question_id = q.id WHERE q.training_id = ? ORDER BY o.id ASC',
            [result.training_id]
        );

        const answeredIds = new Set(Object.keys(selectedOptions).map(String));
        const filteredQuestions = answeredIds.size > 0
            ? allQuestions.filter((q: any) => answeredIds.has(String(q.id)))
            : allQuestions;

        const questions = filteredQuestions.map((q: any) => {
            const opts = allOptions
                .filter((o: any) => o.question_id == q.id)
                .map((o: any) => ({
                    id: o.id,
                    option_text: o.option_text,
                    is_correct: o.is_correct === true || o.is_correct == 1,
                }));
            const selectedOptionId = selectedOptions[String(q.id)] ?? selectedOptions[q.id] ?? null;
            return {
                id: q.id,
                question_text: q.question_text,
                options: opts,
                selectedOptionId,
            };
        });

        // Resolve signature (from result or latest registration for that DNI)
        let signature = result.user_signature || '';
        if (!signature && result.user_dni) {
            try {
                const reg = await db.fetchOne(
                    `SELECT user_signature FROM virtual_training_registrations WHERE user_dni = ? AND user_signature IS NOT NULL AND user_signature != '' ORDER BY id DESC LIMIT 1`,
                    [String(result.user_dni).trim()]
                );
                if (reg?.user_signature) signature = reg.user_signature;
            } catch (e) {}
        }

        const cleanName = (result.user_name || '').replace(/^\d+\s*-\s*/, '').trim().toUpperCase();

        return NextResponse.json({
            success: true,
            detail: {
                id: result.id,
                training_id: result.training_id,
                training_title: result.training_title,
                user_name: cleanName,
                user_dni: result.user_dni || '',
                user_position: result.user_position || '',
                user_signature: signature,
                workspace: result.workspace || 'RED VIAL 6',
                score: result.score,
                passed: result.passed === true || result.passed == 1,
                created_at: result.created_at,
                questions,
            },
            logoDataUrl: getPrOp010LogoDataUrl(),
            ssomaSignatureDataUrl: getSsomaSignatureDataUrl(),
        });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
