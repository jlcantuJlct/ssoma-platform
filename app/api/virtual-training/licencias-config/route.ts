export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { getRequestWorkspace } from '@/lib/workspace';

export interface LicenciaCardConfig {
    workspace?: string;
    autorizador_activo: 'administrador' | 'residente';
    admin_nombre: string;
    admin_cargo: string;
    admin_firma_url: string;
    residente_nombre: string;
    residente_cargo: string;
    residente_firma_url: string;
    emergencia_contacto: string;
}

const DEFAULT_CONFIG: LicenciaCardConfig = {
    autorizador_activo: 'administrador',
    admin_nombre: 'José Parodi Palacios',
    admin_cargo: 'Administrador de Obra',
    admin_firma_url: '',
    residente_nombre: 'Marcus Escobar Gavidia',
    residente_cargo: 'Residente de Obra',
    residente_firma_url: '',
    emergencia_contacto: '',
};

async function ensureConfigTable() {
    await db.execute(`
        CREATE TABLE IF NOT EXISTS internal_license_config (
            workspace VARCHAR(100) PRIMARY KEY,
            autorizador_nombre VARCHAR(255) DEFAULT '',
            autorizador_cargo VARCHAR(255) DEFAULT 'Administrador de Obra',
            autorizador_firma_url TEXT DEFAULT '',
            autorizador_activo VARCHAR(30) DEFAULT 'administrador',
            admin_nombre VARCHAR(255) DEFAULT 'José Parodi Palacios',
            admin_cargo VARCHAR(255) DEFAULT 'Administrador de Obra',
            admin_firma_url TEXT DEFAULT '',
            residente_nombre VARCHAR(255) DEFAULT 'Marcus Escobar Gavidia',
            residente_cargo VARCHAR(255) DEFAULT 'Residente de Obra',
            residente_firma_url TEXT DEFAULT '',
            emergencia_contacto VARCHAR(255) DEFAULT '',
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    try { await db.execute("ALTER TABLE internal_license_config ADD COLUMN autorizador_activo VARCHAR(30) DEFAULT 'administrador'"); } catch (e) {}
    try { await db.execute("ALTER TABLE internal_license_config ADD COLUMN admin_nombre VARCHAR(255) DEFAULT 'José Parodi Palacios'"); } catch (e) {}
    try { await db.execute("ALTER TABLE internal_license_config ADD COLUMN admin_cargo VARCHAR(255) DEFAULT 'Administrador de Obra'"); } catch (e) {}
    try { await db.execute("ALTER TABLE internal_license_config ADD COLUMN admin_firma_url TEXT DEFAULT ''"); } catch (e) {}
    try { await db.execute("ALTER TABLE internal_license_config ADD COLUMN residente_nombre VARCHAR(255) DEFAULT 'Marcus Escobar Gavidia'"); } catch (e) {}
    try { await db.execute("ALTER TABLE internal_license_config ADD COLUMN residente_cargo VARCHAR(255) DEFAULT 'Residente de Obra'"); } catch (e) {}
    try { await db.execute("ALTER TABLE internal_license_config ADD COLUMN residente_firma_url TEXT DEFAULT ''"); } catch (e) {}
}

export async function GET(req: NextRequest) {
    try {
        await ensureConfigTable();
        const workspace = getRequestWorkspace(req);
        const row = await db.fetchOne(
            `SELECT workspace, autorizador_activo, admin_nombre, admin_cargo, admin_firma_url,
                    residente_nombre, residente_cargo, residente_firma_url,
                    autorizador_firma_url, emergencia_contacto
             FROM internal_license_config WHERE workspace = ?`,
            [workspace]
        );
        const config: LicenciaCardConfig = {
            workspace,
            autorizador_activo: row?.autorizador_activo === 'residente' ? 'residente' : 'administrador',
            admin_nombre: row?.admin_nombre || DEFAULT_CONFIG.admin_nombre,
            admin_cargo: row?.admin_cargo || DEFAULT_CONFIG.admin_cargo,
            admin_firma_url: row?.admin_firma_url || row?.autorizador_firma_url || '',
            residente_nombre: row?.residente_nombre || DEFAULT_CONFIG.residente_nombre,
            residente_cargo: row?.residente_cargo || DEFAULT_CONFIG.residente_cargo,
            residente_firma_url: row?.residente_firma_url || '',
            emergencia_contacto: row?.emergencia_contacto || '',
        };
        return NextResponse.json({ success: true, config });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}

export async function PUT(req: NextRequest) {
    try {
        await ensureConfigTable();
        const workspace = getRequestWorkspace(req);
        const body = await req.json();

        const autorizador_activo: 'administrador' | 'residente' =
            body.autorizador_activo === 'residente' ? 'residente' : 'administrador';
        const admin_nombre = String(body.admin_nombre || DEFAULT_CONFIG.admin_nombre).trim();
        const admin_cargo = String(body.admin_cargo || DEFAULT_CONFIG.admin_cargo).trim();
        const admin_firma_url = String(body.admin_firma_url || '').trim();
        const residente_nombre = String(body.residente_nombre || DEFAULT_CONFIG.residente_nombre).trim();
        const residente_cargo = String(body.residente_cargo || DEFAULT_CONFIG.residente_cargo).trim();
        const residente_firma_url = String(body.residente_firma_url || '').trim();
        const emergencia_contacto = String(body.emergencia_contacto || '').trim();

        const existing = await db.fetchOne(
            `SELECT workspace FROM internal_license_config WHERE workspace = ?`,
            [workspace]
        );

        if (existing) {
            await db.execute(
                `UPDATE internal_license_config
                 SET autorizador_activo = ?,
                     admin_nombre = ?,
                     admin_cargo = ?,
                     admin_firma_url = ?,
                     residente_nombre = ?,
                     residente_cargo = ?,
                     residente_firma_url = ?,
                     emergencia_contacto = ?,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE workspace = ?`,
                [
                    autorizador_activo,
                    admin_nombre,
                    admin_cargo,
                    admin_firma_url,
                    residente_nombre,
                    residente_cargo,
                    residente_firma_url,
                    emergencia_contacto,
                    workspace,
                ]
            );
        } else {
            await db.execute(
                `INSERT INTO internal_license_config (
                    workspace, autorizador_activo, admin_nombre, admin_cargo, admin_firma_url,
                    residente_nombre, residente_cargo, residente_firma_url, emergencia_contacto
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    workspace,
                    autorizador_activo,
                    admin_nombre,
                    admin_cargo,
                    admin_firma_url,
                    residente_nombre,
                    residente_cargo,
                    residente_firma_url,
                    emergencia_contacto,
                ]
            );
        }

        return NextResponse.json({
            success: true,
            config: {
                workspace,
                autorizador_activo,
                admin_nombre,
                admin_cargo,
                admin_firma_url,
                residente_nombre,
                residente_cargo,
                residente_firma_url,
                emergencia_contacto,
            },
        });
    } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
