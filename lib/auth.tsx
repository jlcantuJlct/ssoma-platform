"use client";

import React, { createContext, useContext, useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';

export type { UserRole, User, FullUser } from '@/lib/usersData';
export { INITIAL_USERS } from '@/lib/usersData';
import { UserRole, User, FullUser, INITIAL_USERS } from '@/lib/usersData';

// Interfaz para la lista pública de usuarios
export interface PublicUser {
    username: string;
    name: string;
}

import { getActiveWorkspace, syncMasterLocationsToServer } from '@/lib/locations';


export function getActiveUsersDb(): typeof INITIAL_USERS {
    if (typeof window !== 'undefined') {
        try {
            const stored = localStorage.getItem('ssoma_users_db');
            if (stored) {
                return { ...INITIAL_USERS, ...JSON.parse(stored) };
            }
        } catch (e) {}
    }
    return INITIAL_USERS;
}

export function getUsersForWorkspace(workspace?: string, includeDeactivated = false): PublicUser[] {
    const targetWs = workspace || getActiveWorkspace();
    const db = getActiveUsersDb();
    return Object.keys(db)
        .filter(key => {
            const u = db[key] as any;
            if (!u) return false;
            if (!includeDeactivated && u.deactivated) return false;
            const userWs = u.workspace || 'Red Vial 6';
            return userWs === targetWs;
        })
        .map(key => ({
            username: key,
            name: db[key].name
        }));
}

function createUsersProxy(includeDeactivated: boolean): PublicUser[] {
    return new Proxy([] as PublicUser[], {
        get(_target, prop) {
            const arr = getUsersForWorkspace(undefined, includeDeactivated);
            if (prop === 'sort' || prop === 'reverse' || prop === 'splice') {
                return (...args: any[]) => ([...arr] as any)[prop](...args);
            }
            const val = Reflect.get(arr, prop, arr);
            return typeof val === 'function' ? val.bind(arr) : val;
        },
        has(_target, prop) {
            return Reflect.has(getUsersForWorkspace(undefined, includeDeactivated), prop);
        },
        ownKeys() {
            return Reflect.ownKeys(getUsersForWorkspace(undefined, includeDeactivated));
        },
        getOwnPropertyDescriptor(_target, prop) {
            const arr = getUsersForWorkspace(undefined, includeDeactivated);
            if (prop === 'length') {
                return { value: arr.length, writable: true, enumerable: false, configurable: false };
            }
            const desc = Object.getOwnPropertyDescriptor(arr, prop);
            if (desc) desc.configurable = true;
            return desc;
        }
    });
}

// Exportar lista para Selectores Activos (Solo usuarios activos del proyecto actual)
export const USER_LIST: PublicUser[] = createUsersProxy(false);

// Exportar lista para Filtros e Historial del proyecto actual (Incluye desactivados del proyecto actual)
export const ALL_USER_LIST: PublicUser[] = createUsersProxy(true);

export const AVAILABLE_WORKSPACES = ['Red Vial 6', 'Longitudinal tramo 4'] as const;
export const AVAILABLE_YEARS = [2026, 2027, 2028] as const;

interface AuthContextType {
    user: User | null;
    activeYear: number;
    showPreviousYear: boolean;
    login: (username: string, pass: string) => { success: boolean; error?: string };
    logout: () => void;
    switchWorkspace: (workspace: string) => void;
    switchYear: (year: number) => void;
    toggleShowPreviousYear: (show?: boolean) => void;
    sendRecoveryEmail: (username: string) => Promise<boolean>;
    updatePassword: (username: string, newPass: string) => boolean;
    recoverCredential: (username: string) => string | null;
    // New Management Methods
    getAllUsers: () => Record<string, FullUser>;
    saveUser: (username: string, userData: FullUser) => void;
    deleteUser: (username: string) => void;
    toggleUserStatus: (username: string) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [activeYear, setActiveYear] = useState<number>(() => {
        if (typeof window !== 'undefined') {
            try {
                const storedYear = localStorage.getItem('ssoma_year');
                const cookieMatch = document.cookie.match(/ssoma_year=(\d{4})/);
                const parsed = parseInt(storedYear || cookieMatch?.[1] || '2026', 10);
                if (!isNaN(parsed) && parsed >= 2020 && parsed <= 2050) return parsed;
            } catch (e) {}
        }
        return 2026;
    });

    const [showPreviousYear, setShowPreviousYear] = useState<boolean>(() => {
        if (typeof window !== 'undefined') {
            try {
                const stored = localStorage.getItem('ssoma_show_prev_year');
                const cookieMatch = document.cookie.match(/ssoma_show_prev_year=(1|true)/i);
                return stored === '1' || stored === 'true' || Boolean(cookieMatch);
            } catch (e) {}
        }
        return false;
    });

    useEffect(() => {
        try {
            document.cookie = `ssoma_year=${activeYear}; path=/; max-age=31536000; SameSite=Lax`;
            const effectiveShow = activeYear > 2026 && showPreviousYear;
            document.cookie = `ssoma_show_prev_year=${effectiveShow ? '1' : '0'}; path=/; max-age=31536000; SameSite=Lax`;
        } catch (e) {}
    }, [activeYear, showPreviousYear]);

    // Inicializar usuarios desde localStorage si existe, sino usar INITIAL_USERS
    const [mockUsers, setMockUsers] = useState<typeof INITIAL_USERS>(() => {
        if (typeof window !== 'undefined') {
            const stored = localStorage.getItem('ssoma_users_db');
            if (stored) {
                try {
                    const parsed = JSON.parse(stored);
                    return { ...INITIAL_USERS, ...parsed };
                } catch (e) {
                    console.error('Error parsing stored users', e);
                }
            }
        }
        return INITIAL_USERS;
    });

    const router = useRouter();
    const pathname = usePathname();

    // Persistencia de sesión simple con validación estricta de estado activo
    useEffect(() => {
        const storedUser = localStorage.getItem('ssoma_user');
        if (storedUser) {
            try {
                const parsed = JSON.parse(storedUser);
                const storedDb = localStorage.getItem('ssoma_users_db');
                const usersDb = storedDb ? JSON.parse(storedDb) : INITIAL_USERS;
                const dbUser = usersDb[parsed.username] || INITIAL_USERS[parsed.username];

                // Si el usuario está desactivado, borrar su sesión completamente
                if (dbUser?.deactivated) {
                    localStorage.removeItem('ssoma_user');
                    document.cookie = 'ssoma_workspace=; path=/; max-age=0; SameSite=Lax';
                    setUser(null);
                } else {
                    setUser(parsed);
                    if (parsed.workspace) {
                        document.cookie = `ssoma_workspace=${encodeURIComponent(parsed.workspace)}; path=/; max-age=31536000; SameSite=Lax`;
                    }
                }
            } catch (e) {
                localStorage.removeItem('ssoma_user');
                setUser(null);
            }
        }
        setLoading(false);

        // Force sync of static users to ensure updates in code (like password fixes) are reflected
        setMockUsers(prev => {
            const updated = { ...prev };
            let changed = false;
            
            // 1. Update or add users from INITIAL_USERS if not customized
            Object.entries(INITIAL_USERS).forEach(([key, val]) => {
                if (!updated[key]) {
                    updated[key] = val;
                    changed = true;
                }
            });
            
            return changed ? updated : prev;
        });
    }, []);

    // Persistencia de usuarios (DB simulada)
    useEffect(() => {
        localStorage.setItem('ssoma_users_db', JSON.stringify(mockUsers));
    }, [mockUsers]);

    // Proteger rutas y expulsar a usuarios desactivados en tiempo real
    useEffect(() => {
        const isPublicRoute = 
            pathname === '/login' || 
            pathname.startsWith('/public') || 
            pathname.startsWith('/formacion-virtual') ||
            pathname.startsWith('/licencia');

        if (!loading) {
            if (!user && !isPublicRoute) {
                router.push('/login');
            } else if (user) {
                // Verificar si fue desactivado mientras navegaba
                const currentRecord = mockUsers[user.username];
                if (currentRecord?.deactivated) {
                    localStorage.removeItem('ssoma_user');
                    document.cookie = 'ssoma_workspace=; path=/; max-age=0; SameSite=Lax';
                    setUser(null);
                    router.push('/login');
                }
            }
        }
    }, [user, loading, pathname, router, mockUsers]);

    const login = (username: string, pass: string): { success: boolean; error?: string } => {
        const foundUser = mockUsers[username];

        if (!foundUser) {
            return { success: false, error: 'Usuario no encontrado.' };
        }

        if (foundUser.deactivated) {
            return { 
                success: false, 
                error: 'Este usuario se encuentra DESACTIVADO. No tiene autorización para ingresar a los proyectos de la plataforma.' 
            };
        }

        if (foundUser.password !== pass) {
            return { success: false, error: 'Credenciales incorrectas. Intente nuevamente.' };
        }

        const userData: User = {
            username,
            name: foundUser.name,
            role: foundUser.role,
            email: foundUser.email,
            workspace: foundUser.workspace,
            deactivated: false
        };
        setUser(userData);
        localStorage.setItem('ssoma_user', JSON.stringify(userData));
        const ws = foundUser.workspace || 'Red Vial 6';
        document.cookie = `ssoma_workspace=${encodeURIComponent(ws)}; path=/; max-age=31536000; SameSite=Lax`;
        router.push('/');
        return { success: true };
    };

    const logout = () => {
        setUser(null);
        localStorage.removeItem('ssoma_user');
        document.cookie = 'ssoma_workspace=; path=/; max-age=0; SameSite=Lax';
        router.push('/login');
    };

    const switchWorkspace = (newWorkspace: string) => {
        const currentUser = user || {
            username: 'admin',
            name: 'Administrador SSOMA',
            role: 'manager' as UserRole,
            workspace: newWorkspace
        };
        const updatedUser = { ...currentUser, workspace: newWorkspace };
        setUser(updatedUser);
        localStorage.setItem('ssoma_user', JSON.stringify(updatedUser));
        localStorage.setItem('ssoma_active_workspace', newWorkspace);
        document.cookie = `ssoma_workspace=${encodeURIComponent(newWorkspace)}; path=/; max-age=31536000; SameSite=Lax`;
        window.location.reload();
    };

    const switchYear = (newYear: number) => {
        if (isNaN(newYear) || newYear < 2020 || newYear > 2050) return;
        setActiveYear(newYear);
        localStorage.setItem('ssoma_year', String(newYear));
        document.cookie = `ssoma_year=${newYear}; path=/; max-age=31536000; SameSite=Lax`;
        // Al cambiar de año, siempre desactivar el modo histórico para no mezclar datos
        setShowPreviousYear(false);
        localStorage.setItem('ssoma_show_prev_year', '0');
        document.cookie = `ssoma_show_prev_year=0; path=/; max-age=31536000; SameSite=Lax`;
        window.location.reload();
    };

    const toggleShowPreviousYear = (forceVal?: boolean) => {
        const next = typeof forceVal === 'boolean' ? forceVal : !showPreviousYear;
        setShowPreviousYear(next);
        localStorage.setItem('ssoma_show_prev_year', next ? '1' : '0');
        document.cookie = `ssoma_show_prev_year=${next ? '1' : '0'}; path=/; max-age=31536000; SameSite=Lax`;
        window.location.reload();
    };

    // Simular envío de correo
    const sendRecoveryEmail = async (username: string) => {
        return new Promise<boolean>((resolve) => {
            const user = mockUsers[username];
            if (user) {
                console.log(`[SIMULACION] Enviando credenciales a ${user.email} para usuario ${username}`);
                setTimeout(() => resolve(true), 1500);
            } else {
                resolve(false);
            }
        });
    };

    // Recuperar credencial visualmente (Sin validar correo, solicitado por usuario)
    const recoverCredential = (username: string) => {
        const user = mockUsers[username];
        if (user) {
            return user.password;
        }
        return null;
    };

    // Actualizar contraseña (Simulación)
    const updatePassword = (username: string, newPass: string) => {
        if (mockUsers[username]) {
            setMockUsers(prev => ({
                ...prev,
                [username]: {
                    ...prev[username],
                    password: newPass
                }
            }));
            return true;
        }
        return false;
    };

    // Gestión de Usuarios (Admin/Dev)
    const getAllUsers = () => mockUsers as Record<string, FullUser>;

    const saveUser = (username: string, userData: FullUser) => {
        setMockUsers(prev => ({
            ...prev,
            [username]: {
                name: userData.name,
                role: userData.role,
                workspace: userData.workspace || 'Red Vial 6',
                email: userData.email || '',
                phone: userData.phone || prev[username]?.phone || '+51900000000',
                password: userData.password || prev[username]?.password || 'default123',
                deactivated: userData.deactivated !== undefined ? userData.deactivated : (prev[username]?.deactivated || false)
            }
        }));
    };

    const toggleUserStatus = (username: string) => {
        setMockUsers(prev => {
            if (!prev[username]) return prev;
            const willBeDeactivated = !prev[username].deactivated;
            const updated = {
                ...prev,
                [username]: {
                    ...prev[username],
                    deactivated: willBeDeactivated
                }
            };
            // Si el usuario actualmente logueado es desactivado, forzar logout
            if (user?.username === username && willBeDeactivated) {
                localStorage.removeItem('ssoma_user');
                setUser(null);
                router.push('/login');
            }
            return updated;
        });
    };

    const deleteUser = (username: string) => {
        setMockUsers(prev => {
            const next = { ...prev };
            delete next[username];
            return next;
        });
    };

    return (
        <AuthContext.Provider value={{
            user,
            activeYear,
            showPreviousYear,
            login,
            logout,
            switchWorkspace,
            switchYear,
            toggleShowPreviousYear,
            sendRecoveryEmail,
            updatePassword,
            recoverCredential,
            getAllUsers,
            saveUser,
            deleteUser,
            toggleUserStatus
        }}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
