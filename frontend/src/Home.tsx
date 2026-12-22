import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { isWithinInterval, startOfWeek, endOfWeek } from 'date-fns';
import { CalendarPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from './components/authentication/useAuth';
import { isStaff } from './components/authentication/roles';
import { useHomeData, type Loadable } from './components/home/useHomeData';
import { dateLocale, eventsOn, nextEvent, thisWeek, type CalendarEvent } from './components/home/schedule';
import { NextAppointmentCard, RecentEntriesCard, TodayCard, WeekCard } from './components/home/widgets';

// Re-render every minute so "in 25 minutes" and the done/in progress badges stay current
function useNow(intervalMs = 60_000) {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const id = setInterval(() => setNow(new Date()), intervalMs);
        return () => clearInterval(id);
    }, [intervalMs]);
    return now;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Welcome dashboard. Everything on it comes from existing endpoints; panels
// from the mockups that need new backend features (messages, requests,
// check-ins, other providers' schedules) are left out until those exist.
function Home() {
    const { t, i18n } = useTranslation();
    const { user } = useAuth();
    const staff = isStaff(user?.role);
    const now = useNow();
    const locale = dateLocale(i18n.resolvedLanguage);
    const { events, entries } = useHomeData(staff);

    const ready = events.status === 'ready' ? events.value : [];
    const todays = eventsOn(ready, now);
    const weekCount = ready.filter((evt) =>
        isWithinInterval(evt.start, { start: startOfWeek(now, { weekStartsOn: 1 }), end: endOfWeek(now, { weekStartsOn: 1 }) }),
    ).length;

    const next: Loadable<CalendarEvent | null> =
        events.status === 'ready' ? { status: 'ready', value: nextEvent(ready, now) } : events;
    const today: Loadable<CalendarEvent[]> =
        events.status === 'ready' ? { status: 'ready', value: todays } : events;

    const dateHeading = capitalize(
        now.toLocaleDateString(i18n.resolvedLanguage, { weekday: 'long', month: 'long', day: 'numeric' }),
    );

    return (
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
            <header className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                    <p className="text-sm font-medium text-muted-foreground">{t('home.greeting', { name: user?.first_name })}</p>
                    <h1 className="text-2xl font-bold md:text-3xl">{dateHeading}</h1>
                    {events.status === 'ready' && (
                        <p className="text-sm text-muted-foreground">
                            {t('home.summaryToday', { count: todays.length })} · {t('home.summaryWeek', { count: weekCount })}
                        </p>
                    )}
                </div>
                <Button asChild size="lg">
                    <Link to="/appointments"><CalendarPlus aria-hidden="true" />{t('home.newAppointment')}</Link>
                </Button>
            </header>

            <div className="grid gap-4 lg:grid-cols-3">
                <div className="lg:col-span-2 grid">
                    <NextAppointmentCard events={next} now={now} locale={locale} />
                </div>
                <TodayCard events={today} now={now} locale={locale} />
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
                <div className={staff ? 'min-w-0 lg:col-span-2' : 'min-w-0 lg:col-span-3'}>
                    <WeekCard
                        days={thisWeek(ready, now)}
                        loading={events.status === 'loading'}
                        error={events.status === 'error'}
                        locale={locale}
                    />
                </div>
                {entries && <RecentEntriesCard entries={entries} locale={locale} />}
            </div>
        </div>
    );
}

export default Home;
