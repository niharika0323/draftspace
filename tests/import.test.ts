import { describe, expect, it } from "vitest";
import {
  extractPlainText,
  htmlToTiptapDoc,
  markdownToTiptapDoc,
  MAX_IMPORT_BYTES,
  textToTiptapDoc,
  tiptapDocToMarkdown,
  validateImportFileMeta,
} from "@/lib/tiptap";

describe("File import validation and Markdown/TXT conversion", () => {
  it("accepts .txt, .md, and .docx files within the 1 MB limit", () => {
    expect(validateImportFileMeta("meeting-notes.md", 1024)).toEqual({
      extension: ".md",
      title: "meeting-notes",
    });
    expect(validateImportFileMeta("brief.TXT", 256)).toEqual({
      extension: ".txt",
      title: "brief",
    });
    expect(validateImportFileMeta("proposal.docx", 2048)).toEqual({
      extension: ".docx",
      title: "proposal",
    });
  });

  it("rejects unsupported formats, empty files, and oversized files", () => {
    expect(() => validateImportFileMeta("slides.pdf", 500)).toThrow(
      /Unsupported file type/
    );
    expect(() => validateImportFileMeta("archive.zip", 500)).toThrow(
      /Unsupported file type/
    );
    expect(() => validateImportFileMeta("empty.md", 0)).toThrow(/empty/);
    expect(() =>
      validateImportFileMeta("huge.txt", MAX_IMPORT_BYTES + 1)
    ).toThrow(/1 MB/);
  });

  it("converts DOCX HTML output into structured Tiptap JSON", () => {
    const html =
      "<h1>Product Spec</h1><p>This is <strong>bold</strong>, <em>italic</em>, and <u>underlined</u>.</p><ul><li>Alpha</li><li>Beta</li></ul>";
    const doc = htmlToTiptapDoc(html);
    expect(doc.content[0]?.type).toBe("heading");
    expect(doc.content[1]?.type).toBe("paragraph");
    expect(doc.content[2]?.type).toBe("bulletList");
    expect(extractPlainText(doc)).toContain("Product Spec");
    expect(extractPlainText(doc)).toContain("Alpha");
  });

  it("converts Markdown headings, lists, and inline marks into Tiptap JSON and back", () => {
    const md = [
      "# Project Brief",
      "",
      "This is **important** and *clear* with __emphasis__.",
      "",
      "- First item",
      "- Second item",
      "",
      "1. Step one",
      "2. Step two",
    ].join("\n");

    const doc = markdownToTiptapDoc(md);
    expect(doc.content[0]?.type).toBe("heading");
    expect(doc.content[1]?.type).toBe("paragraph");
    expect(doc.content[2]?.type).toBe("bulletList");
    expect(doc.content[3]?.type).toBe("orderedList");

    const plainText = extractPlainText(doc);
    expect(plainText).toContain("Project Brief");
    expect(plainText).toContain("First item");

    const exported = tiptapDocToMarkdown(doc);
    expect(exported).toContain("# Project Brief");
    expect(exported).toContain("**important**");
    expect(exported).toContain("- First item");
    expect(exported).toContain("1. Step one");
  });

  it("converts plain text into paragraphs", () => {
    const doc = textToTiptapDoc("Line one\n\nLine two");
    expect(doc.content).toHaveLength(2);
    expect(doc.content[0]?.type).toBe("paragraph");
    expect(extractPlainText(doc)).toBe("Line one\nLine two");
  });
});
