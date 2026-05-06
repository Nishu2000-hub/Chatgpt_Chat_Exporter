# ChatGPT Conversation Exporter

A tiny browser-console script that exports the **currently open ChatGPT conversation** as a clean Markdown (`.md`) file — with timestamps, the original title, and proper handling of code blocks, images, and code-interpreter output.

No extension to install. No account to create. Just paste-and-run in DevTools.

---

## ✨ Features

- 📥 **One-click export** to `.md` straight from the browser console
- 🕒 **Timestamps** for every message (when available from the API)
- 🌳 **Branch-aware** — follows the active conversation branch (the one you actually see), ignoring orphaned regenerations and edits
- 🧩 **Content-type aware** — handles plain text, multimodal (images/audio), code blocks, and code-interpreter output
- 🛟 **Graceful fallback** — if the internal API can't be reached (e.g. shared chats, expired session), it falls back to scraping the DOM
- 🪶 **Zero dependencies** — single file, vanilla JavaScript
- 🟢 **Live status indicator** in the corner of the page while it works

---

## 🚀 Usage

1. Open the conversation you want to export at `https://chatgpt.com/c/<id>`.
2. Open DevTools → **Console** (`F12`, or `Cmd+Option+J` / `Ctrl+Shift+J`).
3. Paste the contents of [`chatgpt-exporter.js`](./chatgpt-exporter.js) and press **Enter**.
4. A small green status box appears in the top-right. When it turns into `✅ Downloaded: ...`, your file is in your Downloads folder.

> **Tip:** If you use this often, save the script as a browser bookmarklet or paste it into Chrome DevTools **Snippets** (`Sources → Snippets → New snippet`) so it's one click away.

---

## 📄 Output format

The exported file looks like this:

```markdown
# Your Conversation Title

## User (Apr 12, 2025, 3:24 PM):

Hey, can you help me with...

---

## ChatGPT (Apr 12, 2025, 3:24 PM):

Sure! Here's how I'd approach it...

---
```

Code blocks, lists, and inline formatting are preserved as-is from the original messages.

---

## 🔍 How it works

ChatGPT stores conversations as a **tree** internally — every "edit message" or "regenerate response" creates a sibling branch. The script:

1. Reads the conversation ID from the URL (`/c/<id>`).
2. Grabs your session's access token from `/api/auth/session`.
3. Calls `/backend-api/conversation/<id>` to get the full message tree.
4. Walks from `current_node` up to the root via `parent` pointers — this gives you exactly the branch currently visible in the UI.
5. Filters out hidden/system messages and renders each remaining message as Markdown.
6. Triggers a browser download.

If any of steps 2–4 fail (e.g. on a `/share/...` page), it falls back to reading `[data-message-author-role]` elements directly from the DOM.

---

## ⚙️ Customization

A few things you might want to tweak inside `chatgpt-exporter.js`:

| What | Where | How |
|---|---|---|
| **Include hidden reasoning ("thoughts")** | `extractContent()` | Remove the `if (c.content_type === 'thoughts') return '';` line |
| **Change date format** | `formatTimestamp()` | Adjust the `toLocaleString()` options |
| **Strip timestamps entirely** | `buildMarkdown()` | Replace the `header` line with just `## ${speaker}:` |
| **Different speaker labels** | `buildMarkdown()` | Change `'User'` / `'ChatGPT'` strings |

---

## ❓ FAQ

**Does this work on `chat.openai.com`?**
Yes — both `chatgpt.com` and `chat.openai.com` use the same backend paths.

**Does it work for shared conversations (`/share/...`)?**
Partial. The shared-chat API isn't used here, so it falls back to the DOM scraper. You'll get the messages but no timestamps.

**Does it export all my conversations at once?**
Not in this version — it exports the currently open one. Bulk export across all conversations is possible via `/backend-api/conversations` (paginated) and is a sensible future addition.

**Will OpenAI break this?**
Possibly. Internal API paths and DOM attributes can change without notice. If it stops working, check the browser console for errors and open an issue.

**Is this against the ToS?**
You're exporting your own conversation data through your own logged-in browser session — the same data you can read on screen. As always, read OpenAI's current terms and use your own judgment.

---

## 🛠 Development

This is a single self-contained file. There's no build step.

To contribute a fix:

```bash
git clone https://github.com/<your-username>/chatgpt-exporter.git
cd chatgpt-exporter
# edit chatgpt-exporter.js
# test it in your browser console
# open a PR
```

---

## 🙏 Acknowledgements

Inspired by a similar Claude.ai conversation exporter that uses clipboard interception. This project takes a different route (API-first) because of the differences in ChatGPT's UI.

---

## 📜 License

MIT — see [LICENSE](./LICENSE).
