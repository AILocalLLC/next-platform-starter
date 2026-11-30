import twilio from 'twilio';
import { createAdminClient } from 'lib/supabase/admin';
import { keyMatches, leadAlertText } from 'lib/crm';
import { usDestination } from 'lib/phone';
import { sendLeadEmail } from 'lib/email';

// The CRM calls this for every new lead it receives (website form, referrals).
// We text the business owner from the business's own number, and email them if notify_email is set.
export async function POST(request) {
    if (!keyMatches(request.headers.get('x-lead-alert-key'), process.env.LEAD_ALERT_KEY)) {
        return new Response('Forbidden', { status: 403 });
    }
    let lead;
    try {
        lead = await request.json();
    } catch {
        return Response.json({ error: 'Bad JSON' }, { status: 400 });
    }
    if (!lead?.slug) return Response.json({ error: 'Missing slug' }, { status: 400 });

    const db = createAdminClient();
    const { data: subaccount } = await db.from('subaccounts').select('name, twilio_number, notify_phone, notify_email').eq('crm_funnel_slug', String(lead.slug)).maybeSingle();
    if (!subaccount) return Response.json({ status: 'no-business' }, { status: 404 });
    const text = leadAlertText(lead);
    const email = await sendLeadEmail({ to: subaccount.notify_email, businessName: subaccount.name, text });

    const ownerPhone = usDestination(subaccount.notify_phone, 'lead alert');
    if (!ownerPhone || !subaccount.twilio_number || !process.env.TWILIO_ACCOUNT_SID) {
        return Response.json({ status: 'no-alert-number', email });
    }
    try {
        await twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN).messages.create({
            from: subaccount.twilio_number,
            to: ownerPhone,
            body: text
        });
    } catch (err) {
        console.error('lead alert SMS failed', err);
        return Response.json({ status: 'sms-failed', email }, { status: 502 });
    }
    return Response.json({ status: 'sent', email });
}
