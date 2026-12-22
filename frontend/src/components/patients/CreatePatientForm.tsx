import React, { useState, useId } from "react";
import { useTranslation } from "react-i18next";
import { apiFetch } from "../../api";
import { usePostHog } from "@posthog/react";
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';

interface CreatePatientFormProps {
    onSuccess: () => void;
    onCancel: () => void;
}

export const CreatePatientForm: React.FC<CreatePatientFormProps> = ({
    onSuccess,
    onCancel,
}) => {
    const { t } = useTranslation();
    const posthog = usePostHog();
    const patientFirstNameId = useId();
    const patientLastNameId = useId();
    const patientDobId = useId();
    const patientSexId = useId();
    const patientIdentifierId = useId();

    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [dob, setDob] = useState("");
    const [sex, setSex] = useState("");
    const [identifier, setIdentifier] = useState("");

    const [errorMessage, setErrorMessage] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async (e: React.SubmitEvent) => {
        e.preventDefault();
        setErrorMessage("");
        setIsSubmitting(true);

        try {
            const response = await apiFetch(`/api/patient_register`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({
                        first_name: firstName,
                        last_name: lastName,
                        dob,
                        sex,
                        identifier,
                    }),
            });

            if (response.ok) {
                posthog?.capture('patients-create-success');
                onSuccess();
            } else {
                posthog?.capture('patients-create-failure', { status: response.status });
                const err = await response.json();
                setErrorMessage(err.detail || t('patients.form.registrationFailed'));
            }
        } catch (err) {
            console.error("Failed to submit patient:", err);
            setErrorMessage(t('patients.form.networkError'));
            posthog?.capture('patients-create-failure', { reason: 'network' });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleCancel = () => {
        posthog?.capture('patients-create-cancel');
        onCancel();
    };

    return (
        <div className="bg-card border rounded-xl p-4 sm:p-6 shadow-sm max-w-xl">
            <div className="flex justify-between items-center border-b pb-3 mb-4">
            <h2 className="text-xl font-bold text-foreground">{t('patients.form.title')}</h2>
            <Button variant="ghost"
                type="button"
                onClick={handleCancel}>
                {t('patients.form.cancel')}
            </Button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                <Label htmlFor={patientFirstNameId}>
                    {t('patients.form.firstName')}
                </Label>
                <Input
                    id={patientFirstNameId}
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required />
                </div>

                <div className="flex flex-col gap-1">
                <Label htmlFor={patientLastNameId}>
                    {t('patients.form.lastName')}
                </Label>
                <Input
                    id={patientLastNameId}
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    required />
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                <Label htmlFor={patientDobId}>
                    {t('patients.form.dob')}
                </Label>
                <Input
                    id={patientDobId}
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    required />
                </div>

                <div className="flex flex-col gap-1">
                <Label htmlFor={patientSexId}>
                    {t('patients.form.sex')}
                </Label>
                <NativeSelect
                    id={patientSexId}
                    value={sex}
                    onChange={(e) => setSex(e.target.value)} className="w-full"
                    required>
                    <option value="">{t('patients.form.selectOption')}</option>
                    <option value="male">{t('patients.form.male')}</option>
                    <option value="female">{t('patients.form.female')}</option>
                    <option value="prefer_not_to_say">{t('patients.form.preferNotToSay')}</option>
                </NativeSelect>
                </div>
            </div>

            <div className="flex flex-col gap-1">
                <Label htmlFor={patientIdentifierId}>
                    {t('patients.form.identifier')}
                </Label>
                <Input
                    id={patientIdentifierId}
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={t('patients.form.identifierPlaceholder')}
                    required />
            </div>

            {errorMessage && (
                <p className="text-sm text-destructive font-medium mt-1">{errorMessage}</p>
            )}

            <div className="flex gap-2 justify-end mt-4">
                <Button variant="outline"
                    type="button"
                    onClick={handleCancel}>
                    {t('patients.form.cancel')}
                </Button>
                <Button
                    type="submit"
                    disabled={isSubmitting}>
                    {isSubmitting ? t('patients.form.saving') : t('patients.form.submit')}
                </Button>
            </div>
            </form>
        </div>
    );
};