"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, FileText, PlayCircle, Loader2, ExternalLink } from "lucide-react";

export default function WatchTrainingPage({ params }: { params: { id: string } }) {
    const router = useRouter();
    const [training, setTraining] = useState<any>(null);
    const [userName, setUserName] = useState("");

    useEffect(() => {
        const name = sessionStorage.getItem("vt_user_name");
        const dni = sessionStorage.getItem("vt_user_dni");
        if (!name || !dni) {
            router.push("/formacion-virtual");
            return;
        }
        setUserName(`${dni} - ${name}`);
        
        fetchTraining();
    }, [params.id]);

    const fetchTraining = async () => {
        try {
            const res = await fetch(`/api/virtual-training/${params.id}`);
            const data = await res.json();
            if (data.success) {
                setTraining(data.training);
            } else {
                alert(data.error);
                router.push("/formacion-virtual");
            }
        } catch (error) {
            console.error(error);
        }
    };

    // Extraer src si el administrador pegó un código <iframe> completo de SharePoint/OneDrive
    const normalizeRawVideoUrl = (rawUrl: string) => {
        const trimmed = String(rawUrl || "").trim();
        const iframeSrcMatch = trimmed.match(/<iframe[^>]+src=["']([^"']+)["']/i);
        return iframeSrcMatch ? iframeSrcMatch[1].trim() : trimmed;
    };

    // Extraer ID de YouTube
    const getYouTubeId = (url: string) => {
        const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
        const match = url.match(regExp);
        return (match && match[2].length === 11) ? match[2] : null;
    };

    // Extraer ID de Google Drive
    const getDriveId = (url: string) => {
        const match = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) || url.match(/id=([a-zA-Z0-9_-]+)/);
        return match ? match[1] : null;
    };

    // Detectar y normalizar enlaces de SharePoint / OneDrive corporativo (Microsoft 365 / Stream)
    const getSharePointEmbedUrl = (url: string): string | null => {
        const lower = url.toLowerCase();
        const isMs =
            lower.includes("sharepoint.com") ||
            lower.includes("onedrive.live.com") ||
            lower.includes("1drv.ms");
        if (!isMs) return null;

        // Si ya es una URL de embed oficial (embed.aspx, /embed?, action=embedview, nav=...)
        if (
            lower.includes("embed.aspx") ||
            lower.includes("onedrive.live.com/embed") ||
            lower.includes("action=embedview")
        ) {
            return url;
        }

        // Si es un enlace compartido estándar de SharePoint (:v:/g/... o :v:/s/...)
        if (lower.includes("sharepoint.com")) {
            const sep = url.includes("?") ? "&" : "?";
            return `${url}${sep}action=embedview`;
        }

        return url;
    };

    // Detectar enlace directo a archivo MP4 / WebM (Vercel Blob, Cloudflare R2, etc.)
    const isDirectVideoUrl = (url: string): boolean => {
        const lower = url.toLowerCase();
        return (
            /\.(mp4|webm|ogg)(\?.*)?$/i.test(lower) ||
            lower.includes("blob.vercel-storage.com")
        );
    };

    if (!training) return <div className="min-h-screen bg-slate-50 p-8 flex justify-center items-center"><Loader2 className="animate-spin text-indigo-600 w-8 h-8" /></div>;

    const cleanVideoUrl = normalizeRawVideoUrl(training.video_url || "");
    const cleanBackupUrl = normalizeRawVideoUrl(training.video_url_backup || "");
    const ytId = getYouTubeId(cleanVideoUrl);
    const driveId = getDriveId(cleanVideoUrl);
    const sharePointEmbedUrl = getSharePointEmbedUrl(cleanVideoUrl);
    const directVideo = !ytId && !driveId && !sharePointEmbedUrl && isDirectVideoUrl(cleanVideoUrl);
    const hasEmbeddedPlayer = Boolean(ytId || sharePointEmbedUrl || directVideo || driveId);
    const fallbackSharePointUrl = cleanBackupUrl || (sharePointEmbedUrl ? cleanVideoUrl : "");

    return (
        <div className="min-h-screen bg-slate-900 flex flex-col">
            <header className="bg-indigo-700 p-4 flex justify-between items-center text-white shadow-md">
                <button onClick={() => router.push("/formacion-virtual")} className="flex items-center text-indigo-200 hover:text-white transition-colors font-medium">
                    <ChevronLeft className="w-5 h-5 mr-1" /> Volver
                </button>
                <div className="font-black text-xl uppercase tracking-widest text-white drop-shadow-md">
                    SCHOOL SSOMA
                </div>
                <div className="text-sm text-indigo-200 font-medium">
                    <span className="hidden md:inline">Usuario: </span>{userName}
                </div>
            </header>

            <main className="flex-1 flex flex-col md:flex-row">
                <div className="flex-1 flex flex-col items-center justify-center bg-slate-950 p-4 md:p-8">
                    <h2 className="text-white text-2xl md:text-3xl font-bold mb-6 text-center text-slate-200">{training.title}</h2>
                    
                    {ytId ? (
                        <div className="w-full max-w-5xl flex flex-col items-center">
                            <div className="w-full aspect-video rounded-xl overflow-hidden shadow-2xl border border-slate-800 relative bg-black mb-4">
                                <iframe 
                                    className="w-full h-full absolute top-0 left-0"
                                    src={`https://www.youtube-nocookie.com/embed/${ytId}?rel=0&modestbranding=1&iv_load_policy=3`} 
                                    title="Capacitación"
                                    frameBorder="0" 
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
                                    allowFullScreen
                                ></iframe>
                            </div>
                        </div>
                    ) : sharePointEmbedUrl ? (
                        <div className="w-full max-w-5xl flex flex-col items-center">
                            <div className="w-full aspect-video rounded-xl overflow-hidden shadow-2xl border border-slate-800 relative bg-black mb-4">
                                <iframe
                                    className="w-full h-full absolute top-0 left-0"
                                    src={sharePointEmbedUrl}
                                    title="Capacitación (SharePoint / OneDrive)"
                                    frameBorder="0"
                                    allow="autoplay; fullscreen; encrypted-media"
                                    allowFullScreen
                                ></iframe>
                            </div>
                        </div>
                    ) : directVideo ? (
                        <div className="w-full max-w-5xl flex flex-col items-center">
                            <div className="w-full aspect-video rounded-xl overflow-hidden shadow-2xl border border-slate-800 relative bg-black mb-4">
                                <video
                                    className="w-full h-full object-contain bg-black"
                                    src={cleanVideoUrl}
                                    controls
                                    controlsList="nodownload"
                                    disablePictureInPicture
                                    playsInline
                                    onContextMenu={(e) => e.preventDefault()}
                                />
                            </div>
                        </div>
                    ) : driveId ? (
                        <div className="w-full max-w-5xl flex flex-col items-center">
                            <div className="w-full aspect-video rounded-xl overflow-hidden shadow-2xl border border-slate-800 relative bg-black mb-4">
                                <iframe 
                                    className="w-full h-full absolute top-0 left-0"
                                    src={`https://drive.google.com/file/d/${driveId}/preview`} 
                                    title="Capacitación (Google Drive)"
                                    frameBorder="0" 
                                    allow="autoplay" 
                                    allowFullScreen
                                ></iframe>
                            </div>
                            <p className="text-slate-400 text-sm text-center">
                                ¿Tienes problemas para ver el video? <br className="md:hidden" />
                                <a href={training.video_url} target="_blank" rel="noopener noreferrer" className="text-indigo-400 font-bold ml-2 hover:underline">
                                    Haz clic aquí para abrirlo en Google Drive
                                </a>
                            </p>
                        </div>
                    ) : cleanBackupUrl ? (
                        <div className="w-full max-w-2xl bg-slate-900 border border-emerald-500/40 p-8 rounded-2xl text-center shadow-2xl">
                            <PlayCircle className="w-16 h-16 mx-auto mb-4 text-emerald-400" />
                            <h3 className="text-white text-xl font-bold mb-2">Video disponible en SharePoint / OneDrive</h3>
                            <p className="text-slate-300 text-sm mb-6">
                                Haz clic en el botón para ver la capacitación en una nueva pestaña. Al terminar, regresa aquí para iniciar tu evaluación.
                            </p>
                            <a
                                href={cleanBackupUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6 py-3.5 rounded-xl shadow-lg shadow-emerald-900/40 transition-colors text-base"
                            >
                                <ExternalLink className="w-5 h-5" />
                                Abrir video en SharePoint / OneDrive
                            </a>
                        </div>
                    ) : (
                        <div className="text-white bg-slate-800 p-8 rounded-xl text-center">
                            <PlayCircle className="w-16 h-16 mx-auto mb-4 text-slate-500" />
                            <p>Video no compatible o enlace inválido.</p>
                            <a href={training.video_url} target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline mt-2 inline-block">Abrir en nueva pestaña</a>
                        </div>
                    )}

                    {hasEmbeddedPlayer && fallbackSharePointUrl && (
                        <div className="w-full max-w-5xl mt-3 bg-emerald-950/80 border border-emerald-500/50 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-lg">
                            <div className="text-center sm:text-left">
                                <p className="text-emerald-200 font-bold text-sm md:text-base">
                                    ¿No carga el video? Ábrelo en SharePoint / OneDrive
                                </p>
                                <p className="text-emerald-300/80 text-xs md:text-sm">
                                    Si estás en la red de la empresa o el reproductor no responde, usa este acceso directo.
                                </p>
                            </div>
                            <a
                                href={fallbackSharePointUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-5 py-3 rounded-xl shadow-md flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 text-sm md:text-base"
                            >
                                <ExternalLink className="w-5 h-5" />
                                Abrir en SharePoint / OneDrive
                            </a>
                        </div>
                    )}

                    <div className="mt-12 text-slate-500 text-xs font-semibold tracking-widest uppercase opacity-60">
                        Creador: JLCANTU
                    </div>
                </div>

                <div className="w-full md:w-80 bg-slate-900 border-t md:border-t-0 md:border-l border-slate-800 p-6 flex flex-col">
                    <div className="flex-1">
                        <h2 className="text-white font-bold text-xl mb-4">Instrucciones</h2>
                        <ul className="space-y-4 text-slate-400 text-sm">
                            <li className="flex items-start">
                                <span className="bg-slate-800 w-6 h-6 rounded-full flex items-center justify-center text-xs text-white mr-3 shrink-0">1</span>
                                Visualiza el video completo. Puedes retroceder o pausarlo si lo necesitas.
                            </li>
                            <li className="flex items-start">
                                <span className="bg-slate-800 w-6 h-6 rounded-full flex items-center justify-center text-xs text-white mr-3 shrink-0">2</span>
                                Tienes intentos ilimitados para aprobar. Puedes volver a ver el video las veces que quieras.
                            </li>
                            <li className="flex items-start">
                                <span className="bg-slate-800 w-6 h-6 rounded-full flex items-center justify-center text-xs text-white mr-3 shrink-0">3</span>
                                La evaluación consta de 10 preguntas aleatorias de un banco de preguntas (2 puntos cada una). Nota mínima aprobatoria: 16.
                            </li>
                        </ul>
                    </div>

                    <div className="pt-6 mt-6 border-t border-slate-800">
                        <button 
                            onClick={() => router.push(`/formacion-virtual/${params.id}/quiz`)}
                            className="w-full bg-indigo-600 text-white font-bold py-4 rounded-xl hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-900/50 flex justify-center items-center"
                        >
                            <FileText className="w-5 h-5 mr-2" />
                            Iniciar Evaluación
                        </button>
                    </div>
                </div>
            </main>
        </div>
    );
}
