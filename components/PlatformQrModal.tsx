"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { QrCode, Copy, Check, Download, Smartphone, Monitor, X, ExternalLink } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const PLATFORM_URL = "https://ssoma-platform.vercel.app/dashboard";

export default function PlatformQrModal() {
    const [open, setOpen] = useState(false);
    const [copied, setCopied] = useState(false);
    const [installMsg, setInstallMsg] = useState<string | null>(null);
    const [installing, setInstalling] = useState(false);
    const [canInstallNative, setCanInstallNative] = useState(false);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const checkPrompt = () => {
            const p = (window as unknown as { __pwaDeferredPrompt?: BeforeInstallPromptEvent }).__pwaDeferredPrompt;
            setCanInstallNative(!!p);
        };
        checkPrompt();
        window.addEventListener("pwa-prompt-ready", checkPrompt);
        window.addEventListener("beforeinstallprompt", checkPrompt);
        return () => {
            window.removeEventListener("pwa-prompt-ready", checkPrompt);
            window.removeEventListener("beforeinstallprompt", checkPrompt);
        };
    }, [open]);

    const handleCopyLink = async () => {
        try {
            await navigator.clipboard.writeText(PLATFORM_URL);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        } catch {
            window.prompt("Copia este enlace de la Plataforma SSOMA:", PLATFORM_URL);
        }
    };

    const handleDownloadQr = async () => {
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=16&data=${encodeURIComponent(PLATFORM_URL)}`;
        try {
            const res = await fetch(qrUrl);
            const blob = await res.blob();
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = blobUrl;
            a.download = "QR_Plataforma_SSOMA.png";
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(blobUrl);
        } catch {
            window.open(qrUrl, "_blank");
        }
    };

    const handleInstallApp = async () => {
        setInstallMsg(null);
        const promptEvent =
            typeof window !== "undefined"
                ? (window as unknown as { __pwaDeferredPrompt?: BeforeInstallPromptEvent }).__pwaDeferredPrompt
                : null;

        if (promptEvent) {
            setInstalling(true);
            try {
                await promptEvent.prompt();
                const choice = await promptEvent.userChoice;
                if (choice?.outcome === "accepted") {
                    (window as unknown as { __pwaDeferredPrompt?: BeforeInstallPromptEvent | null }).__pwaDeferredPrompt = null;
                    setCanInstallNative(false);
                    setInstallMsg("✅ ¡Plataforma SSOMA instalada! Ya aparece el ícono en tu PC o celular.");
                }
            } catch {
                setInstallMsg("Usa el ícono de instalar en la barra del navegador o el menú ⋮ → Instalar aplicación.");
            } finally {
                setInstalling(false);
            }
            return;
        }

        const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
        const isIOS = /iPad|iPhone|iPod/.test(ua);
        const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
        if (isIOS) {
            setInstallMsg("En iPhone/iPad (Safari): toca Compartir (⬆️) → Agregar a inicio.");
        } else if (isMobile) {
            setInstallMsg("En tu celular: toca el menú ⋮ del navegador → Instalar aplicación / Agregar a pantalla principal.");
        } else {
            setInstallMsg("En PC (Chrome/Edge): haz clic en el ícono de instalar (🖥️↓) al lado derecho de la barra de dirección, o menú ⋮ → Instalar SSOMA Platform.");
        }
    };

    return (
        <>
            <button
                type="button"
                onClick={() => {
                    setInstallMsg(null);
                    setOpen(true);
                }}
                className="mt-3 w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-gradient-to-r from-sky-500/15 to-cyan-500/10 hover:from-sky-500/25 hover:to-cyan-500/20 border border-sky-400/30 text-sky-300 hover:text-white transition-all shadow-sm cursor-pointer group"
                title="Ver QR, copiar enlace o instalar Plataforma SSOMA en PC y celular"
            >
                <span className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider">
                    <QrCode className="w-4 h-4 text-sky-400 group-hover:scale-110 transition-transform" />
                    QR / Instalar App
                </span>
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-200 border border-sky-400/30">
                    PC · Móvil
                </span>
            </button>

            {open && typeof document !== "undefined" && createPortal(
                <div
                    className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
                    onClick={() => setOpen(false)}
                >
                    <div
                        className="w-full max-w-md bg-slate-900 border border-sky-500/40 rounded-3xl shadow-2xl overflow-hidden relative"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            className="absolute top-3.5 right-3.5 text-slate-300 hover:text-white bg-white/10 hover:bg-white/20 p-1.5 rounded-full transition-colors cursor-pointer"
                            title="Cerrar"
                        >
                            <X className="w-5 h-5" />
                        </button>

                        {/* Cabecera ejecutiva E05 */}
                        <div className="bg-gradient-to-br from-slate-800 via-slate-900 to-sky-950 px-6 pt-6 pb-5 text-center border-b border-sky-500/20">
                            <div className="flex items-center justify-center gap-3 mb-2">
                                <img
                                    src="/icon-192.png?v=16"
                                    alt="Plataforma SSOMA"
                                    className="w-14 h-14 rounded-2xl border border-sky-400/40 shadow-lg shrink-0"
                                />
                                <div className="text-left">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-sky-400 block">
                                        Acceso Oficial
                                    </span>
                                    <h3 className="text-xl font-black text-white leading-tight">
                                        Plataforma SSOMA
                                    </h3>
                                </div>
                            </div>
                            <p className="text-xs text-slate-300 mt-1">
                                Escanea el QR, copia el enlace o instala el ícono directo en tu celular o computadora.
                            </p>
                        </div>

                        {/* Cuerpo: QR + Enlace + Botón Instalar */}
                        <div className="p-6 space-y-4">
                            {/* QR escaneable */}
                            <div className="bg-white p-4 rounded-2xl w-fit mx-auto shadow-xl border-4 border-sky-500/30">
                                <img
                                    src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=6&data=${encodeURIComponent(PLATFORM_URL)}`}
                                    alt="QR Plataforma SSOMA"
                                    className="w-48 h-48 block"
                                />
                            </div>

                            {/* Enlace directo + Copiar */}
                            <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between gap-2">
                                <span className="text-xs font-mono text-sky-300 truncate select-all pl-1.5">
                                    {PLATFORM_URL}
                                </span>
                                <button
                                    type="button"
                                    onClick={handleCopyLink}
                                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-black shrink-0 transition-colors cursor-pointer ${
                                        copied
                                            ? "bg-emerald-600 text-white"
                                            : "bg-sky-600 hover:bg-sky-500 text-white"
                                    }`}
                                >
                                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                    {copied ? "¡Copiado!" : "Copiar"}
                                </button>
                            </div>

                            {/* Acciones principales — perfectamente ordenadas y alineadas */}
                            <div className="flex flex-col gap-2.5">
                                <button
                                    type="button"
                                    onClick={handleInstallApp}
                                    disabled={installing}
                                    className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 hover:from-sky-400 hover:to-cyan-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2.5 shadow-lg shadow-sky-500/20 transition-all cursor-pointer whitespace-nowrap"
                                >
                                    <Smartphone className="w-4 h-4 shrink-0" />
                                    <Monitor className="w-4 h-4 shrink-0" />
                                    <span>
                                        {installing
                                            ? "Instalando..."
                                            : canInstallNative
                                                ? "Instalar en PC / Celular"
                                                : "Instalar en PC / Celular"}
                                    </span>
                                </button>

                                <button
                                    type="button"
                                    onClick={handleDownloadQr}
                                    className="w-full py-3 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-slate-700 flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                                >
                                    <Download className="w-4 h-4 text-sky-400 shrink-0" />
                                    <span>Descargar QR PNG</span>
                                </button>
                            </div>

                            {installMsg && (
                                <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-400/30 text-sky-200 text-xs leading-relaxed">
                                    {installMsg}
                                </div>
                            )}

                            <div className="text-center pt-1">
                                <a
                                    href={PLATFORM_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-sky-300 transition-colors"
                                >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    Abrir enlace en nueva pestaña
                                </a>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </>
    );
}
