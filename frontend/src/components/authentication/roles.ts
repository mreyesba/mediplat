// Mirrors STAFF_ROLES in backend/app/src/routes/patients.py: the backend is
// what enforces it, this only keeps staff-only pages out of everyone else's way.
export const STAFF_ROLES: ReadonlySet<string> = new Set(['provider', 'front_desk', 'clinic_admin']);

export const isStaff = (role: string | null | undefined): boolean =>
    role != null && STAFF_ROLES.has(role);
