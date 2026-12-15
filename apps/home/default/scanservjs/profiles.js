// Injected into the scanservjs page by the ingress (see kustomization.yaml).
// Adds one-click "Scan to <folder>" buttons below the Scan/Preview/Clear row.
// Values mirror the Easy Printer Manager profiles on Windows; the pipeline
// "Scan to <name>" (config.local.js) converts to PDF and moves the file into
// the matching Paperless folder.
(function () {
  if (window.__scanProfilesLoaded) return;
  window.__scanProfilesLoaded = true;

  const PROFILES = [
    { name: 'Bills',     mode: 'Gray',  resolution: 300 },
    { name: 'Cbee',      mode: 'Gray',  resolution: 300 },
    { name: 'Household', mode: 'Gray',  resolution: 300 },
    { name: 'Kids',      mode: 'Gray',  resolution: 300 },
    { name: 'Misc',      mode: 'Gray',  resolution: 300 },
    { name: 'Official',  mode: 'Color', resolution: 300 },
  ];
  const A4 = { left: 0, top: 0, width: 210, height: 297 };

  const store = {
    get(key, fallback) { try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* ignore */ } },
  };

  const host = document.createElement('div');
  host.style.cssText = 'display:block;width:100%;margin-top:12px;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { all: initial; display: block; }
      * { box-sizing: border-box; font: 14px/1.4 Roboto, "Segoe UI", system-ui, sans-serif; }
      .wrap { padding-top: 12px; border-top: 1px solid var(--line);
        --fg: #1d1d1f; --line: #d0d0d4; --accent: #1976d2; --ok: #2e7d32; --err: #c62828; color: var(--fg); }
      .wrap.dark { --fg: #eaeaea; --line: #3a3a3e; --accent: #64b5f6; --ok: #81c784; --err: #ef9a9a; }
      h3 { margin: 0 0 8px; font-size: 13px; font-weight: 500; letter-spacing: .04em; text-transform: uppercase; opacity: .7; }
      .source { display: flex; gap: 6px; margin-bottom: 8px; }
      .source label { flex: 1; text-align: center; padding: 5px; border: 1px solid var(--line); border-radius: 8px; cursor: pointer; font-size: 13px; }
      .source input { position: absolute; opacity: 0; pointer-events: none; }
      .source label:has(input:checked) { border-color: var(--accent); color: var(--accent); font-weight: 600; box-shadow: 0 0 0 1px var(--accent); }
      .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr)); gap: 6px; }
      button { text-align: left; padding: 7px 10px; border: 1px solid var(--line); border-radius: 8px; background: transparent; color: var(--fg); cursor: pointer; }
      button:hover:not(:disabled) { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 10%, transparent); }
      button:disabled { opacity: .5; cursor: progress; }
      button strong { display: block; }
      button small { opacity: .7; font-size: 12px; }
      .status { margin-top: 8px; min-height: 1.4em; font-size: 13px; }
      .status.ok { color: var(--ok); } .status.err { color: var(--err); }
    </style>
    <div class="wrap">
      <h3>Scan to Paperless</h3>
      <div class="source" role="radiogroup" aria-label="Paper source">
        <label><input type="radio" name="source" value="ADF"><span>Feeder (multi-page)</span></label>
        <label><input type="radio" name="source" value="Flatbed"><span>Flatbed (one page)</span></label>
      </div>
      <div class="grid"></div>
      <div class="status" aria-live="polite"></div>
    </div>`;

  const wrap = root.querySelector('.wrap');
  const grid = root.querySelector('.grid');
  const status = root.querySelector('.status');
  const radios = root.querySelectorAll('input[name=source]');

  function say(text, kind) { status.textContent = text; status.className = 'status ' + (kind || ''); }
  function setBusy(busy) {
    grid.querySelectorAll('button').forEach(b => { b.disabled = busy; });
  }
  function source() { return root.querySelector('input[name=source]:checked').value; }

  async function scan(profile) {
    const feeder = source() === 'ADF';
    setBusy(true);
    say(`Scanning "${profile.name}" from the ${feeder ? 'feeder' : 'flatbed'}…`);
    try {
      const context = await (await fetch('/api/v1/context')).json();
      const device = context.devices[0];
      if (!device) throw new Error('No scanner found');
      const response = await fetch('/api/v1/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          params: Object.assign({ deviceId: device.id, resolution: profile.resolution, mode: profile.mode, source: source() }, A4),
          filters: [],
          pipeline: `Scan to ${profile.name}`,
          batch: feeder ? 'auto' : 'none',
          index: 1
        })
      });
      if (!response.ok) throw new Error(`${response.status} ${(await response.text()).slice(0, 200)}`);
      await response.json();
      say(`Done. Sent to Paperless "${profile.name}".`, 'ok');
    } catch (error) {
      say(`Failed: ${error.message}`, 'err');
    } finally {
      setBusy(false);
    }
  }

  PROFILES.forEach(profile => {
    const button = document.createElement('button');
    button.type = 'button';
    const title = document.createElement('strong');
    title.textContent = profile.name;
    const detail = document.createElement('small');
    detail.textContent = `${profile.mode === 'Gray' ? 'Gray' : 'Colour'}, ${profile.resolution} dpi`;
    button.append(title, detail);
    button.addEventListener('click', () => scan(profile));
    grid.appendChild(button);
  });

  const saved = store.get('profiles.source', 'ADF');
  radios.forEach(r => {
    r.checked = r.value === saved;
    r.addEventListener('change', () => store.set('profiles.source', r.value));
  });
  if (!root.querySelector('input[name=source]:checked')) radios[0].checked = true;

  // Place the block under the Scan/Preview/Clear row. The three buttons are the
  // only ones coloured blue/green/amber, which also works in any UI language.
  // Vue re-renders the page when you switch tabs, so re-attach when needed.
  function sync() {
    const scan = document.querySelector('button.v-btn.text-blue');
    const row = scan && scan.parentElement;
    if (row && document.querySelector('button.v-btn.text-green') && row.nextElementSibling !== host) {
      row.after(host);
    }
    wrap.classList.toggle('dark', !!document.querySelector('.v-theme--dark'));
  }
  // coalesce bursts of DOM changes into one check per frame
  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; sync(); });
  }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  sync();
})();
