export type SharePermission = "viewer" | "editor";

export type DocumentRole = "owner" | SharePermission;

export interface User {
  id: string;
  name: string;
  email: string;
  title: string;
  avatarInitials: string;
  createdAt: string;
}

export interface TiptapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TiptapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
  marks?: TiptapMark[];
  text?: string;
}

export interface TiptapDoc {
  type: "doc";
  content: TiptapNode[];
}

export interface ShareEntry {
  id: string;
  documentId: string;
  userId: string;
  userName: string;
  userEmail: string;
  userTitle: string;
  avatarInitials: string;
  permission: SharePermission;
  createdAt: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  excerpt: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  ownerInitials: string;
  role: DocumentRole;
  shareCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetail extends DocumentSummary {
  contentJson: TiptapDoc;
  shares: ShareEntry[];
  encryptedAtRest: boolean;
}

export interface AuditLogView {
  id: string;
  userId: string | null;
  userEmail: string | null;
  documentId: string | null;
  action: string;
  details: string;
  createdAt: string;
}

export type DocumentFilter = "all" | "mine" | "shared";
