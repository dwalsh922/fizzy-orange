// Mailing list sign-up, shared by the homepage and /join. Each [data-signup-box] holds a form
// (name, email, a hidden bot trap), a .form-note for problems and typo suggestions, and a .success panel.
// A copy of the form hosted on another site sets data-api to this site's address, so sign-ups still land here.
// The checks (including the instant inbox check) happen in functions/api/subscribe.ts.
(() => {
  const OK_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // Cloudflare Turnstile, the "are you a person" check (functions/_lib/turnstile.ts). Loaded the first time a
  // fan starts filling in a form, invisible unless Cloudflare wants a tick in a box. Empty key = switched off.
  // If it can't load (blocked, offline, a local preview) the form still sends; the server decides.
  const TURNSTILE_SITE_KEY = '0x4AAAAAAGXkr-dsgz7lKNn0';
  let turnstileLoad = null;
  function loadTurnstile(){
    if (!TURNSTILE_SITE_KEY) return Promise.resolve(null);
    return turnstileLoad || (turnstileLoad = new Promise(done => {
      if (window.turnstile) return done(window.turnstile);
      window.onFizzyTurnstile = () => done(window.turnstile || null);
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onFizzyTurnstile';
      s.async = true; s.onerror = () => done(null);
      document.head.appendChild(s);
    }));
  }
  document.querySelectorAll('[data-signup-box]').forEach(box => {
    const form = box.querySelector('form');
    const note = box.querySelector('.form-note');
    const success = box.querySelector('.success');
    const btn = form.querySelector('button[type=submit]');
    const label = btn.textContent;
    let confirmed = false;   // the fan said "no, my address is right" to a typo suggestion

    // the person check: one widget per form, started on the first focus, a fresh pass for every send
    const check = document.createElement('div');
    check.className = 'human-check'; check.style.gridColumn = '1 / -1';
    form.appendChild(check);
    let ts = null, widget = null, failed = false, asking = false, started = null;
    const startCheck = () => started || (started = loadTurnstile().then(t => {
      ts = t;
      if (t) widget = t.render(check, { sitekey: TURNSTILE_SITE_KEY, action: 'signup', appearance: 'interaction-only', theme: 'light', 'response-field': false,
        'error-callback': () => { failed = true; },
        'before-interactive-callback': () => { asking = true; check.style.marginTop = '12px'; },
        'after-interactive-callback': () => { asking = false; } });
    }).catch(() => {}));
    async function pass(){
      await startCheck();
      // Cloudflare is showing its tick box: no point waiting, the fan has to tick it
      for (let i = 0; i < 80 && ts && widget !== null && !failed && !(asking && i >= 4); i++) {
        const t = ts.getResponse(widget);
        if (t) return t;
        await new Promise(r => setTimeout(r, 250));
      }
      return '';
    }
    form.addEventListener('focusin', () => { startCheck(); }, { once: true });

    const hideNote = () => { note.hidden = true; note.replaceChildren(); };
    function showNote(message, suggest, isQuestion){
      note.className = 'form-note' + (suggest ? '' : ' err');
      const p = document.createElement('p'); p.style.margin = '0';
      if (suggest && isQuestion) { p.append('Did you mean '); const b = document.createElement('b'); b.textContent = suggest; p.append(b, '?'); }
      else p.textContent = message;
      note.replaceChildren(p);
      if (suggest) {
        const row = document.createElement('div'); row.className = 'note-btns';
        const yes = document.createElement('button'); yes.type = 'button'; yes.className = 'btn'; yes.textContent = 'Yes, fix it';
        yes.addEventListener('click', () => { form.email.value = suggest; confirmed = false; hideNote(); form.requestSubmit(); });
        row.appendChild(yes);
        if (isQuestion) {
          const no = document.createElement('button'); no.type = 'button'; no.className = 'btn ghost'; no.textContent = 'No, mine is right';
          no.addEventListener('click', () => { confirmed = true; hideNote(); form.requestSubmit(); });
          row.appendChild(no);
        }
        note.appendChild(row);
      }
      note.hidden = false;
    }
    function done(message){
      success.textContent = message;
      box.classList.add('sent');
      success.setAttribute('tabindex', '-1'); success.focus({ preventScroll: true });
    }

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const name = form.first_name.value.trim(), email = form.email.value.trim();
      if (!name) { showNote('Add your first name so we can say hi properly.'); form.first_name.focus(); return; }
      if (!OK_SHAPE.test(email)) { showNote("That doesn't look like an email address. Check for typos."); form.email.focus(); return; }
      hideNote();
      btn.disabled = true; btn.textContent = 'Checking...';
      const human = await pass();
      if (!human && asking) {
        btn.disabled = false; btn.textContent = label;
        showNote('Tick the “Verify you are human” box, then press the button again.');
        return;
      }
      const fd = new FormData(form); if (confirmed) fd.set('confirmed', '1');
      if (human) fd.set('cf-turnstile-response', human);
      let r = null, j = {};
      try { r = await fetch((box.dataset.api || '') + '/api/subscribe', { method: 'POST', body: fd }); j = await r.json().catch(() => ({})); } catch (_) {}
      btn.disabled = false; btn.textContent = label;
      if (ts && widget !== null) { failed = false; ts.reset(widget); } // a pass works once
      if (r && r.ok) done(j.message || "You're on the list. See you down the front.");
      else if (r && (r.status === 400 || r.status === 429)) {
        showNote(j.message || "That doesn't look like an email address. Check for typos.", j.suggest, /^Did you mean/.test(j.message || ''));
        if (!j.suggest) (j.field === "name" ? form.first_name : form.email).focus();
      } else {
        // the database isn't reachable (or this is a local preview): fall back to an email to the band
        const to = box.dataset.email || 'luke@sleepover.club';
        location.href = 'mailto:' + to + '?subject=' + encodeURIComponent('Add me to the mailing list') + '&body=' + encodeURIComponent('Please add ' + name + ' (' + email + ') to the Fizzy Orange mailing list.');
        done("Your email app should open now. Hit send and you're on the list.");
      }
    });
    form.addEventListener('input', e => { if (e.target === form.email) confirmed = false; hideNote(); });
  });
})();
