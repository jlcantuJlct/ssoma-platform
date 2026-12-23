"use client";

import { useState, useEffect, useRef } from "react";
import { X, Printer, Download, Save, Loader2, Upload, CheckCircle2, CreditCard, AlertCircle } from "lucide-react";
import { buildLicenseQrText, getLicenseQrImageUrl, toDisplayImageUrl } from "./LicenciaInternaModal";

export interface LicenciaRecordForCard {
    id?: number;
    apellidos_nombres: string;
    dni: string;
    cargo: string;
    empresa: string;
    area: string;
    fecha_emision: string;
    fecha_revalidacion: string;
    tipo_licencia_actividad: string;
    categoria_licencia: string;
    equipo_1: string;
    equipo_2: string;
    equipo_3: string;
    record_conductor: string;
    clase_categoria_mtc: string;
    numero_licencia_mtc?: string;
    tipo_marca_vehiculo?: string;
    fecha_revalidacion_mtc: string;
    restricciones: string;
    estatus: string;
    observaciones: string;
    foto_url?: string;
    qr_data?: string;
    licencia_img_url?: string;
    licencia_img_url_2?: string;
    dni_img_url?: string;
    dni_img_url_2?: string;
}

export const TIPO_VEHICULO_OPTIONS = [
    "Vehículo liviano",
    "Vehículos / Equipo pesado",
];

export interface LicenciaGlobalConfig {
    autorizador_activo: "administrador" | "residente";
    admin_nombre: string;
    admin_cargo: string;
    admin_firma_url: string;
    residente_nombre: string;
    residente_cargo: string;
    residente_firma_url: string;
    emergencia_contacto: string;
}

export const DEFAULT_LICENCIA_GLOBAL_CONFIG: LicenciaGlobalConfig = {
    autorizador_activo: "administrador",
    admin_nombre: "José Parodi Palacios",
    admin_cargo: "Administrador de Obra",
    admin_firma_url: "",
    residente_nombre: "Marcus Escobar Gavidia",
    residente_cargo: "Residente de Obra",
    residente_firma_url: "",
    emergencia_contacto: "",
};

/**
 * Extracts clean MTC category and MTC license number, supporting both dedicated
 * `numero_licencia_mtc` column and legacy `clase_categoria_mtc` strings like "A-IIIc (N° Q22196407)".
 */
export function parseMtcFields(record: {
    clase_categoria_mtc?: string;
    numero_licencia_mtc?: string;
}): { categoriaMtc: string; numeroLicenciaMtc: string } {
    const rawClase = (record.clase_categoria_mtc || "").trim();
    const rawNum = (record.numero_licencia_mtc || "").trim();
    const match = rawClase.match(/^(.*?)\s*\(N[°º]?\s*(.+?)\)$/i);
    if (match) {
        return {
            categoriaMtc: match[1].trim() || rawClase,
            numeroLicenciaMtc: rawNum || match[2].trim(),
        };
    }
    return {
        categoriaMtc: rawClase,
        numeroLicenciaMtc: rawNum,
    };
}

/**
 * Given a date string in dd/mm/yyyy or yyyy-mm-dd, returns the date + 1 year in dd/mm/yyyy format.
 */
export function addOneYearPe(dateStr?: string): string {
    if (!dateStr) return "";
    const trimmed = dateStr.trim();
    let day = 0;
    let month = 0;
    let year = 0;

    const peMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);

    if (peMatch) {
        day = parseInt(peMatch[1], 10);
        month = parseInt(peMatch[2], 10);
        year = parseInt(peMatch[3], 10);
    } else if (isoMatch) {
        year = parseInt(isoMatch[1], 10);
        month = parseInt(isoMatch[2], 10);
        day = parseInt(isoMatch[3], 10);
    } else {
        return "";
    }

    const d = new Date(year + 1, month - 1, day);
    if (isNaN(d.getTime())) return "";
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
}

function peToIso(peDate?: string): string {
    if (!peDate) return "";
    const trimmed = peDate.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const m = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) {
        return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    }
    return "";
}

function getLocalTodayIso(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function isoToPe(isoDate?: string): string {
    if (!isoDate) return "";
    const m = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return isoDate;
    return `${m[3]}/${m[2]}/${m[1]}`;
}

interface LicenciaCardGeneratorModalProps {
    record: LicenciaRecordForCard;
    globalConfig: LicenciaGlobalConfig;
    onClose: () => void;
    onRecordUpdated: () => void;
    onConfigUpdated: (newConfig: LicenciaGlobalConfig) => void;
}

export default function LicenciaCardGeneratorModal({
    record,
    globalConfig,
    onClose,
    onRecordUpdated,
    onConfigUpdated,
}: LicenciaCardGeneratorModalProps) {
    const parsedMtc = parseMtcFields(record);

    // Editable fields for quick completion directly inside the generator
    // Fecha de Emisión y Revalidación de CASA siempre se inicializan con la fecha de elaboración (hoy) y +1 año
    const [numeroLicenciaMtc, setNumeroLicenciaMtc] = useState(parsedMtc.numeroLicenciaMtc);
    const [categoriaMtc, setCategoriaMtc] = useState(parsedMtc.categoriaMtc);
    const [tipoMarcaVehiculo, setTipoMarcaVehiculo] = useState(record.tipo_marca_vehiculo || "");
    const [fechaEmisionIso, setFechaEmisionIso] = useState(() => getLocalTodayIso());
    const [fechaRevalidacionIso, setFechaRevalidacionIso] = useState(() => {
        const todayIso = getLocalTodayIso();
        return peToIso(addOneYearPe(todayIso));
    });
    const [restricciones, setRestricciones] = useState(record.restricciones || "S/R");
    const [fechaRevalMtc, setFechaRevalMtc] = useState(record.fecha_revalidacion_mtc || "");

    // Global config fields (Two Approvers & RRHH Emergency)
    const [autorizadorActivo, setAutorizadorActivo] = useState<"administrador" | "residente">(
        globalConfig.autorizador_activo === "residente" ? "residente" : "administrador"
    );
    const [adminNombre, setAdminNombre] = useState(globalConfig.admin_nombre || "José Parodi Palacios");
    const [adminCargo, setAdminCargo] = useState(globalConfig.admin_cargo || "Administrador de Obra");
    const [adminFirmaUrl, setAdminFirmaUrl] = useState(globalConfig.admin_firma_url || "");
    const [residenteNombre, setResidenteNombre] = useState(globalConfig.residente_nombre || "Marcus Escobar Gavidia");
    const [residenteCargo, setResidenteCargo] = useState(globalConfig.residente_cargo || "Residente de Obra");
    const [residenteFirmaUrl, setResidenteFirmaUrl] = useState(globalConfig.residente_firma_url || "");
    const [emergenciaContacto, setEmergenciaContacto] = useState(globalConfig.emergencia_contacto || "");

    const [saving, setSaving] = useState(false);
    const [savedToast, setSavedToast] = useState(false);
    const [downloadingPdf, setDownloadingPdf] = useState(false);

    const frontCardRef = useRef<HTMLDivElement | null>(null);
    const backCardRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        setAutorizadorActivo(globalConfig.autorizador_activo === "residente" ? "residente" : "administrador");
        setAdminNombre(globalConfig.admin_nombre || "José Parodi Palacios");
        setAdminCargo(globalConfig.admin_cargo || "Administrador de Obra");
        setAdminFirmaUrl(globalConfig.admin_firma_url || "");
        setResidenteNombre(globalConfig.residente_nombre || "Marcus Escobar Gavidia");
        setResidenteCargo(globalConfig.residente_cargo || "Residente de Obra");
        setResidenteFirmaUrl(globalConfig.residente_firma_url || "");
        setEmergenciaContacto(globalConfig.emergencia_contacto || "");
    }, [globalConfig]);

    const autorizadorNombre = autorizadorActivo === "residente" ? residenteNombre : adminNombre;
    const autorizadorCargo = autorizadorActivo === "residente" ? residenteCargo : adminCargo;
    const autorizadorFirmaUrl = autorizadorActivo === "residente" ? residenteFirmaUrl : adminFirmaUrl;

    const handleEmisionChange = (newIso: string) => {
        setFechaEmisionIso(newIso);
        if (newIso) {
            const plus1 = addOneYearPe(newIso);
            if (plus1) setFechaRevalidacionIso(peToIso(plus1));
        }
    };

    const handleSignatureUpload = (target: "administrador" | "residente", e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            const result = String(ev.target?.result || "");
            if (!result) return;
            if (target === "administrador") setAdminFirmaUrl(result);
            else setResidenteFirmaUrl(result);
        };
        reader.readAsDataURL(file);
    };

    const displayEmision = fechaEmisionIso ? isoToPe(fechaEmisionIso) : (record.fecha_emision || "Pendiente");
    const displayRevalidacion = fechaRevalidacionIso
        ? isoToPe(fechaRevalidacionIso)
        : addOneYearPe(displayEmision) || record.fecha_revalidacion || "Pendiente";

    const equiposList = [record.equipo_1, record.equipo_2, record.equipo_3]
        .filter((e) => e && String(e).trim() !== "" && String(e).trim().toLowerCase() !== "x")
        .join(", ");

    const fotoSrc = toDisplayImageUrl(record.foto_url);
    const qrText = buildLicenseQrText({
        ...record,
        fecha_emision: displayEmision,
        fecha_revalidacion: displayRevalidacion,
        clase_categoria_mtc: categoriaMtc,
    });
    const qrImgSrc = getLicenseQrImageUrl(qrText, 240);

    const missingItems: string[] = [];
    if (!fotoSrc) missingItems.push("Foto del titular");
    if (!numeroLicenciaMtc.trim()) missingItems.push("N° Licencia MTC");
    if (!tipoMarcaVehiculo.trim()) missingItems.push("Tipo o Marca del Vehículo");
    if (!autorizadorFirmaUrl) missingItems.push(`Firma de ${autorizadorNombre}`);
    if (!emergenciaContacto.trim()) missingItems.push("Celular del Jefe de RR.HH.");

    const persistEmissionAndChanges = async (showToast = false) => {
        const todayIso = getLocalTodayIso();
        const effectiveEmisionIso = fechaEmisionIso || todayIso;
        const effectiveEmisionPe = isoToPe(effectiveEmisionIso);
        const effectiveRevalPe = fechaRevalidacionIso
            ? isoToPe(fechaRevalidacionIso)
            : addOneYearPe(effectiveEmisionPe);

        if (!fechaEmisionIso) {
            setFechaEmisionIso(effectiveEmisionIso);
            const revIso = peToIso(effectiveRevalPe);
            if (revIso) setFechaRevalidacionIso(revIso);
        }

        const updatedPayload = {
            ...record,
            fecha_emision: effectiveEmisionPe,
            fecha_revalidacion: effectiveRevalPe,
            clase_categoria_mtc: categoriaMtc.trim(),
            numero_licencia_mtc: numeroLicenciaMtc.trim().toUpperCase(),
            tipo_marca_vehiculo: tipoMarcaVehiculo.trim(),
            fecha_revalidacion_mtc: fechaRevalMtc.trim(),
            restricciones: restricciones.trim() || "S/R",
            qr_data: buildLicenseQrText({
                ...record,
                fecha_emision: effectiveEmisionPe,
                fecha_revalidacion: effectiveRevalPe,
                clase_categoria_mtc: categoriaMtc.trim(),
            }),
        };

        const [recRes, cfgRes] = await Promise.all([
            fetch("/api/virtual-training/licencias-internas", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(updatedPayload),
            }),
            fetch("/api/virtual-training/licencias-config", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    autorizador_activo: autorizadorActivo,
                    admin_nombre: adminNombre.trim() || "José Parodi Palacios",
                    admin_cargo: adminCargo.trim() || "Administrador de Obra",
                    admin_firma_url: adminFirmaUrl,
                    residente_nombre: residenteNombre.trim() || "Marcus Escobar Gavidia",
                    residente_cargo: residenteCargo.trim() || "Residente de Obra",
                    residente_firma_url: residenteFirmaUrl,
                    emergencia_contacto: emergenciaContacto.trim(),
                }),
            }),
        ]);

        const recData = await recRes.json();
        const cfgData = await cfgRes.json();

        if (!recData.success) {
            throw new Error(recData.error || "No se pudo actualizar la licencia");
        }
        if (cfgData.success && cfgData.config) {
            onConfigUpdated(cfgData.config);
        }
        onRecordUpdated();
        if (showToast) {
            setSavedToast(true);
            setTimeout(() => setSavedToast(false), 3000);
        }
    };

    const handleSaveChanges = async () => {
        setSaving(true);
        setSavedToast(false);
        try {
            await persistEmissionAndChanges(true);
        } catch (err: any) {
            console.error(err);
            alert("Ocurrió un error al guardar los cambios: " + (err?.message || ""));
        } finally {
            setSaving(false);
        }
    };

    const handlePrintExactSize = async () => {
        // Automatically save today's emission date & +1 year revalidation to F-OP-022 upon printing
        try {
            await persistEmissionAndChanges(false);
        } catch (err) {
            console.error("Error auto-saving emission dates on print:", err);
        }

        const frontHtml = frontCardRef.current?.outerHTML || "";
        const backHtml = backCardRef.current?.outerHTML || "";

        const printWin = window.open("", "_blank", "width=900,height=700");
        if (!printWin) {
            alert("Permite ventanas emergentes para imprimir la licencia en tamaño exacto (5.5 × 9 cm).");
            return;
        }

        const origin = window.location.origin;

        printWin.document.write(`<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8" />
    <title>Licencia Interna — ${record.apellidos_nombres} (${record.dni})</title>
    <base href="${origin}/" />
    <style>
        @page {
            size: A4 portrait;
            margin: 12mm;
        }
        * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            color-adjust: exact !important;
        }
        body {
            margin: 0;
            padding: 10mm;
            font-family: Arial, Helvetica, sans-serif;
            background: #ffffff;
        }
        .print-toolbar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 8mm;
            padding: 8px 14px;
            background: #f1f5f9;
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            font-size: 12px;
            color: #334155;
        }
        .print-btn {
            background: #1e3a8a;
            color: #fff;
            border: none;
            padding: 8px 16px;
            border-radius: 6px;
            font-weight: bold;
            cursor: pointer;
            font-size: 12px;
        }
        .cards-sheet {
            display: flex;
            flex-direction: row;
            align-items: flex-start;
            gap: 4mm;
            flex-wrap: wrap;
        }
        .card-cut-wrapper {
            border: 0.3mm dashed #94a3b8;
            padding: 0.5mm;
            display: inline-block;
        }
        .license-card-exact {
            width: 55mm !important;
            height: 90mm !important;
            overflow: hidden !important;
            background: #ffffff !important;
            border: 1.2px solid #000000 !important;
            display: flex !important;
            flex-direction: column !important;
            position: relative !important;
        }
        @media print {
            body { padding: 0; }
            .print-toolbar { display: none !important; }
        }
    </style>
</head>
<body>
    <div class="print-toolbar">
        <div>
            <strong>Licencia Interna — ${record.apellidos_nombres}</strong> (Tamaño exacto: <strong>5.5 cm ancho × 9.0 cm alto</strong> — Imprimir al 100% sin ajustar escala)
        </div>
        <button class="print-btn" onclick="window.print()">Imprimir ahora</button>
    </div>
    <div class="cards-sheet">
        <div class="card-cut-wrapper">${frontHtml}</div>
        <div class="card-cut-wrapper">${backHtml}</div>
    </div>
    <script>
        window.onload = function() {
            setTimeout(function() { window.print(); }, 500);
        };
    </script>
</body>
</html>`);
        printWin.document.close();
    };

    const handleDownloadPdf = async () => {
        if (!frontCardRef.current || !backCardRef.current) return;
        setDownloadingPdf(true);
        try {
            // Automatically save today's emission date & +1 year revalidation to F-OP-022 upon generating PDF
            await persistEmissionAndChanges(false);

            const { toPng } = await import("html-to-image");
            const { jsPDF } = await import("jspdf");

            const [frontDataUrl, backDataUrl] = await Promise.all([
                toPng(frontCardRef.current, { pixelRatio: 4, cacheBust: true, backgroundColor: "#ffffff" }),
                toPng(backCardRef.current, { pixelRatio: 4, cacheBust: true, backgroundColor: "#ffffff" }),
            ]);

            const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
            // Place Front and Back side by side at EXACT 55mm x 90mm
            const startX = 20;
            const startY = 20;
            const cardW = 55;
            const cardH = 90;
            const gap = 4;

            pdf.setFontSize(9);
            pdf.setTextColor(80, 80, 80);
            pdf.text(`LICENCIA INTERNA (5.5 x 9.0 cm) — ${record.apellidos_nombres} — DNI: ${record.dni}`, startX, 14);

            pdf.addImage(frontDataUrl, "PNG", startX, startY, cardW, cardH);
            pdf.addImage(backDataUrl, "PNG", startX + cardW + gap, startY, cardW, cardH);

            // Light cut guides
            pdf.setDrawColor(160, 160, 160);
            pdf.setLineDashPattern([1.5, 1.5], 0);
            pdf.rect(startX - 0.5, startY - 0.5, cardW + 1, cardH + 1);
            pdf.rect(startX + cardW + gap - 0.5, startY - 0.5, cardW + 1, cardH + 1);

            const safeName = (record.apellidos_nombres || record.dni).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 35);
            pdf.save(`Licencia_Interna_${record.dni}_${safeName}.pdf`);
        } catch (err) {
            console.error("Error generating PDF:", err);
            alert("No se pudo generar el PDF (puede ser por imágenes externas CORS). Usa el botón 'Imprimir (5.5 × 9 cm)' y selecciona 'Guardar como PDF'.");
        } finally {
            setDownloadingPdf(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-2xl max-w-6xl w-full max-h-[94vh] flex flex-col overflow-hidden">
                {/* Modal Header */}
                <div className="px-5 py-4 bg-[#002060] text-white flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <CreditCard className="w-6 h-6 text-amber-300" />
                        <div>
                            <h3 className="font-black text-base leading-tight">
                                Generador de Licencia Interna — {record.apellidos_nombres}
                            </h3>
                            <p className="text-xs text-blue-100">
                                Formato oficial CASA · Tamaño exacto de impresión: <strong>5.5 cm ancho × 9.0 cm alto</strong> (Anverso y Reverso)
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handlePrintExactSize}
                            className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-white px-3.5 py-2 rounded-lg text-xs font-bold shadow-sm transition-colors"
                        >
                            <Printer className="w-4 h-4" />
                            Imprimir (5.5 × 9 cm)
                        </button>
                        <button
                            type="button"
                            onClick={handleDownloadPdf}
                            disabled={downloadingPdf}
                            className="inline-flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 px-3.5 py-2 rounded-lg text-xs font-bold shadow-sm transition-colors disabled:opacity-60"
                        >
                            {downloadingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                            Descargar PDF
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
                            title="Cerrar"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* Modal Body */}
                <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-slate-50">
                    {/* Left: Exact Card Preview (Anverso + Reverso) */}
                    <div className="lg:col-span-7 flex flex-col items-center">
                        {missingItems.length > 0 && (
                            <div className="w-full mb-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2">
                                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                <div>
                                    <span className="font-bold">Campos pendientes por completar:</span>{" "}
                                    {missingItems.join(", ")}. Puedes completarlos en el panel derecho y guardar.
                                </div>
                            </div>
                        )}

                        <div className="flex flex-wrap items-start justify-center gap-6 py-2">
                            {/* ================= ANVERSO (CARA) — 55mm x 90mm ================= */}
                            <div className="flex flex-col items-center gap-1.5">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    Cara (Anverso · 5.5 × 9.0 cm)
                                </span>
                                <div className="p-2 bg-white rounded-xl shadow-md border border-slate-200">
                                    <div
                                        ref={frontCardRef}
                                        className="license-card-exact"
                                        style={{
                                            width: "55mm",
                                            height: "90mm",
                                            backgroundColor: "#ffffff",
                                            border: "1.3px solid #000000",
                                            display: "flex",
                                            flexDirection: "column",
                                            fontFamily: "Arial, Helvetica, sans-serif",
                                            overflow: "hidden",
                                            boxSizing: "border-box",
                                            color: "#1a1a1a",
                                        }}
                                    >
                                        {/* Top Header: Badge + CASA Logo */}
                                        <div
                                            style={{
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "space-between",
                                                padding: "1.8mm 1.8mm 1.2mm 1.8mm",
                                                gap: "1.5mm",
                                            }}
                                        >
                                            <div
                                                style={{
                                                    backgroundColor: "#002060",
                                                    color: "#ffffff",
                                                    padding: "1.2mm 1.7mm",
                                                    borderRadius: "1.6mm 0 1.6mm 0",
                                                    fontWeight: 800,
                                                    fontSize: "6pt",
                                                    lineHeight: 1.2,
                                                    letterSpacing: "0.15px",
                                                    width: "27.5mm",
                                                    whiteSpace: "nowrap",
                                                    flexShrink: 0,
                                                }}
                                            >
                                                <div>LICENCIA INTERNA</div>
                                                <div>CONDUCIR/OPERAR</div>
                                            </div>
                                            <div style={{ flex: 1, display: "flex", justifyContent: "flex-end", alignItems: "center" }}>
                                                <img
                                                    src="/logo.png"
                                                    alt="CASA"
                                                    style={{ maxHeight: "8.5mm", maxWidth: "22mm", objectFit: "contain" }}
                                                />
                                            </div>
                                        </div>

                                        {/* Main 2-column Content */}
                                        <div
                                            style={{
                                                flex: 1,
                                                display: "flex",
                                                flexDirection: "row",
                                                padding: "0.8mm 1.8mm 1.2mm 1.8mm",
                                                gap: "1.8mm",
                                                overflow: "hidden",
                                            }}
                                        >
                                            {/* Left Column: Foto, DNI, QR */}
                                            <div
                                                style={{
                                                    width: "22mm",
                                                    display: "flex",
                                                    flexDirection: "column",
                                                    justifyContent: "space-between",
                                                    gap: "1.1mm",
                                                    flexShrink: 0,
                                                }}
                                            >
                                                {/* Foto */}
                                                <div
                                                    style={{
                                                        width: "22mm",
                                                        height: "27mm",
                                                        border: "1.1px solid #003366",
                                                        display: "flex",
                                                        alignItems: "center",
                                                        justifyContent: "center",
                                                        overflow: "hidden",
                                                        backgroundColor: "#f8fafc",
                                                    }}
                                                >
                                                    {fotoSrc ? (
                                                        <img
                                                            src={fotoSrc}
                                                            alt="Foto"
                                                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                                        />
                                                    ) : (
                                                        <span style={{ fontSize: "9pt", color: "#64748b", fontWeight: 600 }}>Foto</span>
                                                    )}
                                                </div>

                                                {/* Green N° DNI bar */}
                                                <div
                                                    style={{
                                                        backgroundColor: "#1B6B24",
                                                        color: "#ffffff",
                                                        padding: "1.1mm 1.3mm",
                                                        fontSize: "6.4pt",
                                                        fontWeight: 700,
                                                        display: "flex",
                                                        alignItems: "center",
                                                        justifyContent: "space-between",
                                                        whiteSpace: "nowrap",
                                                    }}
                                                >
                                                    <span>N° DNI:</span>
                                                    <span style={{ letterSpacing: "0.3px" }}>{record.dni || "-"}</span>
                                                </div>

                                                {/* QR Box */}
                                                <div
                                                    style={{
                                                        width: "22mm",
                                                        height: "20.5mm",
                                                        border: "1.1px solid #002060",
                                                        display: "flex",
                                                        alignItems: "center",
                                                        justifyContent: "center",
                                                        backgroundColor: "#ffffff",
                                                        padding: "0.8mm",
                                                    }}
                                                >
                                                    <img
                                                        src={qrImgSrc}
                                                        alt="QR"
                                                        style={{ width: "18.5mm", height: "18.5mm", objectFit: "contain" }}
                                                    />
                                                </div>
                                            </div>

                                            {/* Right Column: Nombre, Conductor/Operador, Contratista, Área, Equipos, Tipo/Marca */}
                                            <div
                                                style={{
                                                    flex: 1,
                                                    display: "flex",
                                                    flexDirection: "column",
                                                    justifyContent: "space-between",
                                                    paddingTop: "0.5mm",
                                                    paddingBottom: "0.5mm",
                                                    overflow: "hidden",
                                                }}
                                            >
                                                <div>
                                                    <div style={{ fontSize: "7.5pt", fontWeight: 800, color: "#333333", lineHeight: 1.1 }}>
                                                        Nombre:
                                                    </div>
                                                    <div
                                                        style={{
                                                            fontSize: "7pt",
                                                            fontWeight: 800,
                                                            color: "#000000",
                                                            lineHeight: 1.15,
                                                            marginTop: "0.7mm",
                                                            textTransform: "uppercase",
                                                            wordBreak: "break-word",
                                                        }}
                                                    >
                                                        {record.apellidos_nombres || "-"}
                                                    </div>
                                                </div>

                                                <div style={{ display: "flex", flexDirection: "column", gap: "0.9mm" }}>
                                                    <div style={{ fontSize: "6.4pt", lineHeight: 1.15, color: "#222222" }}>
                                                        <span style={{ fontWeight: 600 }}>Conductor/Operador: </span>
                                                        <strong style={{ color: "#002060" }}>
                                                            {(record.categoria_licencia || "CONDUCTOR").toUpperCase()}
                                                        </strong>
                                                    </div>
                                                    <div style={{ fontSize: "6.4pt", lineHeight: 1.15, color: "#222222" }}>
                                                        <span style={{ fontWeight: 700, color: "#333333" }}>Contratista: </span>
                                                        <strong>{record.empresa || "CASA"}</strong>
                                                    </div>
                                                    <div style={{ fontSize: "6.2pt", lineHeight: 1.15, color: "#222222" }}>
                                                        <span style={{ fontWeight: 700, color: "#333333" }}>Área: </span>
                                                        <span>{record.area || "-"}</span>
                                                    </div>
                                                </div>

                                                <div>
                                                    <div style={{ fontSize: "6.2pt", fontWeight: 700, color: "#333333", lineHeight: 1.1 }}>
                                                        Equipo/Vehículos autorizados:
                                                    </div>
                                                    <div
                                                        style={{
                                                            fontSize: "6.1pt",
                                                            fontWeight: 700,
                                                            color: "#000000",
                                                            lineHeight: 1.15,
                                                            marginTop: "0.4mm",
                                                            wordBreak: "break-word",
                                                        }}
                                                    >
                                                        {equiposList || "-"}
                                                    </div>
                                                </div>

                                                <div>
                                                    <div style={{ fontSize: "6.2pt", fontWeight: 700, color: "#333333", lineHeight: 1.1 }}>
                                                        Tipo o Marca del Vehículo:
                                                    </div>
                                                    <div
                                                        style={{
                                                            fontSize: "6.1pt",
                                                            fontWeight: 700,
                                                            color: "#000000",
                                                            lineHeight: 1.15,
                                                            marginTop: "0.4mm",
                                                            wordBreak: "break-word",
                                                        }}
                                                    >
                                                        {tipoMarcaVehiculo || "-"}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Bottom Navy Bar: Emisión & Revalidación */}
                                        <div
                                            style={{
                                                backgroundColor: "#002060",
                                                color: "#ffffff",
                                                padding: "1.5mm 2mm",
                                                display: "flex",
                                                justifyContent: "space-between",
                                                alignItems: "center",
                                                fontSize: "6.4pt",
                                            }}
                                        >
                                            <div>
                                                <div style={{ opacity: 0.9, fontSize: "5.8pt" }}>Emisión:</div>
                                                <div style={{ fontWeight: 800, fontSize: "6.8pt" }}>{displayEmision}</div>
                                            </div>
                                            <div style={{ textAlign: "right" }}>
                                                <div style={{ opacity: 0.9, fontSize: "5.8pt" }}>Revalidación:</div>
                                                <div style={{ fontWeight: 800, fontSize: "6.8pt" }}>{displayRevalidacion}</div>
                                            </div>
                                        </div>

                                        {/* Bottom 3 Stripes: Green, Yellow, Red */}
                                        <div style={{ display: "flex", flexDirection: "column", gap: "0.5mm", paddingTop: "0.6mm" }}>
                                            <div style={{ height: "2.3mm", backgroundColor: "#00B050", width: "100%" }} />
                                            <div style={{ height: "2.3mm", backgroundColor: "#FFFF00", width: "100%" }} />
                                            <div style={{ height: "2.3mm", backgroundColor: "#FF0000", width: "100%" }} />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* ================= REVERSO (POSTERIOR) — 55mm x 90mm ================= */}
                            <div className="flex flex-col items-center gap-1.5">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    Posterior (Reverso · 5.5 × 9.0 cm)
                                </span>
                                <div className="p-2 bg-white rounded-xl shadow-md border border-slate-200">
                                    <div
                                        ref={backCardRef}
                                        className="license-card-exact"
                                        style={{
                                            width: "55mm",
                                            height: "90mm",
                                            backgroundColor: "#ffffff",
                                            border: "1.3px solid #000000",
                                            display: "flex",
                                            flexDirection: "column",
                                            justifyContent: "space-between",
                                            padding: "1.8mm",
                                            gap: "1.4mm",
                                            fontFamily: "Arial, Helvetica, sans-serif",
                                            overflow: "hidden",
                                            boxSizing: "border-box",
                                            color: "#222222",
                                        }}
                                    >
                                        {/* Top Dark Gray Header + MTC Table */}
                                        <div style={{ backgroundColor: "#404040", color: "#ffffff", flexShrink: 0 }}>
                                            <div
                                                style={{
                                                    padding: "1.3mm 1.4mm 1.1mm 1.4mm",
                                                    textAlign: "center",
                                                    fontSize: "6.5pt",
                                                    fontWeight: 600,
                                                    lineHeight: 1.18,
                                                }}
                                            >
                                                “Todos nuestros trabajadores de regreso a casa, sanos y salvos todos los días”.
                                            </div>
                                            <table
                                                style={{
                                                    width: "100%",
                                                    borderCollapse: "collapse",
                                                    fontSize: "5.5pt",
                                                    lineHeight: 1.15,
                                                    color: "#ffffff",
                                                }}
                                            >
                                                <tbody>
                                                    <tr>
                                                        <td
                                                            style={{
                                                                width: "46%",
                                                                textAlign: "right",
                                                                fontWeight: 700,
                                                                padding: "0.95mm 1.2mm",
                                                                borderRight: "0.7px solid #ffffff",
                                                            }}
                                                        >
                                                            N° LICENCIA MTC:
                                                        </td>
                                                        <td
                                                            style={{
                                                                width: "54%",
                                                                padding: "0.95mm 1.3mm",
                                                                fontWeight: 700,
                                                                borderBottom: "0.7px solid #ffffff",
                                                            }}
                                                        >
                                                            {numeroLicenciaMtc || "-"}
                                                        </td>
                                                    </tr>
                                                    <tr>
                                                        <td
                                                            style={{
                                                                textAlign: "right",
                                                                fontWeight: 700,
                                                                padding: "0.95mm 1.2mm",
                                                                borderRight: "0.7px solid #ffffff",
                                                            }}
                                                        >
                                                            CATEGORÍA:
                                                        </td>
                                                        <td
                                                            style={{
                                                                padding: "0.95mm 1.3mm",
                                                                fontWeight: 700,
                                                                borderBottom: "0.7px solid #ffffff",
                                                            }}
                                                        >
                                                            {categoriaMtc || "-"}
                                                        </td>
                                                    </tr>
                                                    <tr>
                                                        <td
                                                            style={{
                                                                textAlign: "right",
                                                                fontWeight: 700,
                                                                padding: "0.95mm 1.2mm",
                                                                borderRight: "0.7px solid #ffffff",
                                                            }}
                                                        >
                                                            REVALIDACIÓN MTC:
                                                        </td>
                                                        <td
                                                            style={{
                                                                padding: "0.95mm 1.3mm",
                                                                fontWeight: 700,
                                                                borderBottom: "0.7px solid #ffffff",
                                                            }}
                                                        >
                                                            {fechaRevalMtc || "-"}
                                                        </td>
                                                    </tr>
                                                    <tr>
                                                        <td
                                                            style={{
                                                                textAlign: "right",
                                                                fontWeight: 700,
                                                                padding: "0.95mm 1.2mm 1.2mm 1.2mm",
                                                                borderRight: "0.7px solid #ffffff",
                                                            }}
                                                        >
                                                            RESTRICCIONES:
                                                        </td>
                                                        <td
                                                            style={{
                                                                padding: "0.95mm 1.3mm 1.2mm 1.3mm",
                                                                fontWeight: 700,
                                                                wordBreak: "break-word",
                                                            }}
                                                        >
                                                            {restricciones || "S/R"}
                                                        </td>
                                                    </tr>
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* Middle: Aprobado por CASA + Firma + Nombre */}
                                        <div
                                            style={{
                                                flex: 1,
                                                minHeight: 0,
                                                display: "flex",
                                                flexDirection: "column",
                                                justifyContent: "space-between",
                                                padding: "0.4mm 0.8mm",
                                            }}
                                        >
                                            <div style={{ fontSize: "6.4pt", fontWeight: 800, color: "#333333" }}>
                                                Aprobado por CASA:
                                            </div>
                                            <div
                                                style={{
                                                    flex: 1,
                                                    minHeight: 0,
                                                    display: "flex",
                                                    flexDirection: "column",
                                                    alignItems: "center",
                                                    justifyContent: "flex-end",
                                                    paddingBottom: "0.4mm",
                                                }}
                                            >
                                                {autorizadorFirmaUrl ? (
                                                    <img
                                                        src={autorizadorFirmaUrl}
                                                        alt="Firma autorizador"
                                                        style={{
                                                            maxHeight: "10.5mm",
                                                            maxWidth: "36mm",
                                                            objectFit: "contain",
                                                            marginBottom: "0.4mm",
                                                        }}
                                                    />
                                                ) : (
                                                    <div style={{ height: "7.5mm" }} />
                                                )}
                                                <div
                                                    style={{
                                                        width: "82%",
                                                        borderTop: "0.7px solid #333333",
                                                        paddingTop: "0.5mm",
                                                        textAlign: "center",
                                                    }}
                                                >
                                                    <div style={{ fontSize: "5.9pt", fontWeight: 800, color: "#111111", lineHeight: 1.15 }}>
                                                        {autorizadorNombre || "Nombre del Administrador / Gerente"}
                                                    </div>
                                                    <div style={{ fontSize: "5.2pt", color: "#444444", lineHeight: 1.15 }}>
                                                        {autorizadorCargo || "Administrador / Gerente"}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* OBSERVACIONES Box */}
                                        <div
                                            style={{
                                                flexShrink: 0,
                                                border: "0.9px solid #333333",
                                                borderRadius: "2.8mm 0 2.8mm 0",
                                                padding: "1.1mm 1.6mm",
                                                backgroundColor: "#ffffff",
                                            }}
                                        >
                                            <div
                                                style={{
                                                    textAlign: "center",
                                                    fontSize: "6.2pt",
                                                    fontWeight: 800,
                                                    color: "#333333",
                                                    marginBottom: "0.6mm",
                                                }}
                                            >
                                                OBSERVACIONES:
                                            </div>
                                            <ul
                                                style={{
                                                    margin: 0,
                                                    paddingLeft: "2.8mm",
                                                    fontSize: "5.1pt",
                                                    lineHeight: 1.2,
                                                    color: "#222222",
                                                }}
                                            >
                                                <li style={{ marginBottom: "0.4mm" }}>
                                                    El portador debe cumplir con el Reglamento Interno de Tránsito y normas del MTC.
                                                </li>
                                                <li>
                                                    Este documento sólo acredita que el portador está habilitado a conducir el tipo de vehículo autorizado en las áreas del Proyecto.
                                                </li>
                                            </ul>
                                        </div>

                                        {/* EMERGENCIA COMUNICARSE Box */}
                                        <div
                                            style={{
                                                flexShrink: 0,
                                                backgroundColor: "#404040",
                                                color: "#ffffff",
                                                borderRadius: "2mm 0 2mm 0",
                                                padding: "1.3mm 1.8mm",
                                            }}
                                        >
                                            <div style={{ fontSize: "6.4pt", fontWeight: 800, letterSpacing: "0.2px" }}>
                                                EMERGENCIA COMUNICARSE:
                                            </div>
                                            <div style={{ fontSize: "5.9pt", fontWeight: 700, marginTop: "0.4mm" }}>
                                                Celular RR.HH.: {emergenciaContacto || "Por configurar"}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <p className="text-[11px] text-slate-500 mt-3 text-center">
                            Al hacer clic en <strong>Imprimir (5.5 × 9 cm)</strong>, verifica que en el diálogo de impresión la escala esté en <strong>100%</strong> (sin ajustar a página).
                        </p>
                    </div>

                    {/* Right: Quick Edit Panel for Missing / Customizable Data */}
                    <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-4 h-fit">
                        <div className="border-b border-slate-100 pb-2.5">
                            <h4 className="font-bold text-slate-800 text-sm">Datos de la Licencia (Edición Rápida)</h4>
                            <p className="text-[11px] text-slate-500">
                                Completa o ajusta cualquier dato faltante y guarda para actualizar la tabla F-OP-022.
                            </p>
                        </div>

                        {/* Individual License Fields */}
                        <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-600 mb-1">N° Licencia MTC</label>
                                    <input
                                        type="text"
                                        value={numeroLicenciaMtc}
                                        onChange={(e) => setNumeroLicenciaMtc(e.target.value.toUpperCase())}
                                        placeholder="Ej: Q44061256"
                                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs uppercase outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Categoría MTC</label>
                                    <select
                                        value={categoriaMtc}
                                        onChange={(e) => setCategoriaMtc(e.target.value)}
                                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                    >
                                        <option value="">-- Seleccionar --</option>
                                        <option value="A-I">A-I</option>
                                        <option value="A-IIa">A-IIa</option>
                                        <option value="A-IIb">A-IIb</option>
                                        <option value="A-IIIa">A-IIIa</option>
                                        <option value="A-IIIb">A-IIIb</option>
                                        <option value="A-IIIc">A-IIIc</option>
                                        <option value="A-IV">A-IV</option>
                                        <option value="A-IIIc y A-IV">A-IIIc y A-IV</option>
                                        {categoriaMtc &&
                                            !["A-I", "A-IIa", "A-IIb", "A-IIIa", "A-IIIb", "A-IIIc", "A-IV", "A-IIIc y A-IV"].includes(categoriaMtc) && (
                                                <option value={categoriaMtc}>{categoriaMtc}</option>
                                            )}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-[11px] font-bold text-slate-600 mb-1">Tipo o Marca del Vehículo</label>
                                <select
                                    value={tipoMarcaVehiculo}
                                    onChange={(e) => setTipoMarcaVehiculo(e.target.value)}
                                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    <option value="">-- Seleccionar --</option>
                                    {TIPO_VEHICULO_OPTIONS.map((opt) => (
                                        <option key={opt} value={opt}>{opt}</option>
                                    ))}
                                    {tipoMarcaVehiculo && !TIPO_VEHICULO_OPTIONS.includes(tipoMarcaVehiculo) && (
                                        <option value={tipoMarcaVehiculo}>{tipoMarcaVehiculo}</option>
                                    )}
                                </select>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Emisión CASA (Fecha hoy)</label>
                                    <input
                                        type="date"
                                        value={fechaEmisionIso}
                                        onChange={(e) => handleEmisionChange(e.target.value)}
                                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Revalidación CASA (+1 año)</label>
                                    <input
                                        type="date"
                                        value={fechaRevalidacionIso}
                                        onChange={(e) => setFechaRevalidacionIso(e.target.value)}
                                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Revalidación MTC</label>
                                    <input
                                        type="text"
                                        value={fechaRevalMtc}
                                        onChange={(e) => setFechaRevalMtc(e.target.value)}
                                        placeholder="Ej: 16/05/2030"
                                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Restricciones</label>
                                    <input
                                        type="text"
                                        value={restricciones}
                                        onChange={(e) => setRestricciones(e.target.value)}
                                        placeholder="Ej: Sin restricciones / Con lentes"
                                        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Global Project Config Section (Two Approvers + RRHH Emergency) */}
                        <div className="border-t border-slate-200 pt-3 space-y-3">
                            <div>
                                <h5 className="font-bold text-indigo-900 text-xs">
                                    Aprobado por CASA — Seleccionar Firmante y Cargar Firmas
                                </h5>
                                <p className="text-[10px] text-slate-500">
                                    Elige quién firma esta licencia. Ambas firmas se guardan para todas las licencias del proyecto.
                                </p>
                            </div>

                            {/* Selector between Administrador de Obra and Residente de Obra */}
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setAutorizadorActivo("administrador")}
                                    className={`p-2 rounded-lg border text-left transition-all ${
                                        autorizadorActivo === "administrador"
                                            ? "border-indigo-600 bg-indigo-50 ring-2 ring-indigo-200"
                                            : "border-slate-200 bg-white hover:bg-slate-50"
                                    }`}
                                >
                                    <div className="text-[10px] font-bold uppercase text-indigo-700">Administrador de Obra</div>
                                    <div className="text-xs font-black text-slate-800 truncate">{adminNombre}</div>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setAutorizadorActivo("residente")}
                                    className={`p-2 rounded-lg border text-left transition-all ${
                                        autorizadorActivo === "residente"
                                            ? "border-indigo-600 bg-indigo-50 ring-2 ring-indigo-200"
                                            : "border-slate-200 bg-white hover:bg-slate-50"
                                    }`}
                                >
                                    <div className="text-[10px] font-bold uppercase text-indigo-700">Residente de Obra</div>
                                    <div className="text-xs font-black text-slate-800 truncate">{residenteNombre}</div>
                                </button>
                            </div>

                            {/* Signature upload for Administrador de Obra */}
                            <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <div>
                                        <p className="text-[11px] font-bold text-slate-800">{adminNombre}</p>
                                        <p className="text-[10px] text-slate-500">{adminCargo}</p>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <label className="inline-flex items-center gap-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer">
                                            <Upload className="w-3 h-3" />
                                            {adminFirmaUrl ? "Cambiar Firma" : "Subir Firma"}
                                            <input
                                                type="file"
                                                accept="image/*"
                                                onChange={(e) => handleSignatureUpload("administrador", e)}
                                                className="hidden"
                                            />
                                        </label>
                                        {adminFirmaUrl && (
                                            <button
                                                type="button"
                                                onClick={() => setAdminFirmaUrl("")}
                                                className="text-[10px] text-rose-600 font-bold hover:underline"
                                            >
                                                Quitar
                                            </button>
                                        )}
                                    </div>
                                </div>
                                {adminFirmaUrl && (
                                    <img src={adminFirmaUrl} alt="Firma Administrador" className="h-8 object-contain bg-white border border-slate-200 rounded px-2 py-0.5" />
                                )}
                            </div>

                            {/* Signature upload for Residente de Obra */}
                            <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <div>
                                        <p className="text-[11px] font-bold text-slate-800">{residenteNombre}</p>
                                        <p className="text-[10px] text-slate-500">{residenteCargo}</p>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <label className="inline-flex items-center gap-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer">
                                            <Upload className="w-3 h-3" />
                                            {residenteFirmaUrl ? "Cambiar Firma" : "Subir Firma"}
                                            <input
                                                type="file"
                                                accept="image/*"
                                                onChange={(e) => handleSignatureUpload("residente", e)}
                                                className="hidden"
                                            />
                                        </label>
                                        {residenteFirmaUrl && (
                                            <button
                                                type="button"
                                                onClick={() => setResidenteFirmaUrl("")}
                                                className="text-[10px] text-rose-600 font-bold hover:underline"
                                            >
                                                Quitar
                                            </button>
                                        )}
                                    </div>
                                </div>
                                {residenteFirmaUrl && (
                                    <img src={residenteFirmaUrl} alt="Firma Residente" className="h-8 object-contain bg-white border border-slate-200 rounded px-2 py-0.5" />
                                )}
                            </div>

                            <div>
                                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                    Emergencia — Celular del Jefe de Recursos Humanos
                                </label>
                                <input
                                    type="text"
                                    value={emergenciaContacto}
                                    onChange={(e) => setEmergenciaContacto(e.target.value)}
                                    placeholder="Ej: 999 888 777 (Jefe de RR.HH.)"
                                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                        </div>

                        <div className="pt-2 flex items-center justify-between gap-2">
                            {savedToast ? (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                                    <CheckCircle2 className="w-4 h-4" /> ¡Datos guardados!
                                </span>
                            ) : (
                                <span />
                            )}
                            <button
                                type="button"
                                onClick={handleSaveChanges}
                                disabled={saving}
                                className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-xs font-bold shadow-sm disabled:opacity-50"
                            >
                                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                                Guardar Datos
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
