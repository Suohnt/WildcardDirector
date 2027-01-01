// Wildcard Director: the settings panel (lives in the Extensions drawer). Plain DOM, no dependencies.
import * as E from './engine.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FREQ = { always: { mode: 'always' }, often: { mode: 'chance', chance: 70 }, sometimes: { mode: 'chance', chance: 35 }, rare: { mode: 'chance', chance: 15 }, every2: { mode: 'every', every: 2 }, every4: { mode: 'every', every: 4 } };
const FREQ_LABEL = { always: 'Every message', often: 'Often (70%)', sometimes: 'Sometimes (35%)', rare: 'Rarely (15%)', every2: 'Every 2nd message', every4: 'Every 4th message' };
const freqOf = (t) => Object.entries(FREQ).find(([, f]) => f.mode === t.mode && (f.mode === 'always' || (f.mode === 'chance' && f.chance === +t.chance) || (f.mode === 'every' && f.every === +t.every)))?.[0] || 'custom';
const TABS = [['general', 'General', 'fa-gear'], ['content', 'Content', 'fa-pencil'], ['format', 'Formatting', 'fa-wand-magic-sparkles'], ['tools', 'Tools', 'fa-toolbox']];

export function mountUI(dir, root) {
  const S = () => dir.settings, C = () => dir.cfg;
  const get = (path) => path.split('.').reduce((o, k) => o?.[k], S());
  const set = (path, val) => { const ks = path.split('.'), last = ks.pop(); const o = ks.reduce((a, k) => a[k], S()); o[last] = val; dir.save(); };
  const open = new Set();                                           // expanded category ids (UI only)
  let previewText = null;

  // ---------------------------------------------------------------- field helpers
  const chk = (p, label, help = '') => `<label class="wd_check"><input type="checkbox" data-p="${p}" data-t="bool" ${get(p) ? 'checked' : ''}><span>${label}</span></label>${help ? `<small class="wd_help">${help}</small>` : ''}`;
  const num = (p, label, min = 0, max = 9999, help = '') => `<label class="wd_field"><span>${label}</span><input type="number" min="${min}" max="${max}" data-p="${p}" data-t="num" value="${esc(get(p))}"></label>${help ? `<small class="wd_help">${help}</small>` : ''}`;
  const txt = (p, label, help = '', ph = '') => `<label class="wd_field"><span>${label}</span><input type="text" data-p="${p}" data-t="text" value="${esc(get(p))}" placeholder="${esc(ph)}"></label>${help ? `<small class="wd_help">${help}</small>` : ''}`;
  const area = (p, label, rows = 3, help = '') => `<label class="wd_field"><span>${label}</span><textarea rows="${rows}" data-p="${p}" data-t="text">${esc(get(p))}</textarea></label>${help ? `<small class="wd_help">${help}</small>` : ''}`;
  const sel = (p, label, options, help = '') => `<label class="wd_field"><span>${label}</span><select data-p="${p}" data-t="text">${options.map(([v, l]) => `<option value="${esc(v)}" ${String(get(p)) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>${help ? `<small class="wd_help">${help}</small>` : ''}`;
  const btn = (act, label, extra = '', cls = '') => `<button type="button" class="menu_button wd_btn ${cls}" data-act="${act}" ${extra}>${label}</button>`;
  const section = (title, body, help = '') => `<div class="wd_sec"><div class="wd_sec_h">${title}${help ? ` <span class="wd_q" title="${esc(help)}">?</span>` : ''}</div><div class="wd_sec_b">${body}</div></div>`;

  // ---------------------------------------------------------------- triggers
  function triggerHtml(base, t, key) {
    const n = `wd_t_${key}`;
    return `<div class="wd_trig">
      <label><input type="radio" name="${n}" data-act="tmode" data-base="${base}" data-mode="always" ${t.mode === 'always' ? 'checked' : ''}> Always</label>
      <label><input type="radio" name="${n}" data-act="tmode" data-base="${base}" data-mode="chance" ${t.mode === 'chance' ? 'checked' : ''}> Chance <input type="number" min="0" max="100" class="wd_n" data-p="${base}.chance" data-t="num" value="${esc(t.chance)}"> %</label>
      <label><input type="radio" name="${n}" data-act="tmode" data-base="${base}" data-mode="every" ${t.mode === 'every' ? 'checked' : ''}> Every <input type="number" min="1" class="wd_n" data-p="${base}.every" data-t="num" value="${esc(t.every)}"> messages</label></div>`;
  }

  // ---------------------------------------------------------------- tabs
  function tabGeneral() {
    const s = S(), names = Object.keys(s.presets), ck = dir.characterKey(), bound = ck && s.bindings[ck];
    const presets = section('Presets', `
      <label class="wd_field"><span>Current preset</span><select id="wd_preset"><option value="">(unsaved settings)</option>${names.map(n => `<option ${n === s.current ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <div class="wd_row"><input type="text" id="wd_pname" placeholder="Preset name" value="${esc(s.current)}">${btn('p-save', '💾 Save')}</div>
      <div class="wd_row">${btn('p-load', '🔄 Reload')}${btn('p-export', '⬇ Export')}${btn('p-import', '⬆ Import')}${btn('p-new', '📄 Defaults')}${btn('p-del', '🗑 Delete')}<input type="file" id="wd_file" accept=".json,application/json" hidden></div>
      <small class="wd_help">Everything you change is saved automatically. A preset is a named copy you can switch back to or share.</small>`);
    const link = section('Character preset', `<small class="wd_help">Loads a preset automatically when you open a chat with this character.</small>
      <div>Current character: <b>${esc(dir.ctx.name2 || '(none)')}</b></div><div>Linked preset: <i>${bound ? esc(bound) : '(none)'}</i></div>
      <div class="wd_row">${btn('link', '🔗 Link to character')}${btn('unlink', 'Clear')}</div>`);
    const beh = section('Popup and behavior', `${chk('config.popup.show', 'Show a popup with what was rolled')}
      ${num('config.popup.seconds', 'Popup time (seconds)', 0, 120, '0 keeps it on screen until you close it.')}
      ${sel('config.popup.as', 'Show each result as', [['label', 'Short label'], ['text', 'Full instruction'], ['both', 'Label and instruction']])}
      ${chk('config.rerollOnSwipe', 'Roll again when I swipe or regenerate', 'Off means swipes keep the same directions as the first try, so you compare like with like.')}
      ${chk('config.debug', 'Log to the browser console (for troubleshooting)')}`);
    return presets + link + beh;
  }

  function optionHtml(ci, oi, o, c) {
    return `<div class="wd_opt"><div class="wd_row wd_tight"><span class="wd_no">${oi + 1}</span>
      <input type="text" class="wd_grow" placeholder="Short label" data-p="config.categories.${ci}.options.${oi}.label" data-t="text" value="${esc(o.label)}">
      <label class="wd_w" title="How likely compared with the others. 0 = never.">×<input type="number" min="0" step="0.5" data-p="config.categories.${ci}.options.${oi}.weight" data-t="num" value="${esc(o.weight)}"></label>
      ${btn('opt-up', '▲', `data-ci="${ci}" data-oi="${oi}"`, 'wd_mini')}${btn('opt-down', '▼', `data-ci="${ci}" data-oi="${oi}"`, 'wd_mini')}${btn('opt-del', '✕', `data-ci="${ci}" data-oi="${oi}"`, 'wd_mini')}</div>
      <textarea rows="2" placeholder="The instruction the model receives" data-p="config.categories.${ci}.options.${oi}.text" data-t="text">${esc(o.text)}</textarea></div>`;
  }
  function categoryHtml(c, ci) {
    const isOpen = open.has(c.id);
    const head = `<div class="wd_cat_h"><input type="checkbox" title="Use this category" data-p="config.categories.${ci}.enabled" data-t="bool" ${c.enabled ? 'checked' : ''}>
      <input type="text" class="wd_grow wd_name" data-p="config.categories.${ci}.name" data-t="text" data-sync="label" value="${esc(c.name)}" title="Category name">
      ${btn('cat-toggle', isOpen ? '▾' : '▸', `data-ci="${ci}"`, 'wd_mini')}${btn('cat-up', '▲', `data-ci="${ci}"`, 'wd_mini')}${btn('cat-down', '▼', `data-ci="${ci}"`, 'wd_mini')}${btn('cat-dup', '⧉', `data-ci="${ci}"`, 'wd_mini')}${btn('cat-del', '🗑', `data-ci="${ci}"`, 'wd_mini')}</div>`;
    if (!isOpen) return `<div class="wd_cat ${c.enabled ? '' : 'wd_off'}">${head}<small class="wd_help">${c.options.length} options · ${FREQ_LABEL[freqOf(c.trigger)] || 'custom timing'}</small></div>`;
    return `<div class="wd_cat ${c.enabled ? '' : 'wd_off'}">${head}${triggerHtml(`config.categories.${ci}.trigger`, c.trigger, c.id)}
      <div class="wd_row">${chk(`config.categories.${ci}.noRepeat`, "Don't repeat the same pick twice in a row")}${chk(`config.categories.${ci}.toast`, 'Show in popup')}</div>
      <label class="wd_field"><span>Pin one option (always use it)</span><select data-p="config.categories.${ci}.pin" data-t="int"><option value="-1" ${c.pin < 0 ? 'selected' : ''}>Random (no pin)</option>${c.options.map((o, i) => `<option value="${i}" ${c.pin === i ? 'selected' : ''}>${esc(o.label || 'Option ' + (i + 1))}</option>`).join('')}</select></label>
      ${c.options.map((o, oi) => optionHtml(ci, oi, o, c)).join('')}${btn('opt-add', '＋ Add option', `data-ci="${ci}"`)}</div>`;
  }
  function reminderHtml(r, i) {
    return `<div class="wd_cat ${r.enabled ? '' : 'wd_off'}"><div class="wd_cat_h"><input type="checkbox" data-p="config.reminders.${i}.enabled" data-t="bool" ${r.enabled ? 'checked' : ''}>
      <input type="text" class="wd_grow wd_name" data-p="config.reminders.${i}.name" data-t="text" value="${esc(r.name)}">
      <select data-p="config.reminders.${i}.source" data-t="text" data-rerender="1">${[['custom', 'My own text'], ['description', "Character's description"], ['personality', "Character's personality"], ['scenario', "Character's scenario"]].map(([v, l]) => `<option value="${v}" ${r.source === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      ${btn('rem-del', '🗑', `data-i="${i}"`, 'wd_mini')}</div>
      ${r.source === 'custom' ? `<textarea rows="3" placeholder="Text to send again" data-p="config.reminders.${i}.text" data-t="text">${esc(r.text)}</textarea>` : '<small class="wd_help">Sends that part of the character card again.</small>'}
      ${triggerHtml(`config.reminders.${i}.trigger`, r.trigger, r.id)}</div>`;
  }
  function tabContent() {
    const c = C();
    const rem = section('Reminders', `<small class="wd_help">Re-send important text now and then in long chats, so the model does not drift away from it.</small>${c.reminders.map(reminderHtml).join('')}${btn('rem-add', '＋ Add reminder')}`, 'Each reminder has its own timing. Character-card reminders use the card that is open.');
    const gen = section('General message', `${chk('config.general.enabled', 'Send a general message every time')}${area('config.general.text', 'Message', 3, 'Supports {char}, {user} and {msg_count}.')}`);
    const cats = section('Random categories', `${chk('config.enabled', 'Director is on (master switch)')}
      <div class="wd_row">${btn('cat-expand', '⤢ Expand all')}${btn('cat-collapse', '⤡ Collapse all')}${btn('cat-add', '＋ New category')}</div>${c.categories.map(categoryHtml).join('')}`, 'Each category picks one option at random for each message, using the timing you choose.');
    return rem + gen + cats;
  }
  function tabFormat() {
    const c = C();
    const flow = `<div class="wd_flow">${['Prefix', 'Header', 'Reminders', 'General message', 'Categories', 'Suffix'].map(x => `<span>${x}</span>`).join('<i>→</i>')}</div>`;
    return section('Output structure', flow + sel('config.wrap', 'Wrap the block in', [['brackets', '[ square brackets ]'], ['ooc', '(OOC: ... )'], ['xml', '<tag> ... </tag>'], ['none', 'Nothing']]) + (c.wrap === 'xml' ? txt('config.xmlTag', 'Tag name') : '') +
      sel('config.position', 'Put it', [['end', 'After my message'], ['start', 'Before my message']], 'It is added to your message only when it is sent, and never saved in the chat.') + txt('config.skipMarker', 'Skip marker', 'Type this anywhere in a message to send that one message without directions. The marker itself is removed. Leave empty to disable.')) +
      section('Wording', `${area('config.prefix', 'Prefix (before everything)', 2)}${area('config.header', 'Header', 2)}${txt('config.labels.reminders', 'Label for reminders')}${txt('config.labels.general', 'Label for the general message', 'Leave empty to send it without a label.')}${txt('config.lineFormat', 'Line format for each category', 'Use {label}, {option} and {text}.')}${txt('config.separator', 'Separator between lines', 'Use \\n for a new line.')}${area('config.suffix', 'Suffix (after everything)', 2)}`) +
      section('Category labels', `<small class="wd_help">The name the model sees for each category.</small>${c.categories.map((k, i) => txt(`config.categories.${i}.label`, esc(k.name))).join('')}`);
  }
  function tabTools() {
    const pv = previewText;
    return section('Injection preview', `${btn('preview', '👁 Generate preview')}<div class="wd_tok">Tokens: ${pv ? pv.tokens : '--'}</div><pre class="wd_pre">${pv ? esc(pv.text || '(nothing would be added this time)') : '(Click "Generate preview" to see a sample. It does not change anything.)'}</pre>${pv?.lines?.length ? `<small class="wd_help">${pv.lines.map(esc).join('<br>')}</small>` : ''}`, 'A sample roll with your current settings. Also available as /wd-preview.') +
      section('This chat', `<div class="wd_last">${esc(dir.lastInfo || 'Nothing sent yet in this session.')}</div><div class="wd_row">${btn('reroll', '🎲 Fresh roll for the next reply')}${btn(dir.chatOff ? 'chat-on' : 'chat-off', dir.chatOff ? 'Turn on for this chat' : 'Turn off for this chat')}</div>`) +
      section('Commands', `<div class="wd_cmds"><code>/wd-preview</code> show a sample<br><code>/wd-reroll</code> fresh roll for the next reply<br><code>/wd on</code> · <code>/wd off</code> master switch<br><code>/wd chat-on</code> · <code>/wd chat-off</code> this chat only<br><code>/wd status</code> what happened last</div>`);
  }
  function simpleMode() {
    const c = C();
    return section('Quick setup', `${chk('config.enabled', 'Enable Wildcard Director')}${c.categories.map((k, i) => `<div class="wd_simple"><label class="wd_check"><input type="checkbox" data-p="config.categories.${i}.enabled" data-t="bool" ${k.enabled ? 'checked' : ''}><span>${esc(k.name)}</span></label>
      <select data-act="freq" data-ci="${i}">${Object.entries(FREQ_LABEL).map(([v, l]) => `<option value="${v}" ${freqOf(k.trigger) === v ? 'selected' : ''}>${l}</option>`).join('')}${freqOf(k.trigger) === 'custom' ? '<option value="custom" selected>Custom</option>' : ''}</select></div>`).join('')}
      ${area('config.general.text', 'General message (sent every time)', 3)}${chk('config.popup.show', 'Show a popup with what was rolled')}`) + `<div class="wd_row">${btn('preview', '👁 Preview')}</div>` + (previewText ? `<pre class="wd_pre">${esc(previewText.text || '(nothing would be added this time)')}</pre>` : '');
  }

  // ---------------------------------------------------------------- render
  function render() {
    const ui = S().ui;
    const head = `<div class="wd_desc">Adds variety to replies by sending hidden directions with your messages. Set it up once, then forget it.</div>
      <div class="wd_modes">${btn('mode-simple', 'Simple', '', ui.mode === 'simple' ? 'wd_on' : '')}${btn('mode-advanced', 'Advanced', '', ui.mode === 'advanced' ? 'wd_on' : '')}</div>
      ${chk('config.enabled', 'Enable Wildcard Director')}`;
    let body;
    if (ui.mode === 'simple') body = simpleMode();
    else {
      const tabs = `<div class="wd_tabs">${TABS.map(([k, l, ic]) => `<button type="button" data-act="tab" data-tab="${k}" class="${ui.tab === k ? 'wd_on' : ''}"><i class="fa-solid ${ic}"></i> ${l}</button>`).join('')}</div>`;
      body = tabs + ({ general: tabGeneral, content: tabContent, format: tabFormat, tools: tabTools }[ui.tab] || tabGeneral)();
    }
    root.innerHTML = `<div class="wd_root">${head}${body}</div>`;
  }
  dir.onSettingsReplaced = render;

  // ---------------------------------------------------------------- events
  const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };
  const actions = {
    'mode-simple': () => { S().ui.mode = 'simple'; },
    'mode-advanced': () => { S().ui.mode = 'advanced'; },
    tab: (el) => { S().ui.tab = el.dataset.tab; },
    'cat-toggle': (el) => { const c = C().categories[+el.dataset.ci]; open.has(c.id) ? open.delete(c.id) : open.add(c.id); },
    'cat-expand': () => C().categories.forEach(c => open.add(c.id)),
    'cat-collapse': () => open.clear(),
    'cat-add': () => { const c = { id: E.uid(), name: 'New category', label: 'New category', enabled: true, trigger: { mode: 'always', chance: 100, every: 2 }, noRepeat: true, pin: -1, toast: true, options: [{ label: 'Option 1', text: '', weight: 1 }, { label: 'Option 2', text: '', weight: 1 }] }; C().categories.push(c); open.add(c.id); },
    'cat-del': (el) => { const i = +el.dataset.ci; if (confirm(`Delete "${C().categories[i].name}"?`)) C().categories.splice(i, 1); },
    'cat-dup': (el) => { const i = +el.dataset.ci, c = E.clone(C().categories[i]); c.id = E.uid(); c.name += ' copy'; c.label = c.name; C().categories.splice(i + 1, 0, c); open.add(c.id); },
    'cat-up': (el) => move(C().categories, +el.dataset.ci, -1), 'cat-down': (el) => move(C().categories, +el.dataset.ci, 1),
    'opt-add': (el) => { C().categories[+el.dataset.ci].options.push({ label: '', text: '', weight: 1 }); },
    'opt-del': (el) => { const c = C().categories[+el.dataset.ci], o = +el.dataset.oi; c.options.splice(o, 1); if (c.pin >= c.options.length || c.pin === o) c.pin = -1; else if (c.pin > o) c.pin--; },
    'opt-up': (el) => move(C().categories[+el.dataset.ci].options, +el.dataset.oi, -1), 'opt-down': (el) => move(C().categories[+el.dataset.ci].options, +el.dataset.oi, 1),
    'rem-add': () => C().reminders.push({ id: E.uid(), enabled: true, name: 'Reminder', source: 'custom', text: '', trigger: { mode: 'every', chance: 100, every: 4 } }),
    'rem-del': (el) => C().reminders.splice(+el.dataset.i, 1),
    tmode: (el) => { const base = el.dataset.base.split('.').reduce((o, k) => o[k], S()); base.mode = el.dataset.mode; },
    freq: (el) => { const c = C().categories[+el.dataset.ci]; if (el.value !== 'custom') c.trigger = { chance: 100, every: 2, ...FREQ[el.value] }; },
    'p-save': () => { const n = dir.savePreset(root.querySelector('#wd_pname').value); dir.toast(`Saved preset "${n}".`); },
    'p-load': () => { const n = root.querySelector('#wd_preset').value; if (n) dir.loadPreset(n); else dir.toast('Pick a preset first.', 'error'); },
    'p-new': () => { if (confirm('Replace your current settings with the defaults? Saved presets are kept.')) { S().config = E.defaultConfig(); S().current = ''; dir.save(); } },
    'p-del': () => { const n = root.querySelector('#wd_preset').value; if (n && confirm(`Delete preset "${n}"?`)) dir.deletePreset(n); },
    'p-export': () => { const n = root.querySelector('#wd_preset').value; const blob = new Blob([E.exportPreset(S(), n)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `wildcard-director-${(n || 'settings').replace(/[^\w-]+/g, '_')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); },
    'p-import': () => { root.querySelector('#wd_file').click(); },
    link: () => dir.toast(dir.linkCharacter()), unlink: () => { dir.clearLink(); },
    preview: () => { previewText = dir.preview(); },
    reroll: () => dir.toast(dir.rerollNext()),
    'chat-off': async () => dir.toast(await dir.setChatOff(true)), 'chat-on': async () => dir.toast(await dir.setChatOff(false)),
  };
  const guard = (fn) => { try { return fn(); } catch (e) { dir.toast(e.message || String(e), 'error'); } };

  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]'); if (!el || el.tagName === 'SELECT' || el.type === 'radio') return;
    const fn = actions[el.dataset.act]; if (!fn) return;
    const res = guard(() => fn(el)), done = () => { dir.save(); render(); };
    if (res && typeof res.then === 'function') res.then(done, done); else done();
  });
  root.addEventListener('change', (e) => {
    const el = e.target;
    if (el.id === 'wd_file') { const f = el.files?.[0]; if (!f) return; f.text().then(t => { guard(() => dir.toast(`Imported "${dir.importPreset(t)}".`)); render(); }); el.value = ''; return; }
    if (el.id === 'wd_preset') { if (el.value) guard(() => dir.loadPreset(el.value)); else S().current = ''; render(); return; }
    if (el.dataset.act === 'freq' || el.dataset.act === 'tmode') { guard(() => actions[el.dataset.act](el)); dir.save(); render(); return; }
    if (el.dataset.p) { writeField(el); if (el.dataset.rerender || el.dataset.t === 'int' || el.dataset.p.endsWith('.enabled') || el.dataset.p === 'config.wrap') render(); }
  });
  root.addEventListener('input', (e) => { const el = e.target; if (el.dataset.p && (el.tagName === 'TEXTAREA' || el.type === 'text' || el.type === 'number')) writeField(el); });
  function writeField(el) {
    const t = el.dataset.t; let v = el.value;
    if (t === 'bool') v = el.checked; else if (t === 'num') v = v === '' ? 0 : Number(v); else if (t === 'int') v = parseInt(v, 10);
    let prevName;
    const holder = el.dataset.sync ? el.dataset.p.split('.').slice(0, -1).reduce((a, k) => a[k], S()) : null;
    if (holder) prevName = holder.name;
    set(el.dataset.p, v);
    if (holder && holder[el.dataset.sync] === prevName) holder[el.dataset.sync] = v;     // the model-facing label follows the name until you change it yourself
  }
  render();
  return { render };
}
