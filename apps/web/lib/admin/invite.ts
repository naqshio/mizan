/** State returned by the welcome/invite action. `invite` holds copyable credentials when email is unavailable. */
export interface InviteState {
  ok: boolean;
  message: string | null;
  invite: string | null;
}

export const initialInviteState: InviteState = { ok: false, message: null, invite: null };

/** Plain-text invitation the Super Admin can paste into a private message. */
export function buildInviteText(i: { name: string; email: string; temporaryPassword: string; loginUrl: string }): string {
  return [
    `Assalamu alaikum ${i.name},`,
    "",
    "Your MIZAN scholar account is ready.",
    `Sign in: ${i.loginUrl}`,
    `Email: ${i.email}`,
    `Temporary password: ${i.temporaryPassword}`,
    "",
    "You will be asked to choose a new password at first sign-in.",
    "",
    "Engineered by NAQSHIO, Engineering a lasting impact",
  ].join("\n");
}
