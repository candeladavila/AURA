import type { Document, HTMLElement } from "happy-dom" with { "resolution-mode": "import" };
declare const document: Document;
/** Builds only known DOM elements; provider content is never interpreted as HTML. */
export function renderMarkdown(text: string): HTMLElement {
  if (!/(?:`|~{3,}|\*|_|\[|^\s*(?:#{1,6}\s|>|[-+]\s|[-*_]{3,}\s*$|\d+[.)]\s)|\n\s*\n)/m.test(text)) {
    const plain = document.createElement("p"); plain.className = "assistant"; plain.textContent = text; return plain;
  }
  const container = document.createElement("div");
  container.className = "assistant";

  function inline(parent: HTMLElement, value: string): void {
    const token = /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_|\[[^\]\n]+\]\([^\s)]+\))/g;
    let position = 0;
    for (const match of value.matchAll(token)) {
      const start = match.index ?? 0;
      parent.append(document.createTextNode(value.slice(position, start)));
      const part = match[0];
      if (part.startsWith("[")) {
        const split = part.indexOf("](");
        const label = part.slice(1, split);
        const target = part.slice(split + 2, -1);
        let safe: URL | undefined;
        try { const url = new URL(target); if (url.protocol === "https:" || url.protocol === "http:") safe = url; } catch { /* Invalid links remain text. */ }
        if (safe && !safe.username && !safe.password) {
          const link = document.createElement("a"); link.href = safe.href; link.textContent = label; parent.append(link);
        } else parent.append(document.createTextNode(part));
      } else {
        const strong = part.startsWith("**") || part.startsWith("__");
        const code = part.startsWith("`");
        const child = document.createElement(code ? "code" : strong ? "strong" : "em");
        child.textContent = part.slice(strong ? 2 : 1, strong ? -2 : -1);
        parent.append(child);
      }
      position = start + part.length;
    }
    parent.append(document.createTextNode(value.slice(position)));
  }

  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  let index = 0;
  while (index < lines.length) {
    if (!lines[index]!.trim()) { index++; continue; }
    const heading = lines[index]!.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const element = document.createElement("h" + heading[1]!.length); inline(element, heading[2]!);
      container.append(element); index++; continue;
    }
    if (/^\s{0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(lines[index]!)) {
      container.append(document.createElement("hr")); index++; continue;
    }
    if (/^\s{0,3}>/.test(lines[index]!)) {
      const quoted: string[] = [];
      while (index < lines.length && /^\s{0,3}>/.test(lines[index]!)) quoted.push(lines[index++]!.replace(/^\s{0,3}> ?/, ""));
      const quote = document.createElement("blockquote");
      const content = renderMarkdown(quoted.join("\n"));
      if (content.tagName === "P") quote.append(content); else quote.append(...Array.from(content.childNodes));
      container.append(quote); continue;
    }
    const fence = lines[index]!.match(/^\s*(`{3,}|~{3,})/);
    if (fence) {
      const marker = fence[1]!; const codeLines: string[] = []; index++;
      while (index < lines.length) {
        const closing = lines[index]!.trim();
        if (closing.length >= marker.length && [...closing].every((character) => character === marker[0])) break;
        codeLines.push(lines[index++]!);
      }
      if (index < lines.length) index++;
      const pre = document.createElement("pre"); const code = document.createElement("code");
      pre.setAttribute("tabindex", "0"); pre.setAttribute("aria-label", "Bloque de código desplazable");
      code.textContent = codeLines.join("\n") + (codeLines.length ? "\n" : ""); pre.append(code); container.append(pre); continue;
    }
    const list = lines[index]!.match(/^\s*(?:([-+*])\s+|(\d+)[.)]\s+)/);
    if (list) {
      const ordered = Boolean(list[2]); const element = document.createElement(ordered ? "ol" : "ul");
      while (index < lines.length) {
        const item = lines[index]!.match(/^\s*(?:([-+*])\s+|(\d+)[.)]\s+)(.*)$/);
        if (!item || Boolean(item[2]) !== ordered) break;
        const li = document.createElement("li"); inline(li, item[3]!); element.append(li); index++;
      }
      container.append(element); continue;
    }
    const paragraph: string[] = [];
    while (index < lines.length && lines[index]!.trim() && !/^\s*(?:`{3,}|~{3,}|#{1,6}\s|>|(?:[-*_]\s*){3,}$|[-+*]\s+|\d+[.)]\s+)/.test(lines[index]!)) paragraph.push(lines[index++]!);
    if (paragraph.length === 0) paragraph.push(lines[index++]!);
    const p = document.createElement("p"); inline(p, paragraph.join("\n")); container.append(p);
  }
  return container;
}
