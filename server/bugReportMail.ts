/**
 * Hibabejelentés e-mailben.
 *
 * Az e-mail küldéséhez külön szolgáltatás kell; itt a Resend-et használjuk
 * (https://resend.com). Ha nincs beállítva a RESEND_API_KEY környezeti
 * változó, a bejelentés NEM vész el: elmentjük az adatbázisba, és megjelenik
 * az admin oldalon — csak e-mail nem megy róla.
 *
 * Szükséges környezeti változók (Vercel → Settings → Environment Variables):
 *   RESEND_API_KEY  – a Resend API kulcs (re_... kezdetű)
 *   RESEND_FROM     – a feladó, pl. "GyerekZar <gyerekzar@sajatdomain.hu>"
 *                     (ha üres, a Resend tesztfeladóját használjuk)
 *   BUGREPORT_EMAIL – a címzett (alapértelmezett: help@mifoto.hu)
 */

export const BUG_REPORT_SUBJECT = 'Gyerekzár hibabejelentés';

export function bugReportEmailConfigured(): boolean {
  return (process.env.RESEND_API_KEY || '').trim().length > 0;
}

export function bugReportRecipient(): string {
  return (process.env.BUGREPORT_EMAIL || '').trim() || 'help@mifoto.hu';
}

function senderAddress(): string {
  return (process.env.RESEND_FROM || '').trim() || 'GyerekZar <onboarding@resend.dev>';
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface BugReportEmailInput {
  familyName: string;
  familySlug: string;
  parentName: string;
  parentEmail: string;
  message: string;
  screenshot: string | null;
  diagnostics: Record<string, unknown>;
}

function diagnosticsTable(diagnostics: Record<string, unknown>): string {
  const rows = Object.entries(diagnostics)
    .map(([key, value]) => {
      const text =
        typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
          ? String(value)
          : JSON.stringify(value);
      return `<tr><td style="padding:2px 10px 2px 0;color:#475569">${escapeHtml(
        key
      )}</td><td style="padding:2px 0"><code>${escapeHtml(String(text).slice(0, 2000))}</code></td></tr>`;
    })
    .join('');
  return `<table style="border-collapse:collapse;font-size:13px">${rows}</table>`;
}

/**
 * Elküldi a bejelentést. Visszatérés: 'sent' | 'pending' | 'failed'.
 *  - 'pending': nincs beállítva API kulcs, csak az adatbázisba került.
 *  - 'failed' : a küldés hibára futott (a bejelentés ettől még megvan).
 */
export async function sendBugReportEmail(
  input: BugReportEmailInput
): Promise<'sent' | 'pending' | 'failed'> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) return 'pending';

  const attachments: Array<{ filename: string; content: string }> = [];
  if (input.screenshot) {
    const match = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i.exec(input.screenshot);
    if (match) {
      attachments.push({
        filename: `kepernyokep.${match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase()}`,
        content: match[2],
      });
    }
  }

  const html = [
    `<h2 style="font-family:system-ui,sans-serif">${escapeHtml(BUG_REPORT_SUBJECT)}</h2>`,
    `<p style="font-family:system-ui,sans-serif"><strong>Család:</strong> ${escapeHtml(
      input.familyName
    )} (<code>/cs/${escapeHtml(input.familySlug)}</code>)<br>`,
    `<strong>Szülő:</strong> ${escapeHtml(input.parentName || '—')}${
      input.parentEmail ? ` &lt;${escapeHtml(input.parentEmail)}&gt;` : ''
    }</p>`,
    `<p style="font-family:system-ui,sans-serif;white-space:pre-wrap">${escapeHtml(
      input.message
    )}</p>`,
    '<hr>',
    '<p style="font-family:system-ui,sans-serif"><strong>Diagnosztika</strong></p>',
    diagnosticsTable(input.diagnostics),
  ].join('\n');

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: senderAddress(),
        to: [bugReportRecipient()],
        reply_to: input.parentEmail || undefined,
        subject: BUG_REPORT_SUBJECT,
        html,
        attachments: attachments.length > 0 ? attachments : undefined,
      }),
    });
    if (!res.ok) {
      console.error(
        `Hibabejelentés e-mail sikertelen (HTTP ${res.status}): ${(await res.text()).slice(0, 300)}`
      );
      return 'failed';
    }
    return 'sent';
  } catch (err) {
    console.error('Hibabejelentés e-mail hiba:', err instanceof Error ? err.message : err);
    return 'failed';
  }
}
