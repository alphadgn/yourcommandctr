import { describe, expect, it } from 'vitest'
import { prepareEmail } from './email-template'

describe('prepareEmail', () => {
  it('renders a visible, branded confirmation CTA and fallback link', () => {
    const result = prepareEmail(
      {
        subject: 'Confirm your signup',
        label: 'signup_confirmation',
        html: `
          <h2>Confirm your signup</h2>
          <p><a class="button" href="https://example.com/auth/v1/verify?token=abc&amp;type=signup">Confirm your email</a></p>
        `,
      },
      'auth_emails'
    )

    expect(result.actionUrl).toBe(
      'https://example.com/auth/v1/verify?token=abc&type=signup'
    )
    expect(result.html).toContain('AutoHub email template v1')
    expect(result.html).toContain('Confirm your email')
    expect(result.html).toContain('Confirm email')
    expect(result.html).toContain('bgcolor="#0ea5e9"')
    expect(result.html).toContain('color:#07111d !important')
    expect(result.html).toContain('Button not working?')
    expect(result.html).toContain(
      'href="https://example.com/auth/v1/verify?token=abc&amp;type=signup"'
    )
    expect(result.text).toContain(
      'Confirm email: https://example.com/auth/v1/verify?token=abc&type=signup'
    )
  })

  it('uses password-reset copy when the email purpose is recovery', () => {
    const result = prepareEmail(
      {
        subject: 'Account recovery',
        purpose: 'password_reset',
        action_url: 'https://app.example.com/reset-password#token=secret',
      },
      'auth_emails'
    )

    expect(result.html).toContain('Reset your password')
    expect(result.html).toContain('Reset password')
    expect(result.actionUrl).toBe(
      'https://app.example.com/reset-password#token=secret'
    )
  })

  it('keeps generic message copy while escaping untrusted HTML', () => {
    const result = prepareEmail({
      subject: '<img src=x onerror=alert(1)> Service update',
      text: 'Your title request is ready for review.',
    })

    expect(result.html).toContain(
      '&lt;img src=x onerror=alert(1)&gt; Service update'
    )
    expect(result.html).not.toContain('<img src=x')
    expect(result.html).toContain('Your title request is ready for review.')
    expect(result.actionUrl).toBeNull()
  })

  it('rejects unsafe links and chooses the actual action over unsubscribe', () => {
    const result = prepareEmail({
      subject: 'Verify your account',
      action_url: 'javascript:alert(1)',
      html: `
        <a href="https://example.com/unsubscribe">Unsubscribe</a>
        <a href="https://example.com/auth/v1/verify?token=safe">Verify account</a>
      `,
    })

    expect(result.actionUrl).toBe(
      'https://example.com/auth/v1/verify?token=safe'
    )
    expect(result.html).not.toContain('javascript:')
    expect(result.html).not.toContain('https://example.com/unsubscribe')
  })

  it('uses an explicit action URL even when the original HTML has a homepage link first', () => {
    const result = prepareEmail({
      subject: 'You have been outbid',
      actionUrl: 'https://app.example.com/auctions/42',
      html: `
        <a href="https://app.example.com">AutoHub</a>
        <p>Your bid is no longer winning.</p>
      `,
    })

    expect(result.actionUrl).toBe('https://app.example.com/auctions/42')
    expect(result.html).toContain('View auction')
    expect(result.text).toContain(
      'View auction: https://app.example.com/auctions/42'
    )
  })

  it('leaves invalid numeric entities harmless instead of failing the email', () => {
    const result = prepareEmail({
      subject: 'Account update',
      text: 'Reference &#99999999; is ready.',
    })

    expect(result.html).toContain('Reference &amp;#99999999; is ready.')
    expect(result.text).toContain('Reference &#99999999; is ready.')
  })

  it('prefers a specific transactional action over an earlier logo link', () => {
    const result = prepareEmail({
      subject: 'Invoice ready',
      html: `
        <a href="https://app.example.com">AutoHub</a>
        <p>Your invoice is ready.</p>
        <a href="https://app.example.com/invoices/42">Pay invoice</a>
      `,
    })

    expect(result.actionUrl).toBe('https://app.example.com/invoices/42')
    expect(result.html).toContain('href="https://app.example.com/invoices/42"')
  })

  it('preserves one-time auth codes when an email has no action link', () => {
    const result = prepareEmail(
      {
        subject: 'Your one-time verification code',
        text: 'Enter 482913 to finish signing in.',
      },
      'auth_emails'
    )

    expect(result.actionUrl).toBeNull()
    expect(result.html).toContain('Enter 482913 to finish signing in.')
    expect(result.text).toContain('Enter 482913 to finish signing in.')
  })
})
