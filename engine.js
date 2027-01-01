// Wildcard Director: pure logic (no SillyTavern calls). Defaults, triggers, random rolls, prompt building, presets.

export const uid = () => Math.random().toString(36).slice(2, 9);
export const clone = (o) => JSON.parse(JSON.stringify(o));
const opt = (label, text, weight = 1) => ({ label, text, weight });
const cat = (name, options, extra = {}) => ({ id: uid(), name, label: name, enabled: true, trigger: { mode: 'always', chance: 100, every: 2 }, noRepeat: true, pin: -1, toast: true, collapsed: true, options, ...extra });

export function defaultConfig() {
  return {
    enabled: true,
    header: 'Hidden writing directions for your next reply. Follow them quietly and never mention or quote them:',
    wrap: 'brackets', xmlTag: 'directions', position: 'end',
    lineFormat: '- {label}: {text}', separator: '\n', prefix: '', suffix: '',
    labels: { reminders: 'Reminders', general: 'Note' },
    skipMarker: '~~',
    general: { enabled: true, text: 'Vary your sentence structure and pacing from your earlier replies, and keep {char} in character.' },
    reminders: [
      { id: uid(), enabled: false, name: 'Personality', source: 'personality', text: '', trigger: { mode: 'every', chance: 100, every: 5 } },
      { id: uid(), enabled: false, name: 'Scenario', source: 'scenario', text: '', trigger: { mode: 'every', chance: 100, every: 8 } },
      { id: uid(), enabled: false, name: 'My reminder', source: 'custom', text: 'Stay consistent with your main instructions and the established story.', trigger: { mode: 'every', chance: 100, every: 4 } },
    ],
    categories: [
      cat('Length', [opt('Short', 'Keep this reply short: about 80 to 120 words.'), opt('Medium', 'Write a medium reply of about 150 to 220 words.'), opt('Long', 'Write a long, detailed reply of about 280 to 380 words.'), opt('Very long', 'Write a very long reply of 400 words or more.', 0.5)]),
      cat('Plot direction', [opt('Twist', 'Throw in a small, believable twist.'), opt('Complication', 'Add a complication the characters must deal with.'), opt('Accept and build', 'Accept what just happened and build on it.', 2), opt('New element', 'Introduce something new to the scene: a person, object or event.'), opt('Slow down', 'Slow the plot down and let the moment breathe.'), opt('Speed up', 'Move the plot forward noticeably.'), opt('Hold steady', 'Keep the current plot direction.', 2)]),
      cat('Character behavior', [opt('Emotional', 'Let {char} react emotionally.'), opt('Calm', 'Keep {char} calm and logical.', 2), opt('Vulnerable', 'Let {char} show a moment of vulnerability.'), opt('Defensive', 'Let {char} get defensive.'), opt('Playful', 'Let {char} be playful or teasing.'), opt('Suspicious', 'Let {char} be suspicious of something.'), opt('Daydreaming', 'Let {char} drift into a daydream or a memory.', 0.5)]),
      cat('Scene focus', [opt('Dialogue', 'Focus on dialogue.'), opt('Thoughts', 'Focus on inner thoughts.'), opt('Actions', 'Focus on physical action.'), opt('Environment', 'Focus on the surroundings and atmosphere.'), opt('Balanced', 'Balance dialogue, action and description.', 2), opt('Sensory', 'Focus on sensory detail: sound, smell, touch, texture.')]),
      cat('Tone and mood', [opt('Fun', 'Lighthearted and playful.'), opt('Dramatic', 'Tense and dramatic.'), opt('Intimate', 'Intimate and personal.'), opt('Mysterious', 'Mysterious and suspenseful.'), opt('Melancholic', 'Melancholic and reflective.'), opt('Energetic', 'Energetic and exciting.'), opt('Peaceful', 'Calm and peaceful.'), opt('Aggressive', 'Aggressive and heated.', 0.5)]),
    ],
    popup: { show: true, seconds: 4, as: 'label' },
    rerollOnSwipe: false, debug: false,
  };
}

export function defaultSettings() { return { config: defaultConfig(), presets: {}, current: '', bindings: {}, ui: { tab: 'general', mode: 'advanced' } }; }

/** Fill in any missing keys from the defaults so older saves keep working after an update. */
export function mergeDefaults(cfg, def = defaultConfig()) {
  for (const [k, v] of Object.entries(def)) {
    if (cfg[k] === undefined) cfg[k] = clone(v);
    else if (v && typeof v === 'object' && !Array.isArray(v) && typeof cfg[k] === 'object') mergeDefaults(cfg[k], v);
  }
  return cfg;
}

export function vars(text, v) {
  return String(text ?? '').replace(/\{\{?(char|user|msg_count)\}?\}/gi, (_, k) => String(v[k.toLowerCase()] ?? ''));
}

/** Does a trigger fire for this message? rnd is injectable for tests. */
export function fires(trigger, msgCount, rnd = Math.random) {
  const t = trigger || { mode: 'always' };
  if (t.mode === 'chance') return rnd() * 100 < Math.max(0, Math.min(100, +t.chance || 0));
  if (t.mode === 'every') { const n = Math.max(1, Math.trunc(+t.every) || 1); return msgCount % n === 0; }
  return true;
}

export function pickOption(c, last = -1, rnd = Math.random) {
  const opts = c.options || [];
  if (!opts.length) return -1;
  if (c.pin >= 0 && c.pin < opts.length) return c.pin;
  const usable = opts.map((o, i) => ({ i, w: Math.max(0, +o.weight) })).filter(x => x.w > 0);
  let pool = usable.length ? usable : opts.map((_, i) => ({ i, w: 1 }));
  if (c.noRepeat && pool.length > 1) pool = pool.filter(x => x.i !== last);
  const total = pool.reduce((a, x) => a + x.w, 0); let r = rnd() * total;
  for (const x of pool) { r -= x.w; if (r < 0) return x.i; }
  return pool[pool.length - 1].i;
}

/** Roll everything that fires for this message. info: {msgCount, last:{catId:index}} */
export function roll(cfg, info, rnd = Math.random) {
  const picks = [], reminders = [];
  for (const r of cfg.reminders || []) if (r.enabled && fires(r.trigger, info.msgCount, rnd)) reminders.push(r.id);
  for (const c of cfg.categories || []) {
    if (!c.enabled || !c.options?.length || !fires(c.trigger, info.msgCount, rnd)) continue;
    const i = pickOption(c, info.last?.[c.id] ?? -1, rnd);
    if (i >= 0) picks.push({ cat: c.id, i });
  }
  return { picks, reminders };
}

const WRAP = { brackets: (t) => `[${t}]`, ooc: (t) => `(OOC: ${t})`, none: (t) => t };
/** Turn a roll into the hidden text. card: {description, personality, scenario}; v: {char,user,msg_count}. Returns '' when nothing fires. */
export function build(cfg, rollResult, v = {}, card = {}) {
  const S = (t) => vars(t, v);
  const lines = [];
  const rem = [];
  for (const r of cfg.reminders || []) {
    if (!rollResult.reminders.includes(r.id)) continue;
    const body = r.source === 'custom' ? r.text : (card[r.source] || '');
    if (String(body).trim()) rem.push(`- ${r.name}: ${S(body).trim()}`);
  }
  const g = cfg.general?.enabled && String(cfg.general.text || '').trim() ? S(cfg.general.text).trim() : '';
  const cats = [];
  for (const p of rollResult.picks) {
    const c = cfg.categories.find(x => x.id === p.cat); const o = c?.options?.[p.i]; if (!o) continue;
    cats.push(S((cfg.lineFormat || '- {label}: {text}').replace(/\{label\}/g, c.label || c.name).replace(/\{option\}/g, o.label).replace(/\{text\}/g, o.text)));
  }
  if (!rem.length && !g && !cats.length) return '';
  if (cfg.prefix?.trim()) lines.push(S(cfg.prefix.trim()));
  if (cfg.header?.trim()) lines.push(S(cfg.header.trim()));
  if (rem.length) { lines.push(`${cfg.labels?.reminders || 'Reminders'}:`, ...rem); }
  if (g) lines.push(cfg.labels?.general ? `${cfg.labels.general}: ${g}` : g);
  lines.push(...cats);
  if (cfg.suffix?.trim()) lines.push(S(cfg.suffix.trim()));
  const text = lines.join(cfg.separator === '' ? '\n' : String(cfg.separator ?? '\n').replace(/\\n/g, '\n'));
  if (cfg.wrap === 'xml') { const tag = String(cfg.xmlTag || 'directions').replace(/[^\w-]/g, '') || 'directions'; return `<${tag}>\n${text}\n</${tag}>`; }
  return (WRAP[cfg.wrap] || WRAP.brackets)(text);
}

/** The short "what was rolled" summary for the popup. */
export function summary(cfg, rollResult, as = 'label') {
  const out = [];
  for (const p of rollResult.picks) {
    const c = cfg.categories.find(x => x.id === p.cat); const o = c?.options?.[p.i]; if (!o || c.toast === false) continue;
    out.push(`${c.label || c.name}: ${as === 'text' ? o.text : as === 'both' ? `${o.label} (${o.text})` : o.label}`);
  }
  return out;
}

/** Add the hidden block to a message text. */
export function inject(mes, block, position = 'end') {
  if (!block) return mes;
  return position === 'start' ? `${block}\n\n${mes}` : `${mes}\n\n${block}`;
}

export function hash(s) { let h = 5381; for (const ch of String(s)) h = ((h << 5) + h + ch.charCodeAt(0)) | 0; return (h >>> 0).toString(36); }

export function estimateTokens(text) { return Math.ceil(String(text).length / 3.8); }

// ---------------------------------------------------------------- presets
export function savePreset(settings, name) {
  name = String(name || '').trim().slice(0, 60); if (!name) throw new Error('Type a preset name first.');
  settings.presets[name] = clone(settings.config); settings.current = name; return name;
}
export function loadPreset(settings, name) {
  const p = settings.presets[name]; if (!p) throw new Error('No such preset.');
  settings.config = mergeDefaults(clone(p)); settings.current = name;
}
export function deletePreset(settings, name) { delete settings.presets[name]; for (const k of Object.keys(settings.bindings)) if (settings.bindings[k] === name) delete settings.bindings[k]; if (settings.current === name) settings.current = ''; }
export function exportPreset(settings, name) { return JSON.stringify({ wildcardDirector: 1, name: name || settings.current || 'Exported', config: name && settings.presets[name] ? settings.presets[name] : settings.config }, null, 2); }
export function importPreset(settings, text) {
  let j; try { j = JSON.parse(text); } catch { throw new Error('That file is not valid JSON.'); }
  if (!j || j.wildcardDirector !== 1 || !j.config || !Array.isArray(j.config.categories)) throw new Error('That is not a Wildcard Director preset.');
  const base = String(j.name || 'Imported').slice(0, 50); let name = base, n = 2;
  while (settings.presets[name]) name = `${base} ${n++}`;
  const cfg = mergeDefaults(clone(j.config));
  for (const c of cfg.categories) { c.id ||= uid(); c.options = (c.options || []).map(o => ({ label: String(o.label ?? '').slice(0, 60), text: String(o.text ?? ''), weight: Math.max(0, +o.weight || 0) })); }
  for (const r of cfg.reminders) r.id ||= uid();
  settings.presets[name] = cfg; return name;
}
