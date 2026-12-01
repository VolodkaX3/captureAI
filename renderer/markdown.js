import hljs from "../node_modules/@highlightjs/cdn-assets/es/highlight.min.js";

const AUTO_LANGS = ["javascript", "typescript", "python", "html", "css", "json", "bash", "java", "cpp", "csharp", "sql"];
const escHtml = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function highlightCode(code, lang) {
  try {
    if (lang && hljs.getLanguage(lang)) {
      return { html: hljs.highlight(code, { language: lang, ignoreIllegals: true }).value, lang };
    }
    const r = hljs.highlightAuto(code, AUTO_LANGS);
    return { html: r.value, lang: r.language || "" };
  } catch {
    return { html: escHtml(code), lang: "" };
  }
}

export function formatMarkdown(text) {
  if (!text) return "";

  const blocks = [];
  let out = text.replace(/```([^\n`]*)\n?([\s\S]*?)(?:```\n?|$)/g, (_, info, code) => {
    blocks.push({ code: code.replace(/\n$/, ""), lang: info.trim().toLowerCase() });
    return `\u0000${blocks.length - 1}\u0000`;
  });

  out = escHtml(out)
    .replace(/`([^`\n]+)`/g, "<code>$1</code>")
    .replace(/\*\*(.*?)\*\*/g, "<b>$1</b>");

  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => {
    const { code, lang } = blocks[i];
    const h = highlightCode(code, lang);
    return `<div class="code-block">` +
             `<div class="code-head"><span class="code-lang">${escHtml(h.lang)}</span>` +
             `<button class="code-copy" type="button">Copy</button></div>` +
             `<pre><code class="hljs">${h.html}</code></pre>` +
           `</div>`;
  });
}