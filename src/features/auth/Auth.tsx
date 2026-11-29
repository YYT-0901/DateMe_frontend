import { ArrowRight, CalendarDays, Eye, EyeOff, Heart, LockKeyhole, Mail, UsersRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { request } from '../../api/client'
import { Brand, Button, Choices, Field, Form, Notice, Panel } from '../../components/ui'
import { fieldValue } from '../../lib/forms'
import { errorMessage, InputError } from '../../lib/copy'

type Mode = 'password' | 'code' | 'register'
type Challenge = { id: string; email: string; retryAt: number }

export function Auth({
  authenticate,
  connectionError,
  retry,
}: {
  authenticate: (path: `/api/auth/${string}`, body: object) => Promise<void>
  connectionError: string
  retry: () => void
}) {
  const [mode, setMode] = useState<Mode>('password')
  const [email, setEmail] = useState('')
  const [visible, setVisible] = useState(false)
  const [code, setCode] = useState('')
  const [challenges, setChallenges] = useState<Partial<Record<'login' | 'register', Challenge>>>({})
  const [clock, setClock] = useState(Date.now)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const emailInput = useRef<HTMLInputElement>(null)
  const purpose = mode === 'register' ? 'register' : 'login'
  const normalizedEmail = email.trim().toLowerCase()
  const challenge = challenges[purpose]?.email === normalizedEmail ? challenges[purpose] : undefined
  const seconds = Math.max(0, Math.ceil(((challenge?.retryAt ?? 0) - clock) / 1000))

  useEffect(() => {
    if (!seconds) return
    const timer = window.setInterval(() => setClock(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [seconds > 0])

  function switchMode(next: Mode) {
    setMode(next)
    setCode('')
    setVisible(false)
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
      if (
        mode === 'register' &&
        (Array.from(password).length < 10 || new TextEncoder().encode(password).length > 256)
      ) {
        throw new InputError('密码至少 10 个字符，且不能超过 256 字节。')
      }
      if (mode === 'password') return authenticate('/api/auth/password', { email: normalizedEmail, password })
      if (!challenge) throw new InputError('请先获取这个邮箱对应的验证码。')
      const verification = { email: normalizedEmail, challenge: challenge.id, code }
      if (mode === 'code') return authenticate('/api/auth/verify', verification)
      const name = fieldValue(data, 'name').trim()
      if (!name) throw new InputError('请填写昵称。')
      return authenticate('/api/auth/register', { ...verification, name, password })
    })
  }

  return (
    <div className="auth-layout">
      <header className="topbar auth-topbar">
        <div className="topbar-inner">
          <Brand />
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
            <h2>{mode === 'register' ? '注册 DateMe' : '登录 DateMe'}</h2>
          </div>
          <p className="muted">
            {mode === 'register' ? '用邮箱创建账号，开始安排和朋友见面的时间。' : '登录后查看日程与预约。'}
          </p>
          {mode !== 'register' && (
            <Choices<Mode>
              label="登录方式"
              options={[
                ['password', '邮箱密码'],
                ['code', '邮箱验证码'],
              ]}
              value={mode}
              onChange={(next) => {
                if (!busy) switchMode(next)
              }}
            />
          )}
          {connectionError && (
            <Notice error>
              {connectionError}{' '}
              <Button variant="quiet" onClick={retry}>
                重试连接
              </Button>
            </Notice>
          )}
          <Form onSubmit={submit} busy={busy} error={error}>
            {mode === 'register' && (
              <Field label="昵称">
                <input name="name" autoComplete="nickname" maxLength={40} required />
              </Field>
            )}
            <Field label="邮箱">
              <input
                ref={emailInput}
                type="email"
                name="email"
                autoComplete="email"
                maxLength={254}
                placeholder="you@example.com"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value)
                  setCode('')
                  setClock(Date.now())
                }}
                required
              />
            </Field>
            {mode !== 'code' && (
              <>
                <Field label="密码" hint={mode === 'register' ? '至少 10 个字符。' : undefined}>
                  <input
                    key={mode}
                    name="password"
                    type={visible ? 'text' : 'password'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    required
                  />
                </Field>
                <Button className="password-toggle" variant="quiet" onClick={() => setVisible(!visible)}>
                  {visible ? <EyeOff size={16} /> : <Eye size={16} />}
                  {visible ? '隐藏密码' : '显示密码'}
                </Button>
              </>
            )}
            {mode !== 'password' && (
              <>
                <div className="code-row">
                  <Field label="邮箱验证码">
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
              {busy ? '处理中…' : mode === 'register' ? '创建账号' : '登录'}{' '}
              <ArrowRight size={17} aria-hidden="true" />
            </Button>
          </Form>
          <div className="auth-switch">
            <span>{mode === 'register' ? '已有账号？' : '还没有账号？'}</span>
            <Button
              variant="quiet"
              disabled={busy}
              onClick={() => switchMode(mode === 'register' ? 'password' : 'register')}
            >
              {mode === 'register' ? '返回登录' : '注册账号'}
            </Button>
          </div>
        </Panel>
      </main>
    </div>
  )
}
