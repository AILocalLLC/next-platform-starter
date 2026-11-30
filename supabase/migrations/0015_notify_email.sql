-- Email address that gets new-lead alerts (sent through Resend), next to the text alert to notify_phone.
-- Null = no email alerts.

alter table public.subaccounts add column if not exists notify_email text;
