import { CalendarDays, Eye, EyeOff, Heart, KeyRound, LockKeyhole, Mail, UsersRound } from 'lucide-react'
import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { ApiError, request } from '../../api/client'
import { Brand, Button, Field, Form, LanguageToggle, Notice, Panel } from '../../components/ui'
import { fieldValue, maxPasswordBytes, minRegistrationPasswordLength } from '../../lib/forms'
import { errorMessage, InputError, invalidPasswordMessage } from '../../lib/copy'
import { useI18n } from '../../lib/i18n'

type Mode = 'password' | 'code' | 'register' | 'oidc-register'
type Challenge = { id: string; email: string; retryAt: number }
type OIDCMethod = { name: string; start: string }

function removeAuthParam(key: string) {
  const url = new URL(location.href)
  url.searchParams.delete(key)
  history.replaceState(history.state, '', url)
}

function PasswordInput(props: ComponentProps<'input'>) {
  const { t } = useI18n()
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye

  return (
    <div className="password-input">
      <input {...props} type={visible ? 'text' : 'password'} />
      <Button
        className="password-toggle"
        variant="quiet"
        aria-label={visible ? t.auth.hidePassword : t.auth.showPassword}
        onClick={() => setVisible((current) => !current)}
      >
        <Icon size={16} aria-hidden="true" />
      </Button>
    </div>
  )
}

export function Auth({
  authenticate,
  connectionError,
  retry,
}: {
  authenticate: (path: `/api/auth/${string}`, body: object) => Promise<void>
  connectionError: string
  retry: () => void
}) {
  const { locale, t, toggleLocale } = useI18n()
  const [mode, setMode] = useState<Mode>(() =>
    new URLSearchParams(location.search).get('auth_step') === 'oidc_registration' ? 'oidc-register' : 'password',
  )
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [challenges, setChallenges] = useState<Partial<Record<'login' | 'register', Challenge>>>({})
  const [clock, setClock] = useState(Date.now)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [oidc, setOIDC] = useState<OIDCMethod | null>(null)
  const [oidcEmail, setOIDCEmail] = useState('')
  const emailInput = useRef<HTMLInputElement>(null)
  const oidcRegistration = mode === 'oidc-register'
  const registering = mode === 'register' || oidcRegistration
  const requiresCode = mode === 'code' || mode === 'register'
  const purpose = mode === 'register' ? 'register' : 'login'
  const normalizedEmail = email.trim().toLowerCase()
  const challenge = challenges[purpose]?.email === normalizedEmail ? challenges[purpose] : undefined
  const seconds = Math.max(0, Math.ceil(((challenge?.retryAt ?? 0) - clock) / 1000))

  useEffect(() => {
    if (!seconds) return
    const timer = window.setInterval(() => setClock(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [seconds > 0])

  useEffect(() => {
    let active = true
    void request<{ oidc: OIDCMethod | null }>('/api/auth/methods')
      .then((result) => {
        if (active) setOIDC(result.oidc)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const search = new URLSearchParams(location.search)
    const oauthError = search.get('auth_error')
    if (!oauthError) return
    setError(errorMessage(new ApiError(oauthError, 400)))
    removeAuthParam('auth_error')
  }, [])

  useEffect(() => {
    if (!oidcRegistration) return
    let active = true
    void request<{ email: string }>('/api/auth/oidc/register')
      .then(({ email }) => {
        if (active) setOIDCEmail(email)
      })
      .catch((failure) => {
        if (active) setError(errorMessage(failure))
      })
    return () => {
      active = false
    }
  }, [oidcRegistration])

  function switchMode(next: Mode) {
    if (oidcRegistration) removeAuthParam('auth_step')
    setMode(next)
    setCode('')
    setError('')
    setClock(Date.now())
  }

  async function run(operation: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await operation()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  function sendCode() {
    if (!emailInput.current?.reportValidity() || seconds) return
    void run(async () => {
      const result = await request<{ challenge: string; retryAfter: number }>('/api/auth/code', {
        email: normalizedEmail,
        purpose,
      })
      const now = Date.now()
      setClock(now)
      setChallenges((previous) => ({
        ...previous,
        [purpose]: { id: result.challenge, email: normalizedEmail, retryAt: now + result.retryAfter * 1000 },
      }))
    })
  }

  function submit(data: FormData) {
    void run(async () => {
      const password = fieldValue(data, 'password')
      const name = fieldValue(data, 'name').trim()
      if (
        registering &&
        (Array.from(password).length < minRegistrationPasswordLength ||
          new TextEncoder().encode(password).length > maxPasswordBytes)
      ) {
        throw new InputError(invalidPasswordMessage(locale))
      }
      if (registering && !name) throw new InputError(t.auth.missingName)
      if (oidcRegistration) {
        await authenticate('/api/auth/oidc/register', { name, password })
        removeAuthParam('auth_step')
        return
      }
      if (mode === 'password') return authenticate('/api/auth/password', { email: normalizedEmail, password })
      if (!challenge) throw new InputError(t.auth.missingCode)
      const verification = { email: normalizedEmail, challenge: challenge.id, code }
      if (mode === 'code') return authenticate('/api/auth/verify', verification)
      return authenticate('/api/auth/register', { ...verification, name, password })
    })
  }

  return (
    <div className="auth-layout">
      <header className="topbar auth-topbar">
        <div className="topbar-inner">
          <Brand />
          <div className="topbar-tools">
            <LanguageToggle onToggle={() => toggleLocale()} />
          </div>
        </div>
      </header>
      <main className="auth-main">
        <section className="auth-intro">
          <div className="auth-wordmark" aria-hidden="true">
            DateMe
          </div>
          <h1>
            {t.auth.headlineLine1}
            <br />
            {t.auth.headlineLine2}
          </h1>
          <p>{t.auth.subtitle}</p>
          <div className="calendar-art" aria-hidden="true">
            <div className="art-frame">
              <div className="art-header">
                <CalendarDays size={19} /> <i />
                <i />
                <i />
              </div>
              <div className="art-grid">
                {Array.from({ length: 28 }, (_, index) => (
                  <span
                    key={index}
                    className={
                      index === 17 ? 'art-selected' : index === 10 || index === 24 ? 'art-marked' : ''
                    }
                  >
                    {index === 17 && <Heart size={21} fill="currentColor" />}
                  </span>
                ))}
              </div>
            </div>
            <span className="art-spark art-spark--one" />
            <span className="art-spark art-spark--two" />
          </div>
          <div className="auth-features">
            <span>
              <CalendarDays size={16} />
              {t.auth.sharedCalendars}
            </span>
            <span>
              <UsersRound size={16} />
              {t.auth.mutualBookings}
            </span>
            <span>
              <LockKeyhole size={16} />
              {t.auth.perEventPrivacy}
            </span>
          </div>
        </section>
        <Panel className="auth-panel">
          <div className="auth-panel-title">
            <Mail size={20} aria-hidden="true" />
            <h2>
              {oidcRegistration
                ? t.auth.titleOidcRegister
                : registering
                  ? t.auth.titleRegister
                  : t.auth.titleSignin}
            </h2>
          </div>
          {oidcRegistration && oidcEmail && <p className="muted">{t.auth.oidcVerifiedHint}</p>}
          {oidcRegistration && !oidcEmail && !error && <p role="status">{t.auth.oidcChecking}</p>}
          {connectionError && (
            <Notice error>
              {connectionError}{' '}
              <Button variant="quiet" onClick={retry}>
                {t.auth.retryConnection}
              </Button>
            </Notice>
          )}
          {!oidcRegistration && oidc && (
            <>
              <Button
                className="oauth-button"
                disabled={busy}
                onClick={() => {
                  setBusy(true)
                  location.assign(oidc.start)
                }}
              >
                <KeyRound size={17} aria-hidden="true" />
                {t.auth.oidcContinue(oidc.name, registering)}
              </Button>
              <div className="auth-divider" aria-hidden="true">
                <span>{t.auth.dividerOr}</span>
              </div>
            </>
          )}
          <Form onSubmit={submit} busy={busy || (oidcRegistration && !oidcEmail)} error={error}>
            {registering && (
              <Field label={t.auth.nickname}>
                <input name="name" autoComplete="nickname" maxLength={40} required />
              </Field>
            )}
            <Field label={oidcRegistration ? t.auth.verifiedEmail : t.auth.email}>
              <input
                ref={emailInput}
                type="email"
                name="email"
                autoComplete="email"
                maxLength={254}
                placeholder="you@example.com"
                value={oidcRegistration ? oidcEmail : email}
                readOnly={oidcRegistration}
                onChange={(event) => {
                  setEmail(event.target.value)
                  setCode('')
                  setClock(Date.now())
                }}
                required
              />
            </Field>
            {mode !== 'code' && (
              <Field label={t.auth.password} hint={registering ? t.auth.passwordHint : undefined}>
                <PasswordInput
                  key={mode}
                  name="password"
                  autoComplete={registering ? 'new-password' : 'current-password'}
                  required
                />
              </Field>
            )}
            {requiresCode && (
              <>
                <div className="code-row">
                  <Field label={t.auth.emailCode}>
                    <input
                      name="code"
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      autoComplete="one-time-code"
                      required
                    />
                  </Field>
                  <Button disabled={seconds > 0} onClick={sendCode}>
                    {seconds ? t.auth.resendIn(seconds) : t.auth.sendCode}
                  </Button>
                </div>
                {challenge && (
                  <p className="muted" role="status">
                    {t.auth.codeSentStatus}
                  </p>
                )}
              </>
            )}
            <Button variant="primary" className="auth-submit" type="submit">
              {busy ? t.app.working : registering ? t.auth.submitRegister : t.auth.submitSignin}
            </Button>
          </Form>
          <div className="auth-switch">
            {registering ? (
              <span>{t.auth.hasAccount}</span>
            ) : (
              <Button
                variant="quiet"
                disabled={busy}
                onClick={() => switchMode(mode === 'password' ? 'code' : 'password')}
              >
                {mode === 'password' ? t.auth.useCodeLogin : t.auth.usePasswordLogin}
              </Button>
            )}
            <Button
              variant="quiet"
              disabled={busy}
              onClick={() => switchMode(registering ? 'password' : 'register')}
            >
              {registering ? t.auth.backToLogin : t.auth.createAccountLink}
            </Button>
          </div>
        </Panel>
      </main>
    </div>
  )
}
