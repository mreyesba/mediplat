import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { format, formatDistanceToNowStrict, isSameDay, type Locale } from 'date-fns';
import { CalendarDays, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { eventStatus, type CalendarEvent, type EventStatus, type WeekDay } from './schedule';
import type { Loadable, RecentEntry } from './useHomeData';

const WEEK_EVENTS_SHOWN = 3;

const STATUS_BADGE: Record<EventStatus, 'secondary' | 'success' | 'info'> = {
    done: 'secondary',
    inProgress: 'success',
    upcoming: 'info',
};

const timeRange = (evt: CalendarEvent, locale: Locale) =>
    `${format(evt.start, 'p', { locale })} – ${format(evt.end, 'p', { locale })}`;

function LoadError() {
    const { t } = useTranslation();
    return <p className="text-sm text-destructive">{t('home.loadFailed')}</p>;
}

function ListSkeleton({ rows = 3 }: { rows?: number }) {
    return (
        <div className="flex flex-col gap-3" aria-hidden="true">
            {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}
        </div>
    );
}

// --- Next appointment ----------------------------------------------------

export function NextAppointmentCard({ events, now, locale }: {
    events: Loadable<CalendarEvent | null>;
    now: Date;
    locale: Locale;
}) {
    const { t } = useTranslation();
    const evt = events.status === 'ready' ? events.value : null;

    let when = '';
    if (evt) {
        if (evt.start <= now) when = t('home.status.inProgress');
        else if (isSameDay(evt.start, now)) when = formatDistanceToNowStrict(evt.start, { addSuffix: true, locale });
        else when = format(evt.start, 'EEE d MMM', { locale });
    }

    return (
        <section
            aria-labelledby="next-appointment-title"
            className="flex flex-col gap-4 rounded-xl bg-sidebar p-5 text-sidebar-accent-foreground"
        >
            <div className="flex items-center justify-between gap-2">
                <h2 id="next-appointment-title" className="font-sans text-xs font-bold tracking-widest text-sidebar-foreground uppercase">
                    {t('home.nextAppointment')}
                </h2>
                {evt && (
                    <span className="rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-bold text-warning-soft-foreground">{when}</span>
                )}
            </div>

            {events.status === 'loading' && <Skeleton className="h-16 w-2/3 bg-sidebar-accent" />}
            {events.status === 'error' && <p className="text-sm text-warning-soft">{t('home.loadFailed')}</p>}
            {events.status === 'ready' && (evt ? (
                <div className="flex flex-col gap-1">
                    <p className="font-heading text-2xl font-semibold break-words md:text-3xl">{evt.title}</p>
                    <p className="text-sm text-sidebar-foreground">{timeRange(evt, locale)}</p>
                </div>
            ) : (
                <div className="flex flex-col gap-1">
                    <p className="font-heading text-2xl font-semibold">{t('home.noNext')}</p>
                    <p className="text-sm text-sidebar-foreground">{t('home.noNextHint')}</p>
                </div>
            ))}

            <div className="mt-auto flex flex-wrap gap-2">
                <Button asChild>
                    <Link to="/appointments"><CalendarDays aria-hidden="true" />{t('home.openCalendar')}</Link>
                </Button>
            </div>
        </section>
    );
}

// --- Today -----------------------------------------------------------------

export function TodayCard({ events, now, locale }: {
    events: Loadable<CalendarEvent[]>;
    now: Date;
    locale: Locale;
}) {
    const { t } = useTranslation();

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-base font-semibold">{t('home.today')}</CardTitle>
            </CardHeader>
            <CardContent>
                {events.status === 'loading' && <ListSkeleton />}
                {events.status === 'error' && <LoadError />}
                {events.status === 'ready' && (events.value.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t('home.nothingToday')}</p>
                ) : (
                    <ul className="flex flex-col divide-y divide-border">
                        {events.value.map((evt) => {
                            const status = eventStatus(evt, now);
                            return (
                                <li key={evt.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                                    <span className="w-14 shrink-0 text-sm font-semibold text-muted-foreground tabular-nums">
                                        {format(evt.start, 'p', { locale })}
                                    </span>
                                    <span className={cn('min-w-0 flex-1 truncate text-sm font-medium', status === 'done' && 'text-muted-foreground')}>
                                        {evt.title}
                                    </span>
                                    <Badge variant={STATUS_BADGE[status]}>{t(`home.status.${status}`)}</Badge>
                                </li>
                            );
                        })}
                    </ul>
                ))}
            </CardContent>
        </Card>
    );
}

// --- This week -------------------------------------------------------------

export function WeekCard({ days, loading, error, locale }: {
    days: WeekDay[];
    loading: boolean;
    error: boolean;
    locale: Locale;
}) {
    const { t } = useTranslation();

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-base font-semibold">{t('home.thisWeek')}</CardTitle>
                <CardAction>
                    <Link to="/appointments" className="text-sm font-semibold text-primary hover:underline">
                        {t('home.viewCalendar')}
                    </Link>
                </CardAction>
            </CardHeader>
            <CardContent>
                {loading && <ListSkeleton rows={2} />}
                {error && <LoadError />}
                {!loading && !error && (
                    <div className="overflow-x-auto">
                        <ol className="grid auto-cols-[minmax(7.5rem,1fr)] grid-flow-col gap-2.5">
                            {days.map((day) => {
                                const shown = day.events.slice(0, WEEK_EVENTS_SHOWN);
                                const more = day.events.length - shown.length;
                                return (
                                    <li key={day.date.toISOString()} className="flex flex-col gap-1.5">
                                        <span className={cn('text-xs font-bold tracking-wide uppercase', day.isToday ? 'text-primary' : 'text-muted-foreground')}>
                                            {format(day.date, 'EEE d', { locale })} · {day.events.length}
                                            {day.isToday && <span className="sr-only"> ({t('home.today')})</span>}
                                        </span>
                                        {shown.map((evt) => (
                                            <div
                                                key={evt.id}
                                                className={cn('flex flex-col gap-0.5 rounded-lg px-2.5 py-2 text-xs', day.isToday ? 'bg-accent text-accent-foreground' : 'bg-muted')}
                                            >
                                                <span className="font-bold tabular-nums">{format(evt.start, 'p', { locale })}</span>
                                                <span className="truncate">{evt.title}</span>
                                            </div>
                                        ))}
                                        {day.events.length === 0 && (
                                            <span className="rounded-lg border border-dashed px-2.5 py-2 text-xs text-muted-foreground">{t('home.free')}</span>
                                        )}
                                        {more > 0 && <span className="text-xs text-muted-foreground">{t('home.more', { count: more })}</span>}
                                    </li>
                                );
                            })}
                        </ol>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

// --- Recent chart entries (staff) -------------------------------------------

export function RecentEntriesCard({ entries, locale }: {
    entries: Loadable<RecentEntry[]>;
    locale: Locale;
}) {
    const { t } = useTranslation();

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-base font-semibold">{t('home.recentEntries')}</CardTitle>
                <CardAction>
                    <Link to="/patients" className="text-sm font-semibold text-primary hover:underline">
                        {t('home.allPatients')}
                    </Link>
                </CardAction>
            </CardHeader>
            <CardContent>
                {entries.status === 'loading' && <ListSkeleton />}
                {entries.status === 'error' && <LoadError />}
                {entries.status === 'ready' && (entries.value.length === 0 ? (
                    <div className="flex flex-col items-start gap-3">
                        <p className="text-sm text-muted-foreground">{t('home.noEntries')}</p>
                        <Button asChild variant="outline">
                            <Link to="/patients"><Users aria-hidden="true" />{t('home.goToPatients')}</Link>
                        </Button>
                    </div>
                ) : (
                    <ul className="flex flex-col divide-y divide-border">
                        {entries.value.map((entry) => (
                            <li key={entry.id} className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0">
                                <span className="text-sm font-semibold">
                                    {entry.patientName}
                                    <span className="font-normal text-muted-foreground"> · {formatDistanceToNowStrict(entry.createdAt, { addSuffix: true, locale })}</span>
                                </span>
                                {entry.info && <span className="line-clamp-2 text-sm text-muted-foreground">{entry.info}</span>}
                            </li>
                        ))}
                    </ul>
                ))}
            </CardContent>
        </Card>
    );
}
