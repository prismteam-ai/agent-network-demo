import {
  fetchGoogleAccessToken,
  looksLikeEmailAddress,
} from "@/lib/google-service-account";
import {
  getGoogleDocImpersonationSubjects,
  readChatServiceAccount,
  readDocsImpersonationServiceAccount,
} from "@/lib/google-doc-access";

const DOCS_SCOPES = [
  "https://www.googleapis.com/auth/documents",
  "https://www.googleapis.com/auth/drive",
];

function normalizeWhitespace(value: string): string {
  return String(value ?? "").trim();
}

function envFlag(value: string | undefined, defaultValue: boolean): boolean {
  const n = normalizeWhitespace(value || "").toLowerCase();
  if (!n) return defaultValue;
  return !["0", "false", "off", "no"].includes(n);
}

function truncateText(value: string, max: number): string {
  const s = normalizeWhitespace(value);
  if (s.length <= max) return s;
  return `${s.slice(0, max - 20)}\n\n[Truncated…]`;
}

/** Best-effort summary from Google JSON REST error bodies (Drive/Docs). */
function formatGoogleJsonApiError(body: unknown, httpStatus?: number): string {
  const e = (body as { error?: { message?: unknown; status?: unknown } })?.error;
  const msg = normalizeWhitespace(String(e?.message || ""));
  const statusStr = normalizeWhitespace(String(e?.status || ""));
  const parts: string[] = [];
  if (httpStatus) parts.push(`HTTP ${httpStatus}`);
  if (statusStr && statusStr !== String(httpStatus)) parts.push(statusStr);
  if (msg) {
    const truncated = msg.length > 220 ? `${msg.slice(0, 217)}…` : msg;
    parts.push(truncated);
  }
  if (parts.length) return parts.join(" — ");
  return httpStatus ? `HTTP ${httpStatus}` : "Request failed (no details from Google).";
}

/**
 * Accepts a raw folder id, a full `drive.google.com/.../folders/...` URL, or a quoted env value.
 */
function sanitizeDriveFolderId(raw: string): string {
  const s = normalizeWhitespace(raw).replace(/^['"]+|['"]+$/g, "");
  if (!s) return "";
  const m =
    s.match(/\/folders\/([a-zA-Z0-9_-]+)/) ||
    s.match(/\/drive\/u\/\d+\/folders\/([a-zA-Z0-9_-]+)/);
  if (m) return m[1];
  if (/\/document\//i.test(s)) {
    return "";
  }
  const openId = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (openId) return openId[1];
  return s;
}

/**
 * Google **Doc** file id from raw id, `/document/d/…`, or `open?id=…` (for **GOOGLE_CHAT_DOCS_TEMPLATE_FILE_ID**).
 */
function sanitizeDriveDocumentId(raw: string): string {
  const s = normalizeWhitespace(raw).replace(/^['"]+|['"]+$/g, "");
  if (!s) return "";
  const m =
    s.match(/\/document\/d\/([a-zA-Z0-9_-]+)/i) ||
    s.match(/\/open\?[^#]*id=([a-zA-Z0-9_-]+)/i);
  if (m) return m[1];
  const openId = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (openId) return openId[1];
  if (/^[a-zA-Z0-9_-]+$/.test(s)) return s;
  return "";
}

function driveFolderWebViewLink(folderId: string): string {
  const id = normalizeWhitespace(folderId);
  if (!id) return "";
  return `https://drive.google.com/drive/folders/${encodeURIComponent(id)}`;
}

async function findMyDriveFolderId(params: {
  token: string;
  folderName: string;
}): Promise<string | null> {
  const folderName = normalizeWhitespace(params.folderName) || "Eevee Pitch Docs";
  const escaped = folderName.replace(/'/g, "\\'");
  const query = `mimeType='application/vnd.google-apps.folder' and trashed=false and name='${escaped}'`;
  try {
    const listResponse = await fetch(
      `https://www.googleapis.com/drive/v3/files?${new URLSearchParams({
        q: query,
        fields: "files(id,name)",
        pageSize: "1",
        orderBy: "createdTime desc",
        supportsAllDrives: "true",
        includeItemsFromAllDrives: "true",
      }).toString()}`,
      {
        headers: { authorization: `Bearer ${params.token}` },
        cache: "no-store",
      },
    );
    if (!listResponse.ok) return null;
    const listPayload = (await listResponse.json().catch(() => ({}))) as {
      files?: Array<{ id?: unknown }>;
    };
    const id = normalizeWhitespace(String(listPayload.files?.[0]?.id || ""));
    return id || null;
  } catch {
    return null;
  }
}

async function findOrCreateMyDriveFolder(params: {
  token: string;
  folderName: string;
}): Promise<string | null> {
  const folderName = normalizeWhitespace(params.folderName) || "Eevee Pitch Docs";
  const existing = await findMyDriveFolderId({ token: params.token, folderName });
  if (existing) return existing;

  try {
    const createResponse = await fetch(
      "https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id",
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${params.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          name: folderName,
          mimeType: "application/vnd.google-apps.folder",
        }),
        cache: "no-store",
      },
    );
    if (!createResponse.ok) return null;
    const createPayload = (await createResponse.json().catch(() => ({}))) as {
      id?: unknown;
    };
    return normalizeWhitespace(String(createPayload.id || "")) || null;
  } catch {
    return null;
  }
}

async function ensureDriveFolderSharedWithEmail(params: {
  token: string;
  folderId: string;
  email: string;
  role?: "reader" | "writer" | "commenter";
}): Promise<boolean> {
  const folderId = normalizeWhitespace(params.folderId);
  const email = normalizeWhitespace(params.email).toLowerCase();
  if (!folderId || !looksLikeEmailAddress(email)) return false;

  try {
    const permissionResponse = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}/permissions?supportsAllDrives=true&sendNotificationEmail=false&fields=id`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${params.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          type: "user",
          role: params.role || "writer",
          emailAddress: email,
        }),
        cache: "no-store",
      },
    );
    if (permissionResponse.ok) return true;
    const payload = (await permissionResponse.json().catch(() => ({}))) as {
      error?: { message?: unknown; errors?: Array<{ reason?: unknown }> };
    };
    const reason = normalizeWhitespace(String(payload.error?.errors?.[0]?.reason || "")).toLowerCase();
    const message = normalizeWhitespace(String(payload.error?.message || ""));
    if (reason === "alreadyexists" || /already has access|already exists/i.test(message)) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Confirms the parent exists, is a folder, and the token can see it (Shared drive membership, correct id).
 */
async function verifyDriveParentFolder(params: {
  token: string;
  parentFolderId: string;
  accessPrincipal?: string;
}): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  const id = normalizeWhitespace(params.parentFolderId);
  const accessPrincipal = normalizeWhitespace(params.accessPrincipal || "");
  if (!id) {
    return { ok: false, error: "Parent folder id is empty." };
  }

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?${new URLSearchParams({
      fields: "id,name,mimeType,driveId",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
    }).toString()}`,
    {
      headers: { authorization: `Bearer ${params.token}` },
      cache: "no-store",
    },
  );

  const payload = (await res.json().catch(() => ({}))) as {
    id?: unknown;
    name?: unknown;
    mimeType?: unknown;
    error?: { message?: unknown; errors?: Array<{ reason?: unknown }> };
  };

  if (res.status === 404) {
    const accessHint = accessPrincipal
      ? `(2) **Access** — ensure ${accessPrincipal} can open or create files in that folder / Shared drive.`
      : `(2) **Shared drive** — add the **Chat** service account from **GOOGLE_CHAT_CREDENTIALS** (\`client_email\`) as **Content manager** or **Editor** on that Shared drive.`;
    const extraHint = accessPrincipal ? "" : chatServiceAccountEmailHint();
    return {
      ok: false,
      error:
        `Drive could not find parent **${id}** (404). Usually: (1) **Wrong id** — use the segment from a **folder** URL \`…/drive/folders/FOLDER_ID\` (not a Doc’s \`/document/d/…\` id). ${accessHint} (3) **Typo** or extra quotes in **GOOGLE_CHAT_DOCS_PARENT_FOLDER_ID** — redeploy after fixing.${extraHint}`,
    };
  }

  if (!res.ok) {
    const apiMsg = normalizeWhitespace(String(payload.error?.message || ""));
    const reason = normalizeWhitespace(String(payload.error?.errors?.[0]?.reason || ""));
    return {
      ok: false,
      error: `Could not read parent folder (${res.status}${reason ? `, ${reason}` : ""}): ${apiMsg || res.statusText}.`,
    };
  }

  const mimeType = normalizeWhitespace(String(payload.mimeType || ""));
  if (mimeType !== "application/vnd.google-apps.folder") {
    return {
      ok: false,
      error:
        `**GOOGLE_CHAT_DOCS_PARENT_FOLDER_ID** points to a **${mimeType || "non-folder"}** file, not a folder. Open the **folder** in Drive, copy the id from \`…/folders/THIS_PART\`, and update the env var.`,
    };
  }

  return {
    ok: true,
    name: normalizeWhitespace(String(payload.name || "")) || "(folder)",
  };
}

function explainDriveFileCreateFailure(params: {
  reason: string;
  message: string;
  parentFolderId?: string;
}): string {
  const { reason, message, parentFolderId } = params;
  const blob = `${reason} ${message}`.toLowerCase();
  if (parentFolderId && (/notfound|file not found|404/.test(blob) || reason === "notfound")) {
    return (
      `${message || reason}. ` +
      `The parent folder id was **${parentFolderId}**. Confirm it is a **folder** in a Shared drive where the Chat **service account** has access.`
    );
  }
  return message || reason || "Unknown Drive error";
}

async function attemptCreateDoc(params: {
  token: string;
  fileName: string;
  parentFolderId?: string;
}): Promise<
  | { ok: true; id: string; url: string }
  | { ok: false; reason: string; message: string }
> {
  const name = truncateDriveFileName(params.fileName, 240);
  const body: Record<string, unknown> = {
    name,
    mimeType: "application/vnd.google-apps.document",
  };
  if (params.parentFolderId) {
    body.parents = [params.parentFolderId];
  }

  const createResponse = await fetch(
    "https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,webViewLink",
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${params.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
    },
  );

  if (!createResponse.ok) {
    const errorPayload = (await createResponse.json().catch(() => ({}))) as {
      error?: { message?: unknown; errors?: Array<{ reason?: unknown }> };
    };
    return {
      ok: false,
      reason: normalizeWhitespace(String(errorPayload.error?.errors?.[0]?.reason || "")).toLowerCase(),
      message: normalizeWhitespace(String(errorPayload.error?.message || "")),
    };
  }

  const createPayload = (await createResponse.json().catch(() => ({}))) as {
    id?: unknown;
    webViewLink?: unknown;
  };
  const id = normalizeWhitespace(String(createPayload.id || ""));
  if (!id) {
    return { ok: false, reason: "missing_document_id", message: "Drive returned no file id." };
  }
  const url =
    normalizeWhitespace(String(createPayload.webViewLink || "")) ||
    `https://docs.google.com/document/d/${id}/edit`;

  return { ok: true, id, url };
}

async function attemptCopyDocFromTemplate(params: {
  token: string;
  templateFileId: string;
  fileName: string;
  parentFolderId?: string;
}): Promise<
  | { ok: true; id: string; url: string }
  | { ok: false; reason: string; message: string }
> {
  const name = truncateDriveFileName(params.fileName, 240);
  const templateId = normalizeWhitespace(params.templateFileId);
  if (!templateId) {
    return { ok: false, reason: "invalid_template_id", message: "Template file id is empty." };
  }
  const body: Record<string, unknown> = { name };
  if (params.parentFolderId) {
    body.parents = [params.parentFolderId];
  }

  const copyResponse = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(templateId)}/copy?supportsAllDrives=true&fields=id,webViewLink`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${params.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
    },
  );

  if (!copyResponse.ok) {
    const errorPayload = (await copyResponse.json().catch(() => ({}))) as {
      error?: { message?: unknown; errors?: Array<{ reason?: unknown }> };
    };
    return {
      ok: false,
      reason: normalizeWhitespace(String(errorPayload.error?.errors?.[0]?.reason || "")).toLowerCase(),
      message: normalizeWhitespace(String(errorPayload.error?.message || "")),
    };
  }

  const copyPayload = (await copyResponse.json().catch(() => ({}))) as {
    id?: unknown;
    webViewLink?: unknown;
  };
  const id = normalizeWhitespace(String(copyPayload.id || ""));
  if (!id) {
    return { ok: false, reason: "missing_document_id", message: "Drive copy returned no file id." };
  }
  const url =
    normalizeWhitespace(String(copyPayload.webViewLink || "")) ||
    `https://docs.google.com/document/d/${id}/edit`;

  return { ok: true, id, url };
}

const DOCS_BATCH_UPDATE_MAX_REQUESTS = 50;
const DOCS_BODY_MAX_CHARS = 90_000;

/** Header title/subtitle typography (Docs API); fixed in code, not from markdown. */
const HEADER_TITLE_FONT_PT = 18;
const HEADER_SUBTITLE_FONT_PT = 15;
/** Google theme “Dark gray 4” (#434343) for subtitle text. */
const HEADER_SUBTITLE_RGB = { red: 67 / 255, green: 67 / 255, blue: 67 / 255 };

/**
 * First header paragraph used only so Google Docs accepts **Title** / **Subtitle** on the following lines.
 * Inserted before title+subtitle, styled as **Normal text**, then deleted. Must not match real CE copy (tool
 * titles won’t use this token).
 */
const HEADER_LEAD_PAD_LINE = "__eeveeHdrPad__";

/**
 * Header title/subtitle must each be a single Docs paragraph; embedded newlines break
 * `updateParagraphStyle` ranges (often HTTP 400 INVALID_ARGUMENT).
 */
function sanitizeHeaderSingleLine(value: string): string {
  const s = String(value || "")
    .replace(/\r\n|\r|\n/g, " ")
    .replace(/\u2018|\u2019|\u201b/g, "'")
    .replace(/\u200b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return s;
}

/** Drive file `name` must stay a single line (no `truncateText` newlines). */
function truncateDriveFileName(value: string, max: number): string {
  const s = normalizeWhitespace(String(value || "").replace(/\r\n|\r|\n/g, " ")).replace(/\s+/g, " ").trim();
  if (!s) return "Untitled document";
  if (s.length <= max) return s;
  const ellipsis = "…";
  const keep = max - ellipsis.length;
  return keep > 0 ? `${s.slice(0, keep)}${ellipsis}` : s.slice(0, max);
}

/** Drive listing name: **title**, plus **` — ` + subtitle** when subtitle is non-empty (both single-line sanitized). */
function buildDriveDocumentFileName(title: string, subtitle?: string): string {
  const t = sanitizeHeaderSingleLine(title);
  const subRaw = normalizeWhitespace(subtitle || "");
  const sub = subRaw ? sanitizeHeaderSingleLine(subRaw) : "";
  if (!t && !sub) return "Untitled document";
  if (!t) return truncateDriveFileName(sub, 200);
  if (!sub) return truncateDriveFileName(t, 200);
  return truncateDriveFileName(`${t} — ${sub}`, 240);
}

type MarkdownLineKind =
  | { kind: "heading"; level: number; display: string }
  | { kind: "bullet"; display: string }
  | { kind: "numbered"; display: string }
  | { kind: "image"; alt: string; url: string; display: string }
  | { kind: "normal"; display: string };

function stripLeadingRedundantH1(markdown: string, title: string): string {
  const raw = String(markdown || "").replace(/\r/g, "");
  const lines = raw.split("\n");
  if (lines.length === 0) return raw.trim();
  const m = lines[0].trim().match(/^#\s+(.+)$/);
  if (!m) return raw.trim();
  const h1 = normalizeWhitespace(m[1]);
  const t = normalizeWhitespace(title);
  if (!t || h1.toLowerCase() !== t.toLowerCase()) return raw.trim();
  return lines.slice(1).join("\n").replace(/^\n+/, "").trim();
}

/** Removes first body line when it duplicates **subtitle** (plain or `## …` heading) so subtitle exists only in the Doc header. */
function stripLeadingRedundantSubtitle(markdown: string, subtitle: string | undefined): string {
  const sub = normalizeWhitespace(subtitle || "");
  if (!sub) return String(markdown || "").replace(/\r/g, "").trim();
  const lines = String(markdown || "").replace(/\r/g, "").split("\n");
  let i = 0;
  while (i < lines.length && lines[i].trim() === "") i++;
  if (i >= lines.length) return lines.join("\n").trim();
  const trimmed = lines[i].trim();
  const hm = trimmed.match(/^#{1,6}\s+(.+)$/);
  const content = normalizeWhitespace(hm ? (hm[1] ?? "") : trimmed);
  if (content.toLowerCase() !== sub.toLowerCase()) return lines.join("\n").trim();
  const next = [...lines.slice(0, i), ...lines.slice(i + 1)].join("\n");
  return next.replace(/^\n+/, "").trim();
}

/**
 * Pitch/capability body: drop empty markdown lines **before** each `##`–`######` heading (section breaks) so the
 * Doc has no spacer paragraphs between sections. **Heading 3** spacing in the Doc still comes only from the named
 * style (unchanged). Leading/trailing empty lines are stripped; blank lines **within** a section (before non-heading
 * lines) are kept.
 */
/**
 * Removes all blank lines from classified markdown.
 * Google Docs provides visual spacing via heading styles and paragraph spacing;
 * blank paragraphs create excessive whitespace in the rendered document.
 */
function stripBlankParagraphs(lines: MarkdownLineKind[]): MarkdownLineKind[] {
  return lines.filter(
    (line) => !(line.kind === "normal" && line.display.trim() === ""),
  );
}

function collapsePitchBodySectionGapLines(lines: MarkdownLineKind[]): MarkdownLineKind[] {
  const out: MarkdownLineKind[] = [];
  let i = 0;
  while (i < lines.length && lines[i].kind === "normal" && lines[i].display.trim() === "") {
    i++;
  }
  while (i < lines.length) {
    const cur = lines[i];
    if (cur.kind === "normal" && cur.display.trim() === "") {
      let j = i;
      while (
        j < lines.length &&
        lines[j].kind === "normal" &&
        lines[j].display.trim() === ""
      ) {
        j++;
      }
      const next = lines[j];
      if (next?.kind === "heading") {
        i = j;
        continue;
      }
      const prev = out[out.length - 1];
      if (prev?.kind === "heading") {
        i = j;
        continue;
      }
    }
    out.push(cur);
    i++;
  }
  while (
    out.length > 0 &&
    out[out.length - 1].kind === "normal" &&
    out[out.length - 1].display.trim() === ""
  ) {
    out.pop();
  }
  return out;
}

function classifyMarkdownLine(raw: string): MarkdownLineKind {
  const image = raw.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)\s*$/);
  if (image) {
    return { kind: "image", alt: image[1] || "diagram", url: image[2], display: "" };
  }
  const heading = raw.match(/^\s*(#{1,6})\s+(.*)$/);
  if (heading) {
    const level = Math.min(6, Math.max(1, heading[1].length));
    return { kind: "heading", level, display: heading[2] };
  }
  const numbered = raw.match(/^\s*\d+\.\s+(.*)$/);
  if (numbered) {
    return { kind: "numbered", display: numbered[1] ?? "" };
  }
  const bullet = raw.match(/^\s*[-*]\s+(.*)$/);
  if (bullet) {
    return { kind: "bullet", display: bullet[1] ?? "" };
  }
  return { kind: "normal", display: raw };
}

function truncateMarkdownLines(lines: string[], maxJoined: number): string[] {
  const suffix = "\n\n[Truncated for document size limits]";
  const joined = lines.join("\n");
  if (joined.length <= maxJoined) return lines;

  const out: string[] = [];
  let acc = 0;
  for (const line of lines) {
    const nextLen = out.length === 0 ? line.length : acc + 1 + line.length;
    if (nextLen + suffix.length > maxJoined) break;
    out.push(line);
    acc = nextLen;
  }
  if (out.length === 0 && lines[0] !== undefined) {
    const first = lines[0];
    const cap = Math.max(0, maxJoined - suffix.length);
    return [`${first.slice(0, cap)}${suffix}`];
  }
  out.push(suffix.trim());
  return out;
}

type DocStyleRange = {
  startIndex: number;
  endIndex: number;
  namedStyleType: string;
};

type DocBulletRange = {
  startIndex: number;
  endIndex: number;
  bulletPreset: string;
};

/**
 * Merge consecutive bullet/numbered ranges of the same preset into single
 * ranges so the Docs API creates one continuous list (not N separate lists
 * each starting at 1). Two ranges are "consecutive" when they share the
 * same bulletPreset and the second starts exactly 1 char (the newline
 * separator) after the first ends.
 */
function mergeConsecutiveBulletRanges(
  ranges: DocBulletRange[],
): DocBulletRange[] {
  if (ranges.length <= 1) return ranges;

  const sorted = [...ranges].sort((a, b) => a.startIndex - b.startIndex);
  const merged: DocBulletRange[] = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const cur = sorted[i];
    if (
      cur.bulletPreset === prev.bulletPreset &&
      cur.startIndex - prev.endIndex <= 1
    ) {
      prev.endIndex = cur.endIndex;
    } else {
      merged.push({ ...cur });
    }
  }

  return merged;
}

type DocTextRange = { startIndex: number; endIndex: number };

/** Ranges for `updateTextStyle` bold (endIndex exclusive, body indices after `insertText` at 1). */
type DocBoldRange = DocTextRange;

/** Removes balanced `**…**` and `*…*` segments (non-greedy); used for headings (whole line is bold anyway). */
function stripMarkdownBoldPairs(value: string): string {
  let s = String(value ?? "");
  let prev = "";
  while (s !== prev) {
    prev = s;
    s = s.replace(/\*\*([^*\n]+)\*\*/g, "$1");
    s = s.replace(/\*([^*\n]+)\*/g, "$1");
  }
  return s;
}

/**
 * Strips supported bold markers and returns plain text plus bold spans as **offsets in plain** (end exclusive).
 * Supports both standard markdown `**bold**` and Google Chat `*bold*` on a single line.
 * Unclosed markers are left literal.
 */
function parseInlineBoldSegments(line: string): { plain: string; boldRanges: Array<{ start: number; end: number }> } {
  const boldRanges: Array<{ start: number; end: number }> = [];
  let plain = "";
  let i = 0;
  while (i < line.length) {
    const nextDouble = line.indexOf("**", i);
    const nextSingle = line.indexOf("*", i);
    let open = -1;
    let delim = "";

    if (nextDouble !== -1 && (nextSingle === -1 || nextDouble <= nextSingle)) {
      open = nextDouble;
      delim = "**";
    } else if (nextSingle !== -1) {
      open = nextSingle;
      delim = "*";
    }

    if (open === -1) {
      plain += line.slice(i);
      break;
    }
    plain += line.slice(i, open);
    const close = line.indexOf(delim, open + delim.length);
    if (close === -1) {
      plain += line.slice(open);
      break;
    }
    const inner = line.slice(open + delim.length, close);
    if (!inner) {
      plain += delim;
      i = open + delim.length;
      continue;
    }
    const startB = plain.length;
    plain += inner;
    const endB = plain.length;
    if (endB > startB) {
      boldRanges.push({ start: startB, end: endB });
    }
    i = close + delim.length;
  }
  return { plain, boldRanges };
}

function paragraphMarkdownTextFromStruct(paragraph: { elements?: unknown[] } | undefined): string {
  if (!paragraph?.elements || !Array.isArray(paragraph.elements)) return "";

  type Run = { text: string; bold: boolean; italic: boolean; link?: string };
  const textRuns = paragraph.elements
    .map((el, index, arr): Run | null => {
      const tr = (
        el as {
          textRun?: {
            content?: unknown;
            textStyle?: { bold?: unknown; italic?: unknown; link?: { url?: unknown } };
          };
        }
      ).textRun;
      if (tr?.content == null) return null;
      let text = String(tr.content).replace(/\r\n?/g, "\n").replace(/\u2028/g, "\n");
      if (index === arr.length - 1) {
        text = text.replace(/\n$/, "");
      }
      const url = tr.textStyle?.link?.url;
      return {
        text,
        bold: Boolean(tr.textStyle?.bold),
        italic: Boolean(tr.textStyle?.italic),
        link: typeof url === "string" && url.trim().length > 0 ? url.trim() : undefined,
      };
    })
    .filter((run): run is Run => Boolean(run && run.text.length > 0));

  if (textRuns.length === 0) return "";

  const merged: Run[] = [];
  for (const run of textRuns) {
    const prev = merged[merged.length - 1];
    if (prev && prev.bold === run.bold && prev.italic === run.italic && prev.link === run.link) {
      prev.text += run.text;
    } else {
      merged.push({ ...run });
    }
  }

  // Emit standard markdown: bold = **…**, italic = *…*, links = [text](url).
  return merged
    .map((segment) => {
      const hasText = segment.text.trim().length > 0;
      let out = segment.text;
      if (hasText && segment.bold) out = `**${out}**`;
      if (hasText && segment.italic) out = `*${out}*`;
      if (hasText && segment.link) out = `[${out}](${segment.link})`;
      return out;
    })
    .join("");
}

type DocImageInsert = {
  alt: string;
  url: string;
  /** 1-based body index where the image's empty paragraph starts. */
  insertIndex: number;
};

type DocTableInsert = {
  headers: string[];
  rows: string[][];
  /** 1-based body index where the table placeholder paragraph starts. */
  insertIndex: number;
};

/**
 * Parse a single markdown table line into cell values.
 * Handles optional leading/trailing pipes and trims whitespace from each cell.
 */
function parseTableRow(line: string): string[] {
  const trimmed = line.trim();
  const stripped = trimmed.startsWith("|") ? trimmed.slice(1) : trimmed;
  const withoutTrailing = stripped.endsWith("|")
    ? stripped.slice(0, -1)
    : stripped;
  return withoutTrailing.split("|").map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  return /^\|?[\s-:|]+\|[\s-:|]*\|?$/.test(line.trim());
}

function isTableDataLine(line: string): boolean {
  const t = line.trim();
  return t.startsWith("|") && t.includes("|", 1);
}

/**
 * Pre-process raw markdown lines to extract table blocks before classification.
 * Each table block (header + separator + data rows) is replaced with a single
 * empty placeholder line. Returns modified lines and extracted table data.
 */
function extractMarkdownTables(
  rawLines: string[],
): { lines: string[]; tables: Array<{ lineIndex: number; headers: string[]; rows: string[][] }> } {
  const resultLines: string[] = [];
  const tables: Array<{ lineIndex: number; headers: string[]; rows: string[][] }> = [];
  let i = 0;

  while (i < rawLines.length) {
    if (
      i + 1 < rawLines.length &&
      isTableDataLine(rawLines[i]) &&
      isTableSeparatorLine(rawLines[i + 1])
    ) {
      const headers = parseTableRow(rawLines[i]);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < rawLines.length && isTableDataLine(rawLines[j])) {
        rows.push(parseTableRow(rawLines[j]));
        j++;
      }
      if (headers.length >= 2) {
        const lineIndex = resultLines.length;
        tables.push({ lineIndex, headers, rows });
        resultLines.push("");
      } else {
        for (let k = i; k < j; k++) resultLines.push(rawLines[k]);
      }
      i = j;
    } else {
      resultLines.push(rawLines[i]);
      i++;
    }
  }

  return { lines: resultLines, tables };
}

/**
 * Merge lines where an LLM hard-wrapped text mid-word.
 *
 * Two cases:
 * 1. **Word fragment** — short continuation (≤10 chars, all letters) gets joined
 *    without a space (e.g. "Architect" + "ure" → "Architecture").
 * 2. **Sentence wrap** — longer continuation starting with lowercase gets joined
 *    with a space (e.g. "sentence that wraps" + "around" → "sentence that wraps around").
 *
 * Lines that are markdown structures (headings, lists, images, fences, tables, blanks)
 * are never merged.
 */
function mergeHardWrappedLines(lines: string[]): string[] {
  if (lines.length <= 1) return lines;
  const out: string[] = [lines[0]];

  for (let i = 1; i < lines.length; i++) {
    const prev = out[out.length - 1];
    const cur = lines[i];

    const prevTrimmed = prev.trimEnd();
    const curTrimmed = cur.trimStart();

    const isStructural =
      !curTrimmed ||
      /^#{1,6}\s/.test(curTrimmed) ||
      /^[-*]\s/.test(curTrimmed) ||
      /^\d+\.\s/.test(curTrimmed) ||
      /^!\[/.test(curTrimmed) ||
      /^```/.test(curTrimmed) ||
      /^\|/.test(curTrimmed) ||
      /^---+$/.test(curTrimmed);

    if (
      !isStructural &&
      prevTrimmed.length > 0 &&
      /[a-zA-Z]$/.test(prevTrimmed) &&
      /^[a-z]/.test(curTrimmed)
    ) {
      const isWordFragment = /^[a-zA-Z]{1,10}$/.test(curTrimmed);
      out[out.length - 1] = prevTrimmed + (isWordFragment ? "" : " ") + curTrimmed;
    } else {
      out.push(cur);
    }
  }
  return out;
}

/**
 * Maps markdown-ish lines to plain body text plus Docs API ranges (1-based body indices)
 * for paragraph styles, text styles, and bullets after a single `insertText` at index 1.
 */
function planMarkdownDocInsert(
  markdown: string,
  opts?: { allHeadingsUseH3?: boolean },
): {
  text: string;
  paragraphStyleRanges: DocStyleRange[];
  headingRanges: DocStyleRange[];
  normalTextRanges: DocTextRange[];
  bulletRanges: DocBulletRange[];
  inlineBoldRanges: DocBoldRange[];
  imageInserts: DocImageInsert[];
  tableInserts: DocTableInsert[];
} {
  const raw = String(markdown || "").replace(/\r/g, "").trim();
  if (!raw) {
    return {
      text: "",
      paragraphStyleRanges: [],
      headingRanges: [],
      normalTextRanges: [],
      bulletRanges: [],
      inlineBoldRanges: [],
      imageInserts: [],
      tableInserts: [],
    };
  }

  const truncatedLines = truncateMarkdownLines(raw.split("\n"), DOCS_BODY_MAX_CHARS);
  const unwrappedLines = mergeHardWrappedLines(truncatedLines);
  const { lines: rawLines, tables: extractedTables } = extractMarkdownTables(unwrappedLines);
  let classified = rawLines.map(classifyMarkdownLine);
  classified = stripBlankParagraphs(classified);
  if (opts?.allHeadingsUseH3) {
    classified = collapsePitchBodySectionGapLines(classified);
  }

  const paragraphStyleRanges: DocStyleRange[] = [];
  const headingRanges: DocStyleRange[] = [];
  const normalTextRanges: DocTextRange[] = [];
  const bulletRanges: DocBulletRange[] = [];
  const inlineBoldRanges: DocBoldRange[] = [];
  const imageInserts: DocImageInsert[] = [];
  const tableInserts: DocTableInsert[] = [];
  const allH3 = Boolean(opts?.allHeadingsUseH3);

  const tableLineIndexSet = new Set(extractedTables.map((t) => t.lineIndex));

  const plainLines: string[] = [];
  let idx = 1;
  const n = classified.length;
  for (let i = 0; i < n; i++) {
    const line = classified[i];
    const startIndex = idx;
    let display: string;

    if (tableLineIndexSet.has(i)) {
      display = "";
      const tbl = extractedTables.find((t) => t.lineIndex === i);
      if (tbl) {
        tableInserts.push({ headers: tbl.headers, rows: tbl.rows, insertIndex: startIndex });
      }
    } else if (line.kind === "heading") {
      display = stripMarkdownBoldPairs(line.display);
    } else if (line.kind === "image") {
      display = "";
      imageInserts.push({ alt: line.alt, url: line.url, insertIndex: startIndex });
    } else {
      const parsed = parseInlineBoldSegments(line.display);
      display = parsed.plain;
      for (const b of parsed.boldRanges) {
        if (b.end > b.start) {
          inlineBoldRanges.push({
            startIndex: startIndex + b.start,
            endIndex: startIndex + b.end,
          });
        }
      }
    }
    plainLines.push(display);
    const len = display.length;
    const endIndex = startIndex + len;

    if (len > 0) {
      if (line.kind === "heading") {
        const headingRange = {
          startIndex,
          endIndex,
          namedStyleType: allH3 ? "HEADING_3" : `HEADING_${line.level}`,
        };
        paragraphStyleRanges.push(headingRange);
        headingRanges.push(headingRange);
      } else if (line.kind !== "image") {
        paragraphStyleRanges.push({
          startIndex,
          endIndex,
          namedStyleType: "NORMAL_TEXT",
        });
        normalTextRanges.push({ startIndex, endIndex });
      }
      if (line.kind === "bullet") {
        bulletRanges.push({
          startIndex,
          endIndex,
          bulletPreset: "BULLET_DISC_CIRCLE_SQUARE",
        });
      }
      if (line.kind === "numbered") {
        bulletRanges.push({
          startIndex,
          endIndex,
          bulletPreset: "NUMBERED_DECIMAL_ALPHA_ROMAN",
        });
      }
    }

    idx = endIndex + (i < n - 1 ? 1 : 0);
  }

  const text = plainLines.join("\n");
  return {
    text,
    paragraphStyleRanges,
    headingRanges,
    normalTextRanges,
    bulletRanges,
    inlineBoldRanges,
    imageInserts,
    tableInserts,
  };
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

async function docsBatchUpdate(params: {
  token: string;
  documentId: string;
  requests: Record<string, unknown>[];
}): Promise<{ ok: boolean; detail?: string }> {
  const r = await docsBatchUpdateRaw(params.token, params.documentId, params.requests);
  if (r.ok) return { ok: true };
  return { ok: false, detail: formatGoogleJsonApiError(r.body, r.httpStatus) };
}

async function docsBatchUpdateRaw(
  token: string,
  documentId: string,
  requests: Record<string, unknown>[],
): Promise<{ ok: boolean; body: unknown; httpStatus?: number }> {
  if (requests.length === 0) return { ok: true, body: {} };
  const chunks = chunkArray(requests, DOCS_BATCH_UPDATE_MAX_REQUESTS);
  let body: unknown = {};
  for (const chunk of chunks) {
    const res = await fetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ requests: chunk }),
        cache: "no-store",
      },
    );
    body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, body, httpStatus: res.status };
  }
  return { ok: true, body };
}

function extractCreateHeaderId(body: unknown): string | null {
  const replies = (body as { replies?: unknown[] })?.replies;
  if (!Array.isArray(replies)) return null;
  for (const r of replies) {
    const h = (r as { createHeader?: { headerId?: unknown } })?.createHeader?.headerId;
    const id = normalizeWhitespace(String(h || ""));
    if (id) return id;
  }
  return null;
}

function extractCreateFooterId(body: unknown): string | null {
  const replies = (body as { replies?: unknown[] })?.replies;
  if (!Array.isArray(replies)) return null;
  for (const r of replies) {
    const f = (r as { createFooter?: { footerId?: unknown } })?.createFooter?.footerId;
    const id = normalizeWhitespace(String(f || ""));
    if (id) return id;
  }
  return null;
}

async function fetchGoogleDocumentJson(params: {
  token: string;
  documentId: string;
  /** When true, tabbed documents expose `tabs[].documentTab` (root `headers`/`body` may be empty). */
  includeTabsContent?: boolean;
}): Promise<Record<string, unknown> | null> {
  try {
    const u = new URL(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(params.documentId)}`,
    );
    if (params.includeTabsContent) u.searchParams.set("includeTabsContent", "true");
    const res = await fetch(u.toString(), {
      headers: { authorization: `Bearer ${params.token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json().catch(() => null)) as Record<string, unknown> | null;
  } catch {
    return null;
  }
}

function extractDefaultTabId(doc: Record<string, unknown> | null): string | undefined {
  if (!doc) return undefined;
  const tabs = doc.tabs as unknown[] | undefined;
  if (!Array.isArray(tabs) || tabs.length === 0) return undefined;
  const first = tabs[0] as { tabProperties?: { tabId?: unknown } };
  const id = normalizeWhitespace(String(first?.tabProperties?.tabId || ""));
  return id || undefined;
}

/**
 * Header/footer content may live on the document root (classic) or under `tabs[].documentTab` when
 * `includeTabsContent` is used or for some tabbed layouts.
 */
function resolveSegmentContent(
  doc: Record<string, unknown> | null,
  kind: "header" | "footer",
  segmentId: string,
): { content: unknown; tabId?: string } | null {
  if (!doc) return null;
  const mapKey = kind === "header" ? "headers" : "footers";
  const root = doc[mapKey] as Record<string, { content?: unknown }> | undefined;
  const rootBlock = root?.[segmentId];
  if (Array.isArray(rootBlock?.content)) {
    return { content: rootBlock.content, tabId: extractDefaultTabId(doc) };
  }
  const tabs = doc.tabs as unknown[] | undefined;
  if (Array.isArray(tabs)) {
    for (const tab of tabs) {
      const t = tab as {
        documentTab?: {
          headers?: Record<string, { content?: unknown }>;
          footers?: Record<string, { content?: unknown }>;
        };
        tabProperties?: { tabId?: unknown };
      };
      const map = kind === "header" ? t.documentTab?.headers : t.documentTab?.footers;
      const block = map?.[segmentId];
      if (block && Array.isArray(block.content)) {
        const tid = normalizeWhitespace(String(t.tabProperties?.tabId || ""));
        return { content: block.content, tabId: tid || undefined };
      }
    }
  }
  return null;
}

async function fetchDocumentWithSegmentResolution(params: {
  token: string;
  documentId: string;
  kind: "header" | "footer";
  segmentId: string;
}): Promise<{ doc: Record<string, unknown>; resolved: { content: unknown; tabId?: string } } | null> {
  let doc = await fetchGoogleDocumentJson({
    token: params.token,
    documentId: params.documentId,
  });
  let resolved = resolveSegmentContent(doc, params.kind, params.segmentId);
  if (!resolved && doc) {
    doc = await fetchGoogleDocumentJson({
      token: params.token,
      documentId: params.documentId,
      includeTabsContent: true,
    });
    resolved = resolveSegmentContent(doc, params.kind, params.segmentId);
  }
  if (!doc || !resolved) return null;
  return { doc, resolved };
}

/** Paragraph structural ranges from a header/footer `content` array (matches Docs `batchUpdate` indices). */
function listParagraphRangesInSegmentContent(content: unknown): Array<{ start: number; endExclusive: number }> {
  if (!Array.isArray(content)) return [];
  const out: Array<{ start: number; endExclusive: number }> = [];
  for (const el of content) {
    if (!(el as { paragraph?: unknown }).paragraph) continue;
    const start = (el as { startIndex?: unknown }).startIndex;
    const end = (el as { endIndex?: unknown }).endIndex;
    if (typeof start !== "number" || typeof end !== "number") continue;
    if (end <= start) continue;
    out.push({ start, endExclusive: end });
  }
  return out;
}

function paragraphPlainTextFromStruct(paragraph: { elements?: unknown[] } | undefined): string {
  if (!paragraph?.elements || !Array.isArray(paragraph.elements)) return "";
  let s = "";
  for (const el of paragraph.elements) {
    const tr = (el as { textRun?: { content?: unknown } })?.textRun;
    if (tr?.content != null) s += String(tr.content);
  }
  return s
    .replace(/\r\n?/g, "\n")
    .replace(/\u2028/g, "\n")
    .replace(/\n$/, "");
}

/** Normalize header line text for comparison with tool args and with Docs `textRun` content (quotes, spaces, ZWSP). */
function normalizeHeaderParagraphText(s: string): string {
  const t = String(s || "")
    .replace(/\r/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/\u200b/g, "")
    .replace(/\u2018|\u2019|\u201b/g, "'")
    .replace(/\u2028/g, "\n");
  return normalizeWhitespace(t.trim()).toLowerCase();
}

/** Paragraphs in a header/footer segment with structural indices (for `batchUpdate` ranges). */
function listParagraphsWithPlainTextInSegmentContent(
  content: unknown,
): Array<{ start: number; endExclusive: number; plainText: string }> {
  if (!Array.isArray(content)) return [];
  const out: Array<{ start: number; endExclusive: number; plainText: string }> = [];
  for (const el of content) {
    const para = (el as { paragraph?: { elements?: unknown[] } }).paragraph;
    if (!para) continue;
    const start = (el as { startIndex?: unknown }).startIndex;
    const end = (el as { endIndex?: unknown }).endIndex;
    if (typeof start !== "number" || typeof end !== "number") continue;
    if (end <= start) continue;
    const plainText = paragraphPlainTextFromStruct(para);
    out.push({ start, endExclusive: end, plainText });
  }
  return out;
}

function segmentRange(params: {
  segmentId: string;
  tabId?: string;
  startIndex: number;
  endIndex: number;
}): Record<string, unknown> {
  const r: Record<string, unknown> = {
    segmentId: params.segmentId,
    startIndex: params.startIndex,
    endIndex: params.endIndex,
  };
  if (params.tabId) r.tabId = params.tabId;
  return r;
}

function bodyRange(tabId: string | undefined, startIndex: number, endIndex: number): Record<string, unknown> {
  const r: Record<string, unknown> = { startIndex, endIndex };
  if (tabId) r.tabId = tabId;
  return r;
}

function extractDefaultHeaderId(doc: Record<string, unknown>): string | null {
  const ds = doc.documentStyle as Record<string, unknown> | undefined;
  const id = normalizeWhitespace(String(ds?.defaultHeaderId || ""));
  return id || null;
}

function extractDefaultFooterId(doc: Record<string, unknown>): string | null {
  const ds = doc.documentStyle as Record<string, unknown> | undefined;
  const id = normalizeWhitespace(String(ds?.defaultFooterId || ""));
  return id || null;
}

function maxStructuralEndIndex(content: unknown): number {
  if (!Array.isArray(content)) return 1;
  let max = 1;
  for (const el of content) {
    const end = (el as { endIndex?: unknown })?.endIndex;
    if (typeof end === "number") max = Math.max(max, end);
  }
  return max;
}

async function clearDocumentSegmentContent(params: {
  token: string;
  documentId: string;
  segmentId: string;
  kind: "header" | "footer";
}): Promise<void> {
  const bundle = await fetchDocumentWithSegmentResolution({
    token: params.token,
    documentId: params.documentId,
    kind: params.kind,
    segmentId: params.segmentId,
  });
  if (!bundle) return;
  const maxEnd = maxStructuralEndIndex(bundle.resolved.content);
  if (maxEnd <= 2) return;
  const range = segmentRange({
    segmentId: params.segmentId,
    tabId: bundle.resolved.tabId,
    startIndex: 1,
    endIndex: maxEnd - 1,
  });
  await docsBatchUpdate({
    token: params.token,
    documentId: params.documentId,
    requests: [{ deleteContentRange: { range } }],
  });
}

async function ensureDefaultHeaderId(params: {
  token: string;
  documentId: string;
}): Promise<{ id: string | null; detail?: string }> {
  const doc = await fetchGoogleDocumentJson({ token: params.token, documentId: params.documentId });
  const existing = doc ? extractDefaultHeaderId(doc) : null;
  if (existing) return { id: existing };
  const { ok, body, httpStatus } = await docsBatchUpdateRaw(params.token, params.documentId, [
    { createHeader: { type: "DEFAULT" } },
  ]);
  if (!ok) return { id: null, detail: formatGoogleJsonApiError(body, httpStatus) };
  const created = extractCreateHeaderId(body);
  if (!created) {
    return { id: null, detail: "Google Docs API returned no header id after createHeader." };
  }
  return { id: created };
}

async function ensureDefaultFooterId(params: {
  token: string;
  documentId: string;
}): Promise<string | null> {
  const doc = await fetchGoogleDocumentJson({ token: params.token, documentId: params.documentId });
  const existing = doc ? extractDefaultFooterId(doc) : null;
  if (existing) return existing;
  const { ok, body } = await docsBatchUpdateRaw(params.token, params.documentId, [
    { createFooter: { type: "DEFAULT" } },
  ]);
  if (!ok) return null;
  return extractCreateFooterId(body);
}

/**
 * Pitch/capability: default **footer** exists (centered) without a Drive template.
 */
async function applyProgrammaticPitchFooter(params: {
  token: string;
  documentId: string;
}): Promise<boolean> {
  const footerId = await ensureDefaultFooterId({
    token: params.token,
    documentId: params.documentId,
  });
  if (!footerId) return false;

  const pre = await fetchDocumentWithSegmentResolution({
    token: params.token,
    documentId: params.documentId,
    kind: "footer",
    segmentId: footerId,
  });
  const tabId = pre?.resolved.tabId;

  await clearDocumentSegmentContent({
    token: params.token,
    documentId: params.documentId,
    segmentId: footerId,
    kind: "footer",
  });

  const placeholder = "\u200b";
  const endLoc: Record<string, unknown> = { segmentId: footerId };
  if (tabId) endLoc.tabId = tabId;
  const ins = await docsBatchUpdateRaw(params.token, params.documentId, [
    {
      insertText: {
        text: placeholder,
        endOfSegmentLocation: endLoc,
      },
    },
  ]);
  if (!ins.ok) return false;

  const post = await fetchDocumentWithSegmentResolution({
    token: params.token,
    documentId: params.documentId,
    kind: "footer",
    segmentId: footerId,
  });
  const paras = post ? listParagraphRangesInSegmentContent(post.resolved.content) : [];
  const p0 = paras[0];
  if (!p0) return false;

  const styled = await docsBatchUpdate({
    token: params.token,
    documentId: params.documentId,
    requests: [
      {
        updateParagraphStyle: {
          range: segmentRange({
            segmentId: footerId,
            tabId: post?.resolved.tabId,
            startIndex: p0.start,
            endIndex: p0.endExclusive,
          }),
          paragraphStyle: { alignment: "CENTER" },
          fields: "alignment",
        },
      },
    ],
  });
  return styled.ok;
}

type PitchHeaderParaBlock = { start: number; endExclusive: number; plainText: string };

/** Header/footer paragraphs with Docs `namedStyleType` (e.g. template **Title** / **Subtitle** lines). */
type TemplateHeaderParagraphBlock = PitchHeaderParaBlock & { namedStyleType: string };

function listTemplateHeaderParagraphBlocks(content: unknown): TemplateHeaderParagraphBlock[] {
  if (!Array.isArray(content)) return [];
  const out: TemplateHeaderParagraphBlock[] = [];
  for (const el of content) {
    const para = (el as {
      paragraph?: {
        elements?: unknown[];
        paragraphStyle?: { namedStyleType?: unknown };
      };
    }).paragraph;
    if (!para) continue;
    const start = (el as { startIndex?: unknown }).startIndex;
    const end = (el as { endIndex?: unknown }).endIndex;
    if (typeof start !== "number" || typeof end !== "number") continue;
    if (end <= start) continue;
    const plainText = paragraphPlainTextFromStruct(para);
    const namedStyleType = normalizeWhitespace(String(para.paragraphStyle?.namedStyleType || "")).toUpperCase();
    out.push({ start, endExclusive: end, plainText, namedStyleType });
  }
  return out;
}

function pairPitchHeaderTitleSubtitleBlocks(
  rowBlocks: PitchHeaderParaBlock[],
  nrm: (s: string) => string,
  nt: string,
  ns: string,
  titleRow: PitchHeaderParaBlock | undefined,
  subRow: PitchHeaderParaBlock | undefined,
  headerUsedEndOfSegmentFallback: boolean,
): { titleBlock: PitchHeaderParaBlock; subBlock: PitchHeaderParaBlock } | null {
  if (rowBlocks.length === 2) {
    const a = rowBlocks[0];
    const b = rowBlocks[1];
    let titleBlock: PitchHeaderParaBlock = a;
    let subBlock: PitchHeaderParaBlock = b;
    if (titleRow && subRow && titleRow.start !== subRow.start) {
      titleBlock = titleRow;
      subBlock = subRow;
    } else if (nrm(a.plainText) === nt && nrm(b.plainText) === ns) {
      titleBlock = a;
      subBlock = b;
    } else if (nrm(a.plainText) === ns && nrm(b.plainText) === nt) {
      titleBlock = b;
      subBlock = a;
    } else if (headerUsedEndOfSegmentFallback) {
      titleBlock = b;
      subBlock = a;
    } else {
      titleBlock = a;
      subBlock = b;
    }
    return { titleBlock, subBlock };
  }
  if (rowBlocks.length > 2 && titleRow && subRow && titleRow.start !== subRow.start) {
    return { titleBlock: titleRow, subBlock: subRow };
  }
  return null;
}

/**
 * One paragraph at a time so `batchUpdate` index remapping cannot cross paragraphs.
 * **Character style first, then paragraph named style** — applying `TITLE`/`SUBTITLE` before explicit sizes
 * sometimes left the first header line stuck on Normal in the editor.
 */
async function flushPitchHeaderParagraphStyles(params: {
  token: string;
  documentId: string;
  segmentId: string;
  tabId?: string;
  start: number;
  endExclusive: number;
  namedStyleType: "TITLE" | "SUBTITLE";
  textStyle: Record<string, unknown>;
  textFields: string;
}): Promise<{ ok: boolean; detail?: string }> {
  const textEnd = params.endExclusive - 1;
  const chunk: Record<string, unknown>[] = [];
  if (textEnd > params.start) {
    chunk.push({
      updateTextStyle: {
        range: segmentRange({
          segmentId: params.segmentId,
          tabId: params.tabId,
          startIndex: params.start,
          endIndex: textEnd,
        }),
        textStyle: params.textStyle,
        fields: params.textFields,
      },
    });
  }
  chunk.push({
    updateParagraphStyle: {
      range: segmentRange({
        segmentId: params.segmentId,
        tabId: params.tabId,
        startIndex: params.start,
        endIndex: params.endExclusive,
      }),
      paragraphStyle: { namedStyleType: params.namedStyleType, alignment: "CENTER" },
      fields: "namedStyleType,alignment",
    },
  });
  return docsBatchUpdate({
    token: params.token,
    documentId: params.documentId,
    requests: chunk,
  });
}

/** Sacrificial first header line: explicit Normal text + center (consumes the “first paragraph” quirk). */
async function flushPitchHeaderLeadPadNormal(params: {
  token: string;
  documentId: string;
  segmentId: string;
  tabId?: string;
  start: number;
  endExclusive: number;
}): Promise<{ ok: boolean; detail?: string }> {
  return docsBatchUpdate({
    token: params.token,
    documentId: params.documentId,
    requests: [
      {
        updateParagraphStyle: {
          range: segmentRange({
            segmentId: params.segmentId,
            tabId: params.tabId,
            startIndex: params.start,
            endIndex: params.endExclusive,
          }),
          paragraphStyle: { namedStyleType: "NORMAL_TEXT", alignment: "CENTER" },
          fields: "namedStyleType,alignment",
        },
      },
    ],
  });
}

/**
 * Some Docs tenants leave the first header paragraph stuck on Normal when Title/Subtitle are the only content.
 * Insert **HEADER_LEAD_PAD_LINE** first, style it Normal, apply Title/Subtitle to the real lines, delete the pad
 * paragraph, then re-apply Title/Subtitle on the refetched ranges.
 */
async function applySacrificialPadHeaderTitleSubtitle(params: {
  token: string;
  documentId: string;
  segmentId: string;
  tabId?: string;
  titleLine: string;
  subLine: string;
}): Promise<{ ok: boolean; detail?: string }> {
  const nrm = normalizeHeaderParagraphText;
  const nt = nrm(params.titleLine);
  const ns = nrm(params.subLine);
  const padKey = nrm(HEADER_LEAD_PAD_LINE);
  const findRow = (needle: string, blocks: PitchHeaderParaBlock[]) =>
    blocks.find((r) => nrm(r.plainText) === needle);

  const post = await fetchDocumentWithSegmentResolution({
    token: params.token,
    documentId: params.documentId,
    kind: "header",
    segmentId: params.segmentId,
  });
  if (!post) {
    return { ok: false, detail: "Could not reload the document for sacrificial header pad flow." };
  }
  let tabId = post.resolved.tabId;
  const rows = listParagraphsWithPlainTextInSegmentContent(post.resolved.content);
  let rowBlocks = [...rows.filter((r) => normalizeHeaderParagraphText(r.plainText).length > 0)].sort(
    (a, b) => a.start - b.start,
  );

  if (params.titleLine && params.subLine && rowBlocks.length === 1) {
    const row = rowBlocks[0];
    const full = row.plainText.replace(/\r\n?/g, "\n").replace(/\u2028/g, "\n");
    const nl = full.indexOf("\n");
    if (nl >= 0) {
      const brLoc: Record<string, unknown> = { segmentId: params.segmentId, index: row.start + nl };
      if (tabId) brLoc.tabId = tabId;
      const br = await docsBatchUpdateRaw(params.token, params.documentId, [
        { insertParagraphBreak: { location: brLoc } },
      ]);
      if (br.ok) {
        const postSplit = await fetchDocumentWithSegmentResolution({
          token: params.token,
          documentId: params.documentId,
          kind: "header",
          segmentId: params.segmentId,
        });
        if (postSplit) {
          tabId = postSplit.resolved.tabId;
          const again = listParagraphsWithPlainTextInSegmentContent(postSplit.resolved.content);
          rowBlocks = [...again.filter((r) => normalizeHeaderParagraphText(r.plainText).length > 0)].sort(
            (a, b) => a.start - b.start,
          );
        }
      }
    }
  }

  const padRow = findRow(padKey, rowBlocks);
  const titleRow = findRow(nt, rowBlocks);
  const subRow = findRow(ns, rowBlocks);
  if (!padRow || !titleRow || !subRow || padRow.start === titleRow.start || padRow.start === subRow.start) {
    return {
      ok: false,
      detail:
        "Sacrificial header pad line was not found after insert (pad, title, and subtitle must be separate paragraphs—Docs sometimes kept them merged).",
    };
  }

  const padFirst = [...rowBlocks].sort((a, b) => a.start - b.start)[0];
  if (padRow.start !== padFirst.start) {
    return { ok: false, detail: "Sacrificial header pad was not the first paragraph; refusing to delete." };
  }

  const n1 = await flushPitchHeaderLeadPadNormal({
    token: params.token,
    documentId: params.documentId,
    segmentId: params.segmentId,
    tabId: tabId,
    start: padRow.start,
    endExclusive: padRow.endExclusive,
  });
  if (!n1.ok) return n1;

  const n2 = await applyPitchHeaderTitleSubtitlePairSequential({
    token: params.token,
    documentId: params.documentId,
    segmentId: params.segmentId,
    tabId: tabId,
    titleBlock: titleRow,
    subBlock: subRow,
  });
  if (!n2.ok) return n2;

  const del = await docsBatchUpdate({
    token: params.token,
    documentId: params.documentId,
    requests: [
      {
        deleteContentRange: {
          range: segmentRange({
            segmentId: params.segmentId,
            tabId: tabId,
            startIndex: padRow.start,
            endIndex: padRow.endExclusive,
          }),
        },
      },
    ],
  });
  if (!del.ok) {
    return { ok: false, detail: del.detail || "Could not remove sacrificial header pad line." };
  }

  const post2 = await fetchDocumentWithSegmentResolution({
    token: params.token,
    documentId: params.documentId,
    kind: "header",
    segmentId: params.segmentId,
  });
  if (!post2) {
    return { ok: true };
  }
  const rows2 = listParagraphsWithPlainTextInSegmentContent(post2.resolved.content);
  const rowBlocks2 = [...rows2.filter((r) => normalizeHeaderParagraphText(r.plainText).length > 0)].sort(
    (a, b) => a.start - b.start,
  );
  const tr2 = findRow(nt, rowBlocks2);
  const sr2 = findRow(ns, rowBlocks2);
  if (tr2 && sr2 && tr2.start !== sr2.start) {
    const n3 = await applyPitchHeaderTitleSubtitlePairSequential({
      token: params.token,
      documentId: params.documentId,
      segmentId: params.segmentId,
      tabId: post2.resolved.tabId,
      titleBlock: tr2,
      subBlock: sr2,
    });
    if (!n3.ok) return n3;
  }
  return { ok: true };
}

async function applyPitchHeaderTitleSubtitlePairSequential(params: {
  token: string;
  documentId: string;
  segmentId: string;
  tabId?: string;
  titleBlock: PitchHeaderParaBlock;
  subBlock: PitchHeaderParaBlock;
}): Promise<{ ok: boolean; detail?: string }> {
  const titleTextStyle = {
    bold: true,
    fontSize: { magnitude: HEADER_TITLE_FONT_PT, unit: "PT" },
  };
  const subtitleTextStyle = {
    bold: true,
    fontSize: { magnitude: HEADER_SUBTITLE_FONT_PT, unit: "PT" },
    foregroundColor: {
      color: { rgbColor: HEADER_SUBTITLE_RGB },
    },
  };
  const steps = [
    {
      block: params.titleBlock,
      named: "TITLE" as const,
      textStyle: titleTextStyle,
      fields: "bold,fontSize",
    },
    {
      block: params.subBlock,
      named: "SUBTITLE" as const,
      textStyle: subtitleTextStyle,
      fields: "bold,fontSize,foregroundColor",
    },
  ].sort((x, y) => x.block.start - y.block.start);

  for (const s of steps) {
    const r = await flushPitchHeaderParagraphStyles({
      token: params.token,
      documentId: params.documentId,
      segmentId: params.segmentId,
      tabId: params.tabId,
      start: s.block.start,
      endExclusive: s.block.endExclusive,
      namedStyleType: s.named,
      textStyle: s.textStyle,
      textFields: s.fields,
    });
    if (!r.ok) return r;
  }
  return { ok: true };
}

/** Re-applies Title/Subtitle after body `batchUpdate` so the header cannot stay on Normal text. */
async function reapplyPitchHeaderTitleSubtitleStyles(params: {
  token: string;
  documentId: string;
  title: string;
  subtitle?: string;
}): Promise<void> {
  const titleLine = truncateText(sanitizeHeaderSingleLine(params.title), 500);
  const subLine = params.subtitle?.trim()
    ? truncateText(sanitizeHeaderSingleLine(params.subtitle.trim()), 500)
    : "";
  if (!titleLine && !subLine) return;

  const header = await ensureDefaultHeaderId({
    token: params.token,
    documentId: params.documentId,
  });
  if (!header.id) return;

  const post = await fetchDocumentWithSegmentResolution({
    token: params.token,
    documentId: params.documentId,
    kind: "header",
    segmentId: header.id,
  });
  if (!post) return;

  const rows = listParagraphsWithPlainTextInSegmentContent(post.resolved.content);
  const rowBlocks = [...rows.filter((r) => normalizeHeaderParagraphText(r.plainText).length > 0)].sort(
    (a, b) => a.start - b.start,
  );
  const nrm = normalizeHeaderParagraphText;
  const nt = nrm(titleLine);
  const ns = nrm(subLine);
  const findRow = (needle: string) => rowBlocks.find((r) => nrm(r.plainText) === needle);
  const titleRow = findRow(nt);
  const subRow = findRow(ns);

  const titleTextStyle = {
    bold: true,
    fontSize: { magnitude: HEADER_TITLE_FONT_PT, unit: "PT" },
  };
  const subtitleTextStyle = {
    bold: true,
    fontSize: { magnitude: HEADER_SUBTITLE_FONT_PT, unit: "PT" },
    foregroundColor: {
      color: { rgbColor: HEADER_SUBTITLE_RGB },
    },
  };

  if (titleLine && subLine) {
    const pair = pairPitchHeaderTitleSubtitleBlocks(rowBlocks, nrm, nt, ns, titleRow, subRow, false);
    if (pair) {
      await applyPitchHeaderTitleSubtitlePairSequential({
        token: params.token,
        documentId: params.documentId,
        segmentId: header.id,
        tabId: post.resolved.tabId,
        titleBlock: pair.titleBlock,
        subBlock: pair.subBlock,
      });
    }
    return;
  }

  const subtitleOnly = !titleLine && Boolean(subLine);
  const want = subtitleOnly ? ns : nt;
  const lineRow = rowBlocks.find((r) => nrm(r.plainText) === want) ?? rowBlocks[rowBlocks.length - 1];
  if (!lineRow) return;
  await flushPitchHeaderParagraphStyles({
    token: params.token,
    documentId: params.documentId,
    segmentId: header.id,
    tabId: post.resolved.tabId,
    start: lineRow.start,
    endExclusive: lineRow.endExclusive,
    namedStyleType: subtitleOnly ? "SUBTITLE" : "TITLE",
    textStyle: subtitleOnly ? subtitleTextStyle : titleTextStyle,
    textFields: subtitleOnly ? "bold,fontSize,foregroundColor" : "bold,fontSize",
  });
}

/** Structural `paragraph` element whose index range contains `index` (tab / classic header content). */
function findParagraphStructuralElementContaining(
  segmentContent: unknown,
  index: number,
): { pStart: number; pEnd: number; paragraph: { elements?: unknown[] } } | null {
  if (!Array.isArray(segmentContent)) return null;
  for (const el of segmentContent) {
    const s = (el as { startIndex?: unknown }).startIndex;
    const e = (el as { endIndex?: unknown }).endIndex;
    if (typeof s !== "number" || typeof e !== "number") continue;
    const paragraph = (el as { paragraph?: { elements?: unknown[] } }).paragraph;
    if (!paragraph) continue;
    if (index >= s && index < e) {
      return { pStart: s, pEnd: e, paragraph };
    }
  }
  return null;
}

function isVisibleTextRunContent(raw: string): boolean {
  return (
    raw
      .replace(/\u200b/g, "")
      .replace(/^\s+/, "")
      .replace(/\n$/, "")
      .length > 0
  );
}

/**
 * Half-open `[deleteStart, deleteEndExclusive)` covering **all** visible `textRun`s in the paragraph that contains
 * `block.start`, so split runs like `T` + `itle` still clear fully. `insertIndex` is `deleteStart`.
 */
function resolveParagraphTextReplacementRange(
  segmentContent: unknown,
  block: PitchHeaderParaBlock,
): { deleteStart: number; deleteEndExclusive: number; insertIndex: number } | null {
  const found = findParagraphStructuralElementContaining(segmentContent, block.start);
  if (!found) {
    return {
      deleteStart: block.start,
      deleteEndExclusive: Math.max(block.start + 1, block.endExclusive - 1),
      insertIndex: block.start,
    };
  }
  const { pStart, pEnd, paragraph } = found;
  const elements = paragraph.elements;
  if (!elements?.length) {
    return {
      deleteStart: pStart,
      deleteEndExclusive: Math.max(pStart + 1, pEnd - 1),
      insertIndex: pStart,
    };
  }
  let cursor = pStart;
  let deleteStart: number | null = null;
  let lastVisibleRunEndExclusive = pStart;
  for (const elem of elements) {
    const tr = (elem as { textRun?: { content?: unknown } })?.textRun;
    if (tr?.content != null) {
      const raw = String(tr.content);
      const n = raw.length;
      if (isVisibleTextRunContent(raw)) {
        if (deleteStart === null) deleteStart = cursor;
        lastVisibleRunEndExclusive = cursor + n;
      }
      cursor += n;
      continue;
    }
    cursor += 1;
  }
  const d0 = deleteStart ?? pStart;
  const rawEnd = lastVisibleRunEndExclusive > d0 ? lastVisibleRunEndExclusive : d0 + 1;
  const deleteEndExclusive = Math.min(pEnd - 1, Math.max(d0 + 1, rawEnd));
  return { deleteStart: d0, deleteEndExclusive, insertIndex: d0 };
}

function isDocsSubtitleNamedStyle(s: string): boolean {
  const u = normalizeWhitespace(String(s || "")).toUpperCase();
  return u === "SUBTITLE" || u.endsWith("_SUBTITLE");
}

/**
 * Replace visible text inside one header/footer paragraph without removing the paragraph
 * (keeps named styles from a Drive-copied template).
 */
async function replaceSegmentParagraphInnerText(params: {
  token: string;
  documentId: string;
  segmentId: string;
  tabId?: string;
  block: PitchHeaderParaBlock;
  newPlain: string;
  /** When set, delete spans all visible `textRun`s in the containing paragraph (fixes split `Title` runs and index gaps). */
  segmentContentForIndex?: unknown;
}): Promise<{ ok: boolean; detail?: string }> {
  let deleteStart = params.block.start;
  let deleteEndExclusive = Math.max(params.block.start + 1, params.block.endExclusive - 1);
  let insertIndex = params.block.start;
  if (params.segmentContentForIndex != null) {
    const resolved = resolveParagraphTextReplacementRange(params.segmentContentForIndex, params.block);
    if (resolved) {
      deleteStart = resolved.deleteStart;
      deleteEndExclusive = resolved.deleteEndExclusive;
      insertIndex = resolved.insertIndex;
    }
  }
  const requests: Record<string, unknown>[] = [];
  if (deleteEndExclusive > deleteStart) {
    requests.push({
      deleteContentRange: {
        range: segmentRange({
          segmentId: params.segmentId,
          tabId: params.tabId,
          startIndex: deleteStart,
          endIndex: deleteEndExclusive,
        }),
      },
    });
  }
  const loc: Record<string, unknown> = { segmentId: params.segmentId, index: insertIndex };
  if (params.tabId) loc.tabId = params.tabId;
  requests.push({ insertText: { location: loc, text: params.newPlain } });
  return docsBatchUpdate({
    token: params.token,
    documentId: params.documentId,
    requests,
  });
}

/**
 * After template text replace, re-assert **Title** / **Subtitle** **named** paragraph styles by matching current
 * plain text (replace quirks can leave the second line on **Title**).
 */
async function enforceTemplateHeaderTitleSubtitleNamedStyles(params: {
  token: string;
  documentId: string;
  segmentId: string;
  tabId?: string;
  titleLine: string;
  subLine: string;
}): Promise<void> {
  const post = await fetchDocumentWithSegmentResolution({
    token: params.token,
    documentId: params.documentId,
    kind: "header",
    segmentId: params.segmentId,
  });
  if (!post) return;
  const bl = listTemplateHeaderParagraphBlocks(post.resolved.content).sort((a, b) => a.start - b.start);
  const nrm = normalizeHeaderParagraphText;
  const nt = nrm(params.titleLine);
  const ns = nrm(params.subLine);
  const titleRow = bl.find((b) => nrm(b.plainText) === nt);
  const subRow = bl.find((b) => nrm(b.plainText) === ns);
  if (!titleRow || !subRow || titleRow.start === subRow.start) return;
  await docsBatchUpdate({
    token: params.token,
    documentId: params.documentId,
    requests: [
      {
        updateParagraphStyle: {
          range: segmentRange({
            segmentId: params.segmentId,
            tabId: post.resolved.tabId,
            startIndex: titleRow.start,
            endIndex: titleRow.endExclusive,
          }),
          paragraphStyle: { namedStyleType: "TITLE" },
          fields: "namedStyleType",
        },
      },
      {
        updateParagraphStyle: {
          range: segmentRange({
            segmentId: params.segmentId,
            tabId: post.resolved.tabId,
            startIndex: subRow.start,
            endIndex: subRow.endExclusive,
          }),
          paragraphStyle: { namedStyleType: "SUBTITLE" },
          fields: "namedStyleType",
        },
      },
    ],
  });
}

export type PitchHeaderTemplateApplyResult =
  | { ok: true; postBodyReapplyPitchHeader: boolean }
  | { ok: false; detail?: string };

/**
 * Replace literal template strings **`Sub-Title`** then **`Title`** via Docs **`replaceAllText`** (whole document).
 * Keeps paragraph/character styles tied to those runs; avoids index-based surgery. **Risk:** any other occurrence
 * of the same substrings in the doc body is also replaced—use an empty body in the template and avoid those words in
 * pitch markdown, or set **`GOOGLE_CHAT_DOCS_TEMPLATE_HEADER_IN_PLACE=true`** for the legacy segment path.
 */
async function replaceTemplatePlaceholdersReplaceAllText(params: {
  token: string;
  documentId: string;
  titleLine: string;
  subLine: string;
}): Promise<{ ok: boolean; detail?: string }> {
  const requests: Record<string, unknown>[] = [];
  if (normalizeWhitespace(params.subLine)) {
    requests.push({
      replaceAllText: {
        containsText: { text: "Sub-Title", matchCase: true },
        replaceText: params.subLine,
      },
    });
  }
  requests.push({
    replaceAllText: {
      containsText: { text: "Title", matchCase: true },
      replaceText: params.titleLine,
    },
  });
  return docsBatchUpdate({
    token: params.token,
    documentId: params.documentId,
    requests,
  });
}

/**
 * Pitch/capability: set header **title** / **subtitle** on a copied template. Default: **`replaceAllText`** for
 * **`Sub-Title`** then **`Title`** (preserves styles). Fallback: clear header + programmatic Title/Subtitle. Optional:
 * **`GOOGLE_CHAT_DOCS_TEMPLATE_HEADER_IN_PLACE=true`** for legacy index-based in-paragraph replace.
 */
async function applyTemplatePitchHeaderTitleSubtitle(params: {
  token: string;
  documentId: string;
  headerId: string;
  title: string;
  subtitle?: string;
}): Promise<PitchHeaderTemplateApplyResult> {
  const titleLine = truncateText(sanitizeHeaderSingleLine(params.title), 500);
  const subLine = params.subtitle?.trim()
    ? truncateText(sanitizeHeaderSingleLine(params.subtitle.trim()), 500)
    : "";
  if (!titleLine && !subLine) return { ok: true, postBodyReapplyPitchHeader: false };

  const centeredFallback = async (): Promise<PitchHeaderTemplateApplyResult> => {
    const r = await applyCenteredTitleSubtitleHeader({
      token: params.token,
      documentId: params.documentId,
      headerId: params.headerId,
      title: params.title,
      subtitle: params.subtitle,
      skipLeadPad: Boolean(titleLine && subLine),
    });
    if (r.ok) return { ok: true, postBodyReapplyPitchHeader: true };
    return { ok: false, detail: r.detail };
  };

  /**
   * Default: **`replaceAllText`** for exact **`Sub-Title`** / **`Title`** strings (template body should be empty).
   * Set **`GOOGLE_CHAT_DOCS_TEMPLATE_HEADER_IN_PLACE=true`** for legacy in-segment placeholder replace.
   */
  if (!envFlag(process.env.GOOGLE_CHAT_DOCS_TEMPLATE_HEADER_IN_PLACE, false)) {
    const ph = await replaceTemplatePlaceholdersReplaceAllText({
      token: params.token,
      documentId: params.documentId,
      titleLine,
      subLine,
    });
    if (ph.ok) return { ok: true, postBodyReapplyPitchHeader: false };
    return centeredFallback();
  }

  const pre = await fetchDocumentWithSegmentResolution({
    token: params.token,
    documentId: params.documentId,
    kind: "header",
    segmentId: params.headerId,
  });
  if (!pre) {
    return { ok: false, detail: "Could not read the document header for template text replace." };
  }
  const tabId = pre.resolved.tabId;
  const blocks = listTemplateHeaderParagraphBlocks(pre.resolved.content).sort((a, b) => a.start - b.start);
  const nonempty = blocks.filter((b) => normalizeHeaderParagraphText(b.plainText).length > 0);

  if (titleLine && subLine && blocks.length < 2) {
    return centeredFallback();
  }

  if (titleLine && subLine) {
    let titleBlock: PitchHeaderParaBlock | undefined = blocks.find((b) => b.namedStyleType === "TITLE");
    let subBlock: PitchHeaderParaBlock | undefined = blocks.find((b) => isDocsSubtitleNamedStyle(b.namedStyleType));
    if (!titleBlock || !subBlock) {
      if (nonempty.length < 2) {
        return centeredFallback();
      }
      titleBlock = titleBlock ?? nonempty[0];
      subBlock = subBlock ?? nonempty[1];
    }
    if (!titleBlock || !subBlock || titleBlock.start === subBlock.start) {
      return centeredFallback();
    }
    /** Replace the later paragraph first so `batchUpdate` indices for the earlier block stay valid. */
    const titleFirst = titleBlock.start < subBlock.start;
    const laterBlock = titleFirst ? subBlock : titleBlock;
    const laterText = titleFirst ? subLine : titleLine;
    const earlierBlock = titleFirst ? titleBlock : subBlock;
    const earlierText = titleFirst ? titleLine : subLine;
    const rLater = await replaceSegmentParagraphInnerText({
      token: params.token,
      documentId: params.documentId,
      segmentId: params.headerId,
      tabId,
      block: laterBlock,
      newPlain: laterText,
      segmentContentForIndex: pre.resolved.content,
    });
    if (!rLater.ok) {
      return { ok: false, detail: rLater.detail || "Could not replace later template header line." };
    }
    const mid = await fetchDocumentWithSegmentResolution({
      token: params.token,
      documentId: params.documentId,
      kind: "header",
      segmentId: params.headerId,
    });
    const rEarlier = await replaceSegmentParagraphInnerText({
      token: params.token,
      documentId: params.documentId,
      segmentId: params.headerId,
      tabId,
      block: earlierBlock,
      newPlain: earlierText,
      segmentContentForIndex: mid?.resolved.content ?? pre.resolved.content,
    });
    if (!rEarlier.ok) {
      return { ok: false, detail: rEarlier.detail || "Could not replace earlier template header line." };
    }
    await enforceTemplateHeaderTitleSubtitleNamedStyles({
      token: params.token,
      documentId: params.documentId,
      segmentId: params.headerId,
      tabId,
      titleLine,
      subLine,
    });
    return { ok: true, postBodyReapplyPitchHeader: false };
  }

  if (!blocks.length) {
    return centeredFallback();
  }
  const only =
    blocks.find((b) => b.namedStyleType === "TITLE") ||
    blocks.find((b) => isDocsSubtitleNamedStyle(b.namedStyleType)) ||
    nonempty[0] ||
    blocks[0];
  if (!only) {
    return centeredFallback();
  }
  const r = await replaceSegmentParagraphInnerText({
    token: params.token,
    documentId: params.documentId,
    segmentId: params.headerId,
    tabId,
    block: only,
    newPlain: titleLine || subLine,
    segmentContentForIndex: pre.resolved.content,
  });
  if (!r.ok) {
    return { ok: false, detail: r.detail || "Could not replace header line in template." };
  }
  return { ok: true, postBodyReapplyPitchHeader: false };
}

async function applyCenteredTitleSubtitleHeader(params: {
  token: string;
  documentId: string;
  headerId: string;
  title: string;
  subtitle?: string;
  /**
   * Insert **title** + **subtitle** only (no `HEADER_LEAD_PAD_LINE`). Used after the lead-pad + sacrificial path
   * fails so exports still complete; first-line Normal quirks may remain on rare Google tenants.
   */
  skipLeadPad?: boolean;
}): Promise<{ ok: boolean; detail?: string }> {
  const titleLine = truncateText(sanitizeHeaderSingleLine(params.title), 500);
  const subLine = params.subtitle?.trim()
    ? truncateText(sanitizeHeaderSingleLine(params.subtitle.trim()), 500)
    : "";

  if (!titleLine && !subLine) return { ok: true };

  const pre = await fetchDocumentWithSegmentResolution({
    token: params.token,
    documentId: params.documentId,
    kind: "header",
    segmentId: params.headerId,
  });
  const tabId = pre?.resolved.tabId;

  await clearDocumentSegmentContent({
    token: params.token,
    documentId: params.documentId,
    segmentId: params.headerId,
    kind: "header",
  });

  const endLoc: Record<string, unknown> = { segmentId: params.headerId };
  if (tabId) endLoc.tabId = tabId;
  const locIndex1: Record<string, unknown> = { segmentId: params.headerId, index: 1 };
  if (tabId) locIndex1.tabId = tabId;

  /** True when combined `location: index 1` insert failed and we used two `endOfSegmentLocation` inserts (often reverses API paragraph order). */
  let headerUsedEndOfSegmentFallback = false;
  /** Sacrificial first line `HEADER_LEAD_PAD_LINE` + title + subtitle inserted at index 1 (see `applySacrificialPadHeaderTitleSubtitle`). */
  let headerInsertedWithLeadPad = false;

  /**
   * Prefer one `insertText` at segment index 1. For title+subtitle we first try **pad + title + subtitle** so the
   * first paragraph can take Normal text before Title/Subtitle apply to the real lines (then the pad is removed).
   * Two successive `endOfSegmentLocation` inserts often yield **subtitle before title** by API index (second insert
   * sits earlier in the segment), which swapped styles when we styled `sorted[0]` as title.
   */
  if (titleLine && subLine) {
    if (params.skipLeadPad) {
      const combined = `${titleLine}\n${subLine}`;
      const insCombined = await docsBatchUpdateRaw(params.token, params.documentId, [
        { insertText: { location: locIndex1, text: combined } },
      ]);
      if (!insCombined.ok) {
        headerUsedEndOfSegmentFallback = true;
        const ins1 = await docsBatchUpdateRaw(params.token, params.documentId, [
          { insertText: { text: titleLine, endOfSegmentLocation: endLoc } },
        ]);
        if (!ins1.ok) {
          return { ok: false, detail: formatGoogleJsonApiError(ins1.body, ins1.httpStatus) };
        }
        const ins2 = await docsBatchUpdateRaw(params.token, params.documentId, [
          { insertText: { text: `\n${subLine}`, endOfSegmentLocation: endLoc } },
        ]);
        if (!ins2.ok) {
          return { ok: false, detail: formatGoogleJsonApiError(ins2.body, ins2.httpStatus) };
        }
      }
    } else {
      const combinedWithPad = `${HEADER_LEAD_PAD_LINE}\n${titleLine}\n${subLine}`;
      let insCombined = await docsBatchUpdateRaw(params.token, params.documentId, [
        { insertText: { location: locIndex1, text: combinedWithPad } },
      ]);
      if (insCombined.ok) {
        headerInsertedWithLeadPad = true;
      } else {
        const combined = `${titleLine}\n${subLine}`;
        insCombined = await docsBatchUpdateRaw(params.token, params.documentId, [
          { insertText: { location: locIndex1, text: combined } },
        ]);
        if (!insCombined.ok) {
          headerUsedEndOfSegmentFallback = true;
          const ins1 = await docsBatchUpdateRaw(params.token, params.documentId, [
            { insertText: { text: titleLine, endOfSegmentLocation: endLoc } },
          ]);
          if (!ins1.ok) {
            return { ok: false, detail: formatGoogleJsonApiError(ins1.body, ins1.httpStatus) };
          }
          const ins2 = await docsBatchUpdateRaw(params.token, params.documentId, [
            { insertText: { text: `\n${subLine}`, endOfSegmentLocation: endLoc } },
          ]);
          if (!ins2.ok) {
            return { ok: false, detail: formatGoogleJsonApiError(ins2.body, ins2.httpStatus) };
          }
        }
      }
    }
  } else {
    const ins = await docsBatchUpdateRaw(params.token, params.documentId, [
      { insertText: { text: titleLine || subLine, endOfSegmentLocation: endLoc } },
    ]);
    if (!ins.ok) {
      return { ok: false, detail: formatGoogleJsonApiError(ins.body, ins.httpStatus) };
    }
  }

  const post = await fetchDocumentWithSegmentResolution({
    token: params.token,
    documentId: params.documentId,
    kind: "header",
    segmentId: params.headerId,
  });
  if (!post) {
    return { ok: false, detail: "Could not reload the document after header insert." };
  }
  let activeTabId = post.resolved.tabId;
  const rows = listParagraphsWithPlainTextInSegmentContent(post.resolved.content);
  const nonempty = rows.filter((r) => normalizeHeaderParagraphText(r.plainText).length > 0);
  if (nonempty.length === 0) {
    return {
      ok: false,
      detail:
        "Header text was inserted but no paragraph blocks were found when styling (unexpected tab or document structure).",
    };
  }

  const sid = params.headerId;
  /** Paragraph blocks sorted by index; may be refreshed after `insertParagraphBreak` for TITLE/SUBTITLE. */
  let rowBlocks = [...nonempty].sort((a, b) => a.start - b.start);

  /**
   * Pad+title+subtitle `insertText` often lands in **one** or **two** paragraphs; `applySacrificialPadHeaderTitleSubtitle`
   * needs **three** separate blocks matching pad / title / subtitle. Split at each internal newline until it can succeed.
   */
  if (titleLine && subLine && headerInsertedWithLeadPad) {
    const nrmSplit = normalizeHeaderParagraphText;
    const padNeedle = nrmSplit(HEADER_LEAD_PAD_LINE);
    const ntSplit = nrmSplit(titleLine);
    const nsSplit = nrmSplit(subLine);
    const sacTargetsReady = (blocks: PitchHeaderParaBlock[]) => {
      const findN = (needle: string) => blocks.find((r) => nrmSplit(r.plainText) === needle);
      const p = findN(padNeedle);
      const t = findN(ntSplit);
      const s = findN(nsSplit);
      return Boolean(
        p && t && s && p.start !== t.start && p.start !== s.start && t.start !== s.start,
      );
    };
    const refreshBlocks = async (): Promise<void> => {
      const bundle = await fetchDocumentWithSegmentResolution({
        token: params.token,
        documentId: params.documentId,
        kind: "header",
        segmentId: sid,
      });
      if (!bundle) return;
      activeTabId = bundle.resolved.tabId;
      const again = listParagraphsWithPlainTextInSegmentContent(bundle.resolved.content);
      rowBlocks = [...again.filter((r) => nrmSplit(r.plainText).length > 0)].sort((a, b) => a.start - b.start);
    };
    for (let splitAttempt = 0; splitAttempt < 8 && !sacTargetsReady(rowBlocks); splitAttempt++) {
      const multiline = rowBlocks.find((r) => /[\r\n\u2028]/.test(r.plainText));
      if (!multiline) break;
      const full = multiline.plainText.replace(/\r\n?/g, "\n").replace(/\u2028/g, "\n");
      const nl = full.indexOf("\n");
      if (nl < 0) break;
      const brLoc: Record<string, unknown> = { segmentId: sid, index: multiline.start + nl };
      if (activeTabId) brLoc.tabId = activeTabId;
      const br = await docsBatchUpdateRaw(params.token, params.documentId, [
        { insertParagraphBreak: { location: brLoc } },
      ]);
      if (!br.ok) break;
      await refreshBlocks();
    }
  }

  if (titleLine && subLine && headerInsertedWithLeadPad) {
    const sac = await applySacrificialPadHeaderTitleSubtitle({
      token: params.token,
      documentId: params.documentId,
      segmentId: sid,
      tabId: activeTabId,
      titleLine,
      subLine,
    });
    if (sac.ok) {
      return { ok: true };
    }
    /** Clear lead-pad attempt and re-insert title+subtitle only (no sacrificial line). */
    return applyCenteredTitleSubtitleHeader({
      token: params.token,
      documentId: params.documentId,
      headerId: params.headerId,
      title: params.title,
      subtitle: params.subtitle,
      skipLeadPad: true,
    });
  }

  const styleReqs: Record<string, unknown>[] = [];
  const titleTextStyle = {
    bold: true,
    fontSize: { magnitude: HEADER_TITLE_FONT_PT, unit: "PT" },
  };
  const subtitleTextStyle = {
    bold: true,
    fontSize: { magnitude: HEADER_SUBTITLE_FONT_PT, unit: "PT" },
    foregroundColor: {
      color: { rgbColor: HEADER_SUBTITLE_RGB },
    },
  };

  /**
   * Remaining paths batch paragraph+char in one request; **paired** title+subtitle use
   * `applyPitchHeaderTitleSubtitlePairSequential` (char style first, then named paragraph style).
   */
  const pushNamedParagraphThenChar = (
    start: number,
    endExclusive: number,
    namedStyleType: "TITLE" | "SUBTITLE",
    textStyle: Record<string, unknown>,
    textFields: string,
  ) => {
    styleReqs.push({
      updateParagraphStyle: {
        range: segmentRange({
          segmentId: sid,
          tabId: activeTabId,
          startIndex: start,
          endIndex: endExclusive,
        }),
        paragraphStyle: { namedStyleType, alignment: "CENTER" },
        fields: "namedStyleType,alignment",
      },
    });
    const textEnd = endExclusive - 1;
    if (textEnd > start) {
      styleReqs.push({
        updateTextStyle: {
          range: segmentRange({
            segmentId: sid,
            tabId: activeTabId,
            startIndex: start,
            endIndex: textEnd,
          }),
          textStyle,
          fields: textFields,
        },
      });
    }
  };

  const nrm = normalizeHeaderParagraphText;
  const nt = nrm(titleLine);
  const ns = nrm(subLine);

  if (titleLine && subLine) {
    const findRow = (needle: string) => rowBlocks.find((r) => nrm(r.plainText) === needle);
    const titleRow = findRow(nt);
    const subRow = findRow(ns);

    const pair = pairPitchHeaderTitleSubtitleBlocks(
      rowBlocks,
      nrm,
      nt,
      ns,
      titleRow,
      subRow,
      headerUsedEndOfSegmentFallback,
    );
    if (pair) {
      const seq = await applyPitchHeaderTitleSubtitlePairSequential({
        token: params.token,
        documentId: params.documentId,
        segmentId: sid,
        tabId: activeTabId,
        titleBlock: pair.titleBlock,
        subBlock: pair.subBlock,
      });
      if (!seq.ok) {
        return { ok: false, detail: seq.detail || "Could not apply header text styles." };
      }
    } else if (rowBlocks.length === 1) {
      const row = rowBlocks[0];
      const full = row.plainText.replace(/\r\n?/g, "\n").replace(/\u2028/g, "\n");
      const nl = full.indexOf("\n");
      if (nl >= 0) {
        /** Still one paragraph after split attempt: named styles need one paragraph each; only align + char styles. */
        const titleEndExclusive = row.start + nl;
        const subStart = row.start + nl + 1;
        if (titleEndExclusive > row.start) {
          styleReqs.push({
            updateTextStyle: {
              range: segmentRange({
                segmentId: sid,
                tabId: activeTabId,
                startIndex: row.start,
                endIndex: titleEndExclusive,
              }),
              textStyle: titleTextStyle,
              fields: "bold,fontSize",
            },
          });
        }
        if (row.endExclusive - 1 > subStart) {
          styleReqs.push({
            updateTextStyle: {
              range: segmentRange({
                segmentId: sid,
                tabId: activeTabId,
                startIndex: subStart,
                endIndex: row.endExclusive - 1,
              }),
              textStyle: subtitleTextStyle,
              fields: "bold,fontSize,foregroundColor",
            },
          });
        }
        styleReqs.push({
          updateParagraphStyle: {
            range: segmentRange({
              segmentId: sid,
              tabId: activeTabId,
              startIndex: row.start,
              endIndex: row.endExclusive,
            }),
            paragraphStyle: { alignment: "CENTER" },
            fields: "alignment",
          },
        });
      } else {
        pushNamedParagraphThenChar(row.start, row.endExclusive, "TITLE", titleTextStyle, "bold,fontSize");
      }
    } else {
      if (!params.skipLeadPad) {
        return applyCenteredTitleSubtitleHeader({
          token: params.token,
          documentId: params.documentId,
          headerId: params.headerId,
          title: params.title,
          subtitle: params.subtitle,
          skipLeadPad: true,
        });
      }
      return {
        ok: false,
        detail:
          "Header title/subtitle could not be mapped to paragraph ranges after insert (including no–lead-pad retry).",
      };
    }
  } else {
    const subtitleOnly = !titleLine && Boolean(subLine);
    const want = subtitleOnly ? ns : nt;
    const lineRow = rowBlocks.find((r) => nrm(r.plainText) === want) ?? rowBlocks[rowBlocks.length - 1];
    pushNamedParagraphThenChar(
      lineRow.start,
      lineRow.endExclusive,
      subtitleOnly ? "SUBTITLE" : "TITLE",
      subtitleOnly ? subtitleTextStyle : titleTextStyle,
      subtitleOnly ? "bold,fontSize,foregroundColor" : "bold,fontSize",
    );
  }

  const styled = await docsBatchUpdate({
    token: params.token,
    documentId: params.documentId,
    requests: styleReqs,
  });
  if (!styled.ok) {
    return { ok: false, detail: styled.detail || "Could not apply header text styles." };
  }
  return { ok: true };
}

type InsertMarkdownIntoDocResult = { ok: true } | { ok: false; message: string };

export type GoogleDocDocumentKind = "pitch_document" | "capability_definition" | "other";

async function insertMarkdownIntoDoc(params: {
  token: string;
  documentId: string;
  markdown: string;
  /** When true, doc was created by copying **GOOGLE_CHAT_DOCS_TEMPLATE_FILE_ID**; programmatic footer is skipped. */
  driveTemplateUsed?: boolean;
  /** Existing doc update path: body is being rewritten in place, not inserted into a newly created doc. */
  existingDocument?: boolean;
  /** Apply pitch/capability body heading behavior without touching header/footer. */
  allBodyHeadingsUseH3?: boolean;
  /** Pitch / capability: Heading 3 + bold for all `#`–`######` lines; title+subtitle only in header (see strip helpers). */
  layout?: {
    title: string;
    subtitle?: string;
  };
  /** Pixel dimensions from auto-rendered diagrams, keyed by image URL. */
  imageDimensions?: Map<string, { width: number; height: number }>;
}): Promise<InsertMarkdownIntoDocResult> {
  const isLayout = Boolean(params.layout);
  const allHeadingsUseH3 = isLayout || Boolean(params.allBodyHeadingsUseH3);
  /** Non-template headers are always re-styled after body insert; template path uses `applyTemplatePitchHeaderTitleSubtitle` result. */
  let reapplyPitchHeaderAfterBody = false;
  const md =
    isLayout && params.layout
      ? stripLeadingRedundantSubtitle(
          stripLeadingRedundantH1(params.markdown, params.layout.title),
          params.layout.subtitle,
        )
      : String(params.markdown || "").replace(/\r/g, "").trim();

  const plan = planMarkdownDocInsert(md, { allHeadingsUseH3 });
  if (!plan.text && !isLayout) return { ok: true };

  if (isLayout && params.layout) {
    const header = await ensureDefaultHeaderId({
      token: params.token,
      documentId: params.documentId,
    });
    if (!header.id) {
      return {
        ok: false,
        message: `Could not create the document header in Google Docs${
          header.detail ? ` (${header.detail})` : ""
        }. The empty doc was still created—open it, add header text if needed, and paste the markdown body manually.`,
      };
    }
    if (params.driveTemplateUsed) {
      const headerApplied = await applyTemplatePitchHeaderTitleSubtitle({
        token: params.token,
        documentId: params.documentId,
        headerId: header.id,
        title: params.layout.title,
        subtitle: params.layout.subtitle,
      });
      if (!headerApplied.ok) {
        return {
          ok: false,
          message: `Could not write the title/subtitle into the document header${
            headerApplied.detail ? ` (${headerApplied.detail})` : ""
          }. The doc was created—open it to fix the header and paste the body markdown manually.`,
        };
      }
      reapplyPitchHeaderAfterBody = headerApplied.postBodyReapplyPitchHeader;
    } else {
      const headerApplied = await applyCenteredTitleSubtitleHeader({
        token: params.token,
        documentId: params.documentId,
        headerId: header.id,
        title: params.layout.title,
        subtitle: params.layout.subtitle,
      });
      if (!headerApplied.ok) {
        return {
          ok: false,
          message: `Could not write the title/subtitle into the document header${
            headerApplied.detail ? ` (${headerApplied.detail})` : ""
          }. The doc was created—open it to fix the header and paste the body markdown manually.`,
        };
      }
      reapplyPitchHeaderAfterBody = true;
    }
  }

  if (!plan.text) {
    if (isLayout && !params.driveTemplateUsed) {
      await applyProgrammaticPitchFooter({
        token: params.token,
        documentId: params.documentId,
      });
    }
    return { ok: true };
  }

  let bodyTabId: string | undefined;
  {
    let d = await fetchGoogleDocumentJson({ token: params.token, documentId: params.documentId });
    bodyTabId = extractDefaultTabId(d);
    if (!bodyTabId && d) {
      d = await fetchGoogleDocumentJson({
        token: params.token,
        documentId: params.documentId,
        includeTabsContent: true,
      });
      bodyTabId = extractDefaultTabId(d);
    }
  }

  const insertLocation: Record<string, unknown> = { index: 1 };
  if (bodyTabId) insertLocation.tabId = bodyTabId;
  const insertRequest: Record<string, unknown> = {
    insertText: { location: insertLocation, text: plan.text },
  };

  const styleRequests: Record<string, unknown>[] = plan.paragraphStyleRanges.map((r) => ({
    updateParagraphStyle: {
      range: bodyRange(bodyTabId, r.startIndex, r.endIndex),
      paragraphStyle: { namedStyleType: r.namedStyleType },
      fields: "namedStyleType",
    },
  }));

  const normalTextSorted = [...plan.normalTextRanges].sort((a, b) => b.startIndex - a.startIndex);
  const normalTextRequests: Record<string, unknown>[] = normalTextSorted.map((r) => ({
    updateTextStyle: {
      range: bodyRange(bodyTabId, r.startIndex, r.endIndex),
      textStyle: { bold: false },
      fields: "bold",
    },
  }));

  const normalSpacingRequests: Record<string, unknown>[] = plan.normalTextRanges.map((r) => ({
    updateParagraphStyle: {
      range: bodyRange(bodyTabId, r.startIndex, r.endIndex),
      paragraphStyle: { spaceBelow: { magnitude: 6, unit: "PT" } },
      fields: "spaceBelow",
    },
  }));

  const headingBoldRequests: Record<string, unknown>[] = plan.headingRanges.map((r) => ({
    updateTextStyle: {
      range: bodyRange(bodyTabId, r.startIndex, r.endIndex),
      textStyle: { bold: true },
      fields: "bold",
    },
  }));

  const inlineBoldSorted = [...plan.inlineBoldRanges].sort((a, b) => b.startIndex - a.startIndex);
  const inlineBoldRequests: Record<string, unknown>[] = inlineBoldSorted.map((r) => ({
    updateTextStyle: {
      range: bodyRange(bodyTabId, r.startIndex, r.endIndex),
      textStyle: { bold: true },
      fields: "bold",
    },
  }));

  const mergedBullets = mergeConsecutiveBulletRanges(plan.bulletRanges);
  const bulletsSorted = [...mergedBullets].sort((a, b) => b.startIndex - a.startIndex);
  const bulletRequests: Record<string, unknown>[] = bulletsSorted.map((r) => ({
    createParagraphBullets: {
      range: bodyRange(bodyTabId, r.startIndex, r.endIndex),
      bulletPreset: r.bulletPreset,
    },
  }));

  const allRequests = [
    insertRequest,
    ...styleRequests,
    ...normalSpacingRequests,
    ...normalTextRequests,
    ...headingBoldRequests,
    ...inlineBoldRequests,
    ...bulletRequests,
  ];
  const bodyRes = await docsBatchUpdate({
    token: params.token,
    documentId: params.documentId,
    requests: allRequests,
  });
  if (!bodyRes.ok) {
    const manualHint = params.existingDocument
      ? "The existing doc may now be partially updated or blank—open it and paste the markdown manually."
      : "The doc was created—open it and paste the markdown manually.";
    return {
      ok: false,
      message: `Could not insert or style the document body${
        bodyRes.detail ? ` (${bodyRes.detail})` : ""
      }. ${manualHint}`,
    };
  }

  if (plan.imageInserts.length > 0) {
    const PAGE_WIDTH_PT = 468;
    const imgRequests: Record<string, unknown>[] = [...plan.imageInserts]
      .sort((a, b) => b.insertIndex - a.insertIndex)
      .map((img) => {
        const dims = params.imageDimensions?.get(img.url);
        const widthPt = PAGE_WIDTH_PT;
        const heightPt = dims && dims.width > 0 && dims.height > 0
          ? Math.round(PAGE_WIDTH_PT * (dims.height / dims.width))
          : 312;
        return {
          insertInlineImage: {
            location: {
              ...(bodyTabId ? { tabId: bodyTabId } : {}),
              index: img.insertIndex,
            },
            uri: img.url,
            objectSize: {
              width: { magnitude: widthPt, unit: "PT" },
              height: { magnitude: heightPt, unit: "PT" },
            },
          },
        };
      });
    const imgRes = await docsBatchUpdate({
      token: params.token,
      documentId: params.documentId,
      requests: imgRequests,
    });
    if (!imgRes.ok) {
      console.warn(
        `[create-google-doc] image insertion failed (${plan.imageInserts.length} image(s))`,
        imgRes.detail,
      );
    }
  }

  await insertDocTables({
    token: params.token,
    documentId: params.documentId,
    tableInserts: plan.tableInserts,
    tabId: bodyTabId,
  });

  if (isLayout && params.layout && reapplyPitchHeaderAfterBody) {
    await reapplyPitchHeaderTitleSubtitleStyles({
      token: params.token,
      documentId: params.documentId,
      title: params.layout.title,
      subtitle: params.layout.subtitle,
    });
  }

  if (isLayout && !params.driveTemplateUsed) {
    await applyProgrammaticPitchFooter({
      token: params.token,
      documentId: params.documentId,
    });
  }
  return { ok: true };
}

/**
 * Insert markdown tables into a Google Doc after the main text body has been
 * inserted. Processes tables in reverse document order to avoid index shifting
 * issues between tables. For each table:
 *  1. Insert the table structure via `insertTable`
 *  2. Re-read the document to discover cell paragraph indices
 *  3. Populate cells with text and bold the header row
 */
async function insertDocTables(params: {
  token: string;
  documentId: string;
  tableInserts: DocTableInsert[];
  tabId?: string;
}): Promise<void> {
  if (params.tableInserts.length === 0) return;

  const sorted = [...params.tableInserts].sort(
    (a, b) => b.insertIndex - a.insertIndex,
  );

  for (const table of sorted) {
    const totalRows = table.rows.length + 1;
    const totalCols = table.headers.length;
    if (totalCols === 0) continue;

    const insertRes = await docsBatchUpdate({
      token: params.token,
      documentId: params.documentId,
      requests: [
        {
          insertTable: {
            location: {
              ...(params.tabId ? { tabId: params.tabId } : {}),
              index: table.insertIndex,
            },
            rows: totalRows,
            columns: totalCols,
          },
        },
      ],
    });

    if (!insertRes.ok) {
      console.warn(
        `[create-google-doc] insertTable failed`,
        insertRes.detail,
      );
      continue;
    }

    const doc = await fetchGoogleDocumentJson({
      token: params.token,
      documentId: params.documentId,
      includeTabsContent: true,
    });
    if (!doc) {
      console.warn(`[create-google-doc] could not re-read doc after insertTable`);
      continue;
    }

    const resolved = resolveBodyContent(doc);
    if (!resolved) continue;
    const content = resolved.content as unknown[];

    const tableElement = findTableNear(content, table.insertIndex);
    if (!tableElement) {
      console.warn(`[create-google-doc] could not locate inserted table in doc structure`);
      continue;
    }

    const cellIndices = extractTableCellIndices(tableElement);
    if (cellIndices.length === 0) continue;

    const allCells: Array<{
      text: string;
      rowIdx: number;
      cellIdx: number;
      paragraphIndex: number;
    }> = [];

    for (let c = 0; c < totalCols; c++) {
      const idx = cellIndices.find((ci) => ci.row === 0 && ci.col === c);
      if (idx) allCells.push({ text: table.headers[c] || "", rowIdx: 0, cellIdx: c, paragraphIndex: idx.paragraphIndex });
    }
    for (let r = 0; r < table.rows.length; r++) {
      for (let c = 0; c < totalCols; c++) {
        const idx = cellIndices.find((ci) => ci.row === r + 1 && ci.col === c);
        if (idx) allCells.push({ text: table.rows[r]?.[c] || "", rowIdx: r + 1, cellIdx: c, paragraphIndex: idx.paragraphIndex });
      }
    }

    // Process cells in reverse index order so each insertText only shifts
    // higher indices (already processed). Interleave bold with insert so
    // the bold range is correct at the moment it executes.
    const sorted = allCells
      .filter((c) => c.text)
      .sort((a, b) => b.paragraphIndex - a.paragraphIndex);

    const cellRequests: Record<string, unknown>[] = [];
    for (const cell of sorted) {
      cellRequests.push({
        insertText: {
          location: {
            ...(params.tabId ? { tabId: params.tabId } : {}),
            index: cell.paragraphIndex,
          },
          text: cell.text,
        },
      });
      if (cell.rowIdx === 0) {
        cellRequests.push({
          updateTextStyle: {
            range: {
              ...(params.tabId ? { tabId: params.tabId } : {}),
              startIndex: cell.paragraphIndex,
              endIndex: cell.paragraphIndex + cell.text.length,
            },
            textStyle: { bold: true },
            fields: "bold",
          },
        });
      }
    }

    if (cellRequests.length > 0) {
      const cellRes = await docsBatchUpdate({
        token: params.token,
        documentId: params.documentId,
        requests: cellRequests,
      });
      if (!cellRes.ok) {
        console.warn(
          `[create-google-doc] table cell population failed`,
          cellRes.detail,
        );
      }
    }
  }
}

/**
 * Find the table structural element nearest to `targetIndex` in the document body.
 */
function findTableNear(
  content: unknown[],
  targetIndex: number,
): unknown | null {
  let best: unknown | null = null;
  let bestDist = Infinity;

  for (const el of content) {
    const tbl = (el as { table?: unknown; startIndex?: number }).table;
    const start = (el as { startIndex?: number }).startIndex;
    if (tbl && start != null) {
      const dist = Math.abs(start - targetIndex);
      if (dist < bestDist) {
        bestDist = dist;
        best = el;
      }
    }
  }
  return best;
}

type CellIndex = { row: number; col: number; paragraphIndex: number };

/**
 * Extract the paragraph start indices for each cell in a table structural element.
 */
function extractTableCellIndices(tableEl: unknown): CellIndex[] {
  const indices: CellIndex[] = [];
  const tbl = (tableEl as { table?: { tableRows?: unknown[] } }).table;
  if (!tbl?.tableRows) return indices;

  for (let r = 0; r < tbl.tableRows.length; r++) {
    const row = tbl.tableRows[r] as { tableCells?: unknown[] } | undefined;
    if (!row?.tableCells) continue;
    for (let c = 0; c < row.tableCells.length; c++) {
      const cell = row.tableCells[c] as { content?: unknown[] } | undefined;
      if (!cell?.content) continue;
      for (const para of cell.content) {
        const p = para as { paragraph?: unknown; startIndex?: number };
        if (p.paragraph && p.startIndex != null) {
          indices.push({ row: r, col: c, paragraphIndex: p.startIndex });
          break;
        }
      }
    }
  }
  return indices;
}

function resolveBodyContent(
  doc: Record<string, unknown> | null,
): { content: unknown; tabId?: string } | null {
  if (!doc) return null;
  const rootBody = (doc.body as { content?: unknown })?.content;
  if (Array.isArray(rootBody)) {
    return { content: rootBody, tabId: extractDefaultTabId(doc) };
  }
  const tabs = doc.tabs as unknown[] | undefined;
  if (Array.isArray(tabs)) {
    for (const tab of tabs) {
      const t = tab as {
        documentTab?: { body?: { content?: unknown } };
        tabProperties?: { tabId?: unknown };
      };
      const content = t.documentTab?.body?.content;
      if (Array.isArray(content)) {
        const tid = normalizeWhitespace(String(t.tabProperties?.tabId || ""));
        return { content, tabId: tid || undefined };
      }
    }
  }
  return null;
}

async function fetchDocumentWithBodyResolution(params: {
  token: string;
  documentId: string;
}): Promise<{ doc: Record<string, unknown>; resolved: { content: unknown; tabId?: string } } | null> {
  let doc = await fetchGoogleDocumentJson({
    token: params.token,
    documentId: params.documentId,
  });
  let resolved = resolveBodyContent(doc);
  if (!resolved && doc) {
    doc = await fetchGoogleDocumentJson({
      token: params.token,
      documentId: params.documentId,
      includeTabsContent: true,
    });
    resolved = resolveBodyContent(doc);
  }
  if (!doc || !resolved) return null;
  return { doc, resolved };
}

function bodyParagraphNamedStyle(paragraph: { paragraphStyle?: { namedStyleType?: unknown } } | undefined): string {
  return normalizeWhitespace(String(paragraph?.paragraphStyle?.namedStyleType || "")).toUpperCase();
}

type BodyParagraphBlock = {
  start: number;
  endExclusive: number;
  plainText: string;
  namedStyleType: string;
  hasBullet: boolean;
};

function listBodyParagraphBlocks(content: unknown): BodyParagraphBlock[] {
  if (!Array.isArray(content)) return [];
  const out: BodyParagraphBlock[] = [];
  for (const el of content) {
    const paragraph = (el as {
      paragraph?: {
        elements?: unknown[];
        bullet?: unknown;
        paragraphStyle?: { namedStyleType?: unknown };
      };
    }).paragraph;
    if (!paragraph) continue;
    const start = (el as { startIndex?: unknown }).startIndex;
    const end = (el as { endIndex?: unknown }).endIndex;
    if (typeof start !== "number" || typeof end !== "number") continue;
    if (end <= start) continue;
    out.push({
      start,
      endExclusive: end,
      plainText: paragraphPlainTextFromStruct(paragraph),
      namedStyleType: bodyParagraphNamedStyle(paragraph),
      hasBullet: Boolean(paragraph.bullet),
    });
  }
  return out;
}

function headingLevelFromNamedStyle(namedStyleType: string): number | null {
  const match = normalizeWhitespace(namedStyleType).match(/^HEADING_([1-6])$/);
  if (!match) return null;
  return Number.parseInt(match[1], 10);
}

function normalizeBodySearchText(value: string, opts?: { trim?: boolean }): string {
  const normalized = String(value || "")
    .replace(/\r/g, "")
    .replace(/\u2028/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/\u200b/g, "")
    .replace(/\u2018|\u2019|\u201b/g, "'")
    .toLowerCase();
  return opts?.trim === false ? normalized : normalized.trim();
}

function markdownToPlainSearchText(markdown: string): string {
  const raw = String(markdown || "").replace(/\r/g, "").trim();
  if (!raw) return "";
  const lines = raw.split("\n").map((line) => {
    const classified = classifyMarkdownLine(line);
    if (classified.kind === "heading") {
      return stripMarkdownBoldPairs(classified.display).trim();
    }
    const parsed = parseInlineBoldSegments(classified.display);
    return parsed.plain.trim();
  });
  return lines.filter((line) => line.length > 0).join("\n").trim();
}

function buildBodyPlainTextProjection(blocks: BodyParagraphBlock[]): {
  text: string;
  charToDocIndex: number[];
} {
  const chars: string[] = [];
  const charToDocIndex: number[] = [];

  blocks.forEach((block, index) => {
    for (let i = 0; i < block.plainText.length; i++) {
      chars.push(block.plainText[i]);
      charToDocIndex.push(block.start + i);
    }
    if (index < blocks.length - 1) {
      chars.push("\n");
      charToDocIndex.push(block.endExclusive - 1);
    }
  });

  return {
    text: chars.join(""),
    charToDocIndex,
  };
}

function shiftDocRanges(
  plan: ReturnType<typeof planMarkdownDocInsert>,
  baseIndex: number,
): ReturnType<typeof planMarkdownDocInsert> {
  const shift = baseIndex - 1;
  return {
    text: plan.text,
    paragraphStyleRanges: plan.paragraphStyleRanges.map((r) => ({
      ...r,
      startIndex: r.startIndex + shift,
      endIndex: r.endIndex + shift,
    })),
    headingRanges: plan.headingRanges.map((r) => ({
      ...r,
      startIndex: r.startIndex + shift,
      endIndex: r.endIndex + shift,
    })),
    normalTextRanges: plan.normalTextRanges.map((r) => ({
      startIndex: r.startIndex + shift,
      endIndex: r.endIndex + shift,
    })),
    bulletRanges: plan.bulletRanges.map((r) => ({
      ...r,
      startIndex: r.startIndex + shift,
      endIndex: r.endIndex + shift,
    })),
    inlineBoldRanges: plan.inlineBoldRanges.map((r) => ({
      startIndex: r.startIndex + shift,
      endIndex: r.endIndex + shift,
    })),
    imageInserts: plan.imageInserts.map((r) => ({
      ...r,
      insertIndex: r.insertIndex + shift,
    })),
    tableInserts: plan.tableInserts.map((r) => ({
      ...r,
      insertIndex: r.insertIndex + shift,
    })),
  };
}

async function insertMarkdownAtBodyIndex(params: {
  token: string;
  documentId: string;
  insertIndex: number;
  tabId?: string;
  markdown: string;
  allBodyHeadingsUseH3?: boolean;
  appendTrailingNewline?: boolean;
  imageDimensions?: Map<string, { width: number; height: number }>;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const plan = planMarkdownDocInsert(params.markdown, {
    allHeadingsUseH3: params.allBodyHeadingsUseH3,
  });
  if (!plan.text) return { ok: true };

  const shifted = shiftDocRanges(plan, params.insertIndex);
  const text =
    shifted.text + (params.appendTrailingNewline && shifted.text.length > 0 ? "\n" : "");

  const requests: Record<string, unknown>[] = [
    {
      insertText: {
        location: {
          ...(params.tabId ? { tabId: params.tabId } : {}),
          index: params.insertIndex,
        },
        text,
      },
    },
    ...shifted.paragraphStyleRanges.map((r) => ({
      updateParagraphStyle: {
        range: bodyRange(params.tabId, r.startIndex, r.endIndex),
        paragraphStyle: { namedStyleType: r.namedStyleType },
        fields: "namedStyleType",
      },
    })),
    ...shifted.normalTextRanges.map((r) => ({
      updateParagraphStyle: {
        range: bodyRange(params.tabId, r.startIndex, r.endIndex),
        paragraphStyle: { spaceBelow: { magnitude: 6, unit: "PT" } },
        fields: "spaceBelow",
      },
    })),
    ...[...shifted.normalTextRanges].sort((a, b) => b.startIndex - a.startIndex).map((r) => ({
      updateTextStyle: {
        range: bodyRange(params.tabId, r.startIndex, r.endIndex),
        textStyle: { bold: false },
        fields: "bold",
      },
    })),
    ...shifted.headingRanges.map((r) => ({
      updateTextStyle: {
        range: bodyRange(params.tabId, r.startIndex, r.endIndex),
        textStyle: { bold: true },
        fields: "bold",
      },
    })),
    ...[...shifted.inlineBoldRanges].sort((a, b) => b.startIndex - a.startIndex).map((r) => ({
      updateTextStyle: {
        range: bodyRange(params.tabId, r.startIndex, r.endIndex),
        textStyle: { bold: true },
        fields: "bold",
      },
    })),
    ...mergeConsecutiveBulletRanges(shifted.bulletRanges).sort((a, b) => b.startIndex - a.startIndex).map((r) => ({
      createParagraphBullets: {
        range: bodyRange(params.tabId, r.startIndex, r.endIndex),
        bulletPreset: r.bulletPreset,
      },
    })),
  ];

  const result = await docsBatchUpdate({
    token: params.token,
    documentId: params.documentId,
    requests,
  });
  if (!result.ok) {
    return {
      ok: false,
      error: `Could not insert the replacement content${result.detail ? ` (${result.detail})` : ""}.`,
    };
  }

  if (shifted.imageInserts.length > 0) {
    const PAGE_WIDTH_PT = 468;
    const imgRequests: Record<string, unknown>[] = [...shifted.imageInserts]
      .sort((a, b) => b.insertIndex - a.insertIndex)
      .map((img) => {
        const dims = params.imageDimensions?.get(img.url);
        const widthPt = PAGE_WIDTH_PT;
        const heightPt = dims && dims.width > 0 && dims.height > 0
          ? Math.round(PAGE_WIDTH_PT * (dims.height / dims.width))
          : 312;
        return {
          insertInlineImage: {
            location: {
              ...(params.tabId ? { tabId: params.tabId } : {}),
              index: img.insertIndex,
            },
            uri: img.url,
            objectSize: {
              width: { magnitude: widthPt, unit: "PT" },
              height: { magnitude: heightPt, unit: "PT" },
            },
          },
        };
      });
    const imgRes = await docsBatchUpdate({
      token: params.token,
      documentId: params.documentId,
      requests: imgRequests,
    });
    if (!imgRes.ok) {
      console.warn(
        `[create-google-doc] image insertion at body index failed`,
        imgRes.detail,
      );
    }
  }

  await insertDocTables({
    token: params.token,
    documentId: params.documentId,
    tableInserts: shifted.tableInserts,
    tabId: params.tabId,
  });

  return { ok: true };
}

async function replaceDocumentBodyRangeWithMarkdown(params: {
  token: string;
  documentId: string;
  startIndex: number;
  endIndex: number;
  tabId?: string;
  markdown: string;
  allBodyHeadingsUseH3?: boolean;
  appendTrailingNewline?: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (params.endIndex > params.startIndex) {
    const cleared = await docsBatchUpdate({
      token: params.token,
      documentId: params.documentId,
      requests: [
        {
          deleteContentRange: {
            range: bodyRange(params.tabId, params.startIndex, params.endIndex),
          },
        },
      ],
    });
    if (!cleared.ok) {
      return {
        ok: false,
        error: `Could not clear the targeted document range${cleared.detail ? ` (${cleared.detail})` : ""}.`,
      };
    }
  }

  return insertMarkdownAtBodyIndex({
    token: params.token,
    documentId: params.documentId,
    insertIndex: params.startIndex,
    tabId: params.tabId,
    markdown: params.markdown,
    allBodyHeadingsUseH3: params.allBodyHeadingsUseH3,
    appendTrailingNewline: params.appendTrailingNewline,
  });
}

function serializeBodyContentToMarkdown(content: unknown): string {
  if (!Array.isArray(content)) return "";

  const blocks: string[] = [];
  let currentList: string[] = [];
  let omittedTables = 0;

  const flushList = () => {
    if (currentList.length) {
      blocks.push(currentList.join("\n"));
      currentList = [];
    }
  };

  for (const el of content) {
    const paragraph = (el as { paragraph?: { elements?: unknown[]; bullet?: unknown; paragraphStyle?: { namedStyleType?: unknown } } })
      .paragraph;
    const table = (el as { table?: unknown }).table;
    if (table) {
      flushList();
      omittedTables += 1;
      blocks.push("[Table omitted]");
      continue;
    }
    if (!paragraph) continue;

    const plainText = paragraphPlainTextFromStruct(paragraph);
    const markdownText = paragraphMarkdownTextFromStruct(paragraph);
    const namedStyleType = bodyParagraphNamedStyle(paragraph);
    const hasBullet = Boolean(paragraph.bullet);

    if (!plainText) {
      flushList();
      continue;
    }

    if (hasBullet) {
      currentList.push(`- ${markdownText || plainText}`);
      continue;
    }

    flushList();
    const headingMatch = namedStyleType.match(/^HEADING_([1-6])$/);
    if (headingMatch) {
      blocks.push(`${"#".repeat(Number.parseInt(headingMatch[1], 10))} ${markdownText || plainText}`);
      continue;
    }

    blocks.push(markdownText || plainText);
  }

  flushList();

  const markdown = blocks.join("\n\n").trim();
  if (!markdown && omittedTables === 0) return "";
  if (!markdown) return omittedTables > 0 ? "[Table omitted]" : "";
  if (omittedTables === 0) return markdown;
  return `${markdown}\n\n[Note: ${omittedTables} table${omittedTables === 1 ? "" : "s"} omitted from this text export.]`;
}

async function clearDocumentBodyContent(params: {
  token: string;
  documentId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const bundle = await fetchDocumentWithBodyResolution({
    token: params.token,
    documentId: params.documentId,
  });
  if (!bundle) {
    return { ok: false, error: "Could not read the document body." };
  }
  const maxEnd = maxStructuralEndIndex(bundle.resolved.content);
  if (maxEnd <= 2) return { ok: true };
  const result = await docsBatchUpdate({
    token: params.token,
    documentId: params.documentId,
    requests: [
      {
        deleteContentRange: {
          range: bodyRange(bundle.resolved.tabId, 1, maxEnd - 1),
        },
      },
    ],
  });
  if (!result.ok) {
    return {
      ok: false,
      error: `Could not clear the existing document body${result.detail ? ` (${result.detail})` : ""}.`,
    };
  }
  return { ok: true };
}

export type ReadGoogleDocBodyResult =
  | { ok: true; markdown: string }
  | { ok: false; error: string };

export async function readGoogleDocBody(params: {
  token: string;
  documentId: string;
}): Promise<ReadGoogleDocBodyResult> {
  const bundle = await fetchDocumentWithBodyResolution({
    token: params.token,
    documentId: params.documentId,
  });
  if (!bundle) {
    return { ok: false, error: "Could not read the document body from Google Docs." };
  }
  return {
    ok: true,
    markdown: serializeBodyContentToMarkdown(bundle.resolved.content),
  };
}

export type UpdateGoogleDocBodyResult = { ok: true } | { ok: false; error: string };

export async function updateGoogleDocBodyFromMarkdown(params: {
  token: string;
  documentId: string;
  markdown: string;
  documentKind?: GoogleDocDocumentKind;
  imageDimensions?: Map<string, { width: number; height: number }>;
}): Promise<UpdateGoogleDocBodyResult> {
  const cleared = await clearDocumentBodyContent({
    token: params.token,
    documentId: params.documentId,
  });
  if (!cleared.ok) {
    return { ok: false, error: cleared.error };
  }

  const insertResult = await insertMarkdownIntoDoc({
    token: params.token,
    documentId: params.documentId,
    markdown: params.markdown,
    existingDocument: true,
    imageDimensions: params.imageDimensions,
    allBodyHeadingsUseH3:
      params.documentKind === "pitch_document" || params.documentKind === "capability_definition",
  });

  if (!insertResult.ok) {
    return { ok: false, error: insertResult.message };
  }

  return { ok: true };
}

export type ReplaceGoogleDocTextResult = { ok: true } | { ok: false; error: string };

export async function replaceGoogleDocText(params: {
  token: string;
  documentId: string;
  oldText: string;
  replacementMarkdown: string;
  documentKind?: GoogleDocDocumentKind;
  occurrenceIndex?: number;
}): Promise<ReplaceGoogleDocTextResult> {
  const bundle = await fetchDocumentWithBodyResolution({
    token: params.token,
    documentId: params.documentId,
  });
  if (!bundle) {
    return { ok: false, error: "Could not read the document body." };
  }

  const blocks = listBodyParagraphBlocks(bundle.resolved.content);
  const projection = buildBodyPlainTextProjection(blocks);
  const needle = markdownToPlainSearchText(params.oldText);
  if (!needle) {
    return { ok: false, error: "The text to replace is empty after normalization." };
  }

  const haystack = normalizeBodySearchText(projection.text, { trim: false });
  const normalizedNeedle = normalizeBodySearchText(needle);
  if (!normalizedNeedle) {
    return { ok: false, error: "The text to replace is empty after normalization." };
  }

  const hits: number[] = [];
  let from = 0;
  while (from <= haystack.length) {
    const idx = haystack.indexOf(normalizedNeedle, from);
    if (idx === -1) break;
    hits.push(idx);
    from = idx + normalizedNeedle.length;
  }
  if (hits.length === 0) {
    return { ok: false, error: "Could not find the requested text in the current document body." };
  }
  if (!params.occurrenceIndex && hits.length > 1) {
    return {
      ok: false,
      error: `The requested text appears ${hits.length} times in the document body. Re-run with a specific occurrenceIndex.`,
    };
  }

  const occurrenceIndex = Math.max(1, params.occurrenceIndex || 1);
  const startOffset = hits[occurrenceIndex - 1];
  if (startOffset == null) {
    return {
      ok: false,
      error: `The requested occurrenceIndex ${occurrenceIndex} is out of range (found ${hits.length} matches).`,
    };
  }
  const endOffset = startOffset + normalizedNeedle.length;
  const startIndex = projection.charToDocIndex[startOffset];
  const endDocCharIndex = projection.charToDocIndex[endOffset - 1];
  if (typeof startIndex !== "number" || typeof endDocCharIndex !== "number") {
    return { ok: false, error: "Could not map the matched text back to Google Docs indices." };
  }

  const result = await replaceDocumentBodyRangeWithMarkdown({
    token: params.token,
    documentId: params.documentId,
    startIndex,
    endIndex: endDocCharIndex + 1,
    tabId: bundle.resolved.tabId,
    markdown: params.replacementMarkdown,
    allBodyHeadingsUseH3:
      params.documentKind === "pitch_document" || params.documentKind === "capability_definition",
    appendTrailingNewline: false,
  });
  if (!result.ok) return result;
  return { ok: true };
}

export type ReplaceGoogleDocSectionResult = { ok: true } | { ok: false; error: string };

export async function replaceGoogleDocSectionByHeading(params: {
  token: string;
  documentId: string;
  headingText: string;
  replacementMarkdown: string;
  documentKind?: GoogleDocDocumentKind;
  occurrenceIndex?: number;
}): Promise<ReplaceGoogleDocSectionResult> {
  const bundle = await fetchDocumentWithBodyResolution({
    token: params.token,
    documentId: params.documentId,
  });
  if (!bundle) {
    return { ok: false, error: "Could not read the document body." };
  }

  const blocks = listBodyParagraphBlocks(bundle.resolved.content);
  const normalizedHeading = normalizeBodySearchText(markdownToPlainSearchText(params.headingText));
  if (!normalizedHeading) {
    return { ok: false, error: "The headingText is empty after normalization." };
  }

  const headingMatches = blocks
    .map((block, index) => ({ block, index }))
    .filter(({ block }) => {
      const level = headingLevelFromNamedStyle(block.namedStyleType);
      return level != null && normalizeBodySearchText(block.plainText) === normalizedHeading;
    });

  if (headingMatches.length === 0) {
    return { ok: false, error: "Could not find a matching heading in the current document body." };
  }
  if (!params.occurrenceIndex && headingMatches.length > 1) {
    return {
      ok: false,
      error: `The heading appears ${headingMatches.length} times in the document body. Re-run with a specific occurrenceIndex.`,
    };
  }

  const occurrenceIndex = Math.max(1, params.occurrenceIndex || 1);
  const target = headingMatches[occurrenceIndex - 1];
  if (!target) {
    return {
      ok: false,
      error: `The requested occurrenceIndex ${occurrenceIndex} is out of range (found ${headingMatches.length} matching headings).`,
    };
  }

  const targetLevel = headingLevelFromNamedStyle(target.block.namedStyleType) || 6;
  const nextHeading = blocks
    .slice(target.index + 1)
    .find((block) => {
      const level = headingLevelFromNamedStyle(block.namedStyleType);
      return level != null && level <= targetLevel;
    });

  const maxEnd = maxStructuralEndIndex(bundle.resolved.content);
  const startIndex = target.block.endExclusive;
  const endIndex = nextHeading ? nextHeading.start : Math.max(startIndex, maxEnd - 1);
  const appendTrailingNewline = Boolean(params.replacementMarkdown.trim()) && Boolean(nextHeading);

  const result = await replaceDocumentBodyRangeWithMarkdown({
    token: params.token,
    documentId: params.documentId,
    startIndex,
    endIndex,
    tabId: bundle.resolved.tabId,
    markdown: params.replacementMarkdown,
    allBodyHeadingsUseH3:
      params.documentKind === "pitch_document" || params.documentKind === "capability_definition",
    appendTrailingNewline,
  });
  if (!result.ok) return result;
  return { ok: true };
}

export type InsertGoogleDocContentResult = { ok: true } | { ok: false; error: string };

export async function insertGoogleDocContentUnderHeading(params: {
  token: string;
  documentId: string;
  headingText: string;
  insertMarkdown: string;
  documentKind?: GoogleDocDocumentKind;
  occurrenceIndex?: number;
}): Promise<InsertGoogleDocContentResult> {
  const bundle = await fetchDocumentWithBodyResolution({
    token: params.token,
    documentId: params.documentId,
  });
  if (!bundle) {
    return { ok: false, error: "Could not read the document body." };
  }

  const blocks = listBodyParagraphBlocks(bundle.resolved.content);
  const normalizedHeading = normalizeBodySearchText(markdownToPlainSearchText(params.headingText));
  if (!normalizedHeading) {
    return { ok: false, error: "The headingText is empty after normalization." };
  }

  const headingMatches = blocks
    .map((block, index) => ({ block, index }))
    .filter(({ block }) => {
      const level = headingLevelFromNamedStyle(block.namedStyleType);
      return level != null && normalizeBodySearchText(block.plainText) === normalizedHeading;
    });

  if (headingMatches.length === 0) {
    return { ok: false, error: "Could not find a matching heading in the current document body." };
  }
  if (!params.occurrenceIndex && headingMatches.length > 1) {
    return {
      ok: false,
      error: `The heading appears ${headingMatches.length} times in the document body. Re-run with a specific occurrenceIndex.`,
    };
  }

  const occurrenceIndex = Math.max(1, params.occurrenceIndex || 1);
  const target = headingMatches[occurrenceIndex - 1];
  if (!target) {
    return {
      ok: false,
      error: `The requested occurrenceIndex ${occurrenceIndex} is out of range (found ${headingMatches.length} matching headings).`,
    };
  }

  const nextBlock = blocks[target.index + 1];
  const result = await insertMarkdownAtBodyIndex({
    token: params.token,
    documentId: params.documentId,
    insertIndex: target.block.endExclusive,
    tabId: bundle.resolved.tabId,
    markdown: params.insertMarkdown,
    allBodyHeadingsUseH3:
      params.documentKind === "pitch_document" || params.documentKind === "capability_definition",
    appendTrailingNewline: Boolean(nextBlock),
  });
  if (!result.ok) return result;
  return { ok: true };
}

async function shareDocWithUser(params: {
  token: string;
  documentId: string;
  email: string;
}): Promise<boolean> {
  const email = normalizeWhitespace(params.email).toLowerCase();
  if (!looksLikeEmailAddress(email)) return false;
  try {
    const permissionResponse = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(params.documentId)}/permissions?sendNotificationEmail=false`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${params.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          type: "user",
          role: "writer",
          emailAddress: email,
        }),
        cache: "no-store",
      },
    );
    return permissionResponse.ok;
  } catch {
    return false;
  }
}

function chatServiceAccountEmailHint(): string {
  const c = readChatServiceAccount();
  return c
    ? ` Confirm the **Chat** service account **${c.clientEmail}** is a member of that Shared drive (Editor / Content manager).`
    : "";
}

export type CreateGoogleDocResult =
  | { ok: true; url: string; documentId: string; parentFolderUrl?: string; warning?: string }
  | { ok: false; error: string };

/**
 * Create a Google Doc from markdown-ish body text: inserts at index 1, then applies native
 * **named paragraph styles** for `#`–`######` lines and list presets for `-`/`*` and `1.` lines.
 * Pitch and capability documents also get a **default header** (Docs **Title** + **Subtitle** named styles, centered,
 * **18 pt bold** title and **15 pt bold** subtitle in **Dark gray 4**),
 * a **default centered footer** (unless **GOOGLE_CHAT_DOCS_TEMPLATE_FILE_ID** is set and copy succeeds—then the
 * template footer, e.g. live page numbers, is kept). With a template, the server **first** tries **replaceAllText** on
 * exact **`Sub-Title`** then **`Title`** (case-sensitive) so Drive paragraph styles stay on those runs; use an empty
 * template body and avoid those literals in markdown (they would be replaced everywhere). If that fails, the header is
 * **cleared and rewritten** like a blank export. Set **GOOGLE_CHAT_DOCS_TEMPLATE_HEADER_IN_PLACE=true** for the legacy
 * index-based in-header placeholder replace.
 * Placement matches `_review/investors-mcp-master` Google Chat route: impersonated My Drive folder,
 * or Shared Drive / folder via GOOGLE_CHAT_DOCS_PARENT_FOLDER_ID with the Chat service account.
 */
export async function createGoogleDocFromMarkdown(params: {
  title: string;
  markdown: string;
  /** Shown under the title in the Doc header (pitch / capability only). */
  subtitle?: string;
  documentKind?: "pitch_document" | "capability_definition" | "other";
  shareWithEmail?: string;
  requesterEmail?: string;
  /** Pixel dimensions from auto-rendered diagrams, keyed by image URL. */
  imageDimensions?: Map<string, { width: number; height: number }>;
}): Promise<CreateGoogleDocResult> {
  const impersonationCreds = readDocsImpersonationServiceAccount();
  const requesterEmail = normalizeWhitespace(params.requesterEmail || "").toLowerCase();
  const createInMyDrive = envFlag(process.env.GOOGLE_CHAT_DOCS_CREATE_IN_MYDRIVE, true);
  const impersonationSubjects = createInMyDrive
    ? getGoogleDocImpersonationSubjects(params.requesterEmail)
    : [];
  const docsParentFolderIdRaw = normalizeWhitespace(process.env.GOOGLE_CHAT_DOCS_PARENT_FOLDER_ID || "");
  const docsParentFolderId = docsParentFolderIdRaw ? sanitizeDriveFolderId(docsParentFolderIdRaw) : "";
  const docsTemplateFileId = sanitizeDriveDocumentId(
    normalizeWhitespace(process.env.GOOGLE_CHAT_DOCS_TEMPLATE_FILE_ID || ""),
  );
  const impersonationFolderName = normalizeWhitespace(
    process.env.GOOGLE_CHAT_DOCS_IMPERSONATION_FOLDER_NAME || "Eevee Pitch Docs",
  );

  const chatCreds = readChatServiceAccount();
  const docsScopes = DOCS_SCOPES;
  const canAttemptImpersonatedMyDrive = Boolean(impersonationCreds && impersonationSubjects.length > 0);
  const hasRequesterImpersonation = Boolean(
    requesterEmail && impersonationSubjects.length > 0 && impersonationSubjects[0] === requesterEmail,
  );

  const fallbackToken = chatCreds
    ? await fetchGoogleAccessToken({ credentials: chatCreds, scopes: docsScopes })
    : null;

  if (!fallbackToken && !canAttemptImpersonatedMyDrive) {
    return {
      ok: false,
      error:
        "Missing Google credentials: set **GOOGLE_CHAT_CREDENTIALS** (Chat service account JSON) for Shared Drive export, and/or provide a domain-wide-delegation-capable service account via **GOOGLE_CHAT_DOCS_IMPERSONATION_SERVICE_ACCOUNT_JSON** or reuse **GOOGLE_CHAT_CREDENTIALS**, plus **GOOGLE_CHAT_DOCS_IMPERSONATION_SUBJECT** (or send from a Workspace user whose email Google Chat exposes) for delegated My Drive export.",
    };
  }

  if (createInMyDrive && impersonationSubjects.length > 0 && !impersonationCreds && !docsParentFolderId) {
    return {
      ok: false,
      error:
        "Set **GOOGLE_CHAT_DOCS_IMPERSONATION_SERVICE_ACCOUNT_JSON** (delegated SA with Drive + Docs DWD) or use a domain-wide-delegation-capable **GOOGLE_CHAT_CREDENTIALS**, **or** set **GOOGLE_CHAT_DOCS_PARENT_FOLDER_ID** so the Chat service account can create docs in a Shared Drive folder.",
    };
  }

  if (docsParentFolderIdRaw && !docsParentFolderId) {
    return {
      ok: false,
      error:
        "**GOOGLE_CHAT_DOCS_PARENT_FOLDER_ID** looks like a **Google Doc** (or invalid) URL, not a **folder**. Use a folder link: `https://drive.google.com/drive/folders/FOLDER_ID`.",
    };
  }

  let activeToken = "";
  let driveTemplateUsed = false;
  const documentKind = params.documentKind ?? "other";
  const isPitchLayout =
    documentKind === "pitch_document" || documentKind === "capability_definition";
  let createResult:
    | { ok: true; id: string; url: string }
    | { ok: false; reason: string; message: string }
    | null = null;

  let folderShareWarning = "";
  /** Parent folder id used for the new file (Shared Drive env or impersonation folder), for a Drive UI link. */
  let parentFolderIdForDoc: string | undefined;
  const impersonationErrors: string[] = [];

  const driveFileName = buildDriveDocumentFileName(params.title, params.subtitle);

  /** Prefer requestor impersonation first, using the configured parent folder when present. */
  if (canAttemptImpersonatedMyDrive && hasRequesterImpersonation) {
    const explicitParentRaw = normalizeWhitespace(
      process.env.GOOGLE_CHAT_DOCS_IMPERSONATION_PARENT_FOLDER_ID || "",
    );
    const explicitParent = explicitParentRaw ? sanitizeDriveFolderId(explicitParentRaw) : "";
    if (explicitParentRaw && !explicitParent) {
      return {
        ok: false,
        error:
          "**GOOGLE_CHAT_DOCS_IMPERSONATION_PARENT_FOLDER_ID** must be a **folder** id or `…/folders/…` URL, not a Google Doc link.",
      };
    }
    for (const subject of impersonationSubjects.slice(0, 1)) {
      const subjectLabel =
        subject === requesterEmail ? `requestor ${subject}` : `delegated user ${subject}`;
      const impersonatedToken = await fetchGoogleAccessToken({
        credentials: impersonationCreds as NonNullable<typeof impersonationCreds>,
        scopes: docsScopes,
        subject,
      });
      if (!impersonatedToken) {
        impersonationErrors.push(`Could not obtain an access token for ${subjectLabel}.`);
        continue;
      }

      const parentFolderId =
        docsParentFolderId ||
        explicitParent ||
        (await findOrCreateMyDriveFolder({
          token: impersonatedToken,
          folderName: impersonationFolderName,
        }));

      if (!parentFolderId) {
        impersonationErrors.push(
          `${subjectLabel}: Could not find or create the Pitch Docs folder in Drive. Check domain-wide delegation and Drive API access.`,
        );
        continue;
      }

      let localFolderShareWarning = "";
      if (!docsParentFolderId) {
        const shareEmailsRaw =
          process.env.GOOGLE_CHAT_DOCS_IMPERSONATION_FOLDER_SHARE_EMAILS ||
          process.env.GOOGLE_CHAT_DOCS_IMPERSONATION_FOLDER_SHARE_EMAIL ||
          "";
        const shareEmails = shareEmailsRaw
          .split(/[,\n;]+/)
          .map((e) => normalizeWhitespace(e).toLowerCase())
          .filter(looksLikeEmailAddress);
        const explicitEditor = normalizeWhitespace(params.shareWithEmail || "").toLowerCase();
        const shareTargets = Array.from(
          new Set([
            ...shareEmails,
            ...(looksLikeEmailAddress(requesterEmail) ? [requesterEmail] : []),
            ...(looksLikeEmailAddress(explicitEditor) ? [explicitEditor] : []),
          ]),
        );

        const failedShares: string[] = [];
        for (const email of shareTargets) {
          const ok = await ensureDriveFolderSharedWithEmail({
            token: impersonatedToken,
            folderId: parentFolderId,
            email,
            role: "writer",
          });
          if (!ok) failedShares.push(email);
        }
        if (failedShares.length > 0) {
          localFolderShareWarning = `Could not auto-share the folder with: ${failedShares.join(", ")}. `;
        }
      }

      const impersonationParentCheck = await verifyDriveParentFolder({
        token: impersonatedToken,
        parentFolderId,
        accessPrincipal: subjectLabel,
      });
      if (!impersonationParentCheck.ok) {
        impersonationErrors.push(`${subjectLabel}: ${impersonationParentCheck.error}`);
        continue;
      }

      let impersonatedCreateResult:
        | { ok: true; id: string; url: string }
        | { ok: false; reason: string; message: string }
        | null = null;
      let impersonatedTemplateUsed = false;

      if (isPitchLayout && docsTemplateFileId) {
        const copied = await attemptCopyDocFromTemplate({
          token: impersonatedToken,
          templateFileId: docsTemplateFileId,
          fileName: driveFileName,
          parentFolderId,
        });
        if (copied.ok) {
          impersonatedCreateResult = copied;
          impersonatedTemplateUsed = true;
        }
      }
      if (!impersonatedCreateResult?.ok) {
        impersonatedCreateResult = await attemptCreateDoc({
          token: impersonatedToken,
          fileName: driveFileName,
          parentFolderId,
        });
      }
      if (!impersonatedCreateResult?.ok) {
        const explained = explainDriveFileCreateFailure({
          reason: impersonatedCreateResult?.reason || "",
          message: impersonatedCreateResult?.message || "",
          parentFolderId,
        });
        impersonationErrors.push(`${subjectLabel}: ${explained}.`);
        continue;
      }

      createResult = impersonatedCreateResult;
      driveTemplateUsed = impersonatedTemplateUsed;
      folderShareWarning = localFolderShareWarning;
      activeToken = impersonatedToken;
      parentFolderIdForDoc = parentFolderId;
      break;
    }
  }

  /** Fall back to Shared Drive / service-account creation when delegated creation does not succeed. */
  if ((!createResult || !createResult.ok) && docsParentFolderId && fallbackToken) {
    const parentCheck = await verifyDriveParentFolder({
      token: fallbackToken,
      parentFolderId: docsParentFolderId,
      accessPrincipal: "the Chat service account",
    });
    if (!parentCheck.ok) {
      return { ok: false, error: parentCheck.error };
    }

    if (isPitchLayout && docsTemplateFileId) {
      const copied = await attemptCopyDocFromTemplate({
        token: fallbackToken,
        templateFileId: docsTemplateFileId,
        fileName: driveFileName,
        parentFolderId: docsParentFolderId,
      });
      if (copied.ok) {
        createResult = copied;
        driveTemplateUsed = true;
      }
    }
    if (!createResult?.ok) {
      createResult = await attemptCreateDoc({
        token: fallbackToken,
        fileName: driveFileName,
        parentFolderId: docsParentFolderId,
      });
    }
    if (createResult.ok) {
      activeToken = fallbackToken;
      parentFolderIdForDoc = docsParentFolderId;
    }
  }

  if ((!createResult || !createResult.ok) && canAttemptImpersonatedMyDrive) {
    const explicitParentRaw = normalizeWhitespace(
      process.env.GOOGLE_CHAT_DOCS_IMPERSONATION_PARENT_FOLDER_ID || "",
    );
    const explicitParent = explicitParentRaw ? sanitizeDriveFolderId(explicitParentRaw) : "";
    if (explicitParentRaw && !explicitParent) {
      return {
        ok: false,
        error:
          "**GOOGLE_CHAT_DOCS_IMPERSONATION_PARENT_FOLDER_ID** must be a **folder** id or `…/folders/…` URL, not a Google Doc link.",
      };
    }
    const delegatedFallback = normalizeWhitespace(process.env.GOOGLE_CHAT_DOCS_IMPERSONATION_SUBJECT || "")
      .toLowerCase();

    for (const subject of hasRequesterImpersonation ? impersonationSubjects.slice(1) : impersonationSubjects) {
      const subjectLabel =
        subject === requesterEmail ? `requestor ${subject}` : `delegated user ${subject}`;
      const impersonatedToken = await fetchGoogleAccessToken({
        credentials: impersonationCreds as NonNullable<typeof impersonationCreds>,
        scopes: docsScopes,
        subject,
      });
      if (!impersonatedToken) {
        impersonationErrors.push(`Could not obtain an access token for ${subjectLabel}.`);
        continue;
      }

      const parentFolderId =
        docsParentFolderId ||
        explicitParent ||
        (await findOrCreateMyDriveFolder({
          token: impersonatedToken,
          folderName: impersonationFolderName,
        }));

      if (!parentFolderId) {
        impersonationErrors.push(
          `${subjectLabel}: Could not find or create the Pitch Docs folder in Drive. Check domain-wide delegation and Drive API access.`,
        );
        continue;
      }

      let localFolderShareWarning = "";
      if (!docsParentFolderId) {
        const shareEmailsRaw =
          process.env.GOOGLE_CHAT_DOCS_IMPERSONATION_FOLDER_SHARE_EMAILS ||
          process.env.GOOGLE_CHAT_DOCS_IMPERSONATION_FOLDER_SHARE_EMAIL ||
          "";
        const shareEmails = shareEmailsRaw
          .split(/[,\n;]+/)
          .map((e) => normalizeWhitespace(e).toLowerCase())
          .filter(looksLikeEmailAddress);
        const explicitEditor = normalizeWhitespace(params.shareWithEmail || "").toLowerCase();
        const shareTargets = Array.from(
          new Set([
            ...shareEmails,
            ...(looksLikeEmailAddress(requesterEmail) ? [requesterEmail] : []),
            ...(looksLikeEmailAddress(explicitEditor) ? [explicitEditor] : []),
          ]),
        );

        const failedShares: string[] = [];
        for (const email of shareTargets) {
          const ok = await ensureDriveFolderSharedWithEmail({
            token: impersonatedToken,
            folderId: parentFolderId,
            email,
            role: "writer",
          });
          if (!ok) failedShares.push(email);
        }
        if (failedShares.length > 0) {
          localFolderShareWarning = `Could not auto-share the folder with: ${failedShares.join(", ")}. `;
        }
      }

      const impersonationParentCheck = await verifyDriveParentFolder({
        token: impersonatedToken,
        parentFolderId,
        accessPrincipal: subjectLabel,
      });
      if (!impersonationParentCheck.ok) {
        impersonationErrors.push(`${subjectLabel}: ${impersonationParentCheck.error}`);
        continue;
      }

      let impersonatedCreateResult:
        | { ok: true; id: string; url: string }
        | { ok: false; reason: string; message: string }
        | null = null;
      let impersonatedTemplateUsed = false;

      if (isPitchLayout && docsTemplateFileId) {
        const copied = await attemptCopyDocFromTemplate({
          token: impersonatedToken,
          templateFileId: docsTemplateFileId,
          fileName: driveFileName,
          parentFolderId,
        });
        if (copied.ok) {
          impersonatedCreateResult = copied;
          impersonatedTemplateUsed = true;
        }
      }
      if (!impersonatedCreateResult?.ok) {
        impersonatedCreateResult = await attemptCreateDoc({
          token: impersonatedToken,
          fileName: driveFileName,
          parentFolderId,
        });
      }
      if (!impersonatedCreateResult?.ok) {
        const explained = explainDriveFileCreateFailure({
          reason: impersonatedCreateResult?.reason || "",
          message: impersonatedCreateResult?.message || "",
          parentFolderId,
        });
        const fallbackSuffix =
          subject !== delegatedFallback && delegatedFallback
            ? ` Falling back to \`${delegatedFallback}\` may still succeed.`
            : "";
        impersonationErrors.push(`${subjectLabel}: ${explained}.${fallbackSuffix}`.trim());
        continue;
      }

      createResult = impersonatedCreateResult;
      driveTemplateUsed = impersonatedTemplateUsed;
      folderShareWarning = localFolderShareWarning;
      activeToken = impersonatedToken;
      parentFolderIdForDoc = parentFolderId;
      break;
    }
  }

  if (!createResult || !createResult.ok) {
    const reason = createResult?.reason || "";
    const msg = createResult?.message || "";
    const explained = explainDriveFileCreateFailure({
      reason,
      message: msg,
      parentFolderId: docsParentFolderId || undefined,
    });
    const saHint = chatServiceAccountEmailHint();
    const extraDetail = impersonationErrors.length > 0 ? ` ${impersonationErrors.join(" ")}` : "";
    return {
      ok: false,
      error:
        msg || reason
          ? `Could not create Google Doc: ${explained}${saHint}${extraDetail}`
          : `Could not create Google Doc. Verify credentials, folder IDs, and that the Drive + Docs APIs are enabled for the GCP project.${saHint}${extraDetail}`,
    };
  }

  if (!activeToken) {
    return { ok: false, error: "Internal error: missing active token after create." };
  }

  let warning = folderShareWarning;
  const subtitle = normalizeWhitespace(params.subtitle || "");

  const documentId = createResult.id;
  const documentUrl = createResult.url;

  const inserted = await insertMarkdownIntoDoc({
    token: activeToken,
    documentId,
    markdown: params.markdown,
    imageDimensions: params.imageDimensions,
    ...(driveTemplateUsed ? { driveTemplateUsed: true } : {}),
    ...(isPitchLayout
      ? {
          layout: {
            title: params.title,
            ...(subtitle ? { subtitle } : {}),
          },
        }
      : {}),
  });
  if (!inserted.ok) {
    warning = warning ? `${warning}${inserted.message}` : inserted.message;
  }

  const shareEmail = normalizeWhitespace(params.shareWithEmail || "");
  if (looksLikeEmailAddress(shareEmail)) {
    const shared = await shareDocWithUser({
      token: activeToken,
      documentId,
      email: shareEmail,
    });
    if (!shared && !warning) {
      warning = "Could not add the requested user as editor on the doc; share the link manually.";
    }
  }

  const parentFolderUrl = parentFolderIdForDoc ? driveFolderWebViewLink(parentFolderIdForDoc) : undefined;

  return {
    ok: true,
    url: documentUrl,
    documentId,
    ...(parentFolderUrl ? { parentFolderUrl } : {}),
    ...(warning ? { warning } : {}),
  };
}
