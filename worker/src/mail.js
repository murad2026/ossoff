// Email via Resend (https://resend.com). Only used when the RESEND_API_KEY secret is set.
// The sending address must be on a domain verified in Resend (draftossoff.org).

const SITE = 'https://draftossoff.org/';
const API = 'https://api.draftossoff.org';

export async function sendMail(env, { to, subject, html, text, unsubUrl }) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM || 'Draft Ossoff 2028 <hello@draftossoff.org>',
      reply_to: env.MAIL_REPLY_TO || undefined,
      to: [to], subject, html, text,
      headers: unsubUrl ? { 'List-Unsubscribe': `<${unsubUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : undefined
    })
  });
  if (!r.ok) { console.error('resend', r.status, await r.text()); return false; }
  return true;
}

const esc = (s) => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function welcomeEmail({ firstName, code, token }) {
  const link = `${SITE}?r=${code}`;
  const unsubUrl = `${API}/api/unsub?t=${token}`;
  const hi = firstName ? `Hi ${esc(firstName)},` : 'Hi,';
  const subject = "You're in. Here's your link.";
  const text = `${hi.replace(/&amp;/g, '&')}

Thanks for adding your name to Draft Ossoff 2028, a grassroots effort asking Sen. Jon Ossoff to run for President.

What happens next: at 250 supporters we send our first letter to Sen. Ossoff's office with the count, the map of states and your stories. Then again at 1,000, 5,000 and 25,000. We'll email you when each one goes out.

The fastest way to get there: send your personal link to three people.
${link}

Every person who backs Jon through your link is counted for you.

— Draft Ossoff 2028 volunteers

Unofficial supporter site. Not authorized by any candidate or candidate's committee. We never ask for money.
Unsubscribe: ${unsubUrl}`;
  const html = `<!doctype html><html><body style="margin:0;background:#F4F6FA;font-family:Arial,Helvetica,sans-serif;color:#0A2342">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:10px;overflow:hidden">
<tr><td style="background:#0A2342;padding:22px 28px;border-bottom:5px solid #B22234;color:#fff;font:700 24px Arial,sans-serif;letter-spacing:.5px">OSSOFF <span style="color:#FF4757">&#9733; 2028</span></td></tr>
<tr><td style="padding:26px 28px 8px;font-size:16px;line-height:1.55">
<p style="margin:0 0 14px">${hi}</p>
<p style="margin:0 0 14px">Thanks for adding your name to <b>Draft Ossoff 2028</b>, a grassroots effort asking Sen. Jon Ossoff to run for President.</p>
<p style="margin:0 0 14px"><b>What happens next:</b> at <b>250 supporters</b> we send our first letter to Sen. Ossoff's office with the count, the map of states and your stories. Then again at 1,000, 5,000 and 25,000. We'll email you when each one goes out.</p>
<p style="margin:0 0 18px">The fastest way to get there: send your personal link to three people. Everyone who backs Jon through it is counted for you.</p>
<p style="margin:0 0 22px"><a href="${link}" style="display:inline-block;background:#B22234;color:#fff;text-decoration:none;font-weight:700;padding:13px 20px;border-radius:7px">Share your link</a></p>
<p style="margin:0 0 6px;font-size:14px;color:#4A5A74">Your link: <a href="${link}" style="color:#B22234">${link}</a></p>
<p style="margin:18px 0 0">— Draft Ossoff 2028 volunteers</p>
</td></tr>
<tr><td style="padding:18px 28px 24px;font-size:12px;line-height:1.5;color:#6B7A90">Unofficial supporter site. Not authorized by any candidate or candidate's committee. We never ask for money.<br><a href="${unsubUrl}" style="color:#6B7A90">Unsubscribe</a></td></tr>
</table></td></tr></table></body></html>`;
  return { subject, html, text, unsubUrl };
}

export async function sendWelcome(env, { email, firstName, code, token }) {
  const m = welcomeEmail({ firstName, code, token });
  return sendMail(env, { to: email, ...m });
}
