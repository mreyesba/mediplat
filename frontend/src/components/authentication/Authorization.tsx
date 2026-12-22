import { useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { API_BASE_URL } from '../../apiConfig';
import { usePostHog } from '@posthog/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

// Opened by the backend's OAuth /authorize step (oauth_provider.py) with
// ?request_id=..., when an MCP client asks for access. The user signs in, the
// backend issues a one-time code, and we send the browser back to the client.

// Same width and spacing as the /account login page (Account.tsx), which this
// page isn't nested under
function Frame({ children }: { children: React.ReactNode }) {
    return <div className="p-6 max-w-md mx-auto">{children}</div>;
}

type RequestInfo = {
    client_name: string | null;
    redirect_host: string;
    scopes: string[] | null;
};

function Authorization() {
    const { t } = useTranslation();
    const posthog = usePostHog();
    const [searchParams] = useSearchParams();
    const requestId = searchParams.get('request_id');

    // Generate accessible ID pairs automatically
    const loginUsernameId = useId();
    const loginPasswordId = useId();

    // Global form states

    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [errorMessage, setErrorMessage] = useState<string>('');
    const [requestInfo, setRequestInfo] = useState<RequestInfo | null>(null);
    // A request that's missing, expired or already used can't be completed
    const [requestError, setRequestError] = useState<string>('');
    const [submitting, setSubmitting] = useState(false);
    const [redirecting, setRedirecting] = useState(false);

    // Show who is asking before the user types a password
    useEffect(() => {
        if (!requestId) return;  // shown below, nothing to fetch

        let cancelled = false;
        (async () => {
            try {
                const response = await fetch(
                    `${API_BASE_URL}/api/oauth/mcp/request?${new URLSearchParams({ request_id: requestId })}`,
                );
                if (cancelled) return;
                if (response.ok) {
                    setRequestInfo(await response.json());
                } else {
                    const err = await response.json().catch(() => ({}));
                    setRequestError(err.detail || t('oauth.missingRequest'));
                }
            } catch {
                if (!cancelled) setRequestError(t('oauth.networkError'));
            }
        })();
        return () => { cancelled = true; };
    }, [requestId, t]);

    // Login logic

    const handleLoginSubmit = async (e: React.SubmitEvent) => {
        e.preventDefault();
        if (!requestId || submitting) return;
        setErrorMessage('');
        setSubmitting(true);

        try {
            const response = await fetch(`${API_BASE_URL}/api/oauth/mcp/approve`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ request_id: requestId, username, password }),
            });

            if (response.ok) {
                posthog?.capture('oauth-success');

                const { redirect_url } = await response.json();
                setRedirecting(true);
                // Hand the one-time code back to the MCP client. replace() so the
                // back button doesn't return to a request that's now used up.
                window.location.replace(redirect_url);
                return;
            }

            posthog?.capture('oauth-failure', { status: response.status });
            const err = await response.json().catch(() => ({}));
            const message = err.detail || t('account.errors.loginFailed');
            // 401 = wrong username/password, retryable; anything else ends this request
            if (response.status === 401) {
                setErrorMessage(message);
            } else {
                setRequestError(message);
            }
        } catch (err) {
            console.error('Failed to submit payload:', err);
            posthog?.capture('oauth-failure', { reason: 'network' });
            setErrorMessage(t('oauth.networkError'));
        } finally {
            setSubmitting(false);
        }
    };

    if (redirecting) {
        return (
            <Frame>
                <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm">
                    <p className="text-sm text-foreground">{t('oauth.redirecting')}</p>
                </div>
            </Frame>
        );
    }

    const shownRequestError = requestId ? requestError : t('oauth.missingRequest');

    if (shownRequestError) {
        return (
            <Frame>
                <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm">
                    <h2 className="text-xl font-bold">{t('oauth.title')}</h2>
                    <p className="text-sm text-destructive font-medium">{shownRequestError}</p>
                </div>
            </Frame>
        );
    }

    // View rendering engine
    return (
        <Frame>
            <form
                className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm"
                onSubmit={handleLoginSubmit}>
                <h2 className="text-xl font-bold">{t('oauth.title')}</h2>
                {requestInfo && (
                    <div className="text-sm text-foreground bg-muted border rounded-lg px-3 py-2 flex flex-col gap-1">
                        <p className="font-semibold">
                            {t('oauth.requestFrom', { client: requestInfo.client_name || t('oauth.unknownClient') })}
                        </p>
                        <p>{t('oauth.redirectTo', { host: requestInfo.redirect_host })}</p>
                        <p className="text-muted-foreground">{t('oauth.notYou')}</p>
                    </div>
                )}
                <div className="flex flex-col gap-1">
                    <Label
                        htmlFor={loginUsernameId}>
                        {t('account.username')}
                    </Label>
                    <Input
                        id={loginUsernameId}
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)} required />
                </div>
                <div className="flex flex-col gap-1">
                    <Label
                        htmlFor={loginPasswordId}>
                        {t('account.password')}
                    </Label>
                    <Input
                        id={loginPasswordId}
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required />
                </div>
                {errorMessage && (
                    <p className="text-sm text-destructive font-medium">{errorMessage}</p>
                )}
                <Button
                    type="submit"
                    disabled={!requestInfo || submitting}>
                    {t('oauth.approve')}
                </Button>
                <p className="text-sm text-muted-foreground text-center">
                    {t('account.forgotPassword')}
                </p>
            </form>
        </Frame>
    );
}

export default Authorization;