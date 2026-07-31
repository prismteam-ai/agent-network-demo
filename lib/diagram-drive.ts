/**
 * Upload a rendered diagram (PNG) to Google Drive and return shareable URLs.
 *
 * Uses the same auth pattern as Google Docs/Slides: tries access candidates
 * in order (delegated impersonation first, then Chat service account).
 * Uploads to the docs parent folder if GOOGLE_CHAT_DOCS_PARENT_FOLDER_ID
 * is set, otherwise to the service account's root Drive.
 */

import {
  fetchGoogleAccessToken,
  looksLikeEmailAddress,
} from "@/lib/google-service-account";
import { buildGoogleDocAccessCandidates } from "@/lib/google-doc-access";

const DRIVE_SCOPES = ["https://www.googleapis.com/auth/drive"];

function normalizeWhitespace(value: string): string {
  return String(value ?? "").trim();
}

function sanitizeDriveFolderId(raw: string): string {
  const s = normalizeWhitespace(raw).replace(/^['"]+|['"]+$/g, "");
  if (!s) return "";
  const m =
    s.match(/\/folders\/([a-zA-Z0-9_-]+)/) ||
    s.match(/\/drive\/u\/\d+\/folders\/([a-zA-Z0-9_-]+)/);
  if (m) return m[1];
  if (/\/document\//i.test(s)) return "";
  const openId = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (openId) return openId[1];
  return s;
}

function resolveOutputFolderId(): string {
  const raw = normalizeWhitespace(
    process.env.GOOGLE_CHAT_DOCS_PARENT_FOLDER_ID || "",
  );
  return raw ? sanitizeDriveFolderId(raw) : "";
}

export type UploadDiagramParams = {
  imageBuffer: Buffer;
  fileName: string;
  mimeType: string;
  requesterEmail?: string;
  shareWithEmail?: string;
  /**
   * Explicit destination folder. When provided it overrides the default docs
   * parent folder (pass "" to force the account root). Omit to use the default.
   */
  parentFolderId?: string;
};

export type CreateDriveFolderResult =
  | { ok: true; folderId: string; webViewLink: string }
  | { ok: false; error: string };

export type UploadDiagramResult =
  | {
      ok: true;
      fileId: string;
      webViewLink: string;
      directImageUrl: string;
    }
  | { ok: false; error: string };

export type DownloadDriveResult =
  | { ok: true; bytes: Buffer; contentType: string }
  | { ok: false; error: string };

/** Download a Drive file's bytes (e.g. the thumbnail) via the service account. */
export async function downloadDriveFile(params: {
  fileId: string;
  requesterEmail?: string;
}): Promise<DownloadDriveResult> {
  const { candidates, setupError } = buildGoogleDocAccessCandidates({
    requesterEmail: params.requesterEmail,
    delegatedFirst: true,
  });
  if (setupError || candidates.length === 0) {
    return { ok: false, error: setupError || "No Google credentials configured for Drive." };
  }

  const errors: string[] = [];
  for (const candidate of candidates) {
    const token = await fetchGoogleAccessToken({
      credentials: candidate.credentials,
      scopes: DRIVE_SCOPES,
      subject: candidate.subject,
    });
    if (!token) {
      errors.push(`${candidate.label}: token acquisition failed`);
      continue;
    }
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${params.fileId}?alt=media&supportsAllDrives=true`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!res.ok) {
      errors.push(`${candidate.label}: ${res.status}`);
      continue;
    }
    const contentType = res.headers.get("content-type") || "image/png";
    const bytes = Buffer.from(await res.arrayBuffer());
    return { ok: true, bytes, contentType };
  }
  return { ok: false, error: `Could not download Drive file: ${errors.join("; ")}` };
}

/**
 * Create a Drive folder (under the docs parent folder when configured) and make
 * it publicly readable. Used to group a set of thumbnails (one per placement)
 * into a single shareable folder.
 */
export async function createDriveFolder(params: {
  name: string;
  requesterEmail?: string;
  shareWithEmail?: string;
}): Promise<CreateDriveFolderResult> {
  const { candidates, setupError } = buildGoogleDocAccessCandidates({
    requesterEmail: params.requesterEmail,
    delegatedFirst: true,
  });
  if (setupError || candidates.length === 0) {
    return {
      ok: false,
      error:
        setupError ||
        "No Google credentials configured for Drive. Set GOOGLE_CHAT_CREDENTIALS.",
    };
  }

  const parent = resolveOutputFolderId();
  const errors: string[] = [];
  for (const candidate of candidates) {
    const token = await fetchGoogleAccessToken({
      credentials: candidate.credentials,
      scopes: DRIVE_SCOPES,
      subject: candidate.subject,
    });
    if (!token) {
      errors.push(`${candidate.label}: token acquisition failed`);
      continue;
    }
    const metadata: Record<string, unknown> = {
      name: params.name,
      mimeType: "application/vnd.google-apps.folder",
    };
    if (parent) metadata.parents = [parent];
    const res = await fetch(
      "https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,webViewLink",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(metadata),
      },
    );
    if (!res.ok) {
      errors.push(`${candidate.label}: HTTP ${res.status}`);
      continue;
    }
    const file = (await res.json()) as { id?: string; webViewLink?: string };
    const folderId = file.id ?? "";
    if (!folderId) {
      errors.push(`${candidate.label}: folder created but no id returned`);
      continue;
    }
    await makeFilePubliclyReadable(token, folderId);
    if (params.shareWithEmail && looksLikeEmailAddress(params.shareWithEmail)) {
      await shareFileWithUser(token, folderId, params.shareWithEmail);
    }
    const webViewLink =
      file.webViewLink || `https://drive.google.com/drive/folders/${folderId}`;
    return { ok: true, folderId, webViewLink };
  }
  return { ok: false, error: `Could not create Drive folder: ${errors.join("; ")}` };
}

export async function uploadDiagramToDrive(
  params: UploadDiagramParams,
): Promise<UploadDiagramResult> {
  const { imageBuffer, fileName, mimeType, requesterEmail, shareWithEmail } =
    params;

  const { candidates, setupError } = buildGoogleDocAccessCandidates({
    requesterEmail,
    delegatedFirst: true,
  });

  if (setupError || candidates.length === 0) {
    return {
      ok: false,
      error:
        setupError ||
        "No Google credentials configured for Drive upload. Set GOOGLE_CHAT_CREDENTIALS.",
    };
  }

  const folderId =
    params.parentFolderId !== undefined
      ? params.parentFolderId
      : resolveOutputFolderId();

  const errors: string[] = [];

  for (const candidate of candidates) {
    const token = await fetchGoogleAccessToken({
      credentials: candidate.credentials,
      scopes: DRIVE_SCOPES,
      subject: candidate.subject,
    });
    if (!token) {
      const detail = `${candidate.label}: token acquisition failed`;
      console.warn(`[diagram-drive] ${detail}`);
      errors.push(detail);
      continue;
    }

    const result = await attemptUpload({
      token,
      imageBuffer,
      fileName,
      mimeType,
      folderId,
      shareWithEmail,
    });
    if (result.ok) return result;

    const detail = `${candidate.label}: ${result.error}`;
    console.warn(`[diagram-drive] ${detail}`);
    errors.push(detail);
  }

  return {
    ok: false,
    error: `Could not upload diagram to Google Drive. Tried ${candidates.length} candidate(s): ${errors.join("; ")}`,
  };
}

async function attemptUpload(params: {
  token: string;
  imageBuffer: Buffer;
  fileName: string;
  mimeType: string;
  folderId: string;
  shareWithEmail?: string;
}): Promise<UploadDiagramResult> {
  const { token, imageBuffer, fileName, mimeType, folderId, shareWithEmail } =
    params;

  const metadata: Record<string, unknown> = {
    name: fileName,
    mimeType,
  };
  if (folderId) {
    metadata.parents = [folderId];
  }

  const boundary = "----DiagramUploadBoundary";
  const metadataJson = JSON.stringify(metadata);

  const bodyParts = [
    `--${boundary}\r\n`,
    "Content-Type: application/json; charset=UTF-8\r\n\r\n",
    metadataJson,
    `\r\n--${boundary}\r\n`,
    `Content-Type: ${mimeType}\r\n`,
    "Content-Transfer-Encoding: base64\r\n\r\n",
    imageBuffer.toString("base64"),
    `\r\n--${boundary}--`,
  ].join("");

  const uploadRes = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: bodyParts,
    },
  );

  if (!uploadRes.ok) {
    const errBody = await uploadRes.text().catch(() => "");
    console.warn(
      `[diagram-drive] upload failed: ${uploadRes.status}`,
      errBody.slice(0, 400),
    );
    return {
      ok: false,
      error: `Drive upload failed: HTTP ${uploadRes.status}`,
    };
  }

  const file = (await uploadRes.json()) as {
    id?: string;
    webViewLink?: string;
  };
  const fileId = file.id ?? "";
  if (!fileId) {
    return { ok: false, error: "Drive upload succeeded but returned no file id." };
  }

  await makeFilePubliclyReadable(token, fileId);

  if (shareWithEmail && looksLikeEmailAddress(shareWithEmail)) {
    await shareFileWithUser(token, fileId, shareWithEmail);
  }

  const webViewLink =
    file.webViewLink || `https://drive.google.com/file/d/${fileId}/view`;
  const directImageUrl = `https://drive.google.com/uc?export=view&id=${fileId}`;

  return { ok: true, fileId, webViewLink, directImageUrl };
}

async function makeFilePubliclyReadable(
  token: string,
  fileId: string,
): Promise<void> {
  try {
    await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}/permissions?supportsAllDrives=true&sendNotificationEmail=false`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ role: "reader", type: "anyone" }),
      },
    );
  } catch {
    console.warn(`[diagram-drive] could not set public read on ${fileId}`);
  }
}

async function shareFileWithUser(
  token: string,
  fileId: string,
  email: string,
): Promise<void> {
  try {
    await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}/permissions?supportsAllDrives=true&sendNotificationEmail=false`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          role: "writer",
          type: "user",
          emailAddress: email,
        }),
      },
    );
  } catch {
    console.warn(`[diagram-drive] could not share ${fileId} with ${email}`);
  }
}

/**
 * Delete diagram staging files from Drive after they've been embedded in a doc.
 * Failures are logged but never propagated — cleanup is best-effort.
 */
export async function deleteDriveFiles(params: {
  fileIds: string[];
  requesterEmail?: string;
}): Promise<void> {
  if (params.fileIds.length === 0) return;

  const { candidates } = buildGoogleDocAccessCandidates({
    requesterEmail: params.requesterEmail,
    delegatedFirst: true,
  });

  let token: string | null = null;
  for (const c of candidates) {
    token = await fetchGoogleAccessToken({
      credentials: c.credentials,
      scopes: DRIVE_SCOPES,
      subject: c.subject,
    });
    if (token) break;
  }
  if (!token) {
    console.warn("[diagram-drive] cleanup skipped — no valid token");
    return;
  }

  const settled = await Promise.allSettled(
    params.fileIds.map(async (fileId) => {
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}?supportsAllDrives=true`,
        { method: "DELETE", headers: { Authorization: `Bearer ${token}` } },
      );
      if (!res.ok && res.status !== 404) {
        console.warn(`[diagram-drive] cleanup failed for ${fileId}: ${res.status}`);
      }
    }),
  );

  const deleted = settled.filter((s) => s.status === "fulfilled").length;
  console.log(`[diagram-drive] cleanup: ${deleted}/${params.fileIds.length} staging files deleted`);
}
