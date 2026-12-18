# Architecture

The extension is a thin client. It decides nothing about what is private: detection, the mapping from placeholders to real values, the formulas and the signed receipts live in the ExtraTunnel gateway ([extratunnel/desktop](https://github.com/extratunnel/desktop), `app/`). The extension catches each send, asks the gateway to seal it, puts the sealed text in the chat box, and restores replies.

## Parts

```
 page world            content scripts (isolated world)             background service worker      gateway
 ┌───────────┐         ┌──────────────────────────────────┐        ┌──────────────────────┐       ┌─────────┐
 │ page/     │◄───────►│ main.js: catch send               │──msg──►│ background.js        │─HTTP─►│ /api/x/ │
 │ hook.js   │  Copy,  │ adapters/<site>.js: selectors     │        │ token, gateway URL   │       │ seal    │
 │           │  file   │ editor.js: read/replace the box   │◄──msg──│ heartbeat (alarms)   │◄──────│ unseal  │
 └───────────┘ pickers │ restore.js: values back, marks    │        └──────────────────────┘       │ status  │
                       │ ui.js: bar, banners (shadow root) │                                       └─────────┘
                       └──────────────────────────────────┘
```

## A send, step by step

1. `content/main.js` stops the send (Enter, the send button, or a form submit) before the site sees it.
2. It reads the chat box through `content/editor.js` and sends the text to the background worker.
3. `background.js` calls `POST /api/x/seal` on the gateway with the token. On the first message of a chat, the gateway's short guide is put in front of the message, between two marker lines.
4. The sealed text replaces the box's contents as typed input (`insertText`), so the site's editor (ProseMirror, Quill, plain text areas) updates its own state. The box is read back to confirm it holds the sealed text.
5. Only then is the original send let through. If any step fails, nothing is sent, and a banner says why.

## A reply

`content/restore.js` watches the reply as it streams, finds placeholders with `content/handles.js`, asks the gateway to `unseal` them (several at once), and replaces them in place. Text is shown up to an open bracket and no further, so half a placeholder isn't shown. Restored values get a faint underline; placeholders the gateway doesn't know are flagged.

## Sites

Each supported site has an adapter in `content/adapters/` with its selectors (chat box, send button, messages, attach controls) and address rules (how a chat id appears). `generic.js` covers sites the person adds. Selectors are tried in order, so a fix adds the new one in front.

## Settings and policy

Settings live in `chrome.storage.local`. A company can set `gatewayUrl`, `token` and `lockOn` through managed storage (`managed_schema.json`); `lib/shared.js` merges them, and managed values win.

## Tests

`test/unit/` runs with `node --test`. `test/e2e/` uses Playwright: it starts a real gateway (from `../desktop/app` or `ET_APP_DIR`), the mock sites in `test/mock/` (which use the real ProseMirror and Quill libraries, nonce-based content security policies and three ways of streaming a reply), and a stand-in gateway that always refuses. The real site addresses are answered by the mock pages, so the extension runs with its real manifest.

More detail, including the manual test on the live sites and the known limits: [guide.md](guide.md).
