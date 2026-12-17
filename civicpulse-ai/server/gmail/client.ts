export interface GmailMessageRaw {
  gmailMessageId: string;
  threadId: string;
  sender: string;
  subject: string;
  bodyText: string;
  receivedAt: string;
}

export interface GmailProfile {
  emailAddress: string;
  messagesTotal: number;
  threadsTotal: number;
}

interface GmailPart {
  mimeType?: string;
  body?: { data?: string; size?: number };
  parts?: GmailPart[];
}

interface GmailMessageResponse {
  id: string;
  threadId?: string;
  internalDate?: string;
  snippet?: string;
  payload?: GmailPart & {
    headers?: Array<{ name?: string; value?: string }>;
  };
}

function decodeBase64Url(data: string): string {
  const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64').toString('utf8');
}

function stripHtmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

function extractBodyFromPayload(part?: GmailPart): { plain: string; html: string } {
  if (!part) return { plain: '', html: '' };
  let plain = '';
  let html = '';

  if (part.mimeType === 'text/plain' && part.body?.data) {
    plain += decodeBase64Url(part.body.data) + '\n';
  } else if (part.mimeType === 'text/html' && part.body?.data) {
    html += decodeBase64Url(part.body.data) + '\n';
  }

  if (Array.isArray(part.parts)) {
    for (const child of part.parts) {
      const sub = extractBodyFromPayload(child);
      if (sub.plain) plain += sub.plain;
      if (sub.html) html += sub.html;
    }
  }
  return { plain: plain.trim(), html: html.trim() };
}

function getHeader(
  headers: Array<{ name?: string; value?: string }> | undefined,
  target: string
): string {
  if (!headers) return '';
  const lower = target.toLowerCase();
  const found = headers.find((h) => h.name?.toLowerCase() === lower);
  return (found?.value || '').trim();
}

export class GmailApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function gmailFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    let detail = `Gmail API error (${res.status})`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string; status?: string } };
      if (errJson.error?.message) {
        detail = errJson.error.message;
      }
    } catch {
      // ignore non-json body
    }
    throw new GmailApiError(res.status, detail);
  }

  return (await res.json()) as T;
}

export async function getGmailProfile(accessToken: string): Promise<GmailProfile> {
  return gmailFetch<GmailProfile>(
    'https://gmail.googleapis.com/gmail/v1/users/me/profile',
    accessToken
  );
}

export async function syncGmailMessages(params: {
  accessToken: string;
  query?: string;
  maxResults?: number;
  existingIds: Set<string>;
}): Promise<{
  profile: GmailProfile;
  newMessages: GmailMessageRaw[];
  skippedDuplicates: number;
  totalListed: number;
}> {
  const profile = await getGmailProfile(params.accessToken);
  const maxResults = Math.min(25, Math.max(1, params.maxResults || 15));
  const searchParams = new URLSearchParams({
    maxResults: String(maxResults),
  });
  const q = (params.query || '').trim();
  if (q) {
    searchParams.set('q', q);
  }

  const listData = await gmailFetch<{ messages?: Array<{ id: string; threadId: string }> }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${searchParams.toString()}`,
    params.accessToken
  );

  const refs = listData.messages || [];
  let skippedDuplicates = 0;
  const toFetch = refs.filter((m) => {
    if (params.existingIds.has(m.id)) {
      skippedDuplicates += 1;
      return false;
    }
    return true;
  });

  const newMessages: GmailMessageRaw[] = [];
  for (const ref of toFetch) {
    const full = await gmailFetch<GmailMessageResponse>(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(ref.id)}?format=full`,
      params.accessToken
    );

    const headers = full.payload?.headers;
    const subject = getHeader(headers, 'Subject') || '(No Subject)';
    const sender = getHeader(headers, 'From') || 'Unknown Sender';
    const rawDate = getHeader(headers, 'Date');
    let receivedAt = new Date().toISOString();
    if (full.internalDate && !Number.isNaN(Number(full.internalDate))) {
      receivedAt = new Date(Number(full.internalDate)).toISOString();
    } else if (rawDate && !Number.isNaN(Date.parse(rawDate))) {
      receivedAt = new Date(rawDate).toISOString();
    }

    const { plain, html } = extractBodyFromPayload(full.payload);
    const bodyText = (plain || (html ? stripHtmlToPlainText(html) : '') || full.snippet || '')
      .slice(0, 18000)
      .trim();

    newMessages.push({
      gmailMessageId: full.id,
      threadId: full.threadId || ref.threadId || '',
      sender: sender.slice(0, 250),
      subject: subject.slice(0, 290),
      bodyText: bodyText || '(Empty message body)',
      receivedAt,
    });
  }

  return {
    profile,
    newMessages,
    skippedDuplicates,
    totalListed: refs.length,
  };
}

export async function sendGmailMessage(params: {
  accessToken: string;
  to: string;
  subject: string;
  bodyText: string;
}): Promise<{ id: string; threadId: string }> {
  // Sanitize header fields to prevent CRLF header injection
  const cleanTo = params.to.replace(/[\r\n]/g, '').trim();
  const cleanSubject = params.subject.replace(/[\r\n]/g, ' ').trim();

  if (!cleanTo || !cleanTo.includes('@')) {
    throw new GmailApiError(400, 'Invalid destination email address.');
  }

  const rfc2822 = [
    `To: ${cleanTo}`,
    `Subject: ${cleanSubject}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'MIME-Version: 1.0',
    '',
    params.bodyText,
  ].join('\r\n');

  const raw = Buffer.from(rfc2822, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  return gmailFetch<{ id: string; threadId: string }>(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    params.accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw }),
    }
  );
}
