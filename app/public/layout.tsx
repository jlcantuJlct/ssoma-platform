import { Metadata } from "next";

export const metadata: Metadata = {
    title: "Tarjeta TOP | Reporte Preventivo SSOMA",
    description: "Tarjeta de Observación Preventiva de Seguridad (F-SIG-060) — Reporte de Actos y Condiciones",
    applicationName: "Tarjeta TOP",
    manifest: "/manifest.json",
    appleWebApp: {
        title: "Tarjeta TOP",
        statusBarStyle: "black-translucent",
        capable: true,
    },
    icons: {
        icon: '/icons/top-192.png',
        shortcut: '/icons/top-192.png',
        apple: '/icons/top-192.png',
    },
    openGraph: {
        title: "Tarjeta TOP | Reporte Preventivo SSOMA",
        description: "Registra Actos y Condiciones Inseguras (F-SIG-060) de forma rápida desde tu celular.",
        images: [{ url: "/icons/top-512.png", width: 512, height: 512, alt: "Tarjeta TOP SSOMA" }],
    },
    twitter: {
        card: "summary",
        title: "Tarjeta TOP | SSOMA",
        description: "Reporte rápido de Actos y Condiciones Preventivas (F-SIG-060).",
        images: ["/icons/top-512.png"],
    },
};

export default function PublicLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <>{children}</>;
}
