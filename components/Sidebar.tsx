"use client";

import Link from 'next/link';
import {
    AlertTriangle,
    CheckSquare,
    BarChart2,
    FileText,
    ExternalLink,
    Users,
    ClipboardCheck,
    Siren,
    Activity as ActivityIcon,
    TrendingUp,
    ChevronDown,
    ChevronRight,
    Shield,
    ShieldCheck,
    Menu,
    X,
    Settings,
    Leaf,
    Clipboard,
    ArrowUpRight,
    BookOpen,
    Trash2,
    Truck,
    GraduationCap,
    Search,
    ClipboardList,
    FileSignature,
    Stethoscope,
    HardHat,
    Recycle,
    GitBranch,
    ShoppingCart,
    Scale,
    LifeBuoy,
    TrendingDown,
    ClipboardSignature,
    Calendar,
    Archive,
    ThumbsDown,
    Target
} from 'lucide-react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { getAvailableWorkspaces, syncMasterLocationsToServer, getMasterLocationsPayload } from '@/lib/locations';
import NetworkHealthWidget from '@/components/dashboard/NetworkHealthWidget';
import PlatformQrModal from '@/components/PlatformQrModal';

export default function Sidebar() {
    const { user, activeYear, showPreviousYear, switchWorkspace, switchYear, toggleShowPreviousYear } = useAuth();
    const pathname = usePathname();
    const searchParams = useSearchParams();

    const [currentWorkspaces, setCurrentWorkspaces] = useState<string[]>([]);

    useEffect(() => {
        const updateWs = () => setCurrentWorkspaces(getAvailableWorkspaces());
        updateWs();
        syncMasterLocationsToServer();
        window.addEventListener('ssoma_workspaces_updated', updateWs);
        return () => window.removeEventListener('ssoma_workspaces_updated', updateWs);
    }, []);

    const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({
        security: true,
        health: true,
        environment: true
    });

    if (pathname?.startsWith('/levantamiento')) {
        return null;
    }

    const [isMobileOpen, setIsMobileOpen] = useState(false);
    const [alerts, setAlerts] = useState<Record<string, boolean>>({});

    useEffect(() => {
        setIsMobileOpen(false);
        // Only fetch alerts once on load/navigation
        if (pathname !== '/login') {
            fetch('/api/check-missing-month-data')
                .then(res => res.json())
                .then(data => {
                    if (data.success && data.alerts) setAlerts(data.alerts);
                })
                .catch(err => console.error("Error fetching alerts", err));
        }
    }, [pathname, searchParams]);

    // Ocultar Sidebar en login, rutas públicas, carné QR y portal de formación (modo enlace público o sin sesión)
    if (
        pathname === '/login' ||
        pathname.startsWith('/public') ||
        pathname.startsWith('/licencia') ||
        (pathname.startsWith('/formacion-virtual') && (!user || searchParams.get('public') === '1'))
    ) return null;

    const activeSection = searchParams.get('section');
    const activeView = searchParams.get('view');

    const toggleMenu = (key: string) => {
        setOpenMenus(prev => ({ ...prev, [key]: !prev[key] }));
    };


    return (
        <>
            {/* Mobile Toggle Button */}
            <button
                onClick={() => setIsMobileOpen(!isMobileOpen)}
                className="md:hidden fixed top-3 left-3 z-[90] p-2 bg-slate-900 text-emerald-400 rounded-lg border border-emerald-500/30 shadow-lg hover:bg-slate-800 transition-colors"
            >
                {isMobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>

            {/* Overlay for Mobile */}
            {isMobileOpen && (
                <div
                    className="fixed inset-0 bg-black/70 backdrop-blur-md z-[80] md:hidden"
                    onClick={() => setIsMobileOpen(false)}
                />
            )}

            <aside className={`
                w-64 bg-slate-950 border-r border-slate-800 h-screen 
                flex flex-col text-slate-300 z-[85]
                fixed top-0 left-0 transition-transform duration-300 ease-in-out
                md:translate-x-0 md:sticky md:z-30
                ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'}
            `}>
                <div className="p-6 border-b border-slate-800">
                    <Link href="/" className="flex items-center gap-2 mb-1 hover:opacity-80 transition-opacity">
                        <Shield size={24} className="text-emerald-500" />
                        <h1 className="text-xl font-black bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent tracking-tighter">
                            DASHBOARD SSOMA
                        </h1>
                    </Link>
                    <p className="text-[10px] text-slate-500 uppercase tracking-[0.2em] font-black">Sistema de Gestión</p>

                    {/* Botón QR, Enlace e Instalación de Plataforma SSOMA (PC / Celular) */}
                    <PlatformQrModal />

                    {/* Consumo de Red Compacto */}
                    <NetworkHealthWidget />

                    {/* Selector de Proyecto Multi-Tenant */}
                    <div className="mt-4 pt-3 border-t border-slate-800">
                        <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 mb-1.5">
                            <span className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                                PROYECTO ACTIVO
                            </span>
                            <span className="text-[9px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded font-mono font-bold">
                                {user?.role ? user.role.toUpperCase() : 'SELECCIÓN'}
                            </span>
                        </div>

                        <select
                            value={user?.workspace || 'Red Vial 6'}
                            onChange={(e) => switchWorkspace?.(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-700 hover:border-emerald-500 text-xs text-white rounded-lg px-2.5 py-2 font-bold transition-all outline-none cursor-pointer shadow-inner focus:ring-1 focus:ring-emerald-500"
                            title="Cambiar de Proyecto Activo"
                        >
                            {(currentWorkspaces.length > 0 ? currentWorkspaces : ['Red Vial 6', 'Longitudinal tramo 4']).map(ws => (
                                <option key={ws} value={ws} className="bg-slate-950 text-white py-1">
                                    {ws === 'Red Vial 6' ? '🏗️ Red Vial 6' : ws === 'Longitudinal tramo 4' ? '🛣️ Longitudinal tramo 4' : `📁 ${ws}`}
                                </option>
                            ))}
                        </select>

                        {/* Selector Global de Año de Gestión */}
                        <div className="mt-3">
                            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 mb-1.5">
                                <span className="flex items-center gap-1.5">
                                    <Calendar size={11} className={activeYear >= 2027 ? "text-sky-400" : "text-emerald-400"} />
                                    AÑO DE GESTIÓN
                                </span>
                                <span className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-bold border ${
                                    activeYear >= 2027
                                        ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
                                        : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                }`}>
                                    {activeYear >= 2027 ? 'NUEVO AÑO' : 'VIGENTE'}
                                </span>
                            </div>
                            <select
                                value={activeYear}
                                onChange={(e) => switchYear?.(Number(e.target.value))}
                                className={`w-full bg-slate-900 border text-xs text-white rounded-lg px-2.5 py-2 font-bold transition-all outline-none cursor-pointer shadow-inner focus:ring-1 ${
                                    activeYear >= 2027
                                        ? "border-sky-500/60 hover:border-sky-400 focus:ring-sky-500"
                                        : "border-slate-700 hover:border-emerald-500 focus:ring-emerald-500"
                                }`}
                                title="Cambiar el Año de Gestión en toda la plataforma"
                            >
                                <option value={2026} className="bg-slate-950 text-white py-1">📅 Año 2026 (Actual)</option>
                                <option value={2027} className="bg-slate-950 text-white py-1">🗓️ Año 2027 (Planificación)</option>
                                <option value={2028} className="bg-slate-950 text-white py-1">🗓️ Año 2028</option>
                            </select>

                            {activeYear >= 2027 && (
                                <button
                                    type="button"
                                    onClick={() => toggleShowPreviousYear?.()}
                                    className={`mt-2 w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-bold border transition-all ${
                                        showPreviousYear
                                            ? "bg-amber-500/20 text-amber-300 border-amber-500/50 hover:bg-amber-500/30"
                                            : "bg-slate-900/80 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700"
                                    }`}
                                    title={`Mostrar u ocultar información de referencia del año ${activeYear - 1}`}
                                >
                                    <span>{showPreviousYear ? `⚠️ Viendo ref. ${activeYear - 1}` : `👁️ Consultar año ${activeYear - 1}`}</span>
                                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                                        showPreviousYear ? "bg-amber-500 text-slate-950" : "bg-slate-800 text-slate-400"
                                    }`}>
                                        {showPreviousYear ? "ON" : "OFF"}
                                    </span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                <nav className="flex-1 p-4 space-y-2 overflow-y-auto scrollbar-hide">


                    {/* PRINCIPAL */}
                    <div className="space-y-1 mb-2">
                        <div className="px-3 py-2">
                            <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">Principal</span>
                        </div>
                        <SidebarItem
                            icon={<div className="p-1 bg-emerald-500/20 rounded"><ShieldCheck size={16} className="text-emerald-400" /></div>}
                            label="Panel de Herramientas"
                            href="/"
                            active={pathname === '/'}
                        />
                        <SidebarItem
                            icon={<BarChart2 size={16} className="text-sky-400" />}
                            label="Dashboard"
                            href="/dashboard"
                            active={pathname === '/dashboard'}
                        />
                        <SidebarItem icon={<Calendar size={16} className="text-emerald-400" />} label="Programa Anual" href="/program" active={pathname === '/program'} />
                        <SidebarItem icon={<Target size={16} className="text-amber-400" />} label="Objetivos del Año" href="/objetivos" active={pathname === '/objetivos'} />
                        
                        {process.env.NODE_ENV === 'development' && (
                            <button 
                                onClick={async () => {
                                    alert('Enviando actualizacion a Vercel. Por favor espere...');
                                    try {
                                        const payload = getMasterLocationsPayload();
                                        const res = await fetch('/api/deploy', {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify(payload)
                                        });
                                        const data = await res.json();
                                        if (data.success) {
                                            alert(data.message || 'Exito: Los cambios han sido enviados a Vercel. Tardara unos minutos en reflejarse publicamente.');
                                        } else {
                                            alert('Error al actualizar: ' + data.error);
                                        }
                                    } catch (e) {
                                        alert('Error de red al intentar actualizar.');
                                    }
                                }}
                                className="w-full text-left"
                            >
                                <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 text-slate-400 hover:text-white hover:bg-slate-800/50 group">
                                    <div className="text-yellow-400 group-hover:text-yellow-300 group-hover:scale-110 transition-transform">
                                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                                    </div>
                                    <span className="font-medium text-xs">Actualizar Vercel</span>
                                </div>
                            </button>
                        )}
                    </div>

                    {/* SEGURIDAD */}
                    <div className="space-y-1 pt-2 border-t border-slate-800">
                        <div className="px-3 py-2">
                            <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">Seguridad</span>
                        </div>
                        <SidebarItem hasAlert={alerts['/analytics']} icon={<GraduationCap size={16} className="text-yellow-500 group-hover:text-yellow-300 transition-colors" />} label="Control HHC" href="/analytics" active={pathname === '/analytics'} />
                        <SidebarItem icon={<BookOpen size={16} className="text-indigo-400 group-hover:text-indigo-300 transition-colors" />} label="Portal Formación" href="/formacion-virtual" active={pathname.startsWith('/formacion-virtual')} />
                        {(user?.role === 'developer' || user?.role === 'manager') && (
                            <SidebarItem icon={<Settings size={16} className="text-indigo-600 group-hover:text-indigo-400 transition-colors" />} label="Admin Formación" href="/admin/formacion-virtual" active={pathname === '/admin/formacion-virtual'} />
                        )}
                        <SidebarItem hasAlert={alerts['/inspections']} icon={<Search size={16} className="text-cyan-500 group-hover:text-cyan-300 transition-colors" />} label="Control de Inspección" href="/inspections" active={pathname === '/inspections'} />

                        <SidebarItem hasAlert={alerts['/ats']} icon={<ClipboardList size={16} className="text-amber-500 group-hover:text-amber-300 transition-colors" />} label="Control de ATS" href="/ats" active={pathname === '/ats'} />
                        <SidebarItem hasAlert={alerts['/petar']} icon={<FileSignature size={16} className="text-red-500 group-hover:text-red-300 transition-colors" />} label="Control de PETAR" href="/petar" active={pathname === '/petar'} />
                        <SidebarItem hasAlert={alerts['/epp']} icon={<HardHat size={16} className="text-blue-500 group-hover:text-blue-300 transition-colors" />} label="Control de EPP" href="/epp" active={pathname === '/epp'} />
                        <SidebarItem hasAlert={alerts['/reporte-ac']} icon={<AlertTriangle size={16} className="text-orange-500 group-hover:text-orange-300 transition-colors" />} label="Control de Tarjeta TOP" href="/reporte-ac" active={pathname === '/reporte-ac'} />
                        <SidebarItem hasAlert={alerts['/accidentes']} icon={<Siren size={16} className="text-red-500 group-hover:text-red-300 transition-colors" />} label="Control de Accidentes" href="/accidentes" active={pathname === '/accidentes'} />
                        <SidebarItem hasAlert={alerts['/sctr']} icon={<ShieldCheck size={16} className="text-emerald-500" />} label="Control de SCTR" href="/sctr" active={pathname === '/sctr'} />
                        <SidebarItem hasAlert={alerts['/scsst']} icon={<Users size={16} className="text-purple-500 group-hover:text-purple-300 transition-colors" />} label="Control SCSST" href="/scsst" active={pathname === '/scsst'} />
                        <SidebarItem hasAlert={alerts['/risstma']} icon={<BookOpen size={16} className="text-indigo-500 group-hover:text-indigo-300 transition-colors" />} label="Control de RISSTMA" href="/risstma" active={pathname === '/risstma'} />
                        <SidebarItem hasAlert={alerts['/simulacro']} icon={<Siren size={16} className="text-orange-400 group-hover:text-orange-300 transition-colors" />} label="Control Simulacro" href="/simulacro" active={pathname === '/simulacro'} />
                        <SidebarItem hasAlert={alerts['/desvio']} icon={<FileText size={16} className="text-fuchsia-500 group-hover:text-fuchsia-300 transition-colors" />} label="Control de Documentos de Gestión" href="/desvio" active={pathname === '/desvio'} />
                    </div>

                    {/* SALUD */}
                    <div className="space-y-1 pt-2 border-t border-slate-800">
                        <div className="px-3 py-2">
                            <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">Salud</span>
                        </div>
                        <SidebarItem hasAlert={alerts['/evidence']} icon={<Stethoscope size={16} className="text-rose-500 group-hover:text-rose-300 transition-colors" />} label="Control de EMO" href="/evidence" active={pathname === '/evidence'} />
                        <SidebarItem hasAlert={alerts['/monitoreos']} icon={<ActivityIcon size={16} className="text-rose-400" />} label="Monitoreo Ocupacional" href="/monitoreos" active={pathname === '/monitoreos'} />
                        <SidebarItem hasAlert={alerts['/brigadistas']} icon={<LifeBuoy size={16} className="text-sky-500 group-hover:text-sky-300 transition-colors" />} label="Control de Brigadistas" href="/brigadistas" active={pathname === '/brigadistas'} />
                    </div>

                    {/* MEDIO AMBIENTE */}
                    <div className="space-y-1 pt-2 border-t border-slate-800">
                        <div className="px-3 py-2">
                            <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">Medio Ambiente</span>
                        </div>
                        <SidebarItem hasAlert={alerts['/pma']} icon={<Leaf size={16} className="text-emerald-500 group-hover:text-emerald-300 transition-colors" />} label="Control de Fotos PMA" href="/pma" active={pathname === '/pma'} />
                        <SidebarItem hasAlert={alerts['/residuos']} icon={<Scale size={16} className="text-teal-500 group-hover:text-teal-300 transition-colors" />} label="Pesaje de Residuos" href="/residuos" active={pathname === '/residuos'} />
                        <SidebarItem hasAlert={alerts['/gestion-residuos']} icon={<Archive size={16} className="text-emerald-500 group-hover:text-emerald-300 transition-colors" />} label="Control de Certificados RRSS" href="/gestion-residuos" active={pathname === '/gestion-residuos'} />
                        <SidebarItem hasAlert={alerts['/manifiesto']} icon={<Recycle size={16} className="text-lime-500 group-hover:text-lime-300 transition-colors" />} label="Control de Manifiestos de RRPP" href="/manifiesto" active={pathname === '/manifiesto'} />
                        <SidebarItem hasAlert={alerts['/autorizaciones-auxiliares']} icon={<FileSignature size={16} className="text-cyan-500 group-hover:text-cyan-300 transition-colors" />} label="Aut. Áreas Aux." href="/autorizaciones-auxiliares" active={pathname === '/autorizaciones-auxiliares'} />
                    </div>

                    {/* INFORMES Y OTROS */}
                    <div className="space-y-1 pt-2 border-t border-slate-800 mb-4">
                        <div className="px-3 py-2">
                            <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">Informes y Gestión</span>
                        </div>
                        <SidebarItem hasAlert={alerts['/sstma-docs']} icon={<ClipboardCheck size={16} className="text-emerald-500 group-hover:text-emerald-300 transition-colors" />} label="Doc. Gestión SSTMA" href="/sstma-docs" active={pathname === '/sstma-docs'} />
                        <SidebarItem hasAlert={alerts['/compras-locales']} icon={<ShoppingCart size={16} className="text-fuchsia-500 group-hover:text-fuchsia-300 transition-colors" />} label="Compras Locales" href="/compras-locales" active={pathname === '/compras-locales'} />
                        <SidebarItem hasAlert={alerts['/informes']} icon={<FileText size={16} className="text-violet-500 group-hover:text-violet-300 transition-colors" />} label="Control de Informes" href="/informes" active={pathname === '/informes'} />
                        <SidebarItem hasAlert={alerts['/reports']} icon={<TrendingDown size={16} className="text-pink-500 group-hover:text-pink-300 transition-colors" />} label="Control de Accidentabilidad" href="/reports" active={pathname === '/reports'} />
                        <SidebarItem hasAlert={alerts['/actas-supervision']} icon={<ClipboardSignature size={16} className="text-pink-500 group-hover:text-pink-300 transition-colors" />} label="Control de Actas de Superv." href="/actas-supervision" active={pathname === '/actas-supervision'} />
                        <SidebarItem hasAlert={alerts['/equipment-certs']} icon={<Truck size={16} className="text-blue-500" />} label="Certificados de Equipo" href="/equipment-certs" active={pathname === '/equipment-certs'} />
                        <SidebarItem hasAlert={alerts['/cliente']} icon={<ExternalLink size={16} className="text-cyan-500" />} label="Comunicación con Cliente" href="/cliente" active={pathname === '/cliente'} />
                        <SidebarItem icon={<FileText size={16} className="text-violet-400" />} label="🪄 Generador Dinámico" href="/generador-informes" active={pathname === '/generador-informes'} />
                        {(user?.role === 'developer' || user?.role === 'manager') && (
                            <>
                                <SidebarItem icon={<FileText size={16} className="text-emerald-500" />} label="Generar Informe Word" href="/monthly-report" active={pathname === '/monthly-report'} />
                                <SidebarItem icon={<FileText size={16} className="text-amber-500" />} label="Anexos OSITRAN" href="/ositran-report" active={pathname === '/ositran-report'} />
                                <SidebarItem icon={<ExternalLink size={16} className="text-cyan-500" />} label="Archivo Central SharePoint" href="/export-center" active={pathname === '/export-center'} />
                                <SidebarItem icon={<ClipboardList size={16} className="text-indigo-400" />} label="Auditoría / Actividad" href="/auditoria" active={pathname === '/auditoria'} />
                                {(user?.role === 'developer' || user?.role === 'manager') && (
                                    <SidebarItem icon={<Settings size={16} className="text-pink-500" />} label="Configuración Maestros" href="/settings" active={pathname === '/settings'} />
                                )}
                            </>
                        )}
                    </div>
                </nav>

                {/* Footer con Creditos Premium */}
                <div className="p-4 border-t border-slate-800 bg-slate-950/50">
                    <div className="relative group">
                        <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/20 to-teal-500/20 rounded-lg blur opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                        <div className="relative border border-slate-800 bg-slate-900 rounded-lg p-3 flex items-center gap-3 transition-colors group-hover:border-emerald-500/30">
                            <div className="h-8 w-8 rounded bg-gradient-to-br from-slate-800 to-slate-900 flex items-center justify-center border border-slate-700 shadow-inner">
                                <ShieldCheck size={16} className="text-emerald-500/80" />
                            </div>
                            <div className="flex flex-col">
                                <span className="text-[9px] text-slate-500 uppercase font-bold tracking-wider leading-tight">Desarrollado por</span>
                                <span className="text-[10px] text-emerald-400 font-bold tracking-tight leading-tight">Jose Luis Cancino Tueros</span>
                                <span className="text-[10px] text-green-500 font-bold font-mono mt-0.5">v2026.5.07 - ASSISTANT v1.2 & EPP UI</span>
                            </div>
                        </div>
                    </div>
                </div>
            </aside>
        </>
    );
}

function SidebarItem({ icon, label, href, active, hasAlert }: { icon: React.ReactNode, label: string, href: string, active?: boolean, hasAlert?: boolean }) {
    return (
        <Link
            href={href}
            className={`
                flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group
                ${active
                    ? 'bg-emerald-500/10 text-emerald-400 shadow-[0_0_20px_-5px_rgba(16,185,129,0.3)] border border-emerald-500/20'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 hover:pl-4 border border-transparent'
                }
            `}
        >
            <div className={`transition-transform duration-200 ${active ? 'scale-110' : 'group-hover:scale-110'}`}>
                {icon}
            </div>
            {label}
            {hasAlert && (
                <div className="ml-auto flex items-center justify-center w-6 h-6 bg-red-500/20 border border-red-500/50 rounded-full animate-pulse shadow-[0_0_12px_rgba(239,68,68,0.6)]" title="Falta información de este mes">
                    <ThumbsDown size={12} className="text-red-500" strokeWidth={3} />
                </div>
            )}
            {active && !hasAlert && (
                <div className="ml-auto w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)] animate-pulse" />
            )}
        </Link>
    );
}

