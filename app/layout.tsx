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
import PlatformInstallPrompt from "@/components/PlatformInstallPrompt";
import YearContextBanner from "@/components/YearContextBanner";
export const dynamic = 'force-dynamic';

import { Providers } from "@/components/Providers";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://ssoma-platform.vercel.app"),
  title: "SSOMA Platform | Gestión Integral de Seguridad y Salud",
  description: "Plataforma corporativa para el seguimiento del programa anual de Seguridad, Salud Ocupacional y Medio Ambiente (SSOMA). Gestión de indicadores, inspecciones y cumplimiento normativo.",
  applicationName: "SSOMA Platform",
  keywords: ["SSOMA", "Seguridad", "Salud Ocupacional", "Medio Ambiente", "Gestión de Riesgos", "SCSST", "Dashboard"],
  robots: "index, follow",
  manifest: "/manifest-platform.json?v=20",
  icons: {
    icon: [{ url: "/icon-192.png?v=16", type: "image/png" }],
    shortcut: "/icon-192.png?v=16",
    apple: "/icon-192.png?v=16",
  },
  appleWebApp: {
    title: "SSOMA",
    statusBarStyle: "black-translucent",
    capable: true,
  },
  openGraph: {
    title: "SSOMA Platform | Gestión Integral de Seguridad y Salud",
    description: "Plataforma corporativa SSOMA: indicadores, inspecciones, reportes y cumplimiento normativo.",
    images: [{ url: "/icon-512.png?v=16", width: 512, height: 512, alt: "SSOMA Platform" }],
  },
  twitter: {
    card: "summary",
    title: "SSOMA Platform",
    description: "Gestión Integral de Seguridad, Salud Ocupacional y Medio Ambiente.",
    images: ["/icon-512.png?v=16"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__pwaDeferredPrompt=e;window.dispatchEvent(new Event('pwa-prompt-ready'));});`,
          }}
        />
      </head>
      <body className={`${inter.className} min-h-screen bg-background flex`}>
        <Providers>
          <ServiceWorkerRegister />
          <PlatformInstallPrompt />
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

