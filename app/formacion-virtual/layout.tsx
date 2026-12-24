import type { Metadata } from "next";
import SchoolInstallPrompt from "@/components/SchoolInstallPrompt";

export const metadata: Metadata = {
    title: "School SSOMA | Formación Virtual",
    description: "Plataforma de Formación y Capacitación Virtual SSOMA",
    applicationName: "School SSOMA",
    manifest: "/manifest-school.json",
    appleWebApp: {
        title: "School SSOMA",
        statusBarStyle: "black-translucent",
        capable: true,
    },
    icons: {
        icon: "/icons/school-192.png",
        shortcut: "/icons/school-192.png",
        apple: "/icons/school-192.png",
    },
    openGraph: {
        title: "School SSOMA | Formación Virtual",
        description: "Ingresa con tu DNI a tus cursos, evaluaciones y certificados virtuales SSOMA.",
        images: [{ url: "/icons/school-512.png", width: 512, height: 512, alt: "School SSOMA" }],
    },
    twitter: {
        card: "summary",
        title: "School SSOMA | Formación Virtual",
        description: "Portal de Formación y Capacitación Virtual SSOMA.",
        images: ["/icons/school-512.png"],
    },
};

export default function FormacionVirtualLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <>
            {children}
            <SchoolInstallPrompt />
        </>
    );
}
