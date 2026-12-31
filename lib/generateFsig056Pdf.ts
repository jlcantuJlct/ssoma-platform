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
    const pageWidth = doc.internal.pageSize.getWidth(); // 210 mm
    const pageHeight = doc.internal.pageSize.getHeight(); // 297 mm
    const margin = 9;
    const contentW = pageWidth - margin * 2; // 192 mm

    let y = 8;

    // --- 1. Header Box (Logo + Título + Código / Versión) ---
    const hdrH = 14;
    const logoW = 32;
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
            // Keep CASA logo aspect ratio (~2.25:1) nicely centered inside A1:B2 header box
            const imgW = 26;
            const imgH = 11.2;
            const imgX = margin + (logoW - imgW) / 2;
            const imgY = y + (hdrH - imgH) / 2;
            doc.addImage(data.logoDataUrl, ext, imgX, imgY, imgW, imgH);
        } catch (e) {}
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text(
        'REGISTRO DE INDUCCIÓN, CAPACITACIÓN, ENTRENAMIENTO,\nSIMULACROS DE EMERGENCIA Y OTROS',
        margin + logoW + titleW / 2,
        y + 5.8,
        { align: 'center' }
    );

    const codeX = margin + logoW + titleW;
    doc.setFontSize(7.5);
    doc.text('Código: F-SIG-056', codeX + codeW / 2, y + 4.8, { align: 'center' });
    doc.text('Versión: 02', codeX + codeW / 2, y + 11.6, { align: 'center' });

    y += hdrH + 2;

    // --- 2. Proyecto & Dirección ---
    const drawLabeledRow = (rowY: number, label: string, value: string, h = 6) => {
        const lblW = 28;
        doc.setDrawColor(51, 65, 85);
        doc.setLineWidth(0.25);
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, rowY, lblW, h, 'FD');
        doc.rect(margin + lblW, rowY, contentW - lblW, h, 'S');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(15, 23, 42);
        doc.text(label, margin + 2, rowY + h / 2 + 1.1);
        doc.text(value || '-', margin + lblW + (contentW - lblW) / 2, rowY + h / 2 + 1.1, { align: 'center' });
    };

    drawLabeledRow(y, 'Proyecto:', data.proyecto, 6);
    y += 7.5;
    drawLabeledRow(y, 'Dirección:', data.direccion, 6);
    y += 7.5;

    // --- 3. Tipo de Evento (Marcar X) ---
    doc.setDrawColor(51, 65, 85);
    doc.setLineWidth(0.25);
    doc.setFillColor(226, 232, 240);
    doc.rect(margin, y, contentW, 5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text('Tipo de Evento (Marcar X):', margin + contentW / 2, y + 3.6, { align: 'center' });
    y += 5;

    const eventCols = [
        { key: 'induccion', label: 'Inducción', w: 28 },
        { key: 'capacitacion', label: 'Capacitación', w: 38 },
        { key: 'entrenamiento', label: 'Entrenamiento', w: 38 },
        { key: 'simulacro', label: 'Simulacro de Emergencia', w: 48 },
        { key: 'otros', label: 'Otros (Especificar)', w: 40 },
    ];
    let ex = margin;
    eventCols.forEach((col) => {
        doc.setFillColor(248, 250, 252);
        doc.rect(ex, y, col.w, 5.5, 'FD');
        doc.rect(ex, y + 5.5, col.w, 5.5, 'S');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.3);
        doc.setTextColor(15, 23, 42);
        doc.text(col.label, ex + col.w / 2, y + 3.8, { align: 'center' });
        if (data.eventType === col.key) {
            doc.setFontSize(9);
            doc.text('X', ex + col.w / 2, y + 9.6, { align: 'center' });
        }
        ex += col.w;
    });
    y += 12.5;

    // --- 4. Tema & N° Total Horas ---
    const temaH = 6.5;
    const temaLblW = 22;
    const horasLblW = 28;
    const horasValW = 24;
    const temaValW = contentW - temaLblW - horasLblW - horasValW;

    doc.setFillColor(248, 250, 252);
    doc.rect(margin, y, temaLblW, temaH, 'FD');
    doc.rect(margin + temaLblW, y, temaValW, temaH, 'S');
    doc.setFillColor(248, 250, 252);
    doc.rect(margin + temaLblW + temaValW, y, horasLblW, temaH, 'FD');
    doc.rect(margin + temaLblW + temaValW + horasLblW, y, horasValW, temaH, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(15, 23, 42);
    doc.text('Tema:', margin + 2, y + 4.3);
    doc.text(data.tema || '-', margin + temaLblW + temaValW / 2, y + 4.3, { align: 'center', maxWidth: temaValW - 4 });
    doc.text('N° Total Horas:', margin + temaLblW + temaValW + 2, y + 4.3);
    doc.text(data.totalHoras || '-', margin + temaLblW + temaValW + horasLblW + horasValW / 2, y + 4.3, { align: 'center' });
    y += temaH + 1.5;

    // --- 5. Fecha, Hora, N° Trabajadores ---
    const fechaH = 6.5;
    const fCols = [
        { lbl: 'Fecha del evento:', val: data.fecha, lw: 30, vw: 34 },
        { lbl: 'Hora:', val: data.hora, lw: 16, vw: 34 },
        { lbl: 'N° Trabajadores:', val: String(data.numTrabajadores), lw: 34, vw: 44 },
    ];
    let fx = margin;
    fCols.forEach((fc) => {
        doc.setFillColor(248, 250, 252);
        doc.rect(fx, y, fc.lw, fechaH, 'FD');
        doc.rect(fx + fc.lw, y, fc.vw, fechaH, 'S');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.6);
        doc.setTextColor(15, 23, 42);
        doc.text(fc.lbl, fx + 2, y + 4.3);
        doc.text(fc.val, fx + fc.lw + fc.vw / 2, y + 4.3, { align: 'center' });
        fx += fc.lw + fc.vw;
    });
    y += fechaH + 1.5;

    // --- 6. Capacitador o Entrenador + Firma ---
    const trainerH = 17;
    const capLblW = 34;
    const sigLblW = 16;
    const sigBoxW = 48;
    const capValW = contentW - capLblW - sigLblW - sigBoxW;

    doc.setFillColor(248, 250, 252);
    doc.rect(margin, y, capLblW, trainerH, 'FD');
    doc.rect(margin + capLblW, y, capValW, trainerH, 'S');
    doc.setFillColor(248, 250, 252);
    doc.rect(margin + capLblW + capValW, y, sigLblW, trainerH, 'FD');
    doc.rect(margin + capLblW + capValW + sigLblW, y, sigBoxW, trainerH, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(15, 23, 42);
    doc.text('Capacitador o\nEntrenador:', margin + 2, y + trainerH / 2 - 0.8);
    doc.setFontSize(8.5);
    doc.text(data.capacitador || 'Jose Luis Cancino Tueros', margin + capLblW + capValW / 2, y + trainerH / 2 + 1, { align: 'center' });
    doc.setFontSize(7.6);
    doc.text('Firma:', margin + capLblW + capValW + 2, y + trainerH / 2 + 1);

    if (data.ssomaSignatureDataUrl && data.ssomaSignatureDataUrl.startsWith('data:image/')) {
        try {
            const ext = data.ssomaSignatureDataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
            // Keep 4.3 : 3.0 aspect ratio inside 17 mm tall box
            const sigH = 15.2;
            const sigW = 21.8;
            const sigX = margin + capLblW + capValW + sigLblW + (sigBoxW - sigW) / 2;
            const sigY = y + (trainerH - sigH) / 2;
            doc.addImage(data.ssomaSignatureDataUrl, ext, sigX, sigY, sigW, sigH);
        } catch (e) {}
    }
    y += trainerH + 2;

    // --- 7. Participants Table (20 rows by default, matching official F-SIG-056 Excel) ---
    const colWidths = [9, 52, 20, 35, 48, 28]; // sum = 192 mm
    const colHeaders = ['N°', 'Capacitados\n(Nombres y Apellidos)', 'N° DNI', 'Área', 'Firma', 'Observaciones'];
    const tblHdrH = 7.5;

    const drawTableHeader = (hdrY: number) => {
        let cx = margin;
        doc.setDrawColor(15, 23, 42);
        doc.setLineWidth(0.25);
        colWidths.forEach((w, idx) => {
            // Set fill color inside loop (jsPDF setTextColor overrides fill color!)
            doc.setFillColor(226, 232, 240);
            doc.rect(cx, hdrY, w, tblHdrH, 'FD');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.2);
            doc.setTextColor(15, 23, 42);
            doc.text(colHeaders[idx], cx + w / 2, idx === 1 ? hdrY + 3.2 : hdrY + 4.7, { align: 'center' });
            cx += w;
        });
    };

    drawTableHeader(y);
    y += tblHdrH;

    const rowH = 7.8; // 20 rows = 156 mm -> fits all 20 rows + Responsable del Registro on Page 1
    const totalRows = Math.max(20, data.participants.length);

    for (let i = 0; i < totalRows; i++) {
        if (y + rowH > pageHeight - 10) {
            doc.addPage();
            y = 10;
            drawTableHeader(y);
            y += tblHdrH;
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
        doc.setFontSize(6.8);
        doc.setTextColor(15, 23, 42);

        const textMidY = y + rowH / 2 + 0.9;

        // N°
        doc.text(String(i + 1), margin + colWidths[0] / 2, textMidY, { align: 'center' });

        if (p) {
            // Nombre (wrap up to 2 lines cleanly if long)
            doc.setFont('helvetica', 'bold');
            const nameLines = doc.splitTextToSize(p.user_name || '', colWidths[1] - 3);
            const nameY = nameLines.length > 1 ? y + 3.1 : textMidY;
            doc.text(nameLines.slice(0, 2), margin + colWidths[0] + 1.5, nameY);

            doc.setFont('helvetica', 'normal');
            // DNI
            doc.text(p.user_dni || '', margin + colWidths[0] + colWidths[1] + colWidths[2] / 2, textMidY, { align: 'center' });

            // Área
            const posLines = doc.splitTextToSize(p.user_position || '', colWidths[3] - 3);
            const posY = posLines.length > 1 ? y + 3.1 : textMidY;
            doc.text(posLines.slice(0, 2), margin + colWidths[0] + colWidths[1] + colWidths[2] + 1.5, posY);

            // Firma (cleanly fitted inside cell keeping signature proportions)
            if (p.user_signature && p.user_signature.startsWith('data:image/')) {
                try {
                    const ext = p.user_signature.includes('image/jpeg') ? 'JPEG' : 'PNG';
                    const sigCellX = margin + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3];
                    const sigH = 6.8;
                    const sigW = 22;
                    const sigX = sigCellX + (colWidths[4] - sigW) / 2;
                    const sigY = y + (rowH - sigH) / 2;
                    doc.addImage(p.user_signature, ext, sigX, sigY, sigW, sigH);
                } catch (e) {}
            }

            // Observaciones
            const obs = p.score !== undefined ? `Aprobado (${p.score}/20)` : '';
            const obsX = margin + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] + colWidths[4];
            doc.text(obs, obsX + colWidths[5] / 2, textMidY, { align: 'center', maxWidth: colWidths[5] - 2 });
        }

        y += rowH;
    }

    // --- 8. Responsable del Registro ---
    const respHeaderH = 5.5;
    const respSubH = 5.5;
    const respBodyH = 20;
    const neededFooterH = respHeaderH + respSubH + respBodyH + 2;

    if (y + neededFooterH > pageHeight - 7) {
        doc.addPage();
        y = 12;
    } else {
        y += 2;
    }

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.28);
    doc.setFillColor(226, 232, 240);
    doc.rect(margin, y, contentW, respHeaderH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('Responsable del Registro:', margin + contentW / 2, y + 3.9, { align: 'center' });
    y += respHeaderH;

    const respCols = [
        { label: 'Nombres y Apellidos', val: data.responsableNombre || 'Jose Luis Cancino Tueros', w: 68 },
        { label: 'Cargo', val: data.responsableCargo || 'Jefe de SSOMA', w: 42 },
        { label: 'Fecha', val: data.responsableFecha || data.fecha, w: 34 },
        { label: 'Firma', val: '', w: 48 },
    ];

    let rx = margin;
    respCols.forEach((rc, idx) => {
        doc.setFillColor(248, 250, 252);
        doc.rect(rx, y, rc.w, respSubH, 'FD');
        doc.rect(rx, y + respSubH, rc.w, respBodyH, 'S');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(15, 23, 42);
        doc.text(rc.label, rx + rc.w / 2, y + 3.8, { align: 'center' });

        if (idx < 3) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8);
            doc.text(rc.val, rx + rc.w / 2, y + respSubH + respBodyH / 2 + 1, { align: 'center', maxWidth: rc.w - 4 });
        } else if (data.ssomaSignatureDataUrl && data.ssomaSignatureDataUrl.startsWith('data:image/')) {
            try {
                const ext = data.ssomaSignatureDataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
                const sigH = 18;
                const sigW = 25.8;
                const sigX = rx + (rc.w - sigW) / 2;
                const sigY = y + respSubH + (respBodyH - sigH) / 2;
                doc.addImage(data.ssomaSignatureDataUrl, ext, sigX, sigY, sigW, sigH);
            } catch (e) {}
        }
        rx += rc.w;
    });

    const dateSlug = (data.fecha || '').replace(/\//g, '-') || new Date().toISOString().slice(0, 10);
    doc.save(`F-SIG-056_Registro_Capacitacion_${dateSlug}.pdf`);
}
