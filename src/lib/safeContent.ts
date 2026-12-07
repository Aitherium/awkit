/**
 * Safe HTML, URL, and Markdown helpers for shared awkit panels.
 *
 * Defense-in-depth utilities to neutralize Stored XSS (MailPanel) and
 * Prompt-Injection-to-XSS (ChatPanel).
 */

/** DOMPurify configuration for untrusted HTML email bodies. */
export const EMAIL_PURIFY_CONFIG: {
  USE_PROFILES: { html: boolean }
  FORBID_TAGS: string[]
  FORBID_ATTR: string[]
} = {
  USE_PROFILES: { html: true },
  FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'base', 'meta', 'link', 'style'],
  FORBID_ATTR: ['srcdoc', 'formaction'],
}

/** Escape all HTML metacharacters so untrusted text cannot introduce tags or attributes. */
export function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Restrict URLs (e.g. attachment download_url or markdown links) to safe
 * http:, https:, or relative URLs. Rejects javascript:, data:, vbscript:,
 * protocol-relative (//), and control-character obfuscated URLs.
 */
export function sanitizeUrl(raw: string | null | undefined, fallback = '#'): string {
  if (typeof raw !== 'string') return fallback
  const trimmed = raw.trim()
  if (!trimmed) return fallback

  // Reject any ASCII control characters (prevents tab/newline scheme smuggling)
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return fallback

  // Reject protocol-relative or backslash-prefixed URLs
  if (trimmed.startsWith('//') || trimmed.startsWith('\\')) return fallback

  // Explicitly allow safe relative URL prefixes (/, ./, ../, ?, #)
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../') ||
    trimmed.startsWith('?') ||
    trimmed.startsWith('#')
  ) {
    return trimmed
  }

  // Strip whitespace when probing for a URL scheme (RFC 3986)
  const compact = trimmed.replace(/\s+/g, '')
  const schemeMatch = compact.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/)
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase()
    if (scheme !== 'http' && scheme !== 'https') {
      return fallback
    }
    try {
      const parsed = new URL(trimmed)
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return trimmed
      }
      return fallback
    } catch {
      return fallback
    }
  }

  // Relative path without a leading slash: ensure no colon appears before the
  // first path/query/fragment delimiter (prevents malformed scheme tricks).
  const firstDelim = trimmed.search(/[/?#]/)
  const firstSegment = firstDelim === -1 ? trimmed : trimmed.slice(0, firstDelim)
  if (firstSegment.includes(':')) return fallback

  return trimmed
}

/**
 * Render simple chat markdown safely:
 * 1. HTML-escapes all untrusted text FIRST so raw HTML tags/event handlers
 *    cannot survive into dangerouslySetInnerHTML.
 * 2. Applies markdown formatting transforms, rejecting unsafe link schemes
 *    (such as javascript: or data:).
 */
export function formatMarkdown(text: string): string {
  const escaped = escapeHtml(text)
  return escaped
    // Markdown links: [label](url) -> allow only safe http(s)/relative URLs
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_match, label: string, rawHref: string) => {
      const decodedHref = rawHref
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
      const safe = sanitizeUrl(decodedHref, '')
      if (!safe) {
        return label
      }
      return `<a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">${label}</a>`
    })
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(
      /`(.*?)`/g,
      '<code style="background:var(--bg-elevated);padding:0.1em 0.3em;border-radius:3px;font-size:0.85em">$1</code>',
    )
    .replace(/^- (.*)/gm, '<li style="margin-left:1rem">$1</li>')
    .replace(/^(\d+)\. (.*)/gm, '<li style="margin-left:1rem">$2</li>')
    .replace(/\n\n/g, '<br/><br/>')
    .replace(/\n/g, '<br/>')
}
