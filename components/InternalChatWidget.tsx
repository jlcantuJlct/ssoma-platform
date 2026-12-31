"use client";

import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X, Send, Image as ImageIcon, Check, CheckCheck, Loader2, MessageCircle } from "lucide-react";

export interface ChatPeer {
    username: string;
    name: string;
    role?: string;
}

export interface ChatMessage {
    id: number;
    sender_username: string;
    sender_name: string;
    recipient_username: string;
    recipient_name: string;
    message: string;
    image_url?: string;
    is_read?: number | boolean;
    created_at?: string;
}

interface InternalChatWidgetProps {
    currentUser: { username: string; name: string };
    activePeer: ChatPeer | null;
    isPeerOnline: boolean;
    peerLocation?: string;
    onClose: () => void;
    onConversationRead: (peerUsername: string) => void;
    getAvatarColor: (name: string) => string;
}

async function compressImageToDataUrl(file: File, maxDim = 1280, quality = 0.82): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("No se pudo leer la imagen"));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error("Archivo de imagen inválido"));
            img.onload = () => {
                let { width, height } = img;
                if (width > maxDim || height > maxDim) {
                    if (width >= height) {
                        height = Math.round((height * maxDim) / width);
                        width = maxDim;
                    } else {
                        width = Math.round((width * maxDim) / height);
                        height = maxDim;
                    }
                }
                const canvas = document.createElement("canvas");
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext("2d");
                if (!ctx) return reject(new Error("Canvas no disponible"));
                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL("image/jpeg", quality));
            };
            img.src = String(reader.result || "");
        };
        reader.readAsDataURL(file);
    });
}

export function playNotificationChime() {
    try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
    } catch {
        // Ignore audio autoplay restrictions
    }
}

export default function InternalChatWidget({
    currentUser,
    activePeer,
    isPeerOnline,
    peerLocation,
    onClose,
    onConversationRead,
    getAvatarColor,
}: InternalChatWidgetProps) {
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [loading, setLoading] = useState(false);
    const [text, setText] = useState("");
    const [pendingImage, setPendingImage] = useState<string | null>(null);
    const [sending, setSending] = useState(false);
    const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

    const messagesEndRef = useRef<HTMLDivElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const prevMsgCountRef = useRef<number>(0);

    const scrollToBottom = (smooth = true) => {
        setTimeout(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto" });
        }, 40);
    };

    const fetchConversation = async (isInitial = false) => {
        if (!activePeer) return;
        if (isInitial) setLoading(true);
        try {
            const res = await fetch(
                `/api/internal-chat?username=${encodeURIComponent(currentUser.username)}&peer=${encodeURIComponent(activePeer.username)}&_t=${Date.now()}`,
                { cache: "no-store" }
            );
            const data = await res.json();
            if (data.success && Array.isArray(data.messages)) {
                setMessages(data.messages);
                onConversationRead(activePeer.username);
                if (isInitial || data.messages.length > prevMsgCountRef.current) {
                    scrollToBottom(!isInitial);
                }
                prevMsgCountRef.current = data.messages.length;
            }
        } catch (err) {
            console.error("Error fetching chat conversation:", err);
        } finally {
            if (isInitial) setLoading(false);
        }
    };

    useEffect(() => {
        if (!activePeer) return;
        prevMsgCountRef.current = 0;
        setMessages([]);
        setText("");
        setPendingImage(null);
        fetchConversation(true);

        const interval = setInterval(() => {
            if (!document.hidden) fetchConversation(false);
        }, 3500);

        return () => clearInterval(interval);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activePeer?.username, currentUser.username]);

    const handleSelectImage = async (file: File | null | undefined) => {
        if (!file) return;
        if (!file.type.startsWith("image/")) {
            alert("Por favor selecciona un archivo de imagen (JPG, PNG, etc.).");
            return;
        }
        try {
            const compressed = await compressImageToDataUrl(file);
            setPendingImage(compressed);
        } catch (err: any) {
            alert(err?.message || "No se pudo procesar la imagen.");
        }
    };

    const handlePaste = async (e: React.ClipboardEvent<HTMLInputElement>) => {
        const items = e.clipboardData?.items;
        if (!items) return;
        for (const item of Array.from(items)) {
            if (item.type.startsWith("image/")) {
                const file = item.getAsFile();
                if (file) {
                    e.preventDefault();
                    await handleSelectImage(file);
                    break;
                }
            }
        }
    };

    const handleSend = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!activePeer || sending) return;
        const trimmed = text.trim();
        if (!trimmed && !pendingImage) return;

        setSending(true);
        try {
            const res = await fetch("/api/internal-chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    senderUsername: currentUser.username,
                    senderName: currentUser.name,
                    recipientUsername: activePeer.username,
                    recipientName: activePeer.name,
                    message: trimmed,
                    imageBase64: pendingImage || "",
                }),
            });
            const data = await res.json();
            if (data.success && data.record) {
                setMessages((prev) => [...prev, data.record]);
                prevMsgCountRef.current += 1;
                setText("");
                setPendingImage(null);
                scrollToBottom(true);
            } else {
                alert(data.error || "No se pudo enviar el mensaje.");
            }
        } catch (err) {
            console.error("Error sending chat message:", err);
            alert("Error de conexión al enviar el mensaje.");
        } finally {
            setSending(false);
        }
    };

    if (!activePeer || typeof document === "undefined") return null;

    const peerInitials = activePeer.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .substring(0, 2);
    const gradient = getAvatarColor(activePeer.name);

    return createPortal(
        <>
            <div className="fixed bottom-3 right-3 sm:bottom-5 sm:right-20 z-[120] w-[calc(100vw-1.5rem)] sm:w-[370px] max-h-[82vh] bg-slate-900/95 backdrop-blur-xl border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200">
                {/* Header */}
                <div className="px-4 py-3 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${gradient} flex items-center justify-center text-xs font-black text-white relative shrink-0 shadow`}>
                            {peerInitials}
                            {isPeerOnline && (
                                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-400 rounded-full border-2 border-slate-950" />
                            )}
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs font-black text-white truncate">{activePeer.name}</p>
                            <p className="text-[10px] font-semibold truncate flex items-center gap-1">
                                <span className={isPeerOnline ? "text-emerald-400" : "text-slate-400"}>
                                    {isPeerOnline ? "En línea" : "Desconectado (recibirá al entrar)"}
                                </span>
                                {isPeerOnline && peerLocation && (
                                    <span className="text-slate-500">· {peerLocation}</span>
                                )}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
                        title="Cerrar chat"
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* Messages Area */}
                <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5 min-h-[260px] max-h-[380px] bg-slate-950/40">
                    <div className="text-center">
                        <span className="inline-block px-2.5 py-1 rounded-full bg-slate-900/90 border border-slate-800 text-[10px] text-slate-400 font-medium">
                            ⏱️ Los mensajes e imágenes se eliminan automáticamente después de 24 horas
                        </span>
                    </div>
                    {loading ? (
                        <div className="flex flex-col items-center justify-center py-12 text-slate-500 gap-2">
                            <Loader2 size={20} className="animate-spin text-emerald-400" />
                            <span className="text-[11px] font-semibold">Cargando conversación...</span>
                        </div>
                    ) : messages.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center text-slate-500 gap-2">
                            <div className="p-3 rounded-full bg-slate-800/60 border border-slate-700/50">
                                <MessageCircle size={22} className="text-emerald-400/70" />
                            </div>
                            <p className="text-xs font-semibold text-slate-400">Inicia la conversación con {activePeer.name.split(" ")[0]}</p>
                            <p className="text-[10px] text-slate-500 max-w-[230px]">
                                Puedes enviar mensajes de texto o adjuntar/pegar imágenes desde PC o teléfono.
                            </p>
                        </div>
                    ) : (
                        messages.map((m) => {
                            const isMine = m.sender_username === currentUser.username;
                            const isRead = m.is_read === 1 || m.is_read === true;
                            const timeLabel = m.created_at
                                ? new Date(m.created_at).toLocaleTimeString("es-PE", {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                  })
                                : "";

                            return (
                                <div key={m.id} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
                                    <div
                                        className={`max-w-[82%] rounded-2xl px-3 py-2 shadow-sm ${
                                            isMine
                                                ? "bg-emerald-600 text-white rounded-br-sm"
                                                : "bg-slate-800 text-slate-100 border border-slate-700/60 rounded-bl-sm"
                                        }`}
                                    >
                                        {m.image_url && (
                                            <button
                                                type="button"
                                                onClick={() => setLightboxUrl(m.image_url || null)}
                                                className="block mb-1.5 rounded-xl overflow-hidden border border-black/20 hover:opacity-95 transition-opacity"
                                                title="Ampliar imagen"
                                            >
                                                <img
                                                    src={m.image_url}
                                                    alt="Imagen adjunta"
                                                    className="max-h-48 max-w-full object-cover rounded-lg"
                                                />
                                            </button>
                                        )}
                                        {m.message && (
                                            <p className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                                                {m.message}
                                            </p>
                                        )}
                                        <div
                                            className={`mt-1 flex items-center justify-end gap-1 text-[9px] ${
                                                isMine ? "text-emerald-100/80" : "text-slate-400"
                                            }`}
                                        >
                                            <span>{timeLabel}</span>
                                            {isMine &&
                                                (isRead ? (
                                                    <CheckCheck size={12} className="text-sky-200" />
                                                ) : (
                                                    <Check size={12} className="text-emerald-100/70" />
                                                ))}
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                    <div ref={messagesEndRef} />
                </div>

                {/* Pending Image Preview */}
                {pendingImage && (
                    <div className="px-3.5 py-2 bg-slate-900 border-t border-slate-800 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                            <img
                                src={pendingImage}
                                alt="Vista previa"
                                className="h-12 w-12 object-cover rounded-lg border border-slate-700 shrink-0"
                            />
                            <span className="text-[11px] font-semibold text-emerald-300 truncate">
                                Imagen lista para enviar
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setPendingImage(null)}
                            className="p-1 rounded-lg bg-slate-800 text-slate-400 hover:text-red-400"
                            title="Quitar imagen"
                        >
                            <X size={14} />
                        </button>
                    </div>
                )}

                {/* Input Bar */}
                <form
                    onSubmit={handleSend}
                    className="p-2.5 bg-slate-950/90 border-t border-slate-800 flex items-center gap-2"
                >
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                            handleSelectImage(e.target.files?.[0]);
                            e.target.value = "";
                        }}
                    />
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={sending}
                        className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-emerald-400 transition-colors shrink-0 disabled:opacity-50"
                        title="Adjuntar imagen (o pega con Ctrl+V)"
                    >
                        <ImageIcon size={17} />
                    </button>
                    <input
                        type="text"
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onPaste={handlePaste}
                        placeholder="Escribe un mensaje o pega una imagen..."
                        disabled={sending}
                        className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 outline-none"
                    />
                    <button
                        type="submit"
                        disabled={sending || (!text.trim() && !pendingImage)}
                        className="p-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white transition-colors shrink-0"
                        title="Enviar"
                    >
                        {sending ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}
                    </button>
                </form>
            </div>

            {/* Full-screen Image Lightbox */}
            {lightboxUrl && (
                <div
                    className="fixed inset-0 z-[150] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => setLightboxUrl(null)}
                >
                    <button
                        type="button"
                        onClick={() => setLightboxUrl(null)}
                        className="absolute top-4 right-4 p-2 rounded-full bg-slate-900/90 text-white hover:bg-slate-800"
                    >
                        <X size={20} />
                    </button>
                    <img
                        src={lightboxUrl}
                        alt="Imagen ampliada"
                        className="max-h-[88vh] max-w-[92vw] object-contain rounded-xl shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    />
                </div>
            )}
        </>,
        document.body
    );
}
