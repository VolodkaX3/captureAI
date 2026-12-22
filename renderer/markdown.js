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

const SYMBOLS = {
  rightarrow: "→", to: "→", leftarrow: "←", leftrightarrow: "↔",
  Rightarrow: "⇒", Leftarrow: "⇐", Leftrightarrow: "⇔",
  times: "×", div: "÷", pm: "±", cdot: "·", approx: "≈",
  neq: "≠", leq: "≤", geq: "≥", infty: "∞", degree: "°"
};

function formatInline(text) {
  const codes = [];
  return escHtml(text)
    .replace(/`([^`\n]+)`/g, (_, code) => `\u0001${codes.push(code) - 1}\u0001`)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/&lt;u&gt;(.+?)&lt;\/u&gt;/g, "<u>$1</u>")
    .replace(/\$\\([a-zA-Z]+)\$/g, (match, name) => SYMBOLS[name] || match)
    .replace(/(?<![\w*])\*(?![\s*])([^*\n]+?)(?<![\s*])\*(?![\w*])/g, "<i>$1</i>")
    .replace(/~~(.+?)~~/g, "<s>$1</s>")
    .replace(/\u0001(\d+)\u0001/g, (_, i) => `<code>${codes[i]}</code>`);
}

const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const HEADING = /^\s*(#{1,6})\s+(.*)$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const QUOTE = /^\s*>\s?/;
const CODE_MARK = /^\s*\u0000(\d+)\u0000\s*$/;
const TABLE_DIVIDER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

const isTableStart = (lines, i) =>
  lines[i].includes("|") && (lines[i + 1] || "").includes("|") && TABLE_DIVIDER.test(lines[i + 1]);

const tableCells = line => line.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());

const startsBlock = (lines, i) =>
  [LIST_ITEM, HEADING, RULE, QUOTE, CODE_MARK].some(re => re.test(lines[i])) || isTableStart(lines, i);

function parseList(lines, i) {
  const [, indent, marker] = lines[i].match(LIST_ITEM);
  const ordered = /\d/.test(marker);
  const items = [];

  while (i < lines.length) {
    const m = lines[i].match(LIST_ITEM);
    if (m && !RULE.test(lines[i])) {
      if (m[1].length < indent.length) break;
      if (m[1].length > indent.length) {
        const sub = parseList(lines, i);
        items[items.length - 1] += sub.html;
        i = sub.next;
        continue;
      }
      if (/\d/.test(m[2]) !== ordered) break;
      items.push(formatInline(m[3]));
      i++;
    } else if (!lines[i].trim()) {
      let j = i + 1;
      while (j < lines.length && !lines[j].trim()) j++;
      if (!LIST_ITEM.test(lines[j] || "")) break;
      i = j;
    } else if (/^\s/.test(lines[i]) && !startsBlock(lines, i)) {
      items[items.length - 1] += `<br>${formatInline(lines[i].trim())}`;
      i++;
    } else break;
  }

  const tag = ordered ? "ol" : "ul";
  const start = ordered ? ` start="${parseInt(marker, 10)}"` : "";
  return { html: `<${tag}${start}>${items.map(t => `<li>${t}</li>`).join("")}</${tag}>`, next: i };
}

function codeBlock({ code, lang }) {
  const h = highlightCode(code, lang);
  return `<div class="code-block">` +
           `<div class="code-head"><span class="code-lang">${escHtml(h.lang)}</span>` +
           `<button class="code-copy" type="button">Copy</button></div>` +
           `<pre><code class="hljs">${h.html}</code></pre>` +
         `</div>`;
}

function parseBlocks(lines, blocks) {
  let html = "";
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    let m;

    if (!line.trim()) {
      i++;
    } else if ((m = line.match(CODE_MARK))) {
      html += codeBlock(blocks[m[1]]);
      i++;
    } else if ((m = line.match(HEADING))) {
      const level = Math.min(m[1].length, 3);
      html += `<div class="md-h md-h${level}">${formatInline(m[2])}</div>`;
      i++;
    } else if (RULE.test(line)) {
      html += "<hr>";
      i++;
    } else if (QUOTE.test(line)) {
      const quote = [];
      while (i < lines.length && QUOTE.test(lines[i])) quote.push(lines[i++].replace(QUOTE, ""));
      html += `<blockquote>${parseBlocks(quote, blocks)}</blockquote>`;
    } else if (isTableStart(lines, i)) {
      const row = (cells, tag) => `<tr>${cells.map(c => `<${tag}>${formatInline(c)}</${tag}>`).join("")}</tr>`;
      const head = row(tableCells(line), "th");
      let body = "";
      i += 2;
      while (i < lines.length && lines[i].includes("|")) body += row(tableCells(lines[i++]), "td");
      html += `<div class="md-table"><table><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
    } else if (LIST_ITEM.test(line)) {
      const list = parseList(lines, i);
      html += list.html;
      i = list.next;
    } else {
      const text = [line];
      i++;
      while (i < lines.length && lines[i].trim() && !startsBlock(lines, i)) text.push(lines[i++]);
      html += `<p>${text.map(formatInline).join("<br>")}</p>`;
    }
  }
  return html;
}

export function formatMarkdown(text) {
  if (!text) return "";

  const blocks = [];
  const out = text.replace(/\r/g, "").replace(/([ \t]*)```([^\n`]*)\n?([\s\S]*?)(?:```|$)/g, (_, indent, info, code) => {
    const clean = code.replace(/\n[ \t]*$/, "").replace(new RegExp(`^${indent}`, "gm"), "");
    blocks.push({ code: clean, lang: info.trim().toLowerCase() });
    return `\n\u0000${blocks.length - 1}\u0000\n`;
  });

  return `<div class="md">${parseBlocks(out.split("\n"), blocks)}</div>`;
}