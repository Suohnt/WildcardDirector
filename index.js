// Wildcard Director: entry point. Independent of any other extension.
import { Director } from './director.js';
import { mountUI } from './ui.js';

const getCtx = () => SillyTavern.getContext();
const notify = (msg, kind = 'info') => { const t = globalThis.toastr; if (t) (kind === 'error' ? t.error : t.info)(String(msg).slice(0, 400), 'Wildcard Director', { timeOut: 5000 }); else console.log('[Wildcard Director]', msg); };
const dir = new Director(getCtx, notify);
globalThis.wildcardDirector = dir;

// Declared in manifest.json. SillyTavern calls it before each generation with the chat it is about to send.
globalThis.wildcardDirectorIntercept = async function (chat, _contextSize, _abort, type) {
  try { dir.intercept(chat, type); } catch (e) { console.error('[Wildcard Director]', e); }
};

function registerCommands(ctx) {
  const { SlashCommandParser, SlashCommand, SlashCommandArgument, ARGUMENT_TYPE } = ctx;
  if (!SlashCommandParser || !SlashCommand) return;
  const T = ARGUMENT_TYPE || { STRING: 'string' };
  const add = (name, callback, help, args = []) => SlashCommandParser.addCommandObject(SlashCommand.fromProps({ name, callback, helpString: help, unnamedArgumentList: args, returns: 'text' }));
  const safe = (fn) => async (_n, v) => { try { return (await fn(String(v ?? '').trim())) || ''; } catch (e) { notify(e.message || String(e), 'error'); return ''; } };
  add('wd-preview', safe(async () => dir.preview().text || '(nothing would be added this time)'), 'Show a sample of the hidden directions (changes nothing).');
  add('wd-reroll', safe(async () => dir.rerollNext()), 'Roll fresh directions for the next reply and its swipes.');
  add('wd', safe(async (v) => {
    const a = v.toLowerCase();
    if (a === 'on' || a === 'off') { dir.cfg.enabled = a === 'on'; dir.save(); return `Wildcard Director is ${a}.`; }
    if (a === 'chat-on') return dir.setChatOff(false);
    if (a === 'chat-off') return dir.setChatOff(true);
    return dir.status();
  }), 'Wildcard Director: on | off | chat-on | chat-off | status (default).', [SlashCommandArgument.fromProps({ description: 'on, off, chat-on, chat-off or status', typeList: [T.STRING], isRequired: false })]);
}

jQuery(async () => {
  try {
    const ctx = getCtx();
    const { eventSource, event_types } = ctx;
    dir.settings;
    $('#extensions_settings2').append(`<div class="inline-drawer wd_drawer"><div class="inline-drawer-toggle inline-drawer-header"><b>Wildcard Director</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div><div class="inline-drawer-content"><div id="wd_mount"></div></div></div>`);
    mountUI(dir, document.getElementById('wd_mount'));
    const restore = () => { try { dir.restoreAll(); } catch (e) { console.error('[Wildcard Director]', e); } };
    for (const ev of [event_types.GENERATION_ENDED, event_types.GENERATION_STOPPED, event_types.MESSAGE_RECEIVED]) if (ev) eventSource.on(ev, restore);
    eventSource.on(event_types.CHAT_CHANGED, () => { try { dir.onChatChanged(); } catch (e) { console.error(e); } });
    registerCommands(ctx);
    console.log('[Wildcard Director] loaded');
  } catch (e) { console.error('[Wildcard Director] failed to load', e); }
});
