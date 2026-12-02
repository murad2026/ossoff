// Moderator dashboard: review queue, publish / reject / hide, team management, audit log.
(() => {
  const API = ((window.SITE_CONFIG || {}).API_BASE || '').replace(/\/+$/, '');
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let token = sessionStorage.getItem('do28_mod') || '';
  let me = null, tab = 'pending';

  async function call(path, body) {
    const r = await fetch(API + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
    if (r.status === 401) { signOut(); throw new Error('Token not accepted.'); }
    if (!r.ok) throw new Error('Request failed (' + r.status + ')');
    return r.json();
  }

  if (!API) { $('#loginMsg').textContent = 'Set API_BASE in config.js first — the moderator area needs the live API.'; }

  $('#login').addEventListener('submit', async (e) => {
    e.preventDefault(); token = $('#tok').value.trim();
    try { me = await call('/api/admin/me'); sessionStorage.setItem('do28_mod', token); start(); }
    catch (err) { $('#loginMsg').textContent = err.message; }
  });
  $('#logout').addEventListener('click', signOut);
  function signOut() { sessionStorage.removeItem('do28_mod'); token = ''; me = null; $('#panel').hidden = true; $('#login').hidden = false; $('#who').textContent = ''; }

  function start() {
    $('#login').hidden = true; $('#panel').hidden = false;
    $('#who').textContent = `Signed in as ${me.name} (${me.role}).`;
    $('#teamTab').hidden = me.role === 'moderator';
    $('#volTab').hidden = me.role === 'moderator';
    $('#funTab').hidden = me.role === 'moderator';
    show('pending');
  }
  document.querySelector('.tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]'); if (b) show(b.dataset.tab);
  });

  async function show(t) {
    tab = t;
    document.querySelectorAll('.tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
    $('#view').innerHTML = '<p>Loading…</p>';
    try {
      if (t === 'team') return team();
      if (t === 'log') return log();
      if (t === 'volunteers') return volunteers();
      if (t === 'funnel') return funnel();
      const rows = await call('/api/admin/queue?status=' + t);
      if (!rows.length) { $('#view').innerHTML = '<p class="empty">Nothing here.</p>'; return; }
      $('#view').innerHTML = rows.map(r => `
        <article class="item${r.appeal ? ' appeal' : ''}" data-id="${esc(r.id)}">
          <div class="meta"><b>${esc(r.first_name)}, ${esc(r.state)}</b><span>${new Date(r.created_at).toLocaleString()}</span>
            ${r.appeal ? '<span class="flag">Appeal</span>' : ''}
            ${r.ai_verdict ? `<span class="flag">AI: ${esc(r.ai_verdict)}${r.ai_category && r.ai_category !== 'ok' ? ' · ' + esc(r.ai_category) : ''}</span>` : ''}
            ${(r.signals || []).map(s => `<span class="flag">${esc(s.replace('_', ' '))}</span>`).join('')}
            ${r.reviewed_by ? `<span>Reviewed by ${esc(r.reviewed_by)}</span>` : ''}</div>
          ${r.headline ? `<h3 style="margin:8px 0 0">${esc(r.headline)}</h3>` : ''}
          <blockquote>“${esc(r.text)}”</blockquote>
          ${r.ai_reason ? `<p class="meta">AI note: ${esc(r.ai_reason)}</p>` : ''}
          <div class="act">
            <input class="note" placeholder="Note for the log (optional)" aria-label="Note">
            ${t !== 'approved' ? '<button class="btn btn-red btn-sm" data-do="approved">Publish</button>' : ''}
            ${t !== 'rejected' ? '<button class="btn btn-outline btn-sm" data-do="rejected">Reject</button>' : ''}
            ${t === 'approved' ? '<button class="btn btn-navy btn-sm" data-do="hidden">Hide from wall</button>' : ''}
          </div>
        </article>`).join('');
    } catch (err) { $('#view').innerHTML = `<p class="form-msg err">${esc(err.message)}</p>`; }
  }

  $('#view').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-do]'); if (!b) return;
    const item = b.closest('.item'); b.disabled = true;
    try {
      await call('/api/admin/decide', { id: item.dataset.id, status: b.dataset.do, note: item.querySelector('.note').value });
      item.remove();
    } catch (err) { b.disabled = false; alert(err.message); }
  });

  // Funnel: unique browsers per step (each browser counts once per step).
  const STEP_NAMES = { visit: 'Visited', yes: 'Said yes', state: 'Added state', email: 'Gave email', story_start: 'Started a story', story: 'Posted a story', share: 'Clicked share', volunteer: 'Volunteered' };
  async function funnel() {
    const f = await call('/api/admin/funnel');
    const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
    const col = (o, base) => f.steps.map(s => `<td>${(o[s] || 0).toLocaleString()}<small> ${s === 'visit' ? '' : pct(o[s] || 0, o[base] || 0)}</small></td>`);
    const rows = f.steps.map((s, i) => `<tr><th>${STEP_NAMES[s] || s}</th>${[f.d1, f.d7, f.all].map(o => `<td>${(o[s] || 0).toLocaleString()}${i ? `<small> ${pct(o[s] || 0, o.visit || 0)}</small>` : ''}</td>`).join('')}</tr>`).join('');
    $('#view').innerHTML = `
      <p class="meta">Unique browsers per step. Percent = share of visitors. Tracking started when this tab was added, so older supporters aren't in these numbers.</p>
      <table class="ftab"><thead><tr><th></th><th>Last 24 h</th><th>Last 7 days</th><th>All time</th></tr></thead><tbody>${rows}</tbody></table>
      <h3>Where visitors came from (7 days)</h3>
      <table class="ftab"><thead><tr><th>Source</th><th>Visits</th><th>Said yes</th><th>Rate</th></tr></thead><tbody>
        ${f.sources.map(r => `<tr><th>${esc(r.src)}</th><td>${r.visits}</td><td>${r.yes}</td><td>${pct(r.yes, r.visits)}</td></tr>`).join('') || '<tr><td colspan="4">No data yet.</td></tr>'}
      </tbody></table>
      <h3>By day</h3>
      <table class="ftab"><thead><tr><th>Day</th><th>Visits</th><th>Yes</th><th>Email</th><th>Story</th><th>Share</th></tr></thead><tbody>
        ${f.daily.map(r => `<tr><th>${esc(r.day)}</th><td>${r.visits}</td><td>${r.yes}</td><td>${r.email}</td><td>${r.story}</td><td>${r.share}</td></tr>`).join('') || '<tr><td colspan="6">No data yet.</td></tr>'}
      </tbody></table>
      <h3>Top personal links</h3>
      <table class="ftab"><thead><tr><th>Code</th><th>Yes votes through it</th></tr></thead><tbody>
        ${f.topReferrers.map(r => `<tr><th>${esc(r.ref)}</th><td>${r.yes}</td></tr>`).join('') || '<tr><td colspan="2">No data yet.</td></tr>'}
      </tbody></table>
      <h3>One-off email to early story authors</h3>
      <div id="catchup"><p class="meta">Loading…</p></div>
      <h3>Email list</h3>
      <p>${(f.subscribers.total || 0).toLocaleString()} subscribers, ${(f.subscribers.unsub || 0).toLocaleString()} unsubscribed.
        <button class="btn btn-navy btn-sm" id="csvBtn" type="button">Download CSV</button></p>`;
    loadCatchup();
    $('#csvBtn').addEventListener('click', async () => {
      const r = await fetch(API + '/api/admin/subscribers.csv', { headers: { Authorization: 'Bearer ' + token } });
      const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = 'subscribers.csv'; a.click();
    });
  }

  // Story authors who joined before the email list existed get one "here's your link" email.
  async function loadCatchup() {
    const box = $('#catchup');
    try {
      const c = await call('/api/admin/catchup', {});
      if (!c.pending) { box.innerHTML = '<p>Sent to everyone. Nothing left to send.</p>'; return; }
      box.innerHTML = `
        <p><b>${c.pending}</b> story authors haven't received it yet. Subject: <b>${esc(c.subject)}</b></p>
        <details><summary>Preview the email</summary><iframe title="Email preview" style="width:100%;max-width:620px;height:640px;border:1px solid #E3E8F0;border-radius:8px;margin-top:8px" srcdoc="${esc(c.html)}"></iframe></details>
        ${c.mailReady ? `<p><button class="btn btn-red btn-sm" id="catchupSend" type="button">Send to ${c.pending} people</button></p>` : '<p class="form-msg err">Email isn\'t set up on the server (RESEND_API_KEY missing).</p>'}`;
      const b = $('#catchupSend');
      if (b) b.addEventListener('click', async () => {
        if (!confirm(`Send this email to ${c.pending} people now? This can't be undone.`)) return;
        b.disabled = true; b.textContent = 'Sending…';
        try { const r = await call('/api/admin/catchup', { send: true }); box.innerHTML = `<p>Sent to <b>${r.sent}</b> people. Check Resend → Logs for delivery.</p>`; }
        catch (err) { b.disabled = false; b.textContent = 'Try again'; alert(err.message); }
      });
    } catch (err) { box.innerHTML = `<p class="form-msg err">${esc(err.message)}</p>`; }
  }

  async function team() {
    const rows = await call('/api/admin/moderators');
    $('#view').innerHTML = `
      <form id="addMod" class="item" style="border-left-color:var(--navy)">
        <h3 style="margin:0">Add a team member</h3>
        <div class="two"><div><label for="mName">Name</label><input id="mName" required maxlength="60"></div>
        <div><label for="mRole">Role</label><select id="mRole" class="select"><option value="moderator">Moderator — reviews posts</option>${me.role === 'owner' ? '<option value="admin">Admin — also manages the team</option>' : ''}</select></div></div>
        <button class="btn btn-navy" style="margin-top:12px">Create token</button>
        <div id="newTok"></div>
      </form>
      <table><thead><tr><th>Name</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map(m => `<tr><td>${esc(m.name)}</td><td>${esc(m.role)}</td><td>${m.active ? 'Active' : 'Removed'}</td>
        <td>${m.active ? `<button class="btn btn-outline btn-sm" data-off="${esc(m.id)}">Remove</button>` : ''}</td></tr>`).join('')}
      </tbody></table>`;
    $('#addMod').addEventListener('submit', async (e) => {
      e.preventDefault();
      const r = await call('/api/admin/moderators', { action: 'create', name: $('#mName').value, role: $('#mRole').value });
      $('#newTok').innerHTML = `<p><b>Send this token to ${esc(r.name)} privately.</b> It is shown only once:</p><p class="token">${esc(r.token)}</p>`;
    });
    $('#view').querySelectorAll('[data-off]').forEach(b => b.addEventListener('click', async () => {
      await call('/api/admin/moderators', { action: 'deactivate', id: b.dataset.off }); team();
    }));
  }

  async function volunteers() {
    const rows = await call('/api/admin/volunteers');
    if (!rows.length) { $('#view').innerHTML = '<p class="empty">No applications yet.</p>'; return; }
    const opts = ['new', 'contacted', 'active', 'declined'];
    $('#view').innerHTML = `<table><thead><tr><th>Name</th><th>State</th><th>Roles</th><th>Hours</th><th>Contact</th><th>About</th><th>Status</th></tr></thead><tbody>
      ${rows.map(v => `<tr><td>${esc(v.name)}</td><td>${esc(v.state)}</td><td>${esc((v.roles || []).join(', '))}</td><td>${esc(v.hours || '')}</td>
        <td>${esc(v.email)}${v.links ? '<br><small>' + esc(v.links) + '</small>' : ''}</td><td><small>${esc(v.about || '')}</small></td>
        <td><select class="select" data-vid="${esc(v.id)}" aria-label="Status">${opts.map(o => `<option${o === v.status ? ' selected' : ''}>${o}</option>`).join('')}</select></td></tr>`).join('')}
      </tbody></table>`;
    $('#view').querySelectorAll('select[data-vid]').forEach(s => s.addEventListener('change', () => call('/api/admin/volunteer-status', { id: s.dataset.vid, status: s.value })));
  }

  async function log() {
    const rows = await call('/api/admin/log');
    $('#view').innerHTML = `<table><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Note</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${new Date(r.created_at).toLocaleString()}</td><td>${esc(r.moderator_name)}</td><td>${esc(r.action)}</td><td>${esc(r.note || '')}</td></tr>`).join('')}
      </tbody></table>`;
  }

  if (token && API) call('/api/admin/me').then(m => { me = m; start(); }).catch(() => {});
})();
