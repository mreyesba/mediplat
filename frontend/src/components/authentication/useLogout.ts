import { useCallback } from 'react';
import { usePostHog } from '@posthog/react';
import { API_BASE_URL } from '../../apiConfig';

// Ends the session server-side (clears the httpOnly cookie) and reloads at "/",
// which drops every bit of in-memory state. Shared by the sidebar and navbar.
export function useLogout() {
    const posthog = usePostHog();

    return useCallback(async () => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/logout`, {
                method: 'POST',
                credentials: 'include', // CRITICAL: Permits cookie modifications
            });

            if (response.ok) {
                // Capture before reset, or the event is credited to a fresh anonymous visitor
                posthog?.capture('logout');
                posthog?.reset();
                window.location.href = '/';
            } else {
                console.error('Logout request rejected by server.');
            }
        } catch (err) {
            console.error('Failed to communicate with logout pipeline:', err);
        }
    }, [posthog]);
}
