/**
 * ChatGPT Conversation Exporter
 *
 * Exports the currently-open ChatGPT conversation as a Markdown file.
 *
 * Usage:
 *   1. Open the conversation at chatgpt.com/c/<id>
 *   2. Open DevTools → Console (F12)
 *   3. Paste this entire file and press Enter
 *   4. A .md file will download automatically
 *
 * Strategy: API-first (clean structured data + timestamps),
 * with a DOM fallback for shared chats / API failures.
 */
async function setupChatGPTExporter() {
  // ---------- Status indicator ----------
  const statusDiv = document.createElement('div');
  statusDiv.style.cssText = `
    position: fixed; top: 10px; right: 10px; z-index: 10000;
    background: #10a37f; color: white; padding: 10px 15px;
    border-radius: 5px; font-family: monospace; font-size: 12px;
    box-shadow: 0 2px 10px rgba(0,0,0,0.3); max-width: 320px;
  `;
  statusDiv.textContent = 'Initializing...';
  document.body.appendChild(statusDiv);

  const setStatus = (text, color) => {
    statusDiv.textContent = text;
    if (color) statusDiv.style.background = color;
  };

  // ---------- Helpers ----------
  function downloadMarkdown(content, filename) {
    const blob = new Blob([content], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
  }

  function formatTimestamp(unixSeconds) {
    if (!unixSeconds) return null;
    return new Date(unixSeconds * 1000).toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: 'numeric', minute: '2-digit'
    });
  }

  function sanitizeFilename(name) {
    return (name || '')
      .replace(/[<>:"/\\|?*]/g, '_')
      .replace(/\s+/g, '_')
      .replace(/_{2,}/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase()
      .substring(0, 100);
  }

  function getConversationId() {
    // URL: https://chatgpt.com/c/<id>  OR  https://chat.openai.com/c/<id>
    const m = window.location.pathname.match(/\/c\/([^/?#]+)/);
    return m?.[1] || null;
  }

  // ---------- Auth + API ----------
  async function getAccessToken() {
    try {
      const res = await fetch('/api/auth/session', { credentials: 'include' });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.accessToken || null;
    } catch {
      return null;
    }
  }

  async function fetchConversation(conversationId, accessToken) {
    const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
    if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;
    const res = await fetch(`/backend-api/conversation/${conversationId}`, {
      credentials: 'include',
      headers
    });
    if (!res.ok) throw new Error(`API ${res.status}`);
    return await res.json();
  }

  // ---------- Tree walking ----------
  // ChatGPT stores messages as a tree; current_node is the leaf of the
  // active branch. Walk parents up to root, then reverse.
  function buildMessageChain(data) {
    const mapping = data?.mapping;
    let nodeId = data?.current_node;
    if (!mapping || !nodeId) return [];

    const chain = [];
    while (nodeId) {
      const node = mapping[nodeId];
      if (!node) break;
      chain.unshift(node);
      nodeId = node.parent;
    }
    return chain;
  }

  function extractContent(message) {
    const c = message?.content;
    if (!c) return '';

    // Plain text (most common)
    if (c.content_type === 'text' && Array.isArray(c.parts)) {
      return c.parts
        .map(p => (typeof p === 'string' ? p : (p?.text ?? '')))
        .join('\n')
        .trim();
    }
    // User messages with images / files
    if (c.content_type === 'multimodal_text' && Array.isArray(c.parts)) {
      return c.parts.map(p => {
        if (typeof p === 'string') return p;
        if (p?.content_type === 'image_asset_pointer') return '_[image]_';
        if (p?.content_type === 'audio_asset_pointer') return '_[audio]_';
        if (p?.text) return p.text;
        return '';
      }).filter(Boolean).join('\n').trim();
    }
    // Code interpreter input/output
    if (c.content_type === 'code') {
      return '```\n' + (c.text ?? '') + '\n```';
    }
    if (c.content_type === 'execution_output') {
      return '```\n' + (c.text ?? '') + '\n```';
    }
    // Reasoning / hidden thoughts — skipped by default.
    // Set INCLUDE_THOUGHTS = true above if you want them.
    if (c.content_type === 'thoughts') return '';

    if (typeof c.text === 'string') return c.text;
    return '';
  }

  function buildMarkdown(data) {
    const chain = buildMessageChain(data);
    let md = `# ${data.title || 'ChatGPT Conversation'}\n\n`;

    for (const node of chain) {
      const msg = node.message;
      if (!msg) continue;

      const role = msg.author?.role;
      if (role !== 'user' && role !== 'assistant') continue;
      if (msg.metadata?.is_visually_hidden_from_conversation) continue;

      const text = extractContent(msg);
      if (!text) continue;

      const speaker = role === 'user' ? 'User' : 'ChatGPT';
      const ts = formatTimestamp(msg.create_time);
      const header = ts ? `## ${speaker} (${ts}):` : `## ${speaker}:`;
      md += `${header}\n\n${text}\n\n---\n\n`;
    }
    return md;
  }

  // ---------- DOM fallback ----------
  function buildMarkdownFromDOM() {
    const nodes = document.querySelectorAll('[data-message-author-role]');
    let md = `# ChatGPT Conversation\n\n`;
    const seen = new Set();
    nodes.forEach(el => {
      const id = el.getAttribute('data-message-id');
      if (id && seen.has(id)) return;
      if (id) seen.add(id);
      const role = el.getAttribute('data-message-author-role');
      const text = el.innerText?.trim();
      if (!text || (role !== 'user' && role !== 'assistant')) return;
      const speaker = role === 'user' ? 'User' : 'ChatGPT';
      md += `## ${speaker}:\n\n${text}\n\n---\n\n`;
    });
    return md;
  }

  // ---------- Main ----------
  try {
    const conversationId = getConversationId();
    let markdown, title;

    if (!conversationId) {
      setStatus('No conversation ID — using DOM...');
      markdown = buildMarkdownFromDOM();
      title = 'chatgpt_conversation';
    } else {
      setStatus('Fetching access token...');
      const token = await getAccessToken();

      setStatus('Fetching conversation via API...');
      try {
        const data = await fetchConversation(conversationId, token);
        title = data.title || 'chatgpt_conversation';
        markdown = buildMarkdown(data);
        console.log(`✅ API: ${Object.keys(data.mapping || {}).length} nodes`);
      } catch (apiErr) {
        console.warn('API failed, DOM fallback:', apiErr);
        setStatus('API failed — using DOM fallback...');
        markdown = buildMarkdownFromDOM();
        title = document.title.replace(/^ChatGPT\s*-?\s*/i, '') || 'chatgpt_conversation';
      }
    }

    const filename = `${sanitizeFilename(title) || 'chatgpt_conversation'}.md`;
    downloadMarkdown(markdown, filename);
    setStatus(`✅ Downloaded: ${filename}`, '#10a37f');
    console.log('🎉 Export complete!');
  } catch (err) {
    setStatus(`Error: ${err.message}`, '#f44336');
    console.error('Export failed:', err);
  } finally {
    setTimeout(() => {
      if (document.body.contains(statusDiv)) document.body.removeChild(statusDiv);
    }, 4000);
  }
}

setupChatGPTExporter();
