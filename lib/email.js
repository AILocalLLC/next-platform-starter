// New-lead email alerts to the business owner, sent through Resend (https://resend.com).
// RESEND_API_KEY: Resend key with sending access. ALERT_EMAIL_FROM: optional sender override.
// The default sender is on ailocal.net, which must be a verified domain in Resend. Every business's
// alerts come from AI Local; each business's notify_email decides who receives them.

const RESEND_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM = 'AI Local Alerts <alerts@ailocal.net>';
const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

export function alertEmailAddress(value) {
    const s = String(value || '').trim();
    return EMAIL_RE.test(s) && s.length <= 254 ? s : null;
}

// Subject from the first line of the text alert, e.g. "New lead (website form): Jane Doe".
export function leadEmailSubject(businessName, alertText) {
    const first = String(alertText || '').split('\n')[0].replace(/^.* - Call summary: /, '').trim() || 'New lead';
    const subject = `${businessName ? `${businessName}: ` : ''}${first}`.replace(/[\r\n]+/g, ' ');
    return subject.length > 140 ? `${subject.slice(0, 137)}...` : subject;
}

// Sends one alert. Never throws: returns 'sent', 'not-configured', 'no-address' or 'failed'.
export async function sendLeadEmail({ to, businessName, text }, { env = process.env, fetchImpl = fetch } = {}) {
    const address = alertEmailAddress(to);
    if (!address) return 'no-address';
    if (!env.RESEND_API_KEY) return 'not-configured';
    try {
        const res = await fetchImpl(RESEND_URL, {
            method: 'POST',
            headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                from: env.ALERT_EMAIL_FROM || DEFAULT_FROM,
                to: [address],
                subject: leadEmailSubject(businessName, text),
                text: `${String(text || '').slice(0, 4000)}\n\nSee the lead in the CRM: https://crm.ailocal.net`
            }),
            signal: AbortSignal.timeout(5000)
        });
        if (res.ok) return 'sent';
        console.error('lead alert email failed', res.status, await res.text().catch(() => ''));
        return 'failed';
    } catch (err) {
        console.error('lead alert email failed', err);
        return 'failed';
    }
}
