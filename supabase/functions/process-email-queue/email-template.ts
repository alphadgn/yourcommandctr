type EmailPayload = Record<string, unknown>

interface EmailLink {
  url: string
  label: string
  score: number
}

interface EmailIntent {
  eyebrow: string
  title: string
  description: string
  ctaLabel: string
  preheader: string
  includeOriginalDetail: boolean
}

export interface PreparedEmail {
  html: string
  text: string
  actionUrl: string | null
}

const ACTION_FIELD_NAMES = [
  'action_url',
  'actionUrl',
  'confirmation_url',
  'confirmationUrl',
  'confirm_url',
  'confirmUrl',
  'verification_url',
  'verificationUrl',
  'magic_link',
  'magicLink',
  'recovery_url',
  'recoveryUrl',
  'reset_url',
  'resetUrl',
  'button_url',
  'buttonUrl',
  'cta_url',
  'ctaUrl',
] as const

const ACTION_WORDS =
  /\b(confirm|verify|activate|reset|recover|sign[\s-]?in|log[\s-]?in|continue|accept|join|view|open|complete|manage|review|auction|bid|pay|download|track|book|schedule|respond|reply|finish|start|explore)\b/i

const UNSUBSCRIBE_WORDS = /\b(unsubscribe|email preferences|opt[\s-]?out)\b/i

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function recordValue(value: unknown): EmailPayload | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as EmailPayload)
    : null
}

function decodeHtmlEntities(value: string): string {
  const namedEntities: Record<string, string> = {
    amp: '&',
    apos: "'",
    gt: '>',
    lt: '<',
    nbsp: ' ',
    quot: '"',
  }

  return value
    .replace(/&(#x[0-9a-f]+|#\d+|amp|apos|gt|lt|nbsp|quot);/gi, (entity, name: string) => {
      if (name.startsWith('#x') || name.startsWith('#X')) {
        const codePoint = Number.parseInt(name.slice(2), 16)
        return isValidCodePoint(codePoint) ? String.fromCodePoint(codePoint) : entity
      }
      if (name.startsWith('#')) {
        const codePoint = Number.parseInt(name.slice(1), 10)
        return isValidCodePoint(codePoint) ? String.fromCodePoint(codePoint) : entity
      }
      return namedEntities[name.toLowerCase()] ?? entity
    })
}

function isValidCodePoint(value: number): boolean {
  return (
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 0x10ffff &&
    (value < 0xd800 || value > 0xdfff)
  )
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function normalizeHttpUrl(value: string): string | null {
  const decoded = decodeHtmlEntities(value)
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .replace(/[),.;]+$/, '')

  try {
    const parsed = new URL(decoded)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? decoded : null
  } catch {
    return null
  }
}

function stripHtml(value: string): string {
  return decodeHtmlEntities(
    value
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(style|script|head)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<li\b[^>]*>/gi, '\n- ')
      .replace(/<\/(?:p|div|h[1-6]|li|tr|table|section)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function linksFromHtml(html: string): EmailLink[] {
  const links: EmailLink[] = []
  const anchorPattern =
    /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi

  for (const match of html.matchAll(anchorPattern)) {
    const url = normalizeHttpUrl(match[1] || match[2] || match[3] || '')
    if (!url) continue

    const label = stripHtml(match[4] || '') || 'Open link'
    const actionMatch = ACTION_WORDS.test(label) || /\/auth\/v1\/verify\b/i.test(url)
    const unsubscribeMatch = UNSUBSCRIBE_WORDS.test(label) || /unsubscribe/i.test(url)

    links.push({
      url,
      label,
      score: (actionMatch ? 20 : 0) + (/\/auth\/v1\/verify\b/i.test(url) ? 10 : 0) -
        (unsubscribeMatch ? 100 : 0),
    })
  }

  return links
}

function explicitActionUrl(payload: EmailPayload): string | null {
  const containers = [
    payload,
    recordValue(payload.email_data),
    recordValue(payload.data),
    recordValue(payload.template_data),
    recordValue(payload.metadata),
  ].filter((value): value is EmailPayload => Boolean(value))

  for (const container of containers) {
    for (const fieldName of ACTION_FIELD_NAMES) {
      const url = normalizeHttpUrl(stringValue(container[fieldName]))
      if (url) return url
    }
  }

  return null
}

function bareUrls(value: string): string[] {
  const matches = value.match(/https?:\/\/[^\s<>"']+/gi) ?? []
  return matches
    .map((match) => normalizeHttpUrl(match))
    .filter((url): url is string => Boolean(url))
}

function uniqueLinks(links: EmailLink[]): EmailLink[] {
  const seen = new Set<string>()
  return links.filter(({ url }) => {
    if (seen.has(url)) return false
    seen.add(url)
    return true
  })
}

function findLinks(payload: EmailPayload): {
  actionUrl: string | null
  secondaryLinks: EmailLink[]
} {
  const html = stringValue(payload.html)
  const text = stringValue(payload.text)
  const htmlLinks = linksFromHtml(html)
  const explicitUrl = explicitActionUrl(payload)

  const candidates = uniqueLinks([
    ...(explicitUrl ? [{ url: explicitUrl, label: 'Continue', score: 100 }] : []),
    ...htmlLinks,
    ...bareUrls(text).map((url) => ({
      url,
      label: 'Open link',
      score:
        (/\/auth\/v1\/verify\b/i.test(url) ? 20 : 0) -
        (/unsubscribe/i.test(url) ? 100 : 0),
    })),
  ])

  const action =
    candidates
      .filter(({ score }) => score >= 0)
      .sort((left, right) => right.score - left.score)[0] ?? null

  return {
    actionUrl: action?.url ?? null,
    secondaryLinks: candidates.filter(
      ({ url, score }) => url !== action?.url && score > -100
    ),
  }
}

function intentFor(payload: EmailPayload, queueName?: string): EmailIntent {
  const subject = stringValue(payload.subject)
  const descriptor = [
    subject,
    stringValue(payload.label),
    stringValue(payload.purpose),
    queueName,
  ]
    .join(' ')
    .toLowerCase()

  if (/\b(recovery|reset|forgot|password)\b/.test(descriptor)) {
    return {
      eyebrow: 'SECURE ACCOUNT ACTION',
      title: 'Reset your password',
      description:
        'We received a request to reset your AutoHub password. Use the secure button below to choose a new one.',
      ctaLabel: 'Reset password',
      preheader: 'Use this secure link to reset your AutoHub password.',
      includeOriginalDetail: false,
    }
  }

  if (/\b(magic|one[\s-]?time|passwordless)\b/.test(descriptor)) {
    return {
      eyebrow: 'SECURE SIGN IN',
      title: 'Sign in to AutoHub',
      description:
        'Your secure sign-in link is ready. Select the button below to continue to your account.',
      ctaLabel: 'Sign in securely',
      preheader: 'Your secure AutoHub sign-in link is ready.',
      includeOriginalDetail: false,
    }
  }

  if (/\b(invite|invitation|invited)\b/.test(descriptor)) {
    return {
      eyebrow: 'YOU ARE INVITED',
      title: 'Join AutoHub',
      description:
        'You have been invited to AutoHub. Accept the invitation to finish setting up your account.',
      ctaLabel: 'Accept invitation',
      preheader: 'Accept your invitation to AutoHub.',
      includeOriginalDetail: true,
    }
  }

  if (/\b(email[\s_-]?change|change.*email)\b/.test(descriptor)) {
    return {
      eyebrow: 'VERIFY YOUR EMAIL',
      title: 'Confirm your new email',
      description:
        'Confirm this email address to finish updating your AutoHub account.',
      ctaLabel: 'Confirm new email',
      preheader: 'Confirm your new email address for AutoHub.',
      includeOriginalDetail: false,
    }
  }

  if (
    /\b(signup|sign[\s_-]?up|confirmation|confirm|verification|verify|activate)\b/.test(
      descriptor
    )
  ) {
    return {
      eyebrow: 'WELCOME TO AUTOHUB',
      title: 'Confirm your email',
      description:
        'Thanks for creating an AutoHub account. Confirm your email address to get started.',
      ctaLabel: 'Confirm email',
      preheader: 'Confirm your email address to activate your AutoHub account.',
      includeOriginalDetail: false,
    }
  }

  if (/\b(auction|bid|outbid|vehicle)\b/.test(descriptor)) {
    return {
      eyebrow: 'AUCTION UPDATE',
      title: subject || 'Your auction update',
      description:
        'There is a new update waiting for you in AutoHub.',
      ctaLabel: 'View auction',
      preheader: subject || 'There is a new update on AutoHub.',
      includeOriginalDetail: true,
    }
  }

  if (queueName === 'auth_emails') {
    return {
      eyebrow: 'SECURE ACCOUNT ACTION',
      title: subject || 'Complete your account action',
      description:
        'Use the secure button below to continue with your AutoHub account.',
      ctaLabel: 'Continue securely',
      preheader: subject || 'Complete your secure AutoHub account action.',
      includeOriginalDetail: false,
    }
  }

  return {
    eyebrow: 'YOUR AUTO COMMAND CENTER',
    title: subject || 'A message from AutoHub',
    description: 'Here is the latest update from AutoHub.',
    ctaLabel: 'Open AutoHub',
    preheader: subject || 'You have a new message from AutoHub.',
    includeOriginalDetail: true,
  }
}

function sourceDetail(payload: EmailPayload, actionUrl: string | null): string {
  const source = stringValue(payload.text) || stripHtml(stringValue(payload.html))
  if (!source) return ''

  let detail = source
  if (actionUrl) detail = detail.split(actionUrl).join('')

  return detail
    .replace(/\bhttps?:\/\/\S+/gi, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function detailHtml(detail: string): string {
  if (!detail) return ''

  return detail
    .split(/\n{2,}/)
    .map(
      (paragraph) =>
        `<p style="Margin:0 0 16px 0;color:#aebbd0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;">${escapeHtml(
          paragraph
        ).replaceAll('\n', '<br>')}</p>`
    )
    .join('')
}

function secondaryLinksHtml(links: EmailLink[]): string {
  if (!links.length) return ''

  const renderedLinks = links
    .slice(0, 5)
    .map(
      ({ url, label }) =>
        `<tr>
          <td style="padding:4px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;">
            <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="color:#38bdf8;text-decoration:underline;">${escapeHtml(label)}</a>
          </td>
        </tr>`
    )
    .join('')

  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;Margin-top:8px;">
      <tr>
        <td style="padding:16px 0 4px 0;border-top:1px solid #293243;color:#7f8ca3;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;letter-spacing:0.08em;line-height:18px;text-transform:uppercase;">
          More information
        </td>
      </tr>
      ${renderedLinks}
    </table>`
}

function ctaHtml(actionUrl: string | null, label: string): string {
  if (!actionUrl) return ''

  const safeUrl = escapeHtml(actionUrl)
  const safeLabel = escapeHtml(label)

  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:separate;Margin:26px 0 22px 0;width:100%;">
      <tr>
        <td align="center" bgcolor="#0ea5e9" style="background-color:#0ea5e9;border:1px solid #38bdf8;border-radius:10px;padding:0;text-align:center;">
          <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" aria-label="${safeLabel}" style="background-color:#0ea5e9;border-radius:10px;color:#07111d !important;display:block;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:700;line-height:20px;padding:15px 24px;text-align:center;text-decoration:none;">
            <font color="#07111d">${safeLabel} &nbsp;&rarr;</font>
          </a>
        </td>
      </tr>
    </table>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;">
      <tr>
        <td bgcolor="#182231" style="background-color:#182231;border:1px solid #293243;border-radius:8px;padding:14px 16px;">
          <p style="Margin:0 0 6px 0;color:#aebbd0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;">
            Button not working? Copy and paste this secure link into your browser:
          </p>
          <p style="Margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;overflow-wrap:anywhere;word-break:break-all;">
            <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="color:#38bdf8;text-decoration:underline;word-break:break-all;">${safeUrl}</a>
          </p>
        </td>
      </tr>
    </table>`
}

function plainTextEmail(
  intent: EmailIntent,
  detail: string,
  actionUrl: string | null,
  secondaryLinks: EmailLink[]
): string {
  const sections = [
    'AutoHub — Your Auto Command Center',
    intent.title,
    intent.description,
  ]

  if (intent.includeOriginalDetail && detail) sections.push(detail)
  if (actionUrl) sections.push(`${intent.ctaLabel}: ${actionUrl}`)
  if (secondaryLinks.length) {
    sections.push(
      `More information:\n${secondaryLinks
        .slice(0, 5)
        .map(({ label, url }) => `${label}: ${url}`)
        .join('\n')}`
    )
  }

  sections.push(
    "If you didn't request this email, you can safely ignore it. AutoHub will never ask for your password by email."
  )

  return sections.filter(Boolean).join('\n\n')
}

/**
 * Converts queued email content into one consistent, email-client-safe AutoHub
 * layout. No incoming HTML is injected into the result: copy and URLs are
 * escaped, and only absolute HTTP(S) links are accepted.
 */
export function prepareEmail(
  payload: EmailPayload,
  queueName?: string
): PreparedEmail {
  const intent = intentFor(payload, queueName)
  const { actionUrl, secondaryLinks } = findLinks(payload)
  const detail = sourceDetail(payload, actionUrl)
  // Token/OTP-style auth emails do not always contain a link. Preserve their
  // sanitized body so the one-time code can never disappear during branding.
  const includeDetail = intent.includeOriginalDetail || !actionUrl
  const renderedDetail =
    includeDetail && detail ? detailHtml(detail) : ''
  const safeTitle = escapeHtml(intent.title)
  const safeDescription = escapeHtml(intent.description)
  const safePreheader = escapeHtml(intent.preheader)

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="x-apple-disable-message-reformatting">
    <meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no">
    <title>${safeTitle}</title>
    <!--[if mso]>
    <style>table,td,p,a { font-family: Arial, Helvetica, sans-serif !important; }</style>
    <![endif]-->
  </head>
  <body bgcolor="#0d121c" style="Margin:0;padding:0;background-color:#0d121c;color:#e7edf7;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
    <!-- AutoHub email template v1 -->
    <div style="display:none;font-size:1px;color:#0d121c;line-height:1px;font-family:Arial,Helvetica,sans-serif;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">
      ${safePreheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#0d121c" style="background-color:#0d121c;border-collapse:collapse;width:100%;">
      <tr>
        <td align="center" style="padding:28px 12px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;max-width:600px;width:100%;">
            <tr>
              <td style="padding:0 8px 18px 8px;">
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;">
                  <tr>
                    <td width="42" height="42" align="center" valign="middle" bgcolor="#0ea5e9" style="background-color:#0ea5e9;border-radius:10px;color:#07111d;font-family:Arial,Helvetica,sans-serif;font-size:22px;font-weight:800;line-height:42px;text-align:center;">
                      <font color="#07111d">A</font>
                    </td>
                    <td style="padding-left:12px;color:#f1f5f9;font-family:Arial,Helvetica,sans-serif;font-size:25px;font-weight:800;line-height:30px;">
                      Auto<span style="color:#38bdf8;">Hub</span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td bgcolor="#121925" style="background-color:#121925;border:1px solid #293243;border-radius:14px;box-shadow:0 12px 30px rgba(0,0,0,0.24);overflow:hidden;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;width:100%;">
                  <tr>
                    <td height="5" bgcolor="#0ea5e9" style="background-color:#0ea5e9;font-size:0;line-height:5px;">&nbsp;</td>
                  </tr>
                  <tr>
                    <td style="padding:38px 38px 34px 38px;">
                      <p style="Margin:0 0 12px 0;color:#38bdf8;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;letter-spacing:0.12em;line-height:18px;text-transform:uppercase;">
                        ${escapeHtml(intent.eyebrow)}
                      </p>
                      <h1 style="Margin:0 0 14px 0;color:#f1f5f9;font-family:Arial,Helvetica,sans-serif;font-size:30px;font-weight:800;letter-spacing:-0.02em;line-height:36px;">
                        ${safeTitle}
                      </h1>
                      <p style="Margin:0 0 16px 0;color:#aebbd0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;">
                        ${safeDescription}
                      </p>
                      ${renderedDetail}
                      ${ctaHtml(actionUrl, intent.ctaLabel)}
                      ${secondaryLinksHtml(secondaryLinks)}
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;Margin-top:24px;">
                        <tr>
                          <td style="padding-top:20px;border-top:1px solid #293243;color:#7f8ca3;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:19px;">
                            If you didn&rsquo;t request this email, you can safely ignore it. AutoHub will never ask for your password by email.
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:20px 16px 0 16px;color:#68758b;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:19px;text-align:center;">
                AutoHub &nbsp;&bull;&nbsp; Your Auto Command Center<br>
                Automotive services, live auctions, and trusted dealers.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`

  return {
    html,
    text: plainTextEmail(
      { ...intent, includeOriginalDetail: includeDetail },
      detail,
      actionUrl,
      secondaryLinks
    ),
    actionUrl,
  }
}
