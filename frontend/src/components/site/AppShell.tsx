import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CalendarDays, ChartLine, House, LogOut, Menu, Users, X, type LucideIcon } from 'lucide-react';
import { SHOW_DASHBOARDS } from '../../featureFlags';
import { useAuth } from '../authentication/useAuth';
import { useLogout } from '../authentication/useLogout';
import { isStaff } from '../authentication/roles';
import LanguageSwitcher from './LanguageSwitcher';
import { cn } from '@/lib/utils';

interface NavItem {
    to: string;
    label: string;
    icon: LucideIcon;
}

// Layout for every logged-in page: a navy sidebar on md+ screens, a top bar
// with a menu on phones. Pages render in <Outlet />.
function AppShell() {
    const { t } = useTranslation();
    const { user } = useAuth();
    const logout = useLogout();
    const location = useLocation();
    const [menuOpenAt, setMenuOpenAt] = useState<string | null>(null);
    // Tied to the path it was opened on, so navigating closes it without an effect
    const menuOpen = menuOpenAt === location.pathname;

    const items: NavItem[] = [
        { to: '/', label: t('navbar.home'), icon: House },
        { to: '/appointments', label: t('navbar.appointments'), icon: CalendarDays },
        ...(isStaff(user?.role) ? [{ to: '/patients', label: t('navbar.patients'), icon: Users }] : []),
        ...(SHOW_DASHBOARDS ? [{ to: '/dashboards', label: t('navbar.dashboards'), icon: ChartLine }] : []),
    ];

    const nav = (
        <nav aria-label={t('shell.mainNav')} className="flex flex-col gap-1">
            {items.map(({ to, label, icon: Icon }) => (
                <NavLink
                    key={to}
                    to={to}
                    end={to === '/'}
                    className={({ isActive }) =>
                        cn(
                            'flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                            isActive
                                ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                                : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                        )
                    }
                >
                    <Icon aria-hidden="true" className="size-4.5" />
                    {label}
                </NavLink>
            ))}
        </nav>
    );

    const account = user && (
        <div className="flex flex-col gap-3 border-t border-sidebar-border pt-4">
            <div className="flex flex-col px-3">
                <span className="text-sm font-semibold text-sidebar-accent-foreground">{user.first_name}</span>
                <span className="text-xs text-sidebar-foreground">{t(`shell.roles.${user.role}`, user.role)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 px-1">
                <LanguageSwitcher />
                <button
                    type="button"
                    onClick={logout}
                    className="flex min-h-9 items-center gap-2 rounded-md px-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                >
                    <LogOut aria-hidden="true" className="size-4" />
                    {t('navbar.logout')}
                </button>
            </div>
        </div>
    );

    return (
        <div className="flex min-h-svh flex-col md:flex-row">
            {/* md+: fixed-width sidebar */}
            <aside className="hidden w-60 shrink-0 flex-col gap-6 bg-sidebar px-3 py-5 md:flex md:sticky md:top-0 md:h-svh">
                <div className="px-3 font-heading text-xl font-bold text-sidebar-accent-foreground">CANPER</div>
                {nav}
                <div className="mt-auto">{account}</div>
            </aside>

            {/* Phones: top bar, the same nav in a panel under it */}
            <header className="bg-sidebar md:hidden">
                <div className="flex items-center justify-between px-4 py-3">
                    <span className="font-heading text-xl font-bold text-sidebar-accent-foreground">CANPER</span>
                    <button
                        type="button"
                        onClick={() => setMenuOpenAt(menuOpen ? null : location.pathname)}
                        aria-label={menuOpen ? t('navbar.closeMenu') : t('navbar.openMenu')}
                        aria-expanded={menuOpen}
                        className="flex size-11 items-center justify-center rounded-lg text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    >
                        {menuOpen ? <X aria-hidden="true" className="size-6" /> : <Menu aria-hidden="true" className="size-6" />}
                    </button>
                </div>
                {menuOpen && (
                    <div className="flex flex-col gap-4 border-t border-sidebar-border px-3 pt-3 pb-4">
                        {nav}
                        {account}
                    </div>
                )}
            </header>

            <main className="min-w-0 flex-1">
                <Outlet />
            </main>
        </div>
    );
}

export default AppShell;
