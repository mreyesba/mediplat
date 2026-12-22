import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from './LanguageSwitcher';

interface NavbarProps {
    // Logo + language only, for pages that shouldn't offer a way out, like
    // the MCP sign-in (/oauth2.0/*), which has to finish back at the client
    minimal?: boolean;
}

// Top bar for pages without a session (login, sign-up, MCP sign-in).
// Logged-in pages use the sidebar in AppShell instead.
function Navbar({ minimal = false }: NavbarProps) {
    const { t } = useTranslation();

    return (
        <nav className="bg-sidebar">
            <div className="flex items-center justify-between gap-4 px-4 py-3 md:px-6">
                <span className="font-heading text-xl font-bold text-sidebar-accent-foreground">CANPER</span>
                <div className="flex items-center gap-4">
                    {!minimal && (
                        <Link
                            to="/account"
                            className="text-sm font-medium text-sidebar-foreground transition-colors hover:text-sidebar-accent-foreground"
                        >
                            {t('navbar.account')}
                        </Link>
                    )}
                    <LanguageSwitcher />
                </div>
            </div>
        </nav>
    );
}

export default Navbar;
