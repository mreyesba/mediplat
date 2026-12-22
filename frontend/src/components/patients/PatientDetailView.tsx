import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Entry, Patient } from "./types";
import { CreateEntryForm } from "./CreateEntryForm";
import { usePostHog } from "@posthog/react";
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface PatientDetailViewProps {
  patient: Patient;
  onRefreshData: () => void;
}

// dob arrives as "YYYY-MM-DD"; parse it by hand so the timezone can't shift the day
const calculateAge = (dob: string) => {
    const [year, month, day] = dob.split("-").map(Number);
    const today = new Date();
    let age = today.getFullYear() - year;
    const birthdayPassed =
        today.getMonth() + 1 > month || (today.getMonth() + 1 === month && today.getDate() >= day);
    if (!birthdayPassed) age--;
    return age;
};

export const PatientDetailView: React.FC<PatientDetailViewProps> = ({
  patient,
  onRefreshData,
}) => {
    const { t } = useTranslation();
    const posthog = usePostHog();
    const [isAddingEntry, setIsAddingEntry] = useState(false);
    const [selectedEntry, setSelectedEntry] = useState<Entry | null>(null);
    const [entrySearch, setEntrySearch] = useState("");

    // Newest first; the API doesn't guarantee an order
    const sortedEntries = useMemo(
        () =>
            [...patient.entries].sort(
                (a, b) =>
                    new Date(b.created_at).getTime() - new Date(a.created_at).getTime() || b.id - a.id
            ),
        [patient.entries]
    );

    const filteredEntries = useMemo(() => {
        const term = entrySearch.toLowerCase().trim();
        if (!term) return sortedEntries;
        return sortedEntries.filter((entry) => entry.info.toLowerCase().includes(term));
    }, [sortedEntries, entrySearch]);

    // Older/newer navigation follows the list as currently shown (including the search filter)
    const selectedIndex = selectedEntry
        ? filteredEntries.findIndex((entry) => entry.id === selectedEntry.id)
        : -1;
    const olderEntry = selectedIndex >= 0 ? filteredEntries[selectedIndex + 1] : undefined;
    const newerEntry = selectedIndex > 0 ? filteredEntries[selectedIndex - 1] : undefined;

    const closeModal = () => {
        setIsAddingEntry(false);
        setSelectedEntry(null);
    };

    return (
        <div className="flex-1 md:p-6 space-y-6 overflow-y-auto">
            {/* Patient Header */}
            <div className="bg-card p-4 sm:p-5 rounded-xl border shadow-sm flex flex-col sm:flex-row justify-between items-stretch sm:items-start gap-3">
            <div className="text-left">
                <h2 className="flex text-2xl font-bold text-foreground">
                {patient.first_name} {patient.last_name}
                </h2>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground mt-1">
                <span>{t('patients.detail.id')}: <strong className="text-foreground">{patient.identifier}</strong></span>
                <span>{t('patients.detail.dob')}: <strong className="text-foreground">{patient.dob}</strong></span>
                <span>{t('patients.detail.age')}: <strong className="text-foreground">{calculateAge(patient.dob)}</strong></span>
                <span>{t('patients.detail.sex')}: <strong className="text-foreground uppercase">{patient.sex}</strong></span>
                </div>
            </div>
            <Button
                onClick={() => {
                    setIsAddingEntry(true);
                    posthog?.capture('entries-create-open');
                }} className="shrink-0"
            >
                {t('patients.detail.addEntry')}
            </Button>
            </div>

            {(isAddingEntry || selectedEntry) && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-sidebar/50 backdrop-blur-sm">
                    {/* Full screen on phones; dvh keeps Safari's toolbar from covering the buttons */}
                    <div className="bg-card sm:rounded-2xl shadow-2xl w-full h-dvh sm:w-[90vw] sm:h-[85dvh] max-w-5xl flex flex-col overflow-hidden">
                        <CreateEntryForm
                            key={selectedEntry?.id ?? "new"}
                            patientIdentifier={patient.identifier}
                            entry={selectedEntry ?? undefined}
                            previousInfo={sortedEntries[0]?.info}
                            onOlder={olderEntry ? () => setSelectedEntry(olderEntry) : undefined}
                            onNewer={newerEntry ? () => setSelectedEntry(newerEntry) : undefined}
                            onEntryAdded={() => {
                                closeModal();
                                onRefreshData();
                            }}
                            onCancel={closeModal}
                        />
                    </div>
                </div>
            )}

            {/* Entry History */}
            <div className="space-y-3">
            <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-2 sm:gap-4">
                <h3 className="text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {t('patients.detail.history', { count: patient.entries.length })}
                </h3>
                {patient.entries.length > 0 && (
                    <Input
                        type="search"
                        value={entrySearch}
                        onChange={(e) => setEntrySearch(e.target.value)}
                        placeholder={t('patients.detail.searchEntries')} className="w-full sm:w-64"
                    />
                )}
            </div>

            {patient.entries.length === 0 ? (
                <div className="bg-card border border-dashed rounded-xl p-6 text-center text-muted-foreground text-sm">
                {t('patients.detail.noEntries')}
                </div>
            ) : filteredEntries.length === 0 ? (
                <div className="bg-card border border-dashed rounded-xl p-6 text-center text-muted-foreground text-sm">
                {t('patients.detail.noMatches', { term: entrySearch.trim() })}
                </div>
            ) : (
                filteredEntries.map((entry) => (
                <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                        setSelectedEntry(entry);
                        posthog?.capture('entries-view-open');
                    }}
                    className="w-full text-left bg-card p-4 rounded-xl border shadow-sm hover:border-primary/40 hover:bg-accent/40 transition"
                >
                    <div className="flex justify-between items-center text-xs text-muted-foreground">
                    <span>{t('patients.detail.entryNumber', { id: entry.id })}</span>
                    <span>
                        {new Date(entry.created_at).toLocaleString([], {
                        dateStyle: "medium",
                        timeStyle: "short",
                        })}
                    </span>
                    </div>
                </button>
                ))
            )}
            </div>
        </div>
    );
};
