import { Copy, Download, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ApiError, request } from '../../api/client'
import type { AccessToken, TokenEvent, TokenSettings } from '../../api/types'
import { Badge, Button, Empty, Field, Form, Modal, Notice } from '../../components/ui'
import { fieldValue } from '../../lib/forms'
import { useOperation } from '../../components/useOperation'
import { errorMessage, InputError } from '../../lib/copy'
import { timestamp } from '../../lib/time'

const labels: Record<string, string> = {
  'profile:read': '读取账号基本信息',
  'friends:read': '读取已接受的好友',
  'calendar:read': '读取已授权日历与开放时间',
  'bookings:read': '读取参与的预约与申请',
  'notifications:read': '读取站内消息',
  'notifications:write': '将站内消息标为已读',
  'activities:write': '新建活动与更改活动可见性',
  'availability:write': '更改开放时间',
  'bookings:write': '提交、撤回预约请求与发起改期或取消申请',
  'bookings:respond': '处理收到的预约、改期或取消申请',
}
type Preset = 'read' | 'scheduling' | 'all' | 'custom'
const presetScopes = (scopes: string[], preset: Preset) =>
  scopes.filter(
    (scope) =>
      preset === 'all' || scope.endsWith(':read') || (preset === 'scheduling' && scope === 'bookings:write'),
  )
const tokenPath = (id: string) => `/api/ai/tokens/${encodeURIComponent(id)}` as const
const tokenStatus = { active: '有效', expired: '已过期', revoked: '已撤销' }

function TokenCard({
  token,
  zone,
  api,
  onRevoke,
}: {
  token: AccessToken
  zone: string
  api: typeof request
  onRevoke: () => void
}) {
  const operation = useOperation()
  const [events, setEvents] = useState<TokenEvent[] | null>(null)
  const [expanded, setExpanded] = useState(false)
  return (
    <article className="ai-token">
      <div className="between">
        <h3>{token.name}</h3>
        <Badge tone={token.status === 'active' ? 'green' : 'neutral'}>{tokenStatus[token.status]}</Badge>
      </div>
      <code>{token.prefix}…</code>
      <p>{token.scopes.map((scope) => labels[scope] || scope).join('、')}</p>
      <dl className="facts">
        <div>
          <dt>创建时间</dt>
          <dd>{timestamp(token.created_at, zone)}</dd>
        </div>
        <div>
          <dt>到期时间</dt>
          <dd>{timestamp(token.expires_at, zone)}</dd>
        </div>
        <div>
          <dt>最近调用</dt>
          <dd>
            {token.last_used_at ? timestamp(token.last_used_at, zone) : '—'}{' '}
            {token.last_version && `(${token.last_version})`}
          </dd>
        </div>
      </dl>
      <div className="actions">
        <Button
          aria-expanded={expanded}
          disabled={operation.busy}
          onClick={() => {
            if (expanded) {
              setExpanded(false)
              return
            }
            void operation.run(async () => {
              setEvents((await api<{ events: TokenEvent[] }>(`${tokenPath(token.id)}/events`)).events)
              setExpanded(true)
            })
          }}
        >
          最近操作
        </Button>
        {token.status === 'active' && (
          <Button variant="danger" onClick={onRevoke}>
            撤销令牌
          </Button>
        )}
      </div>
      {operation.error && <Notice error>{operation.error}</Notice>}
      {expanded &&
        (events?.length ? (
          <ul className="event-log">
            {events.map((event) => (
              <li key={event.request_id}>
                <code>
                  {event.method} {event.route}
                </code>
                <span>
                  {timestamp(event.at, zone)} · {event.result} · {event.duration_ms} ms
                </span>
                <small>请求编号 {event.request_id}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p>暂无调用记录。</p>
        ))}
    </article>
  )
}

type TokenVerification = { challenge: string; retryAt: number }

function CreateTokenDialog({
  availableScopes,
  verification,
  api,
  onVerification,
  onCreated,
  onClose,
}: {
  availableScopes: string[]
  verification: TokenVerification
  api: typeof request
  onVerification: (verification: TokenVerification) => void
  onCreated: (result: { secret: string; token: AccessToken }) => void
  onClose: () => void
}) {
  const operation = useOperation()
  const [preset, setPreset] = useState<Preset>('read')
  const [selected, setSelected] = useState<string[] | null>(null)
  const [clock, setClock] = useState(Date.now)
  const scopes = selected ?? presetScopes(availableScopes, preset)
  const remaining = Math.max(0, Math.ceil((verification.retryAt - clock) / 1000))
  const coolingDown = remaining > 0

  useEffect(() => {
    if (!coolingDown) return
    const timer = window.setInterval(() => setClock(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [coolingDown])

  return (
    <Modal
      title="创建访问令牌"
      description="选择令牌权限和有效期，并验证邮箱后创建。"
      busy={operation.busy}
      onClose={onClose}
    >
      <Form
        busy={operation.busy}
        error={operation.error}
        onSubmit={(data) =>
          void operation.run(async () => {
            const code = fieldValue(data, 'code').trim()
            if (!verification.challenge && code.length !== 4) throw new InputError('请先获取邮箱验证码。')
            const result = await api<{ secret: string; token: AccessToken }>('/api/ai/tokens', {
              name: fieldValue(data, 'name').trim(),
              scopes,
              expires_in_days: Number(fieldValue(data, 'days')),
              challenge: verification.challenge,
              code,
              acknowledged: data.has('acknowledged'),
            })
            onCreated(result)
          })
        }
      >
        <div className="field-row">
          <Field label="名称">
            <input name="name" maxLength={80} required />
          </Field>
          <Field label="有效天数（1–365）">
            <input name="days" type="number" min={1} max={365} defaultValue={90} required />
          </Field>
        </div>
        <Field label="权限预设">
          <select
            name="preset"
            value={preset}
            onChange={(event) => {
              setPreset(event.target.value as Preset)
              setSelected(null)
            }}
          >
            <option value="read">只读</option>
            <option value="scheduling">日程协调</option>
            <option value="all">全部支持的权限</option>
            <option value="custom" disabled>
              自定义
            </option>
          </select>
        </Field>
        <div className="scope-list" role="group" aria-label="具体权限">
          {availableScopes.map((scope) => (
            <label className="checkbox" key={scope}>
              <input
                type="checkbox"
                name="scope"
                value={scope}
                checked={scopes.includes(scope)}
                onChange={(event) => {
                  setSelected(
                    event.target.checked ? [...scopes, scope] : scopes.filter((value) => value !== scope),
                  )
                  setPreset('custom')
                }}
              />
              {labels[scope] || scope}
            </label>
          ))}
        </div>
        <div className="code-row">
          <Field label="邮箱验证码">
            <input
              name="code"
              inputMode="numeric"
              pattern="[0-9]{4,6}"
              maxLength={6}
              autoComplete="one-time-code"
              required
            />
          </Field>
          <Button
            disabled={coolingDown}
            onClick={() =>
              void operation.run(async () => {
                const result = await api<{ challenge: string; retryAfter: number }>(
                  '/api/ai/tokens/code',
                  {},
                )
                const now = Date.now()
                setClock(now)
                onVerification({
                  challenge: result.challenge,
                  retryAt: now + result.retryAfter * 1000,
                })
              })
            }
          >
            {coolingDown ? `${remaining}秒后重发` : '获取验证码'}
          </Button>
        </div>
        <label className="checkbox">
          <input name="acknowledged" type="checkbox" required />
          我知道令牌只显示一次。
        </label>
        {verification.challenge && <p role="status">验证码已提交发送，请查看邮箱。</p>}
        <div className="dialog-actions">
          <Button onClick={onClose}>取消</Button>
          <Button type="submit" variant="primary">
            创建令牌
          </Button>
        </div>
      </Form>
    </Modal>
  )
}

export function AISettings({
  csrf,
  zone,
  onSessionExpired,
}: {
  csrf: string
  zone: string
  onSessionExpired: () => void
}) {
  const [info, setInfo] = useState<TokenSettings | null>(null)
  const [loadError, setLoadError] = useState('')
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [creating, setCreating] = useState(false)
  const [verification, setVerification] = useState<TokenVerification>({ challenge: '', retryAt: 0 })
  const [secret, setSecret] = useState('')
  const [show, setShow] = useState(false)
  const [status, setStatus] = useState('')
  const [revoke, setRevoke] = useState<AccessToken | null>(null)
  const secretPanel = useRef<HTMLElement>(null)
  const revocation = useOperation()

  useEffect(() => {
    let active = true
    void request<TokenSettings>('/api/ai/tokens').then(
      (result) => {
        if (active) setInfo(result)
      },
      (failure) => {
        if (!active) return
        if (failure instanceof ApiError && failure.status === 401) onSessionExpired()
        else setLoadError(errorMessage(failure))
      },
    )
    return () => {
      active = false
    }
  }, [loadAttempt, onSessionExpired])

  useEffect(() => {
    if (secret) secretPanel.current?.scrollIntoView({ block: 'nearest' })
  }, [secret])

  async function api<T>(path: `/api/${string}`, body?: object) {
    try {
      return await request<T>(path, body, csrf)
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) onSessionExpired()
      throw failure
    }
  }

  if (!info)
    return loadError ? (
      <Notice error>
        {loadError}{' '}
        <Button
          onClick={() => {
            setLoadError('')
            setLoadAttempt(loadAttempt + 1)
          }}
        >
          重试
        </Button>
      </Notice>
    ) : (
      <p role="status">正在加载 AI 接入设置…</p>
    )

  return (
    <div className="ai-settings">
      <section className="settings-block form-group">
        <h3 className="with-icon">
          <Download size={19} aria-hidden="true" />
          下载 DateMe Skill
        </h3>
        <p>在客户端配置 API 地址和访问令牌。下载包包含接入说明、API 契约和示例。</p>
        <dl className="facts">
          <div>
            <dt>API 地址</dt>
            <dd>
              <code>{info.api_base}</code>
            </dd>
          </div>
          <div>
            <dt>SHA-256</dt>
            <dd>
              <code>{info.skill.sha256}</code>
            </dd>
          </div>
        </dl>
        <div>
          <a className="button button--secondary" href="/api/ai/skill" download>
            <Download size={16} aria-hidden="true" />
            下载 Skill v{info.skill.version}
          </a>
        </div>
      </section>
      <div className="ai-status" role="status" aria-live="polite">
        {status}
      </div>
      {secret && (
        <section ref={secretPanel} className="settings-block form-group ai-secret">
          <h3>复制访问令牌</h3>
          <Notice>令牌只显示一次，请将其保存在客户端的凭据设置中。</Notice>
          <Field label="访问令牌">
            <input type={show ? 'text' : 'password'} value={secret} readOnly autoComplete="off" />
          </Field>
          <div className="actions">
            <Button onClick={() => setShow(!show)}>
              {show ? <EyeOff size={17} /> : <Eye size={17} />}
              {show ? '隐藏' : '显示'}令牌
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(secret)
                  setStatus('令牌已复制。')
                } catch {
                  setStatus('无法访问剪贴板，请显示令牌后手动复制。')
                }
              }}
            >
              <Copy size={17} aria-hidden="true" />
              复制
            </Button>
            <Button
              onClick={() => {
                setSecret('')
                setShow(false)
              }}
            >
              关闭
            </Button>
          </div>
        </section>
      )}
      <section className="settings-block form-group">
        <div className="actions between">
          <h3 className="with-icon">
            <ShieldCheck size={19} aria-hidden="true" />
            管理令牌
          </h3>
          <Button variant="primary" aria-haspopup="dialog" onClick={() => setCreating(true)}>
            <KeyRound size={17} aria-hidden="true" />
            创建访问令牌
          </Button>
        </div>
        {info.tokens.map((token) => (
          <TokenCard key={token.id} {...{ token, zone, api }} onRevoke={() => setRevoke(token)} />
        ))}
        {!info.tokens.length && <Empty title="还没有 AI 访问令牌" />}
      </section>
      {creating && (
        <CreateTokenDialog
          availableScopes={info.scopes}
          verification={verification}
          api={api}
          onVerification={setVerification}
          onClose={() => setCreating(false)}
          onCreated={({ secret: createdSecret, token }) => {
            setInfo((previous) => previous && { ...previous, tokens: [token, ...previous.tokens] })
            setSecret(createdSecret)
            setShow(false)
            setVerification((previous) => ({ ...previous, challenge: '' }))
            setCreating(false)
            setStatus('令牌已创建。')
          }}
        />
      )}
      {revoke && (
        <Modal
          title="撤销令牌"
          description={`使用「${revoke.name}」的客户端将无法继续调用。`}
          busy={revocation.busy}
          onClose={() => setRevoke(null)}
        >
          {revocation.error && <Notice error>{revocation.error}</Notice>}
          <div className="dialog-actions">
            <Button disabled={revocation.busy} onClick={() => setRevoke(null)}>
              取消
            </Button>
            <Button
              variant="danger"
              disabled={revocation.busy}
              onClick={() =>
                void revocation.run(async () => {
                  await api(`${tokenPath(revoke.id)}/revoke`, {})
                  setInfo(
                    (previous) =>
                      previous && {
                        ...previous,
                        tokens: previous.tokens.map((token) =>
                          token.id === revoke.id ? { ...token, status: 'revoked' } : token,
                        ),
                      },
                  )
                  setRevoke(null)
                  setStatus('令牌已撤销。')
                })
              }
            >
              确认撤销
            </Button>
          </div>
        </Modal>
      )}
    </div>
  )
}
