/** Official scholar welcome email (HTML with a plain-text alternative). Pure, so it is unit tested. */
export interface WelcomeEmailInput {
  fullName: string;
  title: string;
  specialization: string;
  schoolLabel: string;
  email: string;
  temporaryPassword: string;
  loginUrl: string;
}

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const C = { obsidian: "#0B1010", ink: "#141B1B", line: "#24302F", gold: "#D6B46E", emerald: "#075C49", ivory: "#F3EEE2", mist: "#A3ADA8" };

function row(label: string, value: string, mono = false): string {
  return `<tr><td style="padding:8px 0;color:${C.mist};font-size:13px;width:42%;vertical-align:top">${escapeHtml(label)}</td><td style="padding:8px 0;color:${C.ivory};font-size:14px;${mono ? "font-family:ui-monospace,Menlo,Consolas,monospace;letter-spacing:0.5px" : ""}">${escapeHtml(value)}</td></tr>`;
}

export function buildWelcomeEmail(i: WelcomeEmailInput): EmailContent {
  const name = `${i.title} ${i.fullName}`.trim();
  const subject = `Your MIZAN scholar account, ${name}`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.obsidian};font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.obsidian};padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${C.ink};border:1px solid ${C.line};border-top:4px solid ${C.gold};border-radius:12px">
<tr><td style="padding:32px 32px 8px">
<p style="margin:0;color:${C.gold};font-size:13px;letter-spacing:4px;font-weight:700">MIZAN</p>
<h1 style="margin:16px 0 8px;color:${C.ivory};font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.25;font-weight:600">Assalamu alaikum, ${escapeHtml(name)}</h1>
<p style="margin:0;color:${C.mist};font-size:15px;line-height:1.6">You have been invited to review and publish verdicts on MIZAN, the primary-source verification platform. Your private scholar account is ready.</p>
</td></tr>
<tr><td style="padding:16px 32px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${C.line};border-bottom:1px solid ${C.line}">
${row("Name", name)}${row("Specialization", i.specialization)}${row("School of thought", i.schoolLabel)}${row("Sign-in email", i.email)}${row("Temporary password", i.temporaryPassword, true)}
</table></td></tr>
<tr><td style="padding:24px 32px 8px" align="left">
<a href="${escapeHtml(i.loginUrl)}" style="display:inline-block;background:${C.gold};color:${C.obsidian};text-decoration:none;font-weight:700;font-size:15px;padding:12px 28px;border-radius:999px">Sign in to MIZAN</a>
<p style="margin:12px 0 0;color:${C.mist};font-size:12px">Or open <a href="${escapeHtml(i.loginUrl)}" style="color:${C.gold}">${escapeHtml(i.loginUrl)}</a></p>
</td></tr>
<tr><td style="padding:16px 32px 28px">
<p style="margin:0;padding:12px 16px;background:${C.obsidian};border-left:3px solid ${C.emerald};color:${C.ivory};font-size:13px;line-height:1.6">You will be asked to choose a new password the first time you sign in. Please do so straight away and do not forward this email. If you were not expecting this invitation, ignore it and tell the MIZAN administrator.</p>
</td></tr>
<tr><td style="padding:20px 32px;border-top:1px solid ${C.line}">
<p style="margin:0;color:${C.ivory};font-size:13px;font-weight:600">Engineered by NAQSHIO</p>
<p style="margin:4px 0 0;color:${C.mist};font-size:12px">Engineering a lasting impact</p>
</td></tr>
</table></td></tr></table>
</body></html>`;
  const text = [
    `Assalamu alaikum, ${name}`,
    "",
    "You have been invited to review and publish verdicts on MIZAN. Your private scholar account is ready.",
    "",
    `Specialization: ${i.specialization}`,
    `School of thought: ${i.schoolLabel}`,
    `Sign-in email: ${i.email}`,
    `Temporary password: ${i.temporaryPassword}`,
    `Sign in: ${i.loginUrl}`,
    "",
    "You will be asked to choose a new password the first time you sign in. Please do so straight away and do not forward this email.",
    "",
    "Engineered by NAQSHIO, Engineering a lasting impact",
  ].join("\n");
  return { subject, html, text };
}
