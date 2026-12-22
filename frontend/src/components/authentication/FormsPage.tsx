import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from './useAuth';
import { API_BASE_URL } from '../../apiConfig';
import { usePostHog } from '@posthog/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';

interface FormsPageProps {
  type: 'login' | 'signup';
}

function FormsPage({ type }: FormsPageProps) {
    const { t } = useTranslation();
    const { setUser, sessionExpired } = useAuth();
    const navigate = useNavigate();
    const posthog = usePostHog();

    // Generate accessible ID pairs automatically
    const loginUsernameId = useId();
    const loginPasswordId = useId();
    
    const signupEmailId = useId();
    const signupUsernameId = useId();
    const signupPasswordId = useId();
    const signupFirstNameId = useId();
    const signupLastNameId = useId();
    const signupDobId = useId();
    const signupRoleId = useId();
    const signupStaffCodeId = useId();

    // Global form states

    const [email, setEmail] = useState('');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [passwordConfirm, setPasswordConfirm] = useState('');
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [dob, setDob] = useState('');
    const [role, setRole] = useState('');
    const [staffCode, setStaffCode] = useState('');
    // Every role except patient needs the staff sign-up code
    const needsStaffCode = role !== '' && role !== 'patient';
    const [errorMessage, setErrorMessage] = useState<string>('');

    // Multistep view tracker (Starts at step 1)
    const [step, setStep] = useState(1);
    const [loading, setLoading] = useState(false);

    // Signup state routing logic

    const handleNextStep = async (e: React.SubmitEvent) => {
        e.preventDefault();
        setLoading(true);
        setErrorMessage('');
    
        try {
            if (step === 1) {
                // Step 1: Validate Email existence
                const response = await fetch(`${API_BASE_URL}/api/validate_email`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ email }),
                });
                
                if (response.ok) {
                    setStep(2); // Advance to username choice
                    posthog?.capture('signup-email-success');
                } else {
                    posthog?.capture('signup-failure', { step, status: response.status });
                    const err = await response.json();
                    setErrorMessage(err.detail || t('account.errors.emailValidationFailed'));
                }
            } else if (step === 2) {
                // Step 2: Validate Username availability
                const response = await fetch(`${API_BASE_URL}/api/validate_user`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ username }),
                });

                if (response.ok) {
                    setStep(3); // Advance to account creation
                    posthog?.capture('signup-username-success');
                } else {
                    posthog?.capture('signup-failure', { step, status: response.status });
                    const err = await response.json();
                    setErrorMessage(err.detail || t('account.errors.usernameUnavailable'));
                }
            } else if (step === 3) {
                if (password !== passwordConfirm) {
                    setErrorMessage(t('account.errors.passwordsDontMatch'));
                    posthog?.capture('signup-failure', { step, reason: 'password-mismatch' });
                    setLoading(false);
                    return;
                }
                // Step 3: Send entire package to save to SQLite database
                const response = await fetch(`${API_BASE_URL}/api/register`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ email, 
                                           username, 
                                           password, 
                                           first_name: firstName, 
                                           last_name: lastName,
                                           dob,
                                           role,
                                           ...(needsStaffCode && { staff_code: staffCode }) }),
                });
                
                if (response.ok) {
                    posthog?.capture('signup-success', { role });
                    navigate('/account/login');
                } else {
                    posthog?.capture('signup-failure', { step, status: response.status });
                    const err = await response.json();
                    setErrorMessage(err.detail || t('account.errors.registrationFailed'));
                }
            }
        } catch (err) {
            console.error('Network pipeline crash:', err);
            posthog?.capture('signup-failure', { step, reason: 'network' });
        } finally {
            setLoading(false);
        }
    };


    // Login logic

    const handleLoginSubmit = async (e: React.SubmitEvent) => {
        e.preventDefault();
        setErrorMessage('');
    
        try {
            const response = await fetch(`${API_BASE_URL}/api/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ username, password }),
            });
        
            if (response.ok) {
                const data = await response.json();
                
                // 1. Sync data to the global context state matching our defined interface blueprint
                setUser({
                    id: data.id,
                    username: data.username,
                    first_name: data.first_name,
                    role: data.role,
                });
                // Captured before identify runs, so PostHog links it to the visitor's anonymous history
                posthog?.capture('login-success');
            } else {
                posthog?.capture('login-failure', { status: response.status });
                const err = await response.json();
                setErrorMessage(err.detail || t('account.errors.loginFailed'));
            }
        } catch (err) {
            console.error('Failed to submit payload:', err);
            posthog?.capture('login-failure', { reason: 'network' });
        }
    };

    // View rendering engine

    if (type === 'login') {
        return (
            <form 
                className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm" 
                onSubmit={handleLoginSubmit}>
                <h2 className="text-xl font-bold">{t('account.welcomeBack')}</h2>
                {sessionExpired && (
                    <p className="text-sm text-warning-soft-foreground bg-warning-soft rounded-lg px-3 py-2">
                        {t('account.sessionExpired')}
                    </p>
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
                    type="submit">
                    {t('account.logIn')}
                </Button>
                <p className="text-sm text-muted-foreground text-center">
                    {t('account.forgotPassword')}
                </p>
            </form>
        );
    }

    // Multi-Step Sign Up Forms Rendering Layout
    return (
        <form 
            className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm" 
            onSubmit={handleNextStep}>
            <div className="flex justify-between items-center border-b pb-2 mb-2">
                <h2 className="text-xl font-bold">
                    {t('account.createAccount')}
                </h2>
                <span className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded font-mono">
                    {t('account.stepOf', { step })}
                </span>
            </div>

            {step >= 1 && (
            <div className="flex flex-col gap-1">
                <Label
                    htmlFor={signupEmailId}>
                    {t('account.enterEmail')}
                </Label>
                <Input 
                    id={signupEmailId}
                    type="email" 
                    value={email} 
                    onChange={(e) => setEmail(e.target.value)} 
                    disabled={step > 1}
                    required />
            </div>
            )}

            {step >= 2 && (
            <div className="flex flex-col gap-1">
                <Label
                    htmlFor={signupUsernameId}>
                    {t('account.chooseUsername')}
                </Label>
                <Input 
                    id={signupUsernameId}
                    type="text" 
                    value={username} 
                    onChange={(e) => setUsername(e.target.value)} 
                    disabled={step > 2}
                    required />
            </div>
            )}

            {step === 3 && (
            <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                    <Label
                        htmlFor={signupPasswordId}>
                        {t('account.securePassword')}
                    </Label>
                    <Input 
                        id={signupPasswordId}
                        type="password" 
                        value={password} 
                        onChange={(e) => setPassword(e.target.value)} 
                        required />
                </div>

                <div className="flex flex-col gap-1">
                    <Label>
                        {t('account.confirmPassword')}
                    </Label>
                    <Input
                        type="password" 
                        value={passwordConfirm} 
                        onChange={(e) => setPasswordConfirm(e.target.value)} 
                        required />
                </div>

                <div className="flex flex-col gap-1">
                    <Label
                        htmlFor={signupFirstNameId}>
                        {t('account.firstName')}
                    </Label>
                    <Input 
                        id={signupFirstNameId}
                        type="text" 
                        value={firstName} 
                        onChange={(e) => setFirstName(e.target.value)} 
                        required />
                </div>

                <div className="flex flex-col gap-1">
                    <Label
                        htmlFor={signupLastNameId}>
                        {t('account.lastName')}
                    </Label>
                    <Input 
                        id={signupLastNameId}
                        type="text" 
                        value={lastName} 
                        onChange={(e) => setLastName(e.target.value)} 
                        required />
                </div>

                <div className="flex flex-col gap-1">
                    <Label
                        htmlFor={signupDobId}>
                        {t('account.dob')}
                    </Label>
                    <Input 
                        id={signupDobId}
                        type="date" 
                        value={dob} 
                        onChange={(e) => setDob(e.target.value)} className="w-full min-w-[200px]" 
                        required />
                </div>

                <div>
                    <div className="flex flex-col gap-1">
                        <Label
                            htmlFor={signupRoleId}>
                            {t('account.role')}
                        </Label>
                        <NativeSelect
                            id={signupRoleId}
                            value={role}
                            onChange={(e) => setRole(e.target.value)} className="w-full"
                            required>
                            <option value="">{t('account.selectOption')}</option>
                            <option value="provider">{t('account.roleProvider')}</option>
                            <option value="front_desk">{t('account.roleFrontDesk')}</option>
                            <option value="clinic_admin">{t('account.roleClinicAdmin')}</option>
                        </NativeSelect>
                    </div>
                </div>

                {needsStaffCode && (
                <div className="flex flex-col gap-1">
                    <Label
                        htmlFor={signupStaffCodeId}>
                        {t('account.staffCode')}
                    </Label>
                    <Input
                        id={signupStaffCodeId}
                        type="password"
                        autoComplete="off"
                        value={staffCode}
                        onChange={(e) => setStaffCode(e.target.value)}
                        required />
                    <p className="text-xs text-muted-foreground">{t('account.staffCodeHint')}</p>
                </div>
                )}
            </div>
            )}

            <div className="flex gap-2 justify-end mt-2">
            {errorMessage && (
                <p className="text-sm text-destructive font-medium">{errorMessage}</p>
            )}
            {step > 1 && (
                <button
                    type="button"
                    onClick={() => {
                        setStep(step - 1);
                        posthog?.capture('signup-back', { from_step: step });
                    }}
                    className="border px-4 py-2 rounded text-sm hover:bg-muted">
                    {t('account.back')}
                </button>
            )}
            <Button
                type="submit"
                disabled={loading}>
                {loading ? t('account.verifying') : step === 3 ? t('account.completeSignUp') : t('account.continue')}
            </Button>
            </div>
        </form>
    );
}

export default FormsPage;