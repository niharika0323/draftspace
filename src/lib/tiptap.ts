import type { TiptapDoc, TiptapMark, TiptapNode } from "@/lib/types";

export const MAX_IMPORT_BYTES = 1 * 1024 * 1024; // 1 MB
export const ALLOWED_IMPORT_EXTENSIONS = [".txt", ".md", ".docx"] as const;

export function createEmptyDoc(): TiptapDoc {
  return {
    type: "doc",
    content: [{ type: "paragraph" }],
  };
}

export function isValidTiptapDoc(value: unknown): value is TiptapDoc {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.type !== "doc") return false;
  if (!Array.isArray(candidate.content)) return false;
  return true;
}

export function parseStoredTiptapDoc(raw: string): TiptapDoc {
  try {
    const parsed = JSON.parse(raw);
    if (isValidTiptapDoc(parsed)) {
      return parsed;
    }
  } catch {
    // Fall back to empty doc if corrupted
  }
  return createEmptyDoc();
}

export function extractPlainText(doc: TiptapDoc): string {
  const parts: string[] = [];

  function walk(node: TiptapNode) {
    if (typeof node.text === "string") {
      parts.push(node.text);
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        walk(child);
      }
      if (
        node.type === "paragraph" ||
        node.type === "heading" ||
        node.type === "listItem" ||
        node.type === "blockquote"
      ) {
        parts.push("\n");
      }
    }
  }

  walk(doc);
  return parts
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function buildExcerpt(plainText: string, maxLength = 120): string {
  const singleLine = plainText.replace(/\s+/g, " ").trim();
  if (!singleLine) return "Empty document";
  if (singleLine.length <= maxLength) return singleLine;
  return `${singleLine.slice(0, maxLength - 1).trimEnd()}…`;
}

function parseInlineMarkdown(line: string): TiptapNode[] {
  const nodes: TiptapNode[] = [];
  // Matches **bold**, __bold__, *italic*, _italic_, or plain text segments
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push({
        type: "text",
        text: line.slice(lastIndex, match.index),
      });
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push({
        type: "text",
        text: token.slice(2, -2),
        marks: [{ type: "bold" }],
      });
    } else if (token.startsWith("__") && token.endsWith("__")) {
      nodes.push({
        type: "text",
        text: token.slice(2, -2),
        marks: [{ type: "underline" }],
      });
    } else if (
      (token.startsWith("*") && token.endsWith("*")) ||
      (token.startsWith("_") && token.endsWith("_"))
    ) {
      nodes.push({
        type: "text",
        text: token.slice(1, -1),
        marks: [{ type: "italic" }],
      });
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < line.length) {
    nodes.push({
      type: "text",
      text: line.slice(lastIndex),
    });
  }

  return nodes;
}

export function textToTiptapDoc(content: string): TiptapDoc {
  const normalized = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  const contentNodes: TiptapNode[] = [];

  for (const line of lines) {
    if (!line.trim()) {
      continue;
    }
    contentNodes.push({
      type: "paragraph",
      content: [{ type: "text", text: line }],
    });
  }

  if (contentNodes.length === 0) {
    return createEmptyDoc();
  }

  return { type: "doc", content: contentNodes };
}

export function markdownToTiptapDoc(markdown: string): TiptapDoc {
  const normalized = markdown.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  const contentNodes: TiptapNode[] = [];

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trimEnd();

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const inline = parseInlineMarkdown(headingMatch[2].trim());
      contentNodes.push({
        type: "heading",
        attrs: { level },
        content: inline,
      });
      i += 1;
      continue;
    }

    // Bullet lists (- or *)
    if (/^\s*[-*]\s+/.test(line)) {
      const items: TiptapNode[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*[-*]\s+/, "").trim();
        items.push({
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: text ? parseInlineMarkdown(text) : [],
            },
          ],
        });
        i += 1;
      }
      contentNodes.push({ type: "bulletList", content: items });
      continue;
    }

    // Ordered lists (1. )
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: TiptapNode[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*\d+\.\s+/, "").trim();
        items.push({
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: text ? parseInlineMarkdown(text) : [],
            },
          ],
        });
        i += 1;
      }
      contentNodes.push({ type: "orderedList", content: items });
      continue;
    }

    // Paragraph (join contiguous plain lines)
    const paragraphLines: string[] = [line.trim()];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,3})\s+/.test(lines[i]) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      paragraphLines.push(lines[i].trim());
      i += 1;
    }
    contentNodes.push({
      type: "paragraph",
      content: parseInlineMarkdown(paragraphLines.join(" ")),
    });
  }

  if (contentNodes.length === 0) {
    return createEmptyDoc();
  }

  return { type: "doc", content: contentNodes };
}

function renderMarksToMarkdown(text: string, marks?: TiptapMark[]): string {
  if (!marks || marks.length === 0) return text;
  let result = text;
  for (const mark of marks) {
    if (mark.type === "bold") result = `**${result}**`;
    if (mark.type === "italic") result = `*${result}*`;
    if (mark.type === "underline") result = `__${result}__`;
  }
  return result;
}

function renderInlineMarkdown(nodes?: TiptapNode[]): string {
  if (!nodes) return "";
  return nodes
    .map((node) => {
      if (node.type === "text" && typeof node.text === "string") {
        return renderMarksToMarkdown(node.text, node.marks);
      }
      if (node.type === "hardBreak") {
        return "\n";
      }
      return renderInlineMarkdown(node.content);
    })
    .join("");
}

export function tiptapDocToMarkdown(doc: TiptapDoc): string {
  const blocks: string[] = [];

  for (const node of doc.content) {
    if (node.type === "heading") {
      const level = Number(node.attrs?.level ?? 1);
      const hashes = "#".repeat(Math.min(Math.max(level, 1), 3));
      blocks.push(`${hashes} ${renderInlineMarkdown(node.content)}`);
    } else if (node.type === "paragraph") {
      blocks.push(renderInlineMarkdown(node.content));
    } else if (node.type === "bulletList") {
      const lines = (node.content ?? []).map((item) => {
        const text = (item.content ?? [])
          .map((child) => renderInlineMarkdown(child.content))
          .join(" ");
        return `- ${text}`;
      });
      blocks.push(lines.join("\n"));
    } else if (node.type === "orderedList") {
      const lines = (node.content ?? []).map((item, idx) => {
        const text = (item.content ?? [])
          .map((child) => renderInlineMarkdown(child.content))
          .join(" ");
        return `${idx + 1}. ${text}`;
      });
      blocks.push(lines.join("\n"));
    } else if (node.type === "blockquote") {
      const text = (node.content ?? [])
        .map((child) => renderInlineMarkdown(child.content))
        .join("\n> ");
      blocks.push(`> ${text}`);
    }
  }

  return blocks.filter((b) => b.length > 0).join("\n\n") + "\n";
}

export function validateImportFileMeta(filename: string, sizeBytes: number): {
  extension: ".txt" | ".md" | ".docx";
  title: string;
} {
  const trimmed = filename.trim();
  if (!trimmed) {
    throw new Error("File name is required.");
  }

  const lower = trimmed.toLowerCase();
  const extension = ALLOWED_IMPORT_EXTENSIONS.find((ext) => lower.endsWith(ext));
  if (!extension) {
    throw new Error(
      "Unsupported file type. Only .txt, .md, and .docx files are allowed."
    );
  }

  if (sizeBytes <= 0) {
    throw new Error("The selected file is empty.");
  }

  if (sizeBytes > MAX_IMPORT_BYTES) {
    throw new Error("File exceeds the 1 MB maximum size limit.");
  }

  const rawTitle = trimmed.slice(0, trimmed.length - extension.length).trim();
  const title = (rawTitle || "Imported Document").slice(0, 160);

  return { extension, title };
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseSimpleInlineHtml(fragment: string): TiptapNode[] {
  const nodes: TiptapNode[] = [];
  const activeMarks: TiptapMark[] = [];
  const tokenRegex = /<\/?(strong|b|em|i|u|br)\b[^>]*>|([^<]+)|<[^>]+>/gi;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(fragment)) !== null) {
    const raw = match[0];
    const tag = match[1]?.toLowerCase();
    const textChunk = match[2];

    if (tag === "br") {
      nodes.push({ type: "hardBreak" });
      continue;
    }

    if (tag) {
      const markType =
        tag === "strong" || tag === "b"
          ? "bold"
          : tag === "em" || tag === "i"
          ? "italic"
          : "underline";

      if (raw.startsWith("</")) {
        const idx = activeMarks.map((m) => m.type).lastIndexOf(markType);
        if (idx !== -1) activeMarks.splice(idx, 1);
      } else {
        activeMarks.push({ type: markType });
      }
      continue;
    }

    if (textChunk) {
      const decoded = decodeHtmlEntities(textChunk);
      if (decoded.length > 0) {
        const node: TiptapNode = { type: "text", text: decoded };
        if (activeMarks.length > 0) {
          node.marks = activeMarks.map((m) => ({ type: m.type }));
        }
        nodes.push(node);
      }
    }
  }

  return nodes;
}

export function htmlToTiptapDoc(html: string): TiptapDoc {
  const contentNodes: TiptapNode[] = [];
  const blockRegex =
    /<(h1|h2|h3|h4|h5|h6|p|ul|ol|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(html)) !== null) {
    const tag = match[1].toLowerCase();
    const inner = match[2];

    if (tag.startsWith("h")) {
      const rawLevel = Number(tag.slice(1));
      const level = Math.min(Math.max(rawLevel, 1), 3);
      const inline = parseSimpleInlineHtml(inner);
      if (inline.length > 0) {
        contentNodes.push({
          type: "heading",
          attrs: { level },
          content: inline,
        });
      }
    } else if (tag === "p") {
      const inline = parseSimpleInlineHtml(inner);
      if (inline.length > 0) {
        contentNodes.push({ type: "paragraph", content: inline });
      }
    } else if (tag === "ul" || tag === "ol") {
      const items: TiptapNode[] = [];
      const liRegex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
      let liMatch: RegExpExecArray | null;
      while ((liMatch = liRegex.exec(inner)) !== null) {
        const inline = parseSimpleInlineHtml(liMatch[1]);
        items.push({
          type: "listItem",
          content: [{ type: "paragraph", content: inline }],
        });
      }
      if (items.length > 0) {
        contentNodes.push({
          type: tag === "ul" ? "bulletList" : "orderedList",
          content: items,
        });
      }
    } else if (tag === "blockquote") {
      const inline = parseSimpleInlineHtml(inner);
      if (inline.length > 0) {
        contentNodes.push({
          type: "blockquote",
          content: [{ type: "paragraph", content: inline }],
        });
      }
    }
  }

  if (contentNodes.length === 0) {
    const fallbackText = decodeHtmlEntities(html.replace(/<[^>]+>/g, " ")).trim();
    return fallbackText ? textToTiptapDoc(fallbackText) : createEmptyDoc();
  }

  return { type: "doc", content: contentNodes };
}
