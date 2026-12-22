import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Sidebar from "@/components/Sidebar";
import ErrorBoundary from "@/components/ErrorBoundary";
import AlertaBanner from "@/components/AlertaBanner";
import SSOMAAssistant from "@/components/SSOMAAssistant";
import OfflineSyncBanner from "@/components/OfflineSyncBanner";
import UserMenu from "@/components/UserMenu";
import ActivityTracker from "@/components/ActivityTracker";
import VoiceNavigator from "@/components/VoiceNavigator";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import YearContextBanner from "@/components/YearContextBanner";
export const dynamic = 'force-dynamic';

import { Providers } from "@/components/Providers";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "SSOMA Platform | Gestión Integral de Seguridad y Salud",
  description: "Plataforma corporativa para el seguimiento del programa anual de Seguridad, Salud Ocupacional y Medio Ambiente (SSOMA). Gestión de indicadores, inspecciones y cumplimiento normativo.",
  applicationName: "SSOMA Antigravity",
  keywords: ["SSOMA", "Seguridad", "Salud Ocupacional", "Medio Ambiente", "Gestión de Riesgos", "SCSST", "Dashboard"],
  robots: "index, follow",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon-192.png",
    apple: "/icon-192.png",
  },
  appleWebApp: {
    title: "TOP",
    statusBarStyle: "black-translucent",
    capable: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark">
      <body className={`${inter.className} min-h-screen bg-background flex`}>
        <Providers>
          <ServiceWorkerRegister />
          <ErrorBoundary>
            <ActivityTracker />
            <Sidebar />
            <main className="flex-1 overflow-y-auto h-screen relative bg-slate-950 pt-16 md:pt-0">
                <YearContextBanner />
                {children}
            </main>
            <AlertaBanner />
            <OfflineSyncBanner />
            <SSOMAAssistant />
            <UserMenu />
            <VoiceNavigator />
          </ErrorBoundary>
        </Providers>
      </body>
    </html>
  );
}

