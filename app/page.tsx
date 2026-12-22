"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth";
import {
    AlertTriangle, BarChart2, FileText, ExternalLink, Users,
    ClipboardCheck, Siren, Activity as ActivityIcon,
    ShieldCheck, Settings, Leaf, BookOpen,
    Truck, GraduationCap, Search, ClipboardList, FileSignature, Stethoscope,
    HardHat, Recycle, ShoppingCart, Scale, LifeBuoy, TrendingDown,
    ClipboardSignature, Calendar, Archive, Target
} from "lucide-react";

type ToolItem = {
    name: string;
    href: string;
    icon: any;
    color: string;
    adminOnly?: boolean;
};

const tools: { category: string; items: ToolItem[] }[] = [
    {
        category: "Principal",
        items: [
            { name: "Dashboard", href: "/dashboard", icon: BarChart2, color: "text-sky-400" },
            { name: "Programa Anual", href: "/program", icon: Calendar, color: "text-emerald-400" },
            { name: "Objetivos del Año", href: "/objetivos", icon: Target, color: "text-amber-400" },
        ]
    },
    {
        category: "Seguridad",
        items: [
            { name: "Control HHC", href: "/analytics", icon: GraduationCap, color: "text-yellow-500" },
            { name: "Portal Formación", href: "/formacion-virtual", icon: BookOpen, color: "text-indigo-400" },
            { name: "Admin Formación", href: "/admin/formacion-virtual", icon: Settings, color: "text-indigo-500", adminOnly: true },
            { name: "Control de Inspección", href: "/inspections", icon: Search, color: "text-cyan-500" },
            { name: "Control de ATS", href: "/ats", icon: ClipboardList, color: "text-amber-500" },
            { name: "Control de PETAR", href: "/petar", icon: FileSignature, color: "text-red-500" },
            { name: "Control de EPP", href: "/epp", icon: HardHat, color: "text-blue-500" },
            { name: "Control de Tarjeta TOP", href: "/reporte-ac", icon: AlertTriangle, color: "text-orange-500" },
            { name: "Control de Accidentes", href: "/accidentes", icon: Siren, color: "text-red-500" },
            { name: "Control de SCTR", href: "/sctr", icon: ShieldCheck, color: "text-emerald-500" },
            { name: "Control SCSST", href: "/scsst", icon: Users, color: "text-purple-500" },
            { name: "Control de RISSTMA", href: "/risstma", icon: BookOpen, color: "text-indigo-500" },
            { name: "Control Simulacro", href: "/simulacro", icon: Siren, color: "text-orange-400" },
            { name: "Control de Documentos de Gestión", href: "/desvio", icon: FileText, color: "text-fuchsia-500" },
        ]
    },
    {
        category: "Salud",
        items: [
            { name: "Control de EMO", href: "/evidence", icon: Stethoscope, color: "text-rose-500" },
            { name: "Monitoreo Ocupacional", href: "/monitoreos", icon: ActivityIcon, color: "text-rose-400" },
            { name: "Control de Brigadistas", href: "/brigadistas", icon: LifeBuoy, color: "text-sky-500" },
        ]
    },
    {
        category: "Medio Ambiente",
        items: [
            { name: "Control de Fotos PMA", href: "/pma", icon: Leaf, color: "text-emerald-500" },
            { name: "Pesaje de Residuos", href: "/residuos", icon: Scale, color: "text-teal-500" },
            { name: "Gestión de Residuos", href: "/gestion-residuos", icon: Archive, color: "text-emerald-500" },
            { name: "Control de Manifiestos", href: "/manifiesto", icon: Recycle, color: "text-lime-500" },
            { name: "Aut. Áreas Aux.", href: "/autorizaciones-auxiliares", icon: FileSignature, color: "text-cyan-500" },
        ]
    },
    {
        category: "Informes y Gestión",
        items: [
            { name: "Doc. Gestión SSTMA", href: "/sstma-docs", icon: ClipboardCheck, color: "text-emerald-500" },
            { name: "Compras Locales", href: "/compras-locales", icon: ShoppingCart, color: "text-fuchsia-500" },
            { name: "Control de Informes", href: "/informes", icon: FileText, color: "text-violet-500" },
            { name: "Control de Accidentabilidad", href: "/reports", icon: TrendingDown, color: "text-pink-500" },
            { name: "Control de Actas de Superv.", href: "/actas-supervision", icon: ClipboardSignature, color: "text-pink-500" },
            { name: "Certificados de Equipo", href: "/equipment-certs", icon: Truck, color: "text-blue-500" },
            { name: "Comunicación con Cliente", href: "/cliente", icon: ExternalLink, color: "text-cyan-500" },
            { name: "Generador Dinámico", href: "/generador-informes", icon: FileText, color: "text-violet-400" },
            { name: "Generar Informe Word", href: "/monthly-report", icon: FileText, color: "text-emerald-500", adminOnly: true },
            { name: "Anexos OSITRAN", href: "/ositran-report", icon: FileText, color: "text-amber-500", adminOnly: true },
            { name: "Archivo Central SharePoint", href: "/export-center", icon: ExternalLink, color: "text-cyan-500", adminOnly: true },
            { name: "Auditoría / Actividad", href: "/auditoria", icon: ClipboardList, color: "text-indigo-400", adminOnly: true },
            { name: "Configuración Maestros", href: "/settings", icon: Settings, color: "text-pink-500", adminOnly: true },
        ]
    }
];

export default function RootPage() {
    const { user, activeYear } = useAuth();
    const isAdmin = user?.role === "developer" || user?.role === "manager";

    return (
        <div className="min-h-screen bg-slate-950 text-white p-6 pb-24">
            <div className="max-w-6xl mx-auto">
                <header className="mb-10 text-center md:text-left flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    <div>
                        <h1 className="text-3xl font-black bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent tracking-tighter mb-2">
                            Panel de Herramientas
                        </h1>
                        <p className="text-slate-400">Seleccione una herramienta para comenzar</p>
                    </div>
                    <div className="flex items-center justify-center md:justify-end gap-2">
                        <span className="text-xs font-bold px-3 py-1.5 rounded-full bg-slate-900 border border-slate-700 text-slate-300">
                            {user?.workspace || "Red Vial 6"}
                        </span>
                        <span className={`text-xs font-black px-3 py-1.5 rounded-full border ${
                            activeYear >= 2027
                                ? "bg-sky-500/20 text-sky-300 border-sky-500/40"
                                : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                        }`}>
                            Gestión {activeYear}
                        </span>
                    </div>
                </header>

                <div className="space-y-10">
                    {tools.map((section, idx) => {
                        const visibleItems = section.items.filter((item) => !item.adminOnly || isAdmin);
                        return (
                            <section key={idx}>
                                <h2 className="text-sm font-black text-slate-500 uppercase tracking-widest mb-4">
                                    {section.category}
                                </h2>
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
                                    {visibleItems.map((item, itemIdx) => (
                                        <Link
                                            key={itemIdx}
                                            href={item.href}
                                            prefetch={true}
                                            className="flex flex-col items-center justify-center gap-2 sm:gap-3 p-3 sm:p-4 bg-slate-900 border border-slate-800 rounded-2xl hover:bg-slate-800 hover:border-emerald-500/50 transition-all group shadow-sm text-center"
                                        >
                                            <div className={`p-2.5 sm:p-3 bg-slate-950 rounded-xl group-hover:scale-110 transition-transform ${item.color}`}>
                                                <item.icon className="w-5 h-5 sm:w-6 sm:h-6" />
                                            </div>
                                            <span className="text-[11px] sm:text-xs font-medium text-slate-300 group-hover:text-emerald-400 line-clamp-2 leading-tight px-1">
                                                {item.name}
                                            </span>
                                        </Link>
                                    ))}
                                </div>
                            </section>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
