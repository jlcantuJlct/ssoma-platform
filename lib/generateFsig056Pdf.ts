import jsPDF from 'jspdf';

export interface Fsig056Participant {
    user_name: string;
    user_dni: string;
    user_position: string;
    user_signature?: string;
    score?: number;
}

export interface Fsig056PdfData {
    proyecto: string;
    direccion: string;
    eventType: string;
    tema: string;
    totalHoras: string;
    fecha: string;
    hora: string;
    numTrabajadores: number;
    capacitador: string;
    responsableNombre: string;
    responsableCargo: string;
    responsableFecha: string;
    participants: Fsig056Participant[];
    logoDataUrl?: string | null;
    ssomaSignatureDataUrl?: string | null;
}

export function generateFsig056Pdf(data: Fsig056PdfData) {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 10;
    const contentW = pageWidth - margin * 2; // 190 mm

    let y = 10;

    // --- 1. Header Box ---
    const hdrH = 18;
    const logoW = 30;
    const codeW = 34;
    const titleW = contentW - logoW - codeW;

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.35);
    doc.rect(margin, y, contentW, hdrH);
    doc.line(margin + logoW, y, margin + logoW, y + hdrH);
    doc.line(margin + logoW + titleW, y, margin + logoW + titleW, y + hdrH);
    doc.line(margin + logoW + titleW, y + hdrH / 2, margin + contentW, y + hdrH / 2);

    if (data.logoDataUrl && data.logoDataUrl.startsWith('data:image/')) {
        try {
            const ext = data.logoDataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
            doc.addImage(data.logoDataUrl, ext, margin + 2, y + 2.5, logoW - 4, hdrH - 5);
        } catch (e) {}
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
        'REGISTRO DE INDUCCIÓN, CAPACITACIÓN, ENTRENAMIENTO,\nSIMULACROS DE EMERGENCIA Y OTROS',
        margin + logoW + titleW / 2,
        y + 7.5,
        { align: 'center' }
    );

    const codeX = margin + logoW + titleW;
    doc.setFontSize(7.5);
    doc.text('Código: F-SIG-056', codeX + codeW / 2, y + 6, { align: 'center' });
    doc.text('Versión: 02', codeX + codeW / 2, y + 14.5, { align: 'center' });

    y += hdrH + 2;

    // --- 2. Proyecto & Dirección ---
    const drawLabeledRow = (rowY: number, label: string, value: string, h = 7) => {
        const lblW = 28;
        doc.setDrawColor(51, 65, 85);
        doc.setLineWidth(0.25);
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, rowY, lblW, h, 'FD');
        doc.rect(margin + lblW, rowY, contentW - lblW, h, 'S');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(15, 23, 42);
        doc.text(label, margin + 2, rowY + h / 2 + 1.2);
        doc.setFont('helvetica', 'bold');
        doc.text(value || '-', margin + lblW + (contentW - lblW) / 2, rowY + h / 2 + 1.2, { align: 'center' });
    };

    drawLabeledRow(y, 'Proyecto:', data.proyecto);
    y += 8.5;
    drawLabeledRow(y, 'Dirección:', data.direccion);
    y += 8.5;

    // --- 3. Tipo de Evento ---
    doc.setFillColor(226, 232, 240);
    doc.rect(margin, y, contentW, 6, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('Tipo de Evento (Marcar X):', margin + contentW / 2, y + 4.2, { align: 'center' });
    y += 6;

    const eventCols = [
        { key: 'induccion', label: 'Inducción', w: 28 },
        { key: 'capacitacion', label: 'Capacitación', w: 38 },
        { key: 'entrenamiento', label: 'Entrenamiento', w: 38 },
        { key: 'simulacro', label: 'Simulacro de Emergencia', w: 46 },
        { key: 'otros', label: 'Otros (Especificar)', w: 40 },
    ];
    let ex = margin;
    eventCols.forEach((col) => {
        doc.rect(ex, y, col.w, 6.5, 'S');
        doc.rect(ex, y + 6.5, col.w, 6.5, 'S');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.text(col.label, ex + col.w / 2, y + 4.3, { align: 'center' });
        if (data.eventType === col.key) {
            doc.setFontSize(9.5);
            doc.text('X', ex + col.w / 2, y + 11.2, { align: 'center' });
        }
        ex += col.w;
    });
    y += 15;

    // --- 4. Tema & N° Total Horas ---
    const temaLblW = 24;
    const horasLblW = 28;
    const horasValW = 26;
    const temaValW = contentW - temaLblW - horasLblW - horasValW;

    doc.setFillColor(248, 250, 252);
    doc.rect(margin, y, temaLblW, 8, 'FD');
    doc.rect(margin + temaLblW, y, temaValW, 8, 'S');
    doc.setFillColor(248, 250, 252);
    doc.rect(margin + temaLblW + temaValW, y, horasLblW, 8, 'FD');
    doc.rect(margin + temaLblW + temaValW + horasLblW, y, horasValW, 8, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('Tema:', margin + 2, y + 5.2);
    doc.text(data.tema || '-', margin + temaLblW + temaValW / 2, y + 5.2, { align: 'center', maxWidth: temaValW - 4 });
    doc.text('N° Total Horas:', margin + temaLblW + temaValW + 2, y + 5.2);
    doc.text(data.totalHoras || '-', margin + temaLblW + temaValW + horasLblW + horasValW / 2, y + 5.2, { align: 'center' });
    y += 9.5;

    // --- 5. Fecha, Hora, N° Trabajadores ---
    const fCols = [
        { lbl: 'Fecha del evento:', val: data.fecha, lw: 30, vw: 34 },
        { lbl: 'Hora:', val: data.hora, lw: 16, vw: 34 },
        { lbl: 'N° Trabajadores:', val: String(data.numTrabajadores), lw: 34, vw: 42 },
    ];
    let fx = margin;
    fCols.forEach((fc) => {
        doc.setFillColor(248, 250, 252);
        doc.rect(fx, y, fc.lw, 7.5, 'FD');
        doc.rect(fx + fc.lw, y, fc.vw, 7.5, 'S');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(fc.lbl, fx + 2, y + 4.8);
        doc.text(fc.val, fx + fc.lw + fc.vw / 2, y + 4.8, { align: 'center' });
        fx += fc.lw + fc.vw;
    });
    y += 9;

    // --- 6. Capacitador o Entrenador + Firma (exact 43 mm x 30 mm) ---
    const trainerH = 32; // >= 30 mm to fit exact 3.0 cm x 4.3 cm signature
    const capLblW = 34;
    const sigLblW = 16;
    const sigBoxW = 48; // fits 43 mm wide signature with small horizontal padding
    const capValW = contentW - capLblW - sigLblW - sigBoxW;

    doc.setFillColor(248, 250, 252);
    doc.rect(margin, y, capLblW, trainerH, 'FD');
    doc.rect(margin + capLblW, y, capValW, trainerH, 'S');
    doc.setFillColor(248, 250, 252);
    doc.rect(margin + capLblW + capValW, y, sigLblW, trainerH, 'FD');
    doc.rect(margin + capLblW + capValW + sigLblW, y, sigBoxW, trainerH, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('Capacitador o\nEntrenador:', margin + 2, y + trainerH / 2 - 1);
    doc.setFontSize(9);
    doc.text(data.capacitador || 'Jose Luis Cancino Tueros', margin + capLblW + capValW / 2, y + trainerH / 2 + 1, { align: 'center' });
    doc.setFontSize(8);
    doc.text('Firma:', margin + capLblW + capValW + 2, y + trainerH / 2 + 1);

    if (data.ssomaSignatureDataUrl && data.ssomaSignatureDataUrl.startsWith('data:image/')) {
        try {
            const ext = data.ssomaSignatureDataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
            const sigX = margin + capLblW + capValW + sigLblW + (sigBoxW - 43) / 2;
            const sigY = y + (trainerH - 30) / 2;
            doc.addImage(data.ssomaSignatureDataUrl, ext, sigX, sigY, 43, 30);
        } catch (e) {}
    }
    y += trainerH + 2.5;

    // --- 7. Participants Table ---
    const colWidths = [9, 48, 20, 32, 53, 28]; // sum = 190 mm; Firma col = 53 mm (>= 5.10 cm)
    const colHeaders = ['N°', 'Capacitados\n(Nombres y Apellidos)', 'N° DNI', 'Área', 'Firma', 'Observaciones'];

    const drawTableHeader = (hdrY: number) => {
        let cx = margin;
        doc.setFillColor(30, 58, 138);
        doc.setDrawColor(15, 23, 42);
        doc.setLineWidth(0.25);
        colWidths.forEach((w, idx) => {
            doc.rect(cx, hdrY, w, 9, 'FD');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            doc.setTextColor(255, 255, 255);
            doc.text(colHeaders[idx], cx + w / 2, idx === 1 ? hdrY + 3.8 : hdrY + 5.5, { align: 'center' });
            cx += w;
        });
        doc.setTextColor(15, 23, 42);
    };

    drawTableHeader(y);
    y += 9;

    const rowH = 17.5; // >= 1.60 cm (16 mm) for participant signature
    const totalRows = Math.max(8, data.participants.length);

    for (let i = 0; i < totalRows; i++) {
        if (y + rowH > pageHeight - 15) {
            doc.addPage();
            y = 12;
            drawTableHeader(y);
            y += 9;
        }

        const p = data.participants[i];
        let cx = margin;
        doc.setDrawColor(100, 116, 139);
        doc.setLineWidth(0.2);

        colWidths.forEach((w) => {
            doc.rect(cx, y, w, rowH, 'S');
            cx += w;
        });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(15, 23, 42);

        // N°
        doc.text(String(i + 1), margin + colWidths[0] / 2, y + rowH / 2 + 1.2, { align: 'center' });

        if (p) {
            // Nombre
            doc.setFont('helvetica', 'bold');
            doc.text(p.user_name || '', margin + colWidths[0] + 2, y + rowH / 2 + 1.2, { maxWidth: colWidths[1] - 3 });
            doc.setFont('helvetica', 'normal');
            // DNI
            doc.text(p.user_dni || '', margin + colWidths[0] + colWidths[1] + colWidths[2] / 2, y + rowH / 2 + 1.2, { align: 'center' });
            // Área
            doc.text(p.user_position || '', margin + colWidths[0] + colWidths[1] + colWidths[2] + 2, y + rowH / 2 + 1.2, { maxWidth: colWidths[3] - 3 });
            // Firma at exact 5.10 cm (51 mm) x 1.60 cm (16 mm)
            if (p.user_signature && p.user_signature.startsWith('data:image/')) {
                try {
                    const ext = p.user_signature.includes('image/jpeg') ? 'JPEG' : 'PNG';
                    const sigCellX = margin + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3];
                    const sigX = sigCellX + (colWidths[4] - 51) / 2;
                    const sigY = y + (rowH - 16) / 2;
                    doc.addImage(p.user_signature, ext, sigX, sigY, 51, 16);
                } catch (e) {}
            }
            // Observaciones
            const obs = p.score !== undefined ? `Aprobado (${p.score}/20)` : '';
            const obsX = margin + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] + colWidths[4];
            doc.text(obs, obsX + colWidths[5] / 2, y + rowH / 2 + 1.2, { align: 'center', maxWidth: colWidths[5] - 2 });
        }

        y += rowH;
    }

    // --- 8. Responsable del Registro (with exact 43 mm x 30 mm SSOMA signature) ---
    const respHeaderH = 6.5;
    const respSubH = 6.5;
    const respBodyH = 32; // fits exact 30 mm high signature
    const neededFooterH = respHeaderH + respSubH + respBodyH + 4;

    if (y + neededFooterH > pageHeight - 10) {
        doc.addPage();
        y = 14;
    } else {
        y += 3;
    }

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.3);
    doc.setFillColor(226, 232, 240);
    doc.rect(margin, y, contentW, respHeaderH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Responsable del Registro:', margin + contentW / 2, y + 4.5, { align: 'center' });
    y += respHeaderH;

    const respCols = [
        { label: 'Nombres y Apellidos', val: data.responsableNombre || 'Jose Luis Cancino Tueros', w: 66 },
        { label: 'Cargo', val: data.responsableCargo || 'Jefe de SSOMA', w: 42 },
        { label: 'Fecha', val: data.responsableFecha || data.fecha, w: 34 },
        { label: 'Firma', val: '', w: 48 }, // fits 43 mm wide signature
    ];

    let rx = margin;
    respCols.forEach((rc, idx) => {
        doc.setFillColor(248, 250, 252);
        doc.rect(rx, y, rc.w, respSubH, 'FD');
        doc.rect(rx, y + respSubH, rc.w, respBodyH, 'S');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(rc.label, rx + rc.w / 2, y + 4.4, { align: 'center' });

        if (idx < 3) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.text(rc.val, rx + rc.w / 2, y + respSubH + respBodyH / 2 + 1, { align: 'center', maxWidth: rc.w - 4 });
        } else if (data.ssomaSignatureDataUrl && data.ssomaSignatureDataUrl.startsWith('data:image/')) {
            try {
                const ext = data.ssomaSignatureDataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
                const sigX = rx + (rc.w - 43) / 2;
                const sigY = y + respSubH + (respBodyH - 30) / 2;
                doc.addImage(data.ssomaSignatureDataUrl, ext, sigX, sigY, 43, 30);
            } catch (e) {}
        }
        rx += rc.w;
    });

    const dateSlug = (data.fecha || '').replace(/\//g, '-') || new Date().toISOString().slice(0, 10);
    doc.save(`F-SIG-056_Registro_Capacitacion_${dateSlug}.pdf`);
}
