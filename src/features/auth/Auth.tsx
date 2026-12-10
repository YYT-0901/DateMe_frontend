import { CalendarDays, Eye, EyeOff, Heart, KeyRound, LockKeyhole, Mail, UsersRound } from 'lucide-react'
import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { ApiError, request } from '../../api/client'
import { Brand, Button, DownloadAppLink, Field, Form, Notice, Panel } from '../../components/ui'
import { fieldValue, maxPasswordBytes, minRegistrationPasswordLength } from '../../lib/forms'
import { errorMessage, InputError, invalidPasswordMessage } from '../../lib/copy'

type Mode = 'password' | 'code' | 'register' | 'oidc-register'
type Challenge = { id: string; email: string; retryAt: number }
type OIDCMethod = { name: string; start: string }

function removeAuthParam(key: string) {
  const url = new URL(location.href)
  url.searchParams.delete(key)
  history.replaceState(history.state, '', url)
}

function PasswordInput(props: ComponentProps<'input'>) {
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye

  return (
    <div className="password-input">
      <input {...props} type={visible ? 'text' : 'password'} />
      <Button
        className="password-toggle"
        variant="quiet"
        aria-label={visible ? '隐藏密码' : '显示密码'}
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
        throw new InputError(invalidPasswordMessage)
      }
      if (registering && !name) throw new InputError('请填写昵称。')
      if (oidcRegistration) {
        await authenticate('/api/auth/oidc/register', { name, password })
        removeAuthParam('auth_step')
        return
      }
      if (mode === 'password') return authenticate('/api/auth/password', { email: normalizedEmail, password })
      const trimmedCode = code.trim()
      if (!challenge && trimmedCode.length !== 4) throw new InputError('请先获取这个邮箱对应的验证码。')
      const verification = { email: normalizedEmail, challenge: challenge?.id ?? '', code: trimmedCode }
      if (mode === 'code') return authenticate('/api/auth/verify', verification)
      return authenticate('/api/auth/register', { ...verification, name, password })
    })
  }

  return (
    <div className="auth-layout">
      <header className="topbar auth-topbar">
        <div className="topbar-inner">
          <Brand />
          <DownloadAppLink />
        </div>
      </header>
      <main className="auth-main">
        <section className="auth-intro">
          <div className="auth-wordmark" aria-hidden="true">
            DateMe
          </div>
          <h1>
            把时间留给
            <br />
            想见的人。
          </h1>
          <p>共享忙闲，发出邀约，在彼此都有空的时候见面。</p>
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
              共享日历
            </span>
            <span>
              <UsersRound size={16} />
              双向预约
            </span>
            <span>
              <LockKeyhole size={16} />
              独立权限
            </span>
          </div>
        </section>
        <Panel className="auth-panel">
          <div className="auth-panel-title">
            <Mail size={20} aria-hidden="true" />
            <h2>{oidcRegistration ? '完成注册' : registering ? '注册 DateMe' : '登录 DateMe'}</h2>
          </div>
          {oidcRegistration && oidcEmail && <p className="muted">邮箱已验证。请设置昵称和 DateMe 密码。</p>}
          {oidcRegistration && !oidcEmail && !error && <p role="status">正在确认已验证的邮箱…</p>}
          {connectionError && (
            <Notice error>
              {connectionError}{' '}
              <Button variant="quiet" onClick={retry}>
                重试连接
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
                使用 {oidc.name} {registering ? '注册' : '登录或注册'}
              </Button>
              <div className="auth-divider" aria-hidden="true">
                <span>或</span>
              </div>
            </>
          )}
          <Form onSubmit={submit} busy={busy || (oidcRegistration && !oidcEmail)} error={error}>
            {registering && (
              <Field label="昵称">
                <input name="name" autoComplete="nickname" maxLength={40} required />
              </Field>
            )}
            <Field label={oidcRegistration ? '已验证邮箱' : '邮箱'}>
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
              <Field
                label="密码"
                hint={registering ? `至少 ${minRegistrationPasswordLength} 个字符。` : undefined}
              >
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
                  <Field label="邮箱验证码">
                    <input
                      name="code"
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      inputMode="numeric"
                      pattern="[0-9]{4,6}"
                      maxLength={6}
                      autoComplete="one-time-code"
                      required
                    />
                  </Field>
                  <Button disabled={seconds > 0} onClick={sendCode}>
                    {seconds ? `${seconds}秒后重发` : '获取验证码'}
                  </Button>
                </div>
                {challenge && (
                  <p className="muted" role="status">
                    验证码已提交发送，10 分钟内有效。
                  </p>
                )}
              </>
            )}
            <Button variant="primary" className="auth-submit" type="submit">
              {busy ? '处理中…' : registering ? '创建账号' : '登录'}
            </Button>
          </Form>
          <div className="auth-switch">
            {registering ? (
              <span>已有账号？</span>
            ) : (
              <Button
                variant="quiet"
                disabled={busy}
                onClick={() => switchMode(mode === 'password' ? 'code' : 'password')}
              >
                {mode === 'password' ? '使用验证码登录' : '使用密码登录'}
              </Button>
            )}
            <Button
              variant="quiet"
              disabled={busy}
              onClick={() => switchMode(registering ? 'password' : 'register')}
            >
              {registering ? '返回登录' : '注册账号'}
            </Button>
          </div>
        </Panel>
      </main>
    </div>
  )
}
