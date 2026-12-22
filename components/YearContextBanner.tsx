"use client";

import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { AlertTriangle, Calendar, Eye, EyeOff } from "lucide-react";

export default function YearContextBanner() {
    const pathname = usePathname();
    const { activeYear, showPreviousYear, toggleShowPreviousYear } = useAuth();

    // No mostrar en rutas públicas o login
    if (
        !pathname ||
        pathname === "/login" ||
        pathname.startsWith("/public") ||
        pathname.startsWith("/licencia") ||
        pathname.startsWith("/formacion-virtual")
    ) {
        return null;
    }

    if (activeYear < 2027) return null;

    if (showPreviousYear) {
        return (
            <div className="sticky top-0 z-40 bg-amber-500 text-slate-950 px-4 py-2.5 border-b border-amber-600 shadow-md flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                        AVISO: Estás visualizando información histórica del <strong>año {activeYear - 1}</strong> como referencia. Esta información pertenece al año <strong>{activeYear - 1}</strong> y <strong>NO</strong> al año en curso (<strong>{activeYear}</strong>).
                    </span>
                </div>
                <button
                    type="button"
                    onClick={() => toggleShowPreviousYear(false)}
                    className="inline-flex items-center gap-1.5 bg-slate-950 text-amber-300 hover:bg-slate-800 px-3 py-1 rounded-lg font-black text-[11px] shrink-0 transition-colors"
                >
                    <EyeOff className="w-3.5 h-3.5" />
                    Ocultar {activeYear - 1} (Ver solo {activeYear})
                </button>
            </div>
        );
    }

    return (
        <div className="bg-sky-950/80 text-sky-200 px-4 py-1.5 border-b border-sky-800/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 font-semibold">
                <Calendar className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>
                    Año de Gestión activo: <strong className="text-white">{activeYear}</strong> — Mostrando únicamente registros e información del año <strong>{activeYear}</strong>.
                </span>
            </div>
            <button
                type="button"
                onClick={() => toggleShowPreviousYear(true)}
                className="inline-flex items-center gap-1 text-sky-300 hover:text-white underline font-bold"
            >
                <Eye className="w-3.5 h-3.5" />
                Consultar referencia de {activeYear - 1}
            </button>
        </div>
    );
}
