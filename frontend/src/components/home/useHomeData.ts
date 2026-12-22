import { useEffect, useState } from 'react';
import { apiFetch } from '../../api';
import type { CalendarEvent } from './schedule';

export interface RecentEntry {
    id: number;
    patientName: string;
    createdAt: Date;
    info: string | null;
}

interface ApiEvent { id: number; title: string; start: string; end: string }
interface ApiPatient {
    identifier: string;
    first_name: string;
    last_name: string;
    entries: { id: number; created_at: string; info: string | null }[];
}

export type Loadable<T> = { status: 'loading' } | { status: 'error' } | { status: 'ready'; value: T };

const RECENT_ENTRIES_LIMIT = 5;

async function getJson<T>(path: string): Promise<T> {
    const res = await apiFetch(path);
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return res.json();
}

// Everything the home dashboard shows, from endpoints that already exist:
// the user's own events, and (staff only) their patients' chart entries.
// Each source loads and fails on its own, so one bad call doesn't blank the page.
export function useHomeData(staff: boolean) {
    const [events, setEvents] = useState<Loadable<CalendarEvent[]>>({ status: 'loading' });
    const [entries, setEntries] = useState<Loadable<RecentEntry[]> | null>(staff ? { status: 'loading' } : null);

    useEffect(() => {
        let cancelled = false;

        getJson<ApiEvent[]>('/api/get_events')
            .then((data) => {
                if (cancelled) return;
                setEvents({
                    status: 'ready',
                    value: data.map((evt) => ({ ...evt, start: new Date(evt.start), end: new Date(evt.end) })),
                });
            })
            .catch((err) => {
                console.error('Events retrieval failed:', err);
                if (!cancelled) setEvents({ status: 'error' });
            });

        if (staff) {
            getJson<ApiPatient[]>('/api/get_patients')
                .then((patients) => {
                    if (cancelled) return;
                    const recent = patients
                        .flatMap((p) =>
                            p.entries.map((e) => ({
                                id: e.id,
                                patientName: `${p.first_name} ${p.last_name}`,
                                createdAt: new Date(e.created_at),
                                info: e.info,
                            })),
                        )
                        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
                        .slice(0, RECENT_ENTRIES_LIMIT);
                    setEntries({ status: 'ready', value: recent });
                })
                .catch((err) => {
                    console.error('Patients retrieval failed:', err);
                    if (!cancelled) setEntries({ status: 'error' });
                });
        }

        return () => { cancelled = true; };
    }, [staff]);

    return { events, entries };
}
