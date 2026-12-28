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

const INSTALLED_STORAGE_KEY = "school_ssoma_pwa_installed";
const DISMISSED_SESSION_KEY = "school_ssoma_pwa_dismissed";

export default function SchoolInstallPrompt() {
    const pathname = usePathname();
    const [isStandalone, setIsStandalone] = useState(true); // true por defecto para evitar parpadeo en SSR
    const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
    const [showModal, setShowModal] = useState(false);
    const [showManualSteps, setShowManualSteps] = useState(false);
    const [installSuccess, setInstallSuccess] = useState(false);
    const [installing, setInstalling] = useState(false);
    const [isIOS, setIsIOS] = useState(false);
    const [isAndroid, setIsAndroid] = useState(false);
    const [isInAppBrowser, setIsInAppBrowser] = useState(false);
    const [isUnsupportedAndroidBrowser, setIsUnsupportedAndroidBrowser] = useState(false);

    useEffect(() => {
        if (typeof window === "undefined") return;

        // 1. Asegurar que el manifest apunte a School SSOMA SIN mutar innecesariamente el href
        // (cambiar href después de cargar cancela beforeinstallprompt en Chrome Android)
        try {
            let manifestTag = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
            if (!manifestTag) {
                manifestTag = document.createElement("link");
                manifestTag.rel = "manifest";
                manifestTag.href = "/manifest-school.json?v=21";
                document.head.appendChild(manifestTag);
            } else if (!manifestTag.href.includes("/manifest-school.json")) {
                manifestTag.href = "/manifest-school.json?v=21";
            }
        } catch {
            // Ignorar errores de manipulación del head
        }

        // 2. Registrar Service Worker para habilitar instalación PWA
        if ("serviceWorker" in navigator) {
            navigator.serviceWorker.register("/sw.js").catch(() => {});
        }

        // 3. Detectar plataforma y si ya está abierto como acceso directo (standalone)
        const ua = navigator.userAgent || "";
        const iosDetected = /iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream;
        const androidDetected = /Android/i.test(ua);
        const inAppDetected = /WhatsApp|FBAN|FBAV|Instagram|Line|TikTok|Snapchat|; wv\)/i.test(ua);
        const miOrAltBrowser = /MiuiBrowser|XiaoMi|Mint Browser|UCBrowser|Opera|OPR|Firefox|FxiOS|HuaweiBrowser/i.test(ua);
        setIsIOS(iosDetected);
        setIsAndroid(androidDetected);
        setIsInAppBrowser(inAppDetected);
        setIsUnsupportedAndroidBrowser(androidDetected && (inAppDetected || miOrAltBrowser));

        const searchParams = new URLSearchParams(window.location.search);
        const isPwaSource = searchParams.get("source") === "pwa";
        const isStandMode =
            window.matchMedia("(display-mode: standalone)").matches ||
            (window.navigator as unknown as { standalone?: boolean }).standalone === true;

        // Solo ocultamos la opción de instalar si REALMENTE se abrió desde el ícono instalado de School SSOMA
        // (nunca por localStorage viejo, así siempre queda disponible si el usuario borró el ícono o entra desde PC/QR).
        const openedInsideSchoolPwa = isPwaSource && isStandMode;
        const openedInsideAnotherPwa = isStandMode && !isPwaSource;
        if (openedInsideAnotherPwa) {
            setIsInAppBrowser(true);
        }

        setIsStandalone(openedInsideSchoolPwa);

        // Recuperar evento si ya fue capturado en <head> antes de montar React
        const existingPrompt =
            (window as unknown as { __pwaDeferredPrompt?: BeforeInstallPromptEvent }).__pwaDeferredPrompt ||
            (window as unknown as { __schoolPwaPrompt?: BeforeInstallPromptEvent }).__schoolPwaPrompt;
        if (existingPrompt) {
            setDeferredPrompt(existingPrompt);
        }

        const handleBeforeInstall = (e: Event) => {
            e.preventDefault();
            const promptEvent = e as BeforeInstallPromptEvent;
            (window as unknown as { __pwaDeferredPrompt?: BeforeInstallPromptEvent }).__pwaDeferredPrompt = promptEvent;
            (window as unknown as { __schoolPwaPrompt?: BeforeInstallPromptEvent }).__schoolPwaPrompt = promptEvent;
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
            (window as unknown as { __pwaDeferredPrompt?: BeforeInstallPromptEvent | null }).__pwaDeferredPrompt = null;
            setDeferredPrompt(null);
            setIsStandalone(true);
            setInstallSuccess(true);
            setInstalling(false);
            setTimeout(() => {
                setShowModal(false);
            }, 2200);
        };

        window.addEventListener("beforeinstallprompt", handleBeforeInstall);
        window.addEventListener("pwa-prompt-ready", handlePromptReady);
        window.addEventListener("appinstalled", handleAppInstalled);

        // 4. Mostrar modal automáticamente al entrar a /formacion-virtual si NO está abierto desde su propio ícono instalado
        let timer: ReturnType<typeof setTimeout> | undefined;
        const wasDismissed = sessionStorage.getItem(DISMISSED_SESSION_KEY) === "1";
        if (!openedInsideSchoolPwa && !wasDismissed && pathname === "/formacion-virtual") {
            timer = setTimeout(() => {
                setShowModal(true);
            }, 600);
        }

        return () => {
            if (timer) clearTimeout(timer);
            window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
            window.removeEventListener("pwa-prompt-ready", handlePromptReady);
            window.removeEventListener("appinstalled", handleAppInstalled);
        };
    }, [pathname]);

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
        const getPrompt = () =>
            deferredPrompt ||
            (typeof window !== "undefined"
                ? (window as unknown as { __pwaDeferredPrompt?: BeforeInstallPromptEvent }).__pwaDeferredPrompt ||
                  (window as unknown as { __schoolPwaPrompt?: BeforeInstallPromptEvent }).__schoolPwaPrompt
                : null);

        let promptEvent = getPrompt();

        // En Android dentro de Mi Browser / WhatsApp / navegador sin instalador nativo:
        // saltar automáticamente a Google Chrome en 1 toque mediante intent:// (sin pedir 3 puntos)
        if (!promptEvent && isUnsupportedAndroidBrowser && typeof window !== "undefined") {
            const targetHostPath = `${window.location.host}/formacion-virtual?public=1&install=1`;
            window.location.href = `intent://${targetHostPath}#Intent;scheme=https;package=com.android.chrome;end`;
            return;
        }

        // Si el navegador todavía está activando el Service Worker, esperamos hasta 3s a que llegue beforeinstallprompt
        if (!promptEvent && !isIOS && !isInAppBrowser) {
            setInstalling(true);
            for (let i = 0; i < 12; i++) {
                await new Promise((r) => setTimeout(r, 250));
                promptEvent = getPrompt();
                if (promptEvent) break;
            }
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
                    (window as unknown as { __pwaDeferredPrompt?: BeforeInstallPromptEvent | null }).__pwaDeferredPrompt = null;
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

        // Si sigue sin prompt en Android (ej. navegador alterno no detectado), intentar abrir directo en Chrome
        if (isAndroid && typeof window !== "undefined" && !/Chrome\//i.test(navigator.userAgent || "")) {
            const targetHostPath = `${window.location.host}/formacion-virtual?public=1&install=1`;
            window.location.href = `intent://${targetHostPath}#Intent;scheme=https;package=com.android.chrome;end`;
            setInstalling(false);
            return;
        }

        setInstalling(false);
        // Solo como último recurso (iOS Safari o navegador sin soporte nativo)
        setShowManualSteps(true);
    };

    // No mostrar nada si ya está abierto desde el icono de la pantalla de inicio
    if (isStandalone && !showModal) {
        return null;
    }

    // No interrumpir con el botón flotante durante evaluaciones o videos, pero sí en el portal principal
    const isMainSchoolPage = pathname === "/formacion-virtual";

    return (
        <>
            {/* Botón flotante discreto para abrir la instalación en cualquier momento */}
            {!isStandalone && !showModal && isMainSchoolPage && (
                <button
                    type="button"
                    onClick={() => {
                        setInstallSuccess(false);
                        setShowManualSteps(false);
                        setShowModal(true);
                    }}
                    className="fixed bottom-4 left-4 z-40 flex items-center gap-2 bg-indigo-700 hover:bg-indigo-800 active:scale-95 text-white text-xs sm:text-sm font-bold px-4 py-2.5 rounded-full shadow-lg shadow-indigo-900/30 border border-indigo-400/40 transition-all cursor-pointer"
                    title="Agregar School SSOMA como acceso directo en la pantalla de tu celular"
                >
                    <Smartphone className="w-4 h-4 shrink-0" />
                    <span>Agregar a mi pantalla</span>
                </button>
            )}

            {/* Modal interactivo para agregar acceso directo de School SSOMA */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
                    <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-indigo-100 overflow-hidden relative">
                        <button
                            type="button"
                            onClick={handleDismiss}
                            className="absolute top-3.5 right-3.5 text-white/80 hover:text-white bg-white/15 hover:bg-white/25 p-1.5 rounded-full transition-colors cursor-pointer"
                            title="Cerrar"
                        >
                            <X className="w-5 h-5" />
                        </button>

                        {/* Cabecera visual */}
                        <div className="bg-gradient-to-br from-indigo-700 via-indigo-800 to-indigo-950 px-6 pt-7 pb-6 text-center">
                            <img
                                src="/icons/school-192.png?v=19"
                                alt="Icono School SSOMA"
                                className="w-20 h-20 rounded-2xl shadow-xl border-2 border-white/30 mx-auto mb-3 animate-icon-float"
                            />
                            <span className="inline-block text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-white/15 text-indigo-100 border border-white/20">
                                Acceso Directo Rápido
                            </span>
                            <h3 className="text-xl font-black text-white mt-2 leading-tight">
                                Agrega SCHOOL SSOMA a tu celular
                            </h3>
                            <p className="text-indigo-100 text-xs sm:text-sm mt-1.5 leading-relaxed">
                                Guarda el ícono en tu pantalla de inicio para entrar directo a tus cursos sin volver a buscar el enlace o escanear el QR.
                            </p>
                        </div>

                        {/* Cuerpo */}
                        <div className="p-6 space-y-4">
                            {installSuccess ? (
                                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-center space-y-2">
                                    <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                                    <p className="text-emerald-900 font-black text-base">
                                        ¡Acceso directo agregado!
                                    </p>
                                    <p className="text-emerald-700 text-xs">
                                        Ya encontrarás el ícono de <strong>School SSOMA</strong> en la pantalla de tu celular.
                                    </p>
                                    <p className="text-[11px] text-slate-600 bg-white/80 rounded-xl p-2 border border-emerald-200">
                                        ¿Usas <strong>Xiaomi / Redmi / Poco</strong> y no ves el ícono? Activa en <em>Ajustes → Aplicaciones → Chrome → Otros permisos → Accesos directos de pantalla de inicio → Permitir siempre</em>.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => setShowModal(false)}
                                        className="mt-2 w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
                                    >
                                        Continuar a School SSOMA
                                    </button>
                                </div>
                            ) : showManualSteps ? (
                                <div className="space-y-3">
                                    {isInAppBrowser ? (
                                        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2.5 text-xs text-amber-950">
                                            <p className="font-black text-sm flex items-center gap-1.5 text-amber-900">
                                                <ExternalLink className="w-4 h-4 shrink-0" />
                                                Abre primero en tu navegador
                                            </p>
                                            <p className="text-amber-800 leading-relaxed">
                                                Estás viendo el enlace dentro de una app (como WhatsApp). Para fijar el ícono en tu pantalla:
                                            </p>
                                            <ol className="list-decimal list-inside space-y-1.5 font-medium">
                                                <li>
                                                    Toca los <strong>3 puntos (⋮)</strong> arriba a la derecha y selecciona <strong>&ldquo;Abrir en Chrome&rdquo;</strong> o <strong>&ldquo;Abrir en Safari&rdquo;</strong>.
                                                </li>
                                                <li>
                                                    Luego pulsa <strong>&ldquo;Agregar a mi pantalla&rdquo;</strong>.
                                                </li>
                                            </ol>
                                        </div>
                                    ) : isIOS ? (
                                        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 space-y-3 text-xs text-slate-800">
                                            <p className="font-black text-sm text-indigo-900">
                                                En iPhone / iPad (Safari):
                                            </p>
                                            <div className="flex items-start gap-2.5">
                                                <span className="w-6 h-6 rounded-full bg-indigo-700 text-white font-black flex items-center justify-center shrink-0 text-[11px]">
                                                    1
                                                </span>
                                                <p className="leading-relaxed">
                                                    Toca el botón <strong>Compartir</strong>{" "}
                                                    <Share className="w-3.5 h-3.5 inline text-indigo-700 -mt-0.5" /> en la barra inferior de Safari.
                                                </p>
                                            </div>
                                            <div className="flex items-start gap-2.5">
                                                <span className="w-6 h-6 rounded-full bg-indigo-700 text-white font-black flex items-center justify-center shrink-0 text-[11px]">
                                                    2
                                                </span>
                                                <p className="leading-relaxed">
                                                    Desliza y selecciona{" "}
                                                    <strong className="inline-flex items-center gap-1">
                                                        <PlusSquare className="w-3.5 h-3.5 text-indigo-700" />
                                                        Agregar a inicio
                                                    </strong>
                                                    , luego toca <strong>Agregar</strong>.
                                                </p>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 space-y-3 text-xs text-slate-800">
                                            <p className="font-black text-sm text-indigo-900">
                                                Sigue estos 2 pasos rápidos:
                                            </p>
                                            <div className="flex items-start gap-2.5">
                                                <span className="w-6 h-6 rounded-full bg-indigo-700 text-white font-black flex items-center justify-center shrink-0 text-[11px]">
                                                    1
                                                </span>
                                                <p className="leading-relaxed">
                                                    Toca el menú de <strong>3 puntos</strong>{" "}
                                                    <MoreVertical className="w-3.5 h-3.5 inline text-indigo-700 -mt-0.5" /> del navegador (en la esquina superior o inferior derecha).
                                                </p>
                                            </div>
                                            <div className="flex items-start gap-2.5">
                                                <span className="w-6 h-6 rounded-full bg-indigo-700 text-white font-black flex items-center justify-center shrink-0 text-[11px]">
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
                                            className="flex-1 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
                                        >
                                            Ya lo agregué ✓
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleDismiss}
                                            className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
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
                                        className="w-full py-3.5 px-5 bg-indigo-700 hover:bg-indigo-800 active:scale-[0.99] disabled:opacity-70 text-white font-black text-sm rounded-2xl shadow-lg shadow-indigo-700/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
                                    >
                                        <Download className="w-4 h-4" />
                                        {installing
                                            ? "Agregando a tu pantalla..."
                                            : "SÍ, AGREGAR A MI PANTALLA"}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleDismiss}
                                        className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                                    >
                                        Ahora no, continuar al ingreso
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
