// Wildcard Director: the controller. Talks to SillyTavern through the context object it is given.
import * as E from './engine.js';

export const KEY = 'wildcard_director';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class Director {
  constructor(getCtx, notify = () => {}) { this.getCtx = getCtx; this.notify = notify; this.restore = []; this.lastBlock = ''; this.lastRoll = null; this.lastInfo = ''; }
  get ctx() { return this.getCtx(); }
  get settings() {
    const es = this.ctx.extensionSettings;
    const s = (es[KEY] ||= E.defaultSettings());
    s.presets ||= {}; s.bindings ||= {}; s.ui ||= { tab: 'general', mode: 'advanced' };
    s.config = E.mergeDefaults(s.config || {});
    return s;
  }
  get cfg() { return this.settings.config; }
  save() { try { this.ctx.saveSettingsDebounced?.(); } catch { /* ignore */ } }
  log(...a) { if (this.cfg.debug) console.log('[Wildcard Director]', ...a); }
  toast(msg, kind = 'info') { try { this.notify(msg, kind); } catch { /* ignore */ } }

  // ---------------------------------------------------------------- per-chat state
  get chatOff() { return !!this.ctx.chatMetadata?.wd_off; }
  chatState() { const md = this.ctx.chatMetadata; if (!md) return { rolls: {}, last: {}, order: [] }; return (md.wd ||= { rolls: {}, last: {}, order: [] }); }
  saveChat() { const c = this.ctx; try { (c.saveMetadataDebounced || c.saveMetadata)?.call(c); } catch { /* ignore */ } }
  async setChatOff(off) { const md = this.ctx.chatMetadata; if (md) md.wd_off = !!off; try { await this.ctx.saveMetadata?.(); } catch { /* ignore */ } return off ? 'Wildcard Director is off for this chat.' : 'Wildcard Director is on for this chat.'; }

  vars(extra = 0) {
    const c = this.ctx; const n = (c.chat || []).filter(m => m.is_user).length + extra;
    return { char: c.name2 || 'the character', user: c.name1 || 'the user', msg_count: n };
  }
  card() {
    const c = this.ctx, ch = c.characters?.[c.characterId]; if (!ch) return {};
    const g = (k) => ch[k] ?? ch.data?.[k] ?? '';
    return { description: g('description'), personality: g('personality'), scenario: g('scenario') };
  }

  // ---------------------------------------------------------------- generation
  /** Called by SillyTavern before every generation with the chat it is about to send. Returns true when it changed something. */
  intercept(chat, type) {
    const cfg = this.cfg;
    if (!cfg.enabled || this.chatOff || type === 'quiet' || type === 'impersonate' || !Array.isArray(chat)) return false;
    let idx = -1; for (let i = chat.length - 1; i >= 0; i--) if (chat[i]?.is_user) { idx = i; break; }
    if (idx < 0) return false;
    const m = chat[idx], original = String(m.mes ?? '');
    if (cfg.skipMarker && original.includes(cfg.skipMarker)) { this.setMes(m, original.split(cfg.skipMarker).join('').trim()); this.lastInfo = 'Skipped (your skip marker was in the message).'; return true; }
    const st = this.chatState(), key = E.hash(`${m.send_date ?? ''}|${original}`), swipe = type === 'swipe' || type === 'regenerate';
    let r = st.rolls[key], fresh = false;
    if (!r || (swipe && cfg.rerollOnSwipe)) {
      r = E.roll(cfg, { msgCount: chat.filter(x => x.is_user).length, last: st.last });
      st.rolls[key] = r; fresh = true;
      st.order = (st.order || []).filter(k => k !== key); st.order.push(key);
      while (st.order.length > 40) delete st.rolls[st.order.shift()];
      for (const p of r.picks) st.last[p.cat] = p.i;
      this.saveChat();
    }
    const block = E.build(cfg, r, this.vars(), this.card());
    this.lastRoll = r; this.lastBlock = block;
    this.lastInfo = block ? `${fresh ? 'New roll' : 'Reused roll (swipe)'}: ${E.summary(cfg, r, 'label').join(' | ') || 'reminders only'}` : 'Nothing fired this time.';
    if (block) this.setMes(m, E.inject(original, block, cfg.position));
    if (fresh && block) this.popup(r);
    this.log(this.lastInfo, '\n' + block);
    return !!block;
  }
  setMes(m, text) {
    const real = (this.ctx.chat || []).includes(m);                 // SillyTavern may hand us copies or the real objects
    if (real) this.restore.push({ m, mes: m.mes });
    m.mes = text;
  }
  restoreAll() { for (const x of this.restore.splice(0).reverse()) x.m.mes = x.mes; this.scrub(); }
  /** Safety net: never let the hidden block stay in a saved message. */
  scrub() { const b = this.lastBlock; if (!b) return; for (const m of this.ctx.chat || []) if (m.is_user && typeof m.mes === 'string' && m.mes.includes(b)) m.mes = m.mes.split(`\n\n${b}`).join('').split(`${b}\n\n`).join('').split(b).join(''); }

  popup(r) {
    const p = this.cfg.popup; if (!p.show) return;
    const lines = E.summary(this.cfg, r, p.as); if (!lines.length) return;
    const t = globalThis.toastr; if (!t) return;
    const sec = Math.max(0, +p.seconds || 0);
    t.info(lines.map(esc).join('<br>'), 'Story roll', { timeOut: sec * 1000, extendedTimeOut: sec ? 1000 : 0, closeButton: true, escapeHtml: false, tapToDismiss: true });
  }

  // ---------------------------------------------------------------- tools
  /** What would be added to the next message, without saving anything. */
  preview() {
    const st = this.chatState(), info = { msgCount: this.vars(1).msg_count, last: st.last };
    const r = E.roll(this.cfg, info), text = E.build(this.cfg, r, this.vars(1), this.card());
    return { text, tokens: E.estimateTokens(text), lines: E.summary(this.cfg, r, 'both') };
  }
  rerollNext() { const st = this.chatState(); st.rolls = {}; st.order = []; this.saveChat(); return 'Done. The next reply (and its swipes) gets a fresh roll.'; }
  status() { return [`Wildcard Director is ${this.cfg.enabled ? 'on' : 'off'}${this.chatOff ? ' (off for this chat)' : ''}.`, this.lastInfo || 'Nothing has been sent yet.'].join('\n'); }

  // ---------------------------------------------------------------- presets and characters
  characterKey() { const c = this.ctx; return c.groupId ? '' : String(c.characters?.[c.characterId]?.avatar || ''); }
  savePreset(name) { const n = E.savePreset(this.settings, name); this.save(); return n; }
  loadPreset(name) { E.loadPreset(this.settings, name); this.save(); }
  deletePreset(name) { E.deletePreset(this.settings, name); this.save(); }
  importPreset(text) { const n = E.importPreset(this.settings, text); this.save(); return n; }
  linkCharacter() { const k = this.characterKey(); if (!k) throw new Error('Open a single character chat first.'); if (!this.settings.current) throw new Error('Save your settings as a preset first, then link it.'); this.settings.bindings[k] = this.settings.current; this.save(); return `Linked "${this.settings.current}" to this character.`; }
  clearLink() { const k = this.characterKey(); delete this.settings.bindings[k]; this.save(); }
  onChatChanged() {
    this.restore.length = 0;
    const k = this.characterKey(), b = k && this.settings.bindings[k];
    if (b && this.settings.presets[b] && this.settings.current !== b) { try { E.loadPreset(this.settings, b); this.save(); this.onSettingsReplaced?.(); this.toast(`Loaded preset "${b}" for this character.`); } catch { /* ignore */ } }
  }
}
