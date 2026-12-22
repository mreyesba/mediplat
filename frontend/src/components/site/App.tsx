import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, Outlet, Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import '../../i18n/i18n.ts';
import { SHOW_DASHBOARDS } from '../../featureFlags.ts';
import Navbar from './Navbar.tsx';
import AppShell from './AppShell.tsx';
import Home from '../../Home.tsx';
import Account from '../../Account.tsx';
import FormsPage from '../authentication/FormsPage.tsx';
import { useAuth } from '../authentication/useAuth.ts';
import { isStaff } from '../authentication/roles.ts';
import Patients from '../patients/Patients.tsx';
import Appointments from '../appointments/Appointment.tsx';
import Authorization from '../authentication/Authorization.tsx';

// Loaded on demand so the charting library stays out of the main bundle
const Dashboards = lazy(() => import('../dashboards/Dashboards.tsx'));

function NotFound() {
    const { t } = useTranslation();
    return (
        <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-24 text-center">
            <h1 className="text-2xl font-bold">{t('app.notFound')}</h1>
            <Link to="/" className="text-sm font-semibold text-primary hover:underline">{t('app.backHome')}</Link>
        </div>
    );
}

// Pages without a session (login, MCP sign-in) keep the slim top navbar.
// The MCP sign-in has to finish back at the client, so it gets no links at all.
function PublicLayout() {
    const location = useLocation();
    return (
        <div className="min-h-svh">
            <Navbar minimal={location.pathname.startsWith('/oauth2.0/')} />
            <Outlet />
        </div>
    );
}

function App() {
    const { user, loading } = useAuth();
    const { t } = useTranslation();
    const location = useLocation();

    const returnTo = (location.state as { from?: string } | null)?.from ?? '/';

    // Wait for /api/me before routing; otherwise "/" sees user === null for a
    // moment and bounces a logged-in user to /account. The hosted backend can
    // take a while to wake up, so say what's happening instead of a blank page.
    if (loading) {
        return <p className="py-24 text-center text-muted-foreground">{t('app.loading')}</p>;
    }

    // Pages that need a session send you to log in, remembering where you were
    const requireUser = user
        ? <AppShell />
        : <Navigate to="/account" replace state={{ from: location.pathname }} />;

    return (
        <Routes>
            <Route element={requireUser}>
                <Route path="/" element={<Home />} />
                {/* Patient records are staff-only on the backend; don't offer a page that can only 403 */}
                <Route path="/patients" element={isStaff(user?.role) ? <Patients /> : <Navigate to="/" replace />} />
                <Route path="/appointments" element={<Appointments />} />
                {SHOW_DASHBOARDS && <Route path="/dashboards" element={<Suspense fallback={null}><Dashboards /></Suspense>} />}
            </Route>

            <Route element={<PublicLayout />}>
                {/* Once logged in, go back to the page that asked for the login (see requireUser) */}
                <Route path="/account" element={!user ? <Account /> : <Navigate to={returnTo} replace />}>
                    <Route index element={<FormsPage type="login" />} />
                    <Route path="login" element={<FormsPage type="login" />} />
                    <Route path="signup" element={<FormsPage type="signup" />} />
                </Route>
                <Route path="/oauth2.0/mcp" element={<Authorization />} />
            </Route>

            {/* Unknown paths: inside the app for a logged-in user, else with the public navbar */}
            <Route element={user ? <AppShell /> : <PublicLayout />}>
                <Route path="*" element={<NotFound />} />
            </Route>
        </Routes>
    );
}

export default App;
