export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { getRequestWorkspace } from '@/lib/workspace';

export async function POST(req: NextRequest) {
    try {
        // answers es un objeto { questionId: optionId }
        const { trainingId, userName, userDni, userPosition, userSignature, answers } = await req.json();
        const workspace = getRequestWorkspace(req);

        if (!trainingId || !userName || !answers) {
            return NextResponse.json({ success: false, error: 'Faltan datos' }, { status: 400 });
        }

        // Asegurar columna user_signature en virtual_training_results
        try { await db.execute('ALTER TABLE virtual_training_results ADD COLUMN user_signature TEXT'); } catch (e) {}
        try { await db.execute("ALTER TABLE virtual_training_results ADD COLUMN workspace VARCHAR(100) DEFAULT 'Red Vial 6'"); } catch (e) {}

        // Obtener las respuestas correctas de la base de datos
        const options = await db.fetchAll('SELECT o.* FROM virtual_training_options o JOIN virtual_training_questions q ON o.question_id = q.id WHERE q.training_id = ?', [trainingId]);

        let correctCount = 0;
        const totalQuestions = 20;

        // Evaluamos las respuestas
        for (const [qId, optId] of Object.entries(answers)) {
            const correctOpt = options.find((o: any) => o.question_id == qId && (o.is_correct == true || o.is_correct == 1));
            if (correctOpt && correctOpt.id == optId) {
                correctCount++;
            }
        }

        // Calcular la nota sobre 20
        // Ahora el examen presenta exactamente 10 preguntas. Cada una vale 2 puntos.
        let score = correctCount * 2;
        const passed = score >= 16;

        // Guardar el resultado
        await db.execute(
            'INSERT INTO virtual_training_results (training_id, user_name, user_dni, user_position, user_signature, score, passed, selected_options, workspace) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [trainingId, userName, userDni, userPosition, userSignature || '', score, passed ? 1 : 0, JSON.stringify(answers), workspace]
        );

        return NextResponse.json({ success: true, score, passed });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
