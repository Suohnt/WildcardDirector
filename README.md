# Wildcard Director

A standalone SillyTavern extension that adds variety to replies. Each time you send a message it quietly attaches a short block of hidden directions (random length, tone, plot direction, scene focus and anything you add). The block is added only to the prompt that is sent. It is never saved in your chat and never shown in it.

It does not depend on any other extension.

## Install
1. Put these files at the top level of a GitHub repository (`manifest.json` must be at the top).
2. In SillyTavern: Extensions, Install extension, paste the repository URL.
3. Open Extensions and find **Wildcard Director**. Press **Defaults** in the General tab if the lists are empty.

## What you can do
- **Random categories.** Each category picks one option per message. Timing per category: every message, a chance, or every Nth message. Options have weights, and a category can be pinned to one option.
- **Reminders.** Re-send your own text, or the character's personality, scenario or description, every N messages.
- **General message.** A line sent every time. Supports `{char}`, `{user}` and `{msg_count}`.
- **Formatting.** Header, prefix, suffix, labels, line format, separator, position (before or after your message), and wrapping (`[ ]`, `(OOC: )`, `<tag>` or none).
- **Swipes keep their directions** so you compare replies fairly. Optionally roll again on every swipe.
- **Presets.** Save, load, export and import. Link a preset to a character so it loads by itself.
- **Popup** showing what was rolled, for as many seconds as you like (0 stays until closed).
- **Skip marker.** Type `~~` anywhere in a message to send it with no directions.
- **Simple mode** for quick setup, **Advanced mode** for everything.
- **Tools.** Preview with a token count, a fresh roll, and per-chat off switch.

## Commands
`/wd-preview`, `/wd-reroll`, `/wd on|off|chat-on|chat-off|status`

## Notes
- Works with chat completion and text completion, because it edits your message text rather than a prompt slot.
- If you also have another extension that injects into your messages, turn one of them off to avoid double directions.
