import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiFetch } from "../../api";
import { usePostHog } from "@posthog/react";
import { entryDraftKey } from "../../storageKeys";
import type { Entry } from "./types";
import rawTextContentEs from '../../assets/entry_templates/template_es.txt?raw';
import rawTextContentEn from '../../assets/entry_templates/template_en.txt?raw';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

const templates: Record<string, string> = {
    es: rawTextContentEs,
    en: rawTextContentEn,
};

// Unsent text survives a reload or an expired session. sessionStorage is per tab
// and cleared when the tab closes, so notes don't linger on a shared computer.
const readDraft = (key: string) => {
    try {
        return sessionStorage.getItem(key) ?? "";
    } catch {
        return "";
    }
};

const writeDraft = (key: string, text: string) => {
    try {
        if (text) sessionStorage.setItem(key, text);
        else sessionStorage.removeItem(key);
    } catch {
        // Storage can be unavailable (e.g. private mode); the draft just won't persist
    }
};

interface CreateEntryFormProps {
    patientIdentifier: string;
    // When set, the form shows this entry read-only instead of creating a new one
    entry?: Entry;
    // Text of the patient's most recent entry, offered as a starting point for a new one
    previousInfo?: string;
    // Read-only navigation between entries; undefined when there is nothing in that direction
    onOlder?: () => void;
    onNewer?: () => void;
    onEntryAdded?: () => void;
    onCancel: () => void;
}

export const CreateEntryForm: React.FC<CreateEntryFormProps> = ({
    patientIdentifier,
    entry,
    previousInfo,
    onOlder,
    onNewer,
    onEntryAdded,
    onCancel,
}) => {
    const { t, i18n } = useTranslation();
    const posthog = usePostHog();
    const readOnly = entry !== undefined;
    const draftKey = entryDraftKey(patientIdentifier);
    const [info, setInfo] = useState(() => entry?.info ?? readDraft(draftKey));
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState("");

    // All edits to a new entry go through here so the draft stays in sync
    const updateInfo = (text: string) => {
        setInfo(text);
        if (!readOnly) writeDraft(draftKey, text);
    };

    // Every way of closing goes through here, so unsaved text is never dropped silently
    const requestClose = () => {
        if (isSubmitting) return;
        if (!readOnly && info.trim() && !window.confirm(t('patients.entryForm.discardConfirm'))) return;
        // After the early returns, so a close the user backs out of isn't counted
        posthog?.capture('entries-form-close', { read_only: readOnly, had_text: !!info.trim() });
        if (!readOnly) writeDraft(draftKey, "");
        onCancel();
    };

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                requestClose();
                return;
            }
            // Leave arrow keys alone inside the text box so the caret still moves
            if (!readOnly || e.target instanceof HTMLTextAreaElement) return;
            if (e.key === "ArrowLeft" && onOlder) onOlder();
            if (e.key === "ArrowRight" && onNewer) onNewer();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    });

    const handleSubmit = async (e: React.SubmitEvent) => {
        e.preventDefault();
        if (readOnly || !info.trim() || isSubmitting) return;

        setIsSubmitting(true);
        setError("");

        try {
            const response = await apiFetch(`/api/add_entry`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
                patient_identifier: patientIdentifier,
                info,
            }),
            });

            if (response.ok) {
                updateInfo("");
                posthog?.capture('entries-create-success');
                onEntryAdded?.();
            } else {
                posthog?.capture('entries-create-failure', { status: response.status });
            const err = await response.json();
                setError(err.detail || t('patients.entryForm.addFailed'));
            }
        } catch (err) {
            console.error("Failed to post entry:", err);
            setError(t('patients.entryForm.networkError'));
            posthog?.capture('entries-create-failure', { reason: 'network' });
        } finally {
            setIsSubmitting(false);
        }
    };

    const onAddTemplate = () => {
        updateInfo(templates[i18n.resolvedLanguage ?? "en"] ?? templates.en);
        posthog?.capture('entries-template-used');
    }

    const onCopyPrevious = () => {
        if (previousInfo === undefined) return;
        updateInfo(previousInfo);
        posthog?.capture('entries-copy-previous-used');
    };

    return (
        <form onSubmit={handleSubmit} className="flex flex-col h-full">
            <div className="flex flex-wrap justify-between items-center gap-x-4 gap-y-2 border-b px-4 sm:px-6 py-3 sm:py-4 shrink-0">
                <div className="text-left">
                    <h2 className="text-lg font-bold text-foreground">
                        {readOnly
                            ? t('patients.detail.entryNumber', { id: entry.id })
                            : t('patients.entryForm.title')}
                    </h2>
                    {readOnly && (
                        <p className="text-xs text-muted-foreground">
                            {new Date(entry.created_at).toLocaleString([], {
                                dateStyle: "medium",
                                timeStyle: "short",
                            })}
                        </p>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    {readOnly && (
                        <>
                            <Button
                                variant="outline"
                                size="sm"
                                type="button"
                                onClick={onOlder}
                                disabled={!onOlder}
                                title="←"
                            >
                                ‹ {t('patients.entryForm.older')}
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                type="button"
                                onClick={onNewer}
                                disabled={!onNewer}
                                title="→"
                            >
                                {t('patients.entryForm.newer')} ›
                            </Button>
                        </>
                    )}
                    <Button
                        variant="ghost"
                        size="icon"
                        type="button"
                        disabled={isSubmitting}
                        onClick={requestClose}
                        className="ml-2"
                        aria-label={t('patients.entryForm.close')}
                    >
                        <X aria-hidden="true" className="size-5" />
                    </Button>
                </div>
            </div>

            {!readOnly && (
                <div className="flex flex-wrap gap-2 min-h-0 px-4 sm:px-6 py-3 sm:py-4 shrink-0">
                        <Button variant="outline"
                            type="button"
                            onClick={onAddTemplate}
                            disabled={info !== ""}
                        >
                            {t('patients.entryForm.addTemplate')}
                        </Button>
                        {previousInfo !== undefined && (
                            <Button variant="outline"
                                type="button"
                                onClick={onCopyPrevious}
                                disabled={info !== ""}
                            >
                                {t('patients.entryForm.copyPrevious')}
                            </Button>
                        )}
                </div>
            )}

            <div className="flex-1 min-h-0 px-4 sm:px-6 py-3 sm:py-4">
                <Textarea
                    autoFocus={!readOnly}
                    readOnly={readOnly}
                    value={info}
                    onChange={(e) => updateInfo(e.target.value)}
                    placeholder={readOnly ? undefined : t('patients.entryForm.placeholder')}
                    // field-sizing-content would grow it with the text; the panel sets the height instead
                    className={cn('h-full p-4 leading-relaxed resize-none [field-sizing:fixed]', readOnly && 'bg-muted')}
                    required={!readOnly}
                />
            </div>

            <div className="flex justify-between items-center border-t px-4 sm:px-6 py-3 sm:py-4 shrink-0">
                <p className="text-xs text-destructive">{error}</p>
                {readOnly ? (
                    <Button variant="outline"
                        type="button"
                        onClick={requestClose}
                    >
                        {t('patients.entryForm.close')}
                    </Button>
                ) : (
                    <div className="flex gap-2">
                        <Button variant="outline"
                            type="button"
                            disabled={isSubmitting}
                            onClick={requestClose}
                        >
                            {t('patients.entryForm.cancel')}
                        </Button>
                        <Button
                            type="submit"
                            disabled={isSubmitting || !info.trim()}
                        >
                            {isSubmitting ? t('patients.entryForm.saving') : t('patients.entryForm.submit')}
                        </Button>
                    </div>
                )}
            </div>
        </form>
    );
};
