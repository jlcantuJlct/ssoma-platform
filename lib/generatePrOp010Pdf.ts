import jsPDF from 'jspdf';

export function isConduccionSeguraTraining(title?: string | null): boolean {
    if (!title) return false;
    const norm = title
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase();
    return (
        norm.includes('CONDUCCION') ||
        norm.includes('MANEJO DEFENSIVO') ||
        norm.includes('PR-OP-010')
    );
}

export interface PrOp010Question {
    id: number | string;
    question_text: string;
    options: Array<{
        id: number | string;
        option_text: string;
        is_correct?: boolean | number;
    }>;
    selectedOptionId?: number | string | null;
}

export interface PrOp010Detail {
    training_title?: string;
    user_name: string;
    user_dni: string;
    user_position: string;
    user_signature?: string;
    workspace?: string;
    score: number;
    passed: boolean;
    created_at?: string;
    questions: PrOp010Question[];
}

export function generatePrOp010Pdf(
    detail: PrOp010Detail,
    logoDataUrl?: string | null,
    ssomaSignatureDataUrl?: string | null
) {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    const contentWidth = pageWidth - margin * 2;

    const cleanName = (detail.user_name || '').replace(/^\d+\s*-\s*/, '').trim().toUpperCase();
    const areaProyecto = (detail.workspace || 'RED VIAL 6').toUpperCase().includes('RED VIAL')
        ? 'RED VIAL 6'
        : (detail.workspace || 'RED VIAL 6').toUpperCase();
    const evalDate = detail.created_at
        ? new Date(detail.created_at).toLocaleDateString('es-PE', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
          })
        : new Date().toLocaleDateString('es-PE', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
          });

    // --- 1. Official Header Box ---
    let y = 12;
    const headerHeight = 22;
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.4);
    doc.rect(margin, y, contentWidth, headerHeight);

    // Logo box (left 34mm)
    const logoColW = 34;
    const codeColW = 36;
    const titleColW = contentWidth - logoColW - codeColW;
    doc.line(margin + logoColW, y, margin + logoColW, y + headerHeight);
    doc.line(margin + logoColW + titleColW, y, margin + logoColW + titleColW, y + headerHeight);

    if (logoDataUrl && logoDataUrl.startsWith('data:image/')) {
        try {
            doc.addImage(logoDataUrl, 'PNG', margin + 2.5, y + 3.5, logoColW - 5, headerHeight - 7);
        } catch (e) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            doc.text('SSOMA', margin + logoColW / 2, y + 12, { align: 'center' });
        }
    } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.text('SCHOOL SSOMA', margin + logoColW / 2, y + 12.5, { align: 'center' });
    }

    // Center Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(
        'EXAMEN TEÓRICO – CONDUCCIÓN Y OPERACIÓN SEGURA',
        margin + logoColW + titleColW / 2,
        y + 8.5,
        { align: 'center', maxWidth: titleColW - 4 }
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
        'Conducción de Vehículos y Operación de Maquinaria Pesada (Línea Amarilla)',
        margin + logoColW + titleColW / 2,
        y + 15.5,
        { align: 'center', maxWidth: titleColW - 4 }
    );

    // Right Code Box
    const codeX = margin + logoColW + titleColW;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Código:', codeX + codeColW / 2, y + 7, { align: 'center' });
    doc.setFontSize(10);
    doc.setTextColor(67, 56, 202);
    doc.text('PR-OP-010', codeX + codeColW / 2, y + 13.5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text('Evidencia Digital', codeX + codeColW / 2, y + 19, { align: 'center' });

    y += headerHeight + 4;

    // --- 2. Participant Data Table (Nombre y Apellidos, DNI, Cargo, Área/Proyecto, Fecha, Nota) ---
    const rowH = 7.5;
    const halfW = contentWidth / 2;
    const labelW = 34;

    const drawMetaRow = (
        rowY: number,
        leftLabel: string,
        leftVal: string,
        rightLabel: string,
        rightVal: string,
        rightColor?: [number, number, number]
    ) => {
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.25);
        // Left label bg
        doc.setFillColor(241, 245, 249);
        doc.rect(margin, rowY, labelW, rowH, 'FD');
        doc.rect(margin + labelW, rowY, halfW - labelW, rowH, 'S');
        // Right label bg
        doc.setFillColor(241, 245, 249);
        doc.rect(margin + halfW, rowY, labelW, rowH, 'FD');
        doc.rect(margin + halfW + labelW, rowY, halfW - labelW, rowH, 'S');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(51, 65, 85);
        doc.text(leftLabel, margin + 2, rowY + 5);
        doc.text(rightLabel, margin + halfW + 2, rowY + 5);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(15, 23, 42);
        doc.text(leftVal || '-', margin + labelW + 2, rowY + 5, { maxWidth: halfW - labelW - 3 });

        if (rightColor) {
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(rightColor[0], rightColor[1], rightColor[2]);
        }
        doc.text(rightVal || '-', margin + halfW + labelW + 2, rowY + 5, { maxWidth: halfW - labelW - 3 });
        doc.setTextColor(15, 23, 42);
    };

    drawMetaRow(y, 'Nombre y Apellidos:', cleanName, 'DNI:', detail.user_dni || '-');
    y += rowH;
    drawMetaRow(y, 'Cargo:', detail.user_position || '-', 'Área / Proyecto:', areaProyecto);
    y += rowH;
    drawMetaRow(
        y,
        'Fecha:',
        evalDate,
        'Nota / Estado:',
        `${detail.score} / 20 — ${detail.passed ? 'APROBADO' : 'DESAPROBADO'}`,
        detail.passed ? [22, 163, 74] : [220, 38, 38]
    );
    y += rowH + 4;

    // --- 3. Instructions Bar ---
    doc.setFillColor(238, 242, 255);
    doc.setDrawColor(199, 210, 254);
    const instrText =
        'Instrucciones: Evaluación teórica de Conducción y Operación Segura (PR-OP-010). Se muestran las preguntas rendidas por el participante, la alternativa marcada con (X) y el resultado de verificación.';
    const instrLines = doc.splitTextToSize(instrText, contentWidth - 6);
    const instrH = instrLines.length * 4 + 4;
    doc.rect(margin, y, contentWidth, instrH, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.8);
    doc.setTextColor(55, 48, 163);
    doc.text(instrLines, margin + 3, y + 4.5);
    y += instrH + 5;

    // --- 4. Questions & Marked Answers ---
    const letters = ['A', 'B', 'C', 'D', 'E'];
    const ensureSpace = (needed: number) => {
        if (y + needed > pageHeight - 20) {
            doc.addPage();
            y = 15;
        }
    };

    detail.questions.forEach((q, qIdx) => {
        const selectedOption = q.options.find((o) => o.id == q.selectedOptionId);
        const correctOption = q.options.find((o) => o.is_correct === true || o.is_correct == 1);
        const isCorrect = Boolean(selectedOption && correctOption && selectedOption.id == correctOption.id);

        const qTitle = `${qIdx + 1}. ${q.question_text}`;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        const qLines = doc.splitTextToSize(qTitle, contentWidth - 22);

        // Estimate block height
        let estHeight = qLines.length * 4 + 5;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        q.options.forEach((opt, oIdx) => {
            const optText = `${letters[oIdx] || '-'}) ${opt.option_text}`;
            const optLines = doc.splitTextToSize(optText, contentWidth - 14);
            estHeight += optLines.length * 3.8 + 1;
        });
        if (!isCorrect && correctOption) estHeight += 5;

        ensureSpace(estHeight + 4);

        // Question header
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(15, 23, 42);
        doc.text(qLines, margin, y);

        // Right-aligned badge text
        doc.setFontSize(7.5);
        if (isCorrect) {
            doc.setTextColor(22, 163, 74);
            doc.text('CORRECTA', pageWidth - margin, y, { align: 'right' });
        } else {
            doc.setTextColor(220, 38, 38);
            doc.text('INCORRECTA', pageWidth - margin, y, { align: 'right' });
        }

        y += qLines.length * 4 + 1.5;

        // Options
        q.options.forEach((opt, oIdx) => {
            const isSelected = opt.id == q.selectedOptionId;
            const isRightOpt = opt.is_correct === true || opt.is_correct == 1;
            const prefix = isSelected ? `(X) ${letters[oIdx] || '-'}` : `( ) ${letters[oIdx] || '-'}`;
            const fullOpt = `${prefix}) ${opt.option_text}`;

            doc.setFont('helvetica', isSelected ? 'bold' : 'normal');
            doc.setFontSize(8);
            if (isSelected && isCorrect) {
                doc.setTextColor(21, 128, 61);
            } else if (isSelected && !isCorrect) {
                doc.setTextColor(185, 28, 28);
            } else if (!isCorrect && isRightOpt) {
                doc.setTextColor(21, 128, 61);
            } else {
                doc.setTextColor(71, 85, 105);
            }

            const optLines = doc.splitTextToSize(fullOpt, contentWidth - 10);
            doc.text(optLines, margin + 5, y);
            y += optLines.length * 3.8 + 0.8;
        });

        if (!isCorrect && correctOption) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.6);
            doc.setTextColor(21, 128, 61);
            const corrLines = doc.splitTextToSize(`Respuesta correcta: ${correctOption.option_text}`, contentWidth - 10);
            doc.text(corrLines, margin + 5, y + 0.5);
            y += corrLines.length * 3.6 + 1;
        }

        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.2);
        doc.line(margin, y + 1, pageWidth - margin, y + 1);
        y += 4.5;
    });

    // --- 5. Signature Footer Block ---
    ensureSpace(48);
    y += 4;
    const sigBoxW = 72;
    const leftSigX = margin + 10;
    const rightSigX = pageWidth - margin - sigBoxW - 10;
    const lineY = y + 31;

    // Worker signature image if available
    if (detail.user_signature && detail.user_signature.startsWith('data:image/')) {
        try {
            const ext = detail.user_signature.includes('image/jpeg') ? 'JPEG' : 'PNG';
            doc.addImage(detail.user_signature, ext, leftSigX + 14, lineY - 17, 44, 15);
        } catch (e) {
            console.error('Error adding worker signature to PR-OP-010 PDF:', e);
        }
    }

    // SSOMA Responsible signature & stamp at exact 4.3 cm (43 mm) x 3.0 cm (30 mm)
    if (ssomaSignatureDataUrl && ssomaSignatureDataUrl.startsWith('data:image/')) {
        try {
            const ext = ssomaSignatureDataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
            doc.addImage(ssomaSignatureDataUrl, ext, rightSigX + (sigBoxW - 43) / 2, y, 43, 30);
        } catch (e) {
            console.error('Error adding SSOMA signature to PR-OP-010 PDF:', e);
        }
    }

    doc.setDrawColor(51, 65, 85);
    doc.setLineWidth(0.3);
    doc.line(leftSigX, lineY, leftSigX + sigBoxW, lineY);
    doc.line(rightSigX, lineY, rightSigX + sigBoxW, lineY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(cleanName || 'Firma del Evaluado', leftSigX + sigBoxW / 2, lineY + 4.5, { align: 'center', maxWidth: sigBoxW });
    doc.text('Jose Luis Cancino Tueros', rightSigX + sigBoxW / 2, lineY + 4.5, { align: 'center', maxWidth: sigBoxW });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`DNI: ${detail.user_dni || '-'} | Evaluado`, leftSigX + sigBoxW / 2, lineY + 8.5, { align: 'center' });
    doc.text('Jefe de SSOMA | Responsable del Registro', rightSigX + sigBoxW / 2, lineY + 8.5, { align: 'center' });

    const safeName = cleanName.replace(/[^A-Z0-9]+/g, '_').slice(0, 30);
    doc.save(`PR-OP-010_Evaluacion_${detail.user_dni || 'DNI'}_${safeName}.pdf`);
}
