import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alertEmailAddress, alertEmailAddresses, leadEmailSubject, sendLeadEmail } from '../lib/email.js';

test('only plain email addresses are accepted', () => {
    assert.equal(alertEmailAddress(' owner@example.com '), 'owner@example.com');
    for (const bad of ['', null, 'owner', 'a@b', 'a@b.com, c@d.com', 'Name <a@b.com>', 'a b@c.com']) assert.equal(alertEmailAddress(bad), null);
});

test('subject names the business and the first line of the alert', () => {
    assert.equal(leadEmailSubject('NGNM', 'New lead (website form): Jane Doe\nPhone: 330'), 'NGNM: New lead (website form): Jane Doe');
    assert.equal(leadEmailSubject('NGNM', 'NGNM - Call summary: New lead from +1330: wants gutters'), 'NGNM: New lead from +1330: wants gutters');
    assert.ok(leadEmailSubject('X', 'y'.repeat(500)).length <= 140);
    assert.doesNotMatch(leadEmailSubject('A\r\nBcc: x@y.com', 'z'), /[\r\n]/);
});

test('sends through Resend with the key and default sender', async () => {
    let call;
    const fetchImpl = async (url, init) => { call = { url, init }; return new Response('{"id":"1"}', { status: 200 }); };
    const r = await sendLeadEmail({ to: 'owner@example.com', businessName: 'NGNM', text: 'New lead (website form): Jane\nPhone: 1' }, { env: { RESEND_API_KEY: 're_x' }, fetchImpl });
    assert.equal(r, 'sent');
    assert.equal(call.url, 'https://api.resend.com/emails');
    assert.equal(call.init.headers.Authorization, 'Bearer re_x');
    const body = JSON.parse(call.init.body);
    assert.deepEqual(body.to, ['owner@example.com']);
    assert.match(body.from, /alerts@ailocal\.net/);
    assert.match(body.text, /Jane/);
});

test('never throws, and skips when not set up', async () => {
    const boom = async () => { throw new Error('down'); };
    const err = console.error; console.error = () => {};
    try {
        assert.equal(await sendLeadEmail({ to: 'a@b.com', text: 'x' }, { env: { RESEND_API_KEY: 'k' }, fetchImpl: boom }), 'failed');
        assert.equal(await sendLeadEmail({ to: 'a@b.com', text: 'x' }, { env: { RESEND_API_KEY: 'k' }, fetchImpl: async () => new Response('no', { status: 403 }) }), 'failed');
    } finally { console.error = err; }
    assert.equal(await sendLeadEmail({ to: 'a@b.com', text: 'x' }, { env: {}, fetchImpl: boom }), 'not-configured');
    assert.equal(await sendLeadEmail({ to: '', text: 'x' }, { env: { RESEND_API_KEY: 'k' }, fetchImpl: boom }), 'no-address');
});

test('several alert addresses, separated by commas or semicolons', async () => {
    assert.deepEqual(alertEmailAddresses('a@x.com, b@y.com; A@x.com, junk, '), ['a@x.com', 'b@y.com']);
    assert.equal(alertEmailAddresses('1@a.co,2@a.co,3@a.co,4@a.co,5@a.co,6@a.co').length, 5);
    let body;
    await sendLeadEmail({ to: 'a@x.com, b@y.com', text: 'x' }, { env: { RESEND_API_KEY: 'k' }, fetchImpl: async (u, i) => { body = JSON.parse(i.body); return new Response('{}', { status: 200 }); } });
    assert.deepEqual(body.to, ['a@x.com', 'b@y.com']);
});
