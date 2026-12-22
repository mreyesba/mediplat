import { addDays, isSameDay, startOfWeek, type Locale } from 'date-fns';
import { enUS, es } from 'date-fns/locale';

export interface CalendarEvent {
    id: number;
    title: string;
    start: Date;
    end: Date;
}

export type EventStatus = 'done' | 'inProgress' | 'upcoming';

export interface WeekDay {
    date: Date;
    isToday: boolean;
    events: CalendarEvent[];
}

export const dateLocale = (language: string | undefined): Locale =>
    language?.startsWith('es') ? es : enUS;

export function eventStatus(evt: CalendarEvent, now: Date): EventStatus {
    if (evt.end < now) return 'done';
    if (evt.start <= now) return 'inProgress';
    return 'upcoming';
}

const byStart = (a: CalendarEvent, b: CalendarEvent) => a.start.getTime() - b.start.getTime();

// The appointment happening now, or else the next one to start
export function nextEvent(events: CalendarEvent[], now: Date): CalendarEvent | null {
    return [...events].filter((evt) => evt.end >= now).sort(byStart)[0] ?? null;
}

export function eventsOn(events: CalendarEvent[], day: Date): CalendarEvent[] {
    return events.filter((evt) => isSameDay(evt.start, day)).sort(byStart);
}

// Monday to Friday of the current week, plus the weekend days that have
// appointments (most clinics close then, so empty weekend columns are noise)
export function thisWeek(events: CalendarEvent[], now: Date): WeekDay[] {
    const monday = startOfWeek(now, { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
        .map((date) => ({ date, isToday: isSameDay(date, now), events: eventsOn(events, date) }))
        .filter((day, i) => i < 5 || day.events.length > 0 || day.isToday);
}
