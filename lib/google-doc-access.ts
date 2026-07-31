import {
  looksLikeEmailAddress,
  parseServiceAccountJson,
  type GoogleServiceAccountCredentials,
} from "@/lib/google-service-account";

export type GoogleDocAccessCandidate = {
  label: string;
  subject?: string;
  credentials: GoogleServiceAccountCredentials;
  shareHint: string;
};

function normalizeWhitespace(value: string): string {
  return String(value ?? "").trim();
}

function normalizeEmail(value: string): string {
  return normalizeWhitespace(value).toLowerCase();
}

export function readChatServiceAccount(): GoogleServiceAccountCredentials | null {
  const raw = normalizeWhitespace(process.env.GOOGLE_CHAT_CREDENTIALS || "");
  return raw ? parseServiceAccountJson(raw) : null;
}

export function readDocsImpersonationServiceAccount(): GoogleServiceAccountCredentials | null {
  const raw = normalizeWhitespace(process.env.GOOGLE_CHAT_DOCS_IMPERSONATION_SERVICE_ACCOUNT_JSON || "");
  if (raw) return parseServiceAccountJson(raw);
  return readChatServiceAccount();
}

export function getGoogleDocImpersonationSubjects(requesterEmail?: string): string[] {
  const requested = normalizeEmail(requesterEmail || "");
  const fallback = normalizeEmail(process.env.GOOGLE_CHAT_DOCS_IMPERSONATION_SUBJECT || "");
  const subjects: string[] = [];

  if (looksLikeEmailAddress(requested)) subjects.push(requested);
  if (looksLikeEmailAddress(fallback) && fallback !== requested) subjects.push(fallback);

  return subjects;
}

export function buildGoogleDocAccessCandidates(params?: {
  requesterEmail?: string;
  delegatedFirst?: boolean;
}): {
  candidates: GoogleDocAccessCandidate[];
  setupError?: string;
} {
  const chatCreds = readChatServiceAccount();
  const impersonationCreds = readDocsImpersonationServiceAccount();
  const delegatedSubjects = impersonationCreds
    ? getGoogleDocImpersonationSubjects(params?.requesterEmail)
    : [];
  const requester = normalizeEmail(params?.requesterEmail || "");

  if (!chatCreds && !(impersonationCreds && delegatedSubjects.length > 0)) {
    return {
      candidates: [],
      setupError:
        "Missing Google credentials: set **GOOGLE_CHAT_CREDENTIALS** for Chat service-account access, and/or provide a domain-wide-delegation-capable service account via **GOOGLE_CHAT_DOCS_IMPERSONATION_SERVICE_ACCOUNT_JSON** or reuse **GOOGLE_CHAT_CREDENTIALS**, plus **GOOGLE_CHAT_DOCS_IMPERSONATION_SUBJECT** (or send from a Workspace user whose email is available to Google Chat) for delegated access.",
    };
  }

  const delegatedCandidates: GoogleDocAccessCandidate[] = delegatedSubjects.map((subject) => {
    const isRequester = subject === requester;
    return {
      label: isRequester ? `requestor ${subject}` : `delegated user ${subject}`,
      credentials: impersonationCreds as GoogleServiceAccountCredentials,
      subject,
      shareHint: isRequester
        ? `Ensure the requestor \`${subject}\` can open the doc.`
        : `Ensure the delegated user \`${subject}\` can open the doc.`,
    };
  });

  const chatCandidates: GoogleDocAccessCandidate[] = chatCreds
    ? [
        {
          label: "Chat service account",
          credentials: chatCreds,
          shareHint: `Share the doc with the Chat service account \`${chatCreds.clientEmail}\` if it is not already accessible.`,
        },
      ]
    : [];

  return {
    candidates: params?.delegatedFirst
      ? [...delegatedCandidates, ...chatCandidates]
      : [...chatCandidates, ...delegatedCandidates],
  };
}
