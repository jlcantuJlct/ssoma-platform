"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
    Smartphone,
    X,
    CheckCircle2,
    Share,
    MoreVertical,
    PlusSquare,
    ExternalLink,
    Download,
} from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const INSTALLED_STORAGE_KEY = "ssoma_platform_pwa_installed";
const DISMISSED_SESSION_KEY = "ssoma_platform_pwa_dismissed";

export default function PlatformInstallPrompt() {
    const pathname = usePathname() || "/";
    const [isStandalone, setIsStandalone] = useState(true);
    const [isMobile, setIsMobile] = useState(false);
    const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
    const [showModal, setShowModal] = useState(false);
    const [showManualSteps, setShowManualSteps] = useState(false);
    const [installSuccess, setInstallSuccess] = useState(false);
    const [installing, setInstalling] = useState(false);
    const [isIOS, setIsIOS] = useState(false);
    const [isInAppBrowser, setIsInAppBrowser] = useState(false);

    // No interferir con Tarjeta TOP pública ni School SSOMA (ya tienen su propio instalador)
    const isExcludedRoute =
        pathname.startsWith("/public/") ||
        pathname.startsWith("/formacion-virtual");

    useEffect(() => {
        if (typeof window === "undefined" || isExcludedRoute) return;

        // 1. Asegurar que el manifest y el icono apunten a Plataforma SSOMA (E05)
        try {
            let manifestTag = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
            if (!manifestTag) {
                manifestTag = document.createElement("link");
                manifestTag.rel = "manifest";
                document.head.appendChild(manifestTag);
            }
            manifestTag.href = "/manifest-platform.json?v=20";

            let appleIconTag = document.querySelector('link[rel="apple-touch-icon"]') as HTMLLinkElement | null;
            if (!appleIconTag) {
                appleIconTag = document.createElement("link");
                appleIconTag.rel = "apple-touch-icon";
                document.head.appendChild(appleIconTag);
            }
            appleIconTag.href = "/icon-192.png?v=16";
        } catch {}

        // 2. Detectar si es celular y si ya está instalado
        const ua = navigator.userAgent || "";
        const mobileDetected = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua);
        const iosDetected = /iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream;
        const inAppDetected = /WhatsApp|FBAN|FBAV|Instagram|Line|TikTok|Snapchat/i.test(ua);

        setIsMobile(mobileDetected);
        setIsIOS(iosDetected);
        setIsInAppBrowser(inAppDetected);

        const searchParams = new URLSearchParams(window.location.search);
        const isPwaSource = searchParams.get("source") === "pwa";
        const isStandMode =
            window.matchMedia("(display-mode: standalone)").matches ||
            (window.navigator as unknown as { standalone?: boolean }).standalone === true;

        // Solo ocultamos si REALMENTE se abrió desde su propio ícono instalado de Plataforma SSOMA
        const openedInsideOwnPwa = isStandMode && isPwaSource;
        const openedInsideAnotherPwa = isStandMode && !isPwaSource;
        if (openedInsideAnotherPwa) {
            setIsInAppBrowser(true);
        }

        setIsStandalone(openedInsideOwnPwa);

        const existingPrompt =
            (window as unknown as { __pwaDeferredPrompt?: BeforeInstallPromptEvent }).__pwaDeferredPrompt ||
            (window as unknown as { __platformPwaPrompt?: BeforeInstallPromptEvent }).__platformPwaPrompt;
        if (existingPrompt) {
            setDeferredPrompt(existingPrompt);
        }

        const handleBeforeInstall = (e: Event) => {
            e.preventDefault();
            const promptEvent = e as BeforeInstallPromptEvent;
            (window as unknown as { __pwaDeferredPrompt?: BeforeInstallPromptEvent }).__pwaDeferredPrompt = promptEvent;
            (window as unknown as { __platformPwaPrompt?: BeforeInstallPromptEvent }).__platformPwaPrompt = promptEvent;
            setDeferredPrompt(promptEvent);
        };

        const handlePromptReady = () => {
            const p = (window as unknown as { __pwaDeferredPrompt?: BeforeInstallPromptEvent }).__pwaDeferredPrompt;
            if (p) setDeferredPrompt(p);
        };

        const handleAppInstalled = () => {
            try {
                localStorage.setItem(INSTALLED_STORAGE_KEY, "true");
            } catch {}
            setDeferredPrompt(null);
            setIsStandalone(true);
            setInstallSuccess(true);
            setInstalling(false);
            setTimeout(() => {
                setShowModal(false);
            }, 2200);
        };

        window.addEventListener("beforeinstallprompt", handleBeforeInstall);
        window.addEventListener("appinstalled", handleAppInstalled);

        // 3. Mostrar automáticamente en celulares si NO se abrió desde su propio ícono instalado
        let timer: ReturnType<typeof setTimeout> | undefined;
        const wasDismissed = sessionStorage.getItem(DISMISSED_SESSION_KEY) === "1";
        if (mobileDetected && !openedInsideOwnPwa && !wasDismissed) {
            timer = setTimeout(() => {
                setShowModal(true);
            }, 600);
        }

        return () => {
            if (timer) clearTimeout(timer);
            window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
            window.removeEventListener("appinstalled", handleAppInstalled);
        };
    }, [isExcludedRoute, pathname]);

    if (isExcludedRoute || !isMobile || (isStandalone && !showModal)) {
        return null;
    }

    const handleDismiss = () => {
        try {
            sessionStorage.setItem(DISMISSED_SESSION_KEY, "1");
        } catch {}
        setShowModal(false);
        setShowManualSteps(false);
    };

    const handleMarkInstalledManually = () => {
        try {
            localStorage.setItem(INSTALLED_STORAGE_KEY, "true");
        } catch {}
        setIsStandalone(true);
        setInstallSuccess(true);
        setTimeout(() => {
            setShowModal(false);
            setShowManualSteps(false);
        }, 1600);
    };

    const handleInstallClick = async () => {
        const promptEvent =
            deferredPrompt ||
            (typeof window !== "undefined"
                ? (window as unknown as { __platformPwaPrompt?: BeforeInstallPromptEvent }).__platformPwaPrompt
                : null);

        if (!promptEvent && isInAppBrowser && /Android/i.test(navigator.userAgent || "") && typeof window !== "undefined") {
            const targetHostPath = `${window.location.host}/dashboard`;
            window.location.href = `intent://${targetHostPath}#Intent;scheme=https;package=com.android.chrome;end`;
            return;
        }

        if (promptEvent) {
            setInstalling(true);
            try {
                await promptEvent.prompt();
                const choice = await promptEvent.userChoice;
                if (choice && choice.outcome === "accepted") {
                    try {
                        localStorage.setItem(INSTALLED_STORAGE_KEY, "true");
                    } catch {}
                    setDeferredPrompt(null);
                    setIsStandalone(true);
                    setInstallSuccess(true);
                    setInstalling(false);
                    setTimeout(() => {
                        setShowModal(false);
                    }, 2200);
                    return;
                }
                setInstalling(false);
                return;
            } catch {
                setInstalling(false);
            }
        }

        setShowManualSteps(true);
    };

    return (
        <>
            {/* Botón flotante discreto en celulares si cerró el modal */}
            {!isStandalone && !showModal && (
                <button
                    type="button"
                    onClick={() => {
                        setInstallSuccess(false);
                        setShowManualSteps(false);
                        setShowModal(true);
                    }}
                    className="fixed bottom-4 left-4 z-40 flex items-center gap-2 bg-slate-900 hover:bg-slate-800 active:scale-95 text-sky-300 text-xs font-bold px-3.5 py-2.5 rounded-full shadow-lg shadow-sky-950/50 border border-sky-400/40 transition-all cursor-pointer"
                    title="Agregar Plataforma SSOMA a la pantalla de tu celular"
                >
                    <Smartphone className="w-4 h-4 shrink-0 text-sky-400" />
                    <span>Instalar SSOMA</span>
                </button>
            )}

            {/* Modal interactivo para instalar Plataforma SSOMA */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
                    <div className="w-full max-w-md bg-slate-900 rounded-3xl shadow-2xl border border-sky-500/40 overflow-hidden relative">
                        <button
                            type="button"
                            onClick={handleDismiss}
                            className="absolute top-3.5 right-3.5 text-slate-300 hover:text-white bg-white/10 hover:bg-white/20 p-1.5 rounded-full transition-colors cursor-pointer"
                            title="Cerrar"
                        >
                            <X className="w-5 h-5" />
                        </button>

                        {/* Cabecera visual estilo E05 Acero & Cian */}
                        <div className="bg-gradient-to-br from-slate-800 via-slate-900 to-sky-950 px-6 pt-7 pb-6 text-center border-b border-sky-500/20">
                            <img
                                src="/icon-192.png?v=16"
                                alt="Icono Plataforma SSOMA"
                                className="w-20 h-20 rounded-2xl shadow-xl border-2 border-sky-400/40 mx-auto mb-3 animate-icon-float"
                            />
                            <span className="inline-block text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30">
                                Acceso Directo Rápido
                            </span>
                            <h3 className="text-xl font-black text-white mt-2 leading-tight">
                                Agrega Plataforma SSOMA a tu celular
                            </h3>
                            <p className="text-slate-300 text-xs sm:text-sm mt-1.5 leading-relaxed">
                                Fija el ícono oficial en tu pantalla de inicio para ingresar directo sin volver a buscar el enlace.
                            </p>
                        </div>

                        {/* Cuerpo */}
                        <div className="p-6 space-y-4">
                            {installSuccess ? (
                                <div className="bg-emerald-500/15 border border-emerald-500/40 rounded-2xl p-4 text-center space-y-2">
                                    <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                                    <p className="text-white font-black text-base">
                                        ¡Acceso directo agregado!
                                    </p>
                                    <p className="text-slate-300 text-xs">
                                        Ya encontrarás el ícono de <strong>Plataforma SSOMA</strong> en la pantalla de tu celular.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => setShowModal(false)}
                                        className="mt-2 w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
                                    >
                                        Continuar a la Plataforma
                                    </button>
                                </div>
                            ) : showManualSteps ? (
                                <div className="space-y-3">
                                    {isInAppBrowser ? (
                                        <div className="bg-amber-500/15 border border-amber-500/40 rounded-2xl p-4 space-y-2.5 text-xs text-amber-100">
                                            <p className="font-black text-sm flex items-center gap-1.5 text-amber-300">
                                                <ExternalLink className="w-4 h-4 shrink-0" />
                                                Abre primero en tu navegador
                                            </p>
                                            <p className="text-amber-100/90 leading-relaxed">
                                                Estás viendo el enlace dentro de una app (como WhatsApp). Para fijar el ícono:
                                            </p>
                                            <ol className="list-decimal list-inside space-y-1.5 font-medium">
                                                <li>
                                                    Toca los <strong>3 puntos (⋮)</strong> arriba a la derecha y elige <strong>&ldquo;Abrir en Chrome&rdquo;</strong> o <strong>&ldquo;Abrir en Safari&rdquo;</strong>.
                                                </li>
                                                <li>
                                                    Luego pulsa <strong>&ldquo;Agregar a mi pantalla&rdquo;</strong>.
                                                </li>
                                            </ol>
                                        </div>
                                    ) : isIOS ? (
                                        <div className="bg-slate-800/80 border border-sky-500/30 rounded-2xl p-4 space-y-3 text-xs text-slate-200">
                                            <p className="font-black text-sm text-sky-300">
                                                En iPhone / iPad (Safari):
                                            </p>
                                            <div className="flex items-start gap-2.5">
                                                <span className="w-6 h-6 rounded-full bg-sky-500 text-slate-950 font-black flex items-center justify-center shrink-0 text-[11px]">
                                                    1
                                                </span>
                                                <p className="leading-relaxed">
                                                    Toca el botón <strong>Compartir</strong>{" "}
                                                    <Share className="w-3.5 h-3.5 inline text-sky-400 -mt-0.5" /> en la barra inferior de Safari.
                                                </p>
                                            </div>
                                            <div className="flex items-start gap-2.5">
                                                <span className="w-6 h-6 rounded-full bg-sky-500 text-slate-950 font-black flex items-center justify-center shrink-0 text-[11px]">
                                                    2
                                                </span>
                                                <p className="leading-relaxed">
                                                    Desliza y selecciona{" "}
                                                    <strong className="inline-flex items-center gap-1">
                                                        <PlusSquare className="w-3.5 h-3.5 text-sky-400" />
                                                        Agregar a inicio
                                                    </strong>
                                                    , luego toca <strong>Agregar</strong>.
                                                </p>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="bg-slate-800/80 border border-sky-500/30 rounded-2xl p-4 space-y-3 text-xs text-slate-200">
                                            <p className="font-black text-sm text-sky-300">
                                                Sigue estos 2 pasos rápidos:
                                            </p>
                                            <div className="flex items-start gap-2.5">
                                                <span className="w-6 h-6 rounded-full bg-sky-500 text-slate-950 font-black flex items-center justify-center shrink-0 text-[11px]">
                                                    1
                                                </span>
                                                <p className="leading-relaxed">
                                                    Toca el menú de <strong>3 puntos</strong>{" "}
                                                    <MoreVertical className="w-3.5 h-3.5 inline text-sky-400 -mt-0.5" /> en la esquina superior derecha del navegador.
                                                </p>
                                            </div>
                                            <div className="flex items-start gap-2.5">
                                                <span className="w-6 h-6 rounded-full bg-sky-500 text-slate-950 font-black flex items-center justify-center shrink-0 text-[11px]">
                                                    2
                                                </span>
                                                <p className="leading-relaxed">
                                                    Selecciona <strong>&ldquo;Agregar a la pantalla principal&rdquo;</strong> o{" "}
                                                    <strong>&ldquo;Instalar aplicación&rdquo;</strong>.
                                                </p>
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex gap-2 pt-1">
                                        <button
                                            type="button"
                                            onClick={handleMarkInstalledManually}
                                            className="flex-1 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
                                        >
                                            Ya lo agregué ✓
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleDismiss}
                                            className="py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                                        >
                                            Cerrar
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-2.5">
                                    <button
                                        type="button"
                                        onClick={handleInstallClick}
                                        disabled={installing}
                                        className="w-full py-3.5 px-5 bg-gradient-to-r from-sky-500 to-cyan-500 hover:from-sky-400 hover:to-cyan-400 active:scale-[0.99] disabled:opacity-70 text-slate-950 font-black text-sm rounded-2xl shadow-lg shadow-sky-500/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
                                    >
                                        <Download className="w-4 h-4" />
                                        {installing
                                            ? "Agregando a tu pantalla..."
                                            : "SÍ, AGREGAR A MI PANTALLA"}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleDismiss}
                                        className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                                    >
                                        Ahora no, continuar
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
