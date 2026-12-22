import { useTranslation } from 'react-i18next';
import { usePostHog } from '@posthog/react';
import { cn } from '@/lib/utils';

const LANGUAGES = ['en', 'es'] as const;

// EN/ES toggle shared by the sidebar (AppShell) and the public navbar.
// Colors assume a dark background (both sit on bg-sidebar).
function LanguageSwitcher({ className }: { className?: string }) {
    const { t, i18n } = useTranslation();
    const posthog = usePostHog();

    return (
        <div role="group" aria-label={t('shell.language')} className={cn('flex gap-1 text-xs', className)}>
            {LANGUAGES.map((lng) => {
                const active = i18n.resolvedLanguage === lng;
                return (
                    <button
                        key={lng}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                            i18n.changeLanguage(lng);
                            posthog?.capture('language-change', { language: lng });
                        }}
                        className={cn(
                            'min-h-8 min-w-9 rounded-md px-2 font-semibold transition-colors',
                            active
                                ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                                : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                        )}
                    >
                        {lng.toUpperCase()}
                    </button>
                );
            })}
        </div>
    );
}

export default LanguageSwitcher;
