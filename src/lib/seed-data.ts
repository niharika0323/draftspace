import type { SharePermission, TiptapDoc } from "@/lib/types";

export interface SeedUser {
  id: string;
  name: string;
  email: string;
  title: string;
  avatarInitials: string;
}

export interface SeedDocument {
  id: string;
  title: string;
  ownerId: string;
  contentJson: TiptapDoc;
  shares: Array<{ userId: string; permission: SharePermission }>;
}

export const SEED_USERS: SeedUser[] = [
  {
    id: "user-maya",
    name: "Maya Patel",
    email: "maya.patel@draftspace.demo",
    title: "Product Lead",
    avatarInitials: "MP",
  },
  {
    id: "user-david",
    name: "David Kim",
    email: "david.kim@draftspace.demo",
    title: "Staff Engineer",
    avatarInitials: "DK",
  },
];

export const SEED_DOCUMENTS: SeedDocument[] = [
  {
    id: "doc-q4-roadmap",
    title: "Q4 Product Roadmap",
    ownerId: "user-maya",
    shares: [{ userId: "user-david", permission: "editor" }],
    contentJson: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 1 },
          content: [{ type: "text", text: "Q4 Product Roadmap" }],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Focus this quarter is on " },
            {
              type: "text",
              text: "reliable team editing",
              marks: [{ type: "bold" }],
            },
            {
              type: "text",
              text: ", clear document ownership, and faster onboarding for cross-functional teams.",
            },
          ],
        },
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Key Milestones" }],
        },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Launch rich-text editor with debounced auto-save and failure recovery",
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Enable .txt and .md file import with server-side validation",
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Ship role-based sharing (Viewer & Editor) with server-side enforcement",
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "doc-eng-rfc",
    title: "RFC: Document Persistence & Sharing Model",
    ownerId: "user-david",
    shares: [{ userId: "user-maya", permission: "viewer" }],
    contentJson: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 1 },
          content: [
            { type: "text", text: "RFC: Document Persistence & Sharing Model" },
          ],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Status: " },
            {
              type: "text",
              text: "Proposed for review",
              marks: [{ type: "italic" }],
            },
            {
              type: "text",
              text: " — This document is shared with Maya as a Viewer to demonstrate read-only access enforcement.",
            },
          ],
        },
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Storage Format" }],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Documents are persisted as structured Tiptap JSON alongside an extracted plain-text index for fast dashboard excerpts and search.",
            },
          ],
        },
        {
          type: "orderedList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Owners have full read, edit, share, and delete permissions.",
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Editors can rename and modify document content, but cannot manage sharing.",
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Viewers have read-only access enforced by the backend API.",
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "doc-maya-private",
    title: "Weekly Leadership Prep (Private)",
    ownerId: "user-maya",
    shares: [],
    contentJson: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 1 },
          content: [{ type: "text", text: "Weekly Leadership Prep" }],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "This draft is private to Maya until explicitly shared.",
              marks: [{ type: "underline" }],
            },
          ],
        },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Confirm customer pilot dates for November",
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Review onboarding feedback from engineering teams",
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  },
];
