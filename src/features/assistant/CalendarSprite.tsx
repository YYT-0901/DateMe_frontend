import { Check, Send, Sparkles, Square } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactElement } from 'react'
import { ApiError, request } from '../../api/client'
import { streamAssistant, type AssistantAction } from '../../api/assistant'
import { Button, Field, Notice } from '../../components/ui'
import { errorMessage } from '../../lib/copy'
import { AssistantMarkdown } from './AssistantMarkdown'
import { SpriteDrawer } from './SpriteDrawer'

type ChatEntry = {
  role: 'user' | 'assistant'
  content: string
  action?: AssistantAction
  status?: 'pending' | 'done' | 'cancelled'
  streaming?: boolean
  incomplete?: boolean
}

const suggestions = [
  '好友能看到我的哪些信息？',
  '帮我创建一个日程',
  '我明天有哪些安排？',
  '如何设置开放预约时间？',
]

// CSS-native artwork shares the app palette and never loads external assets.
function SpriteFace(): ReactElement {
  return (
    <span className="sprite-character" aria-hidden="true">
      <span className="sprite-antenna">✦</span>
      <span className="sprite-binding sprite-binding--left" />
      <span className="sprite-binding sprite-binding--right" />
      <span className="sprite-eyes">
        <i />
        <i />
      </span>
      <span className="sprite-cheeks">
        <i />
        <i />
      </span>
      <span className="sprite-smile" />
      <span className="sprite-feet">
        <i />
        <i />
      </span>
    </span>
  )
}

function ActionSummary({ action }: { action: AssistantAction }): ReactElement {
  const c = action.command
  const schedule = action.operation === 'activities' || action.operation === 'bookings'
  let heading = '设置当天开放时间'
  if (action.operation === 'activities') heading = '创建个人日程'
  if (action.operation === 'bookings') heading = '发送好友预约'
  if (action.operation === 'availability/default') heading = '设置默认开放时间'
  const hours = c.defaultAvailability
  const dateFormat = new Intl.DateTimeFormat('zh-CN', {
    timeZone: action.timezone,
    dateStyle: 'medium',
    timeStyle: 'short',
    hourCycle: 'h23',
  })
  let hoursText = `${c.start}–${c.end}`
  if (hours)
    hoursText = `${hours.start}–${hours.end}${hours.enabled ? '' : '（暂停开放，保留时间）'}`
  else if (c.mode === 'closed') hoursText = '当天不开放预约'
  return (
    <>
      <strong>{heading}</strong>
      {schedule ? (
        <dl className="sprite-action-details">
          <dt>名称</dt>
          <dd>{c.title}</dd>
          <dt>时间</dt>
          <dd>
            {dateFormat.format(new Date(c.start))} – {dateFormat.format(new Date(c.end))}
          </dd>
          {action.friend && (
            <>
              <dt>好友</dt>
              <dd>{action.friend}</dd>
            </>
          )}
          {c.place && (
            <>
              <dt>地点</dt>
              <dd>{c.place}</dd>
            </>
          )}
          {c.notes && (
            <>
              <dt>备注</dt>
              <dd>{c.notes}</dd>
            </>
          )}
          <dt>可见性</dt>
          <dd>名称、地点和备注保持私密；预约双方可见本次详情</dd>
        </dl>
      ) : (
        <p>
          {c.day || '每天'} · {hoursText}
        </p>
      )}
      <small>时区：{action.timezone}</small>
      {action.operation === 'bookings' && <small>发送后为待确认，需好友接受才成立。</small>}
    </>
  )
}

function conversation(entries: ChatEntry[], input: string): { role: string; content: string }[] {
  // Drop whole turns so every request starts with a user and ends with a user.
  const recent = entries.slice(-14).map(({ role, content, incomplete }) => {
    if (!incomplete) return { role, content }
    const context = `【回复中断；以下仅为未完成的对话内容，未执行任何操作】\n${content}`
    return { role, content: Array.from(context).slice(0, 4000).join('') }
  })
  while (
    recent.reduce((sum, item) => sum + new TextEncoder().encode(item.content).length, 0) > 16000
  )
    recent.splice(0, 2)
  return [...recent, { role: 'user', content: input }]
}

export function CalendarSprite({
  csrf,
  visible,
  onSessionExpired,
  onSaved,
  onCalendar,
}: {
  csrf: string
  visible: boolean
  onSessionExpired: () => void
  onSaved: () => Promise<unknown>
  onCalendar: (start?: string) => void
}): ReactElement {
  const [open, setOpen] = useState(false)
  const [entries, setEntries] = useState<ChatEntry[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [enabled, setEnabled] = useState<boolean>()
  const guard = useRef(false)
  const tail = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const controller = useRef<AbortController | null>(null)

  useEffect(() => () => controller.current?.abort(), [])

  useEffect(() => {
    if (!open) return
    let active = true
    void request<{ enabled: boolean }>('/api/assistant')
      .then((result) => {
        if (active) setEnabled(result.enabled)
      })
      .catch((failure: unknown) => {
        if (active) {
          setError(errorMessage(failure))
          if (failure instanceof ApiError && failure.status === 401) onSessionExpired()
        }
      })
    return () => {
      active = false
    }
  }, [open, onSessionExpired])

  useEffect(() => {
    const end = tail.current
    if (!open || !end) return
    const scroll = () => {
      if (follow.current) end.scrollIntoView({ block: 'nearest' })
    }
    scroll()
    // Markdown keeps growing between network chunks as the typewriter advances.
    const observer = new ResizeObserver(scroll)
    const lastMessage = end.parentElement?.querySelector('article:last-of-type')
    if (lastMessage) observer.observe(lastMessage)
    return () => observer.disconnect()
  }, [entries, busy, open])

  function handleFailure(failure: unknown): void {
    setError(errorMessage(failure))
    if (failure instanceof ApiError && failure.status === 401) onSessionExpired()
  }

  async function send(text: string): Promise<void> {
    const content = text.trim()
    if (!content || content.length > 2000 || guard.current || enabled === false) return
    guard.current = true
    follow.current = true
    setBusy(true)
    setError('')
    const previous = entries.map((entry): ChatEntry =>
      entry.status === 'pending' ? { ...entry, status: 'cancelled' } : entry,
    )
    setInput('')
    const active = new AbortController()
    controller.current = active
    let received = ''
    setEntries([
      ...previous,
      { role: 'user', content },
      { role: 'assistant', content: '', streaming: true },
    ])
    try {
      const result = await streamAssistant({
        messages: conversation(previous, content),
        csrf,
        signal: active.signal,
        onText: (text) => {
          received = text
          setEntries([
            ...previous,
            { role: 'user', content },
            { role: 'assistant', content: text, streaming: true },
          ])
        },
      })
      setEntries([
        ...previous,
        { role: 'user', content },
        {
          role: 'assistant',
          content: result.message,
          action: result.action,
          status: result.action ? 'pending' : undefined,
        },
      ])
    } catch (failure) {
      setEntries([
        ...previous,
        { role: 'user', content },
        { role: 'assistant', content: received, incomplete: true },
      ])
      if (!active.signal.aborted)
        handleFailure(
          failure instanceof ApiError ? failure : new ApiError('assistant_stream_interrupted', 502),
        )
    } finally {
      controller.current = null
      guard.current = false
      setBusy(false)
    }
  }

  async function confirm(index: number, action: AssistantAction): Promise<void> {
    if (guard.current) return
    guard.current = true
    setBusy(true)
    setError('')
    try {
      await request('/api/assistant/confirm', { token: action.token }, csrf)
      const content =
        action.operation === 'bookings'
          ? '预约已发送，等待好友确认。'
          : '操作已执行，日历和设置已更新。'
      setEntries((items) =>
        items.map((item, i) => (i === index ? { ...item, content, status: 'done' } : item)),
      )
      await onSaved()
    } catch (failure) {
      handleFailure(failure)
    } finally {
      guard.current = false
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    void send(input)
  }

  return (
    <SpriteDrawer
      open={open}
      newConversationDisabled={busy || !entries.length}
      onNewConversation={() => {
        setEntries([])
        setError('')
        setInput('')
      }}
      onOpenChange={(next) => {
        if (!next) controller.current?.abort()
        if (next) follow.current = true
        setOpen(next)
      }}
      trigger={
        visible ? (
          <button className="sprite-launcher" aria-label="打开日历精灵对话" aria-haspopup="dialog">
            <SpriteFace />
          </button>
        ) : null
      }
    >
      <div className="sprite-chat">
        {!entries.length && (
          <div className="sprite-welcome">
            <SpriteFace />
            <div>
              <strong>嗨，我是你的小历！</strong>
              <p>哪里不会用，或想安排什么，都可以告诉我。</p>
            </div>
          </div>
        )}
        <p className="sprite-privacy">
          AI 可能出错。发送后，对话和查询所需的授权数据会交给配置的 AI
          服务；操作需按钮确认。对话仅保留在本页，刷新或退出即清除。
        </p>
        {enabled === false && (
          <Notice error>{errorMessage(new ApiError('assistant_not_configured', 503))}</Notice>
        )}
        {!entries.length && (
          <div className="sprite-suggestions">
            {suggestions.map((text) => (
              <Button
                key={text}
                disabled={busy || enabled !== true}
                onClick={() => void send(text)}
              >
                {text}
              </Button>
            ))}
          </div>
        )}
        <div
          className="sprite-messages"
          role="log"
          aria-label="与日历精灵的对话"
          aria-live="polite"
          aria-relevant="additions text"
          onScroll={(event) => {
            const list = event.currentTarget
            follow.current = list.scrollHeight - list.scrollTop - list.clientHeight < 64
          }}
        >
          {entries.map((entry, index) => (
            <article key={index} className={`sprite-message sprite-message--${entry.role}`}>
              <small>{entry.role === 'user' ? '你' : '小历'}</small>
              {entry.role === 'assistant' ? (
                <AssistantMarkdown content={entry.content} streaming={entry.streaming} />
              ) : (
                <p>{entry.content}</p>
              )}
              {entry.incomplete && <small>回复已中断，内容尚未完成，未执行任何操作。</small>}
              {entry.action && (
                <div className="sprite-action">
                  <ActionSummary action={entry.action} />
                  {entry.status === 'pending' && (
                    <>
                      <small>卡片有效期 15 分钟；继续对话会替换未确认卡片。</small>
                      <div className="actions">
                        <Button
                          variant="primary"
                          disabled={busy}
                          onClick={() => {
                            if (entry.action) void confirm(index, entry.action)
                          }}
                        >
                          确认执行
                        </Button>
                        <Button
                          disabled={busy}
                          onClick={() =>
                            setEntries((items) =>
                              items.map((item, i) =>
                                i === index ? { ...item, status: 'cancelled' } : item,
                              ),
                            )
                          }
                        >
                          取消
                        </Button>
                      </div>
                    </>
                  )}
                  {entry.status === 'done' && (
                    <>
                      <span className="sprite-done">
                        <Check size={16} /> 已执行
                      </span>
                      <Button
                        onClick={() => {
                          setOpen(false)
                          onCalendar(entry.action?.command.start)
                        }}
                      >
                        查看日历
                      </Button>
                    </>
                  )}
                  {entry.status === 'cancelled' && (
                    <small>此卡片已取消或被后续对话替换，未执行。</small>
                  )}
                </div>
              )}
            </article>
          ))}
          {busy && (
            <p className="sprite-thinking" role="status">
              <Sparkles size={16} /> 小历正在处理…
            </p>
          )}
          <div ref={tail} />
        </div>
        {error && <Notice error>{error}</Notice>}
        <form className="sprite-composer" onSubmit={submit} aria-busy={busy}>
          <Field label="告诉小历你想做什么">
            <textarea
              rows={2}
              value={input}
              maxLength={2000}
              disabled={busy || enabled !== true}
              placeholder="问个问题，或安排一段时间…"
              title="Enter 发送，Shift + Enter 换行"
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
                if (event.key !== 'Enter' || event.shiftKey) return
                event.preventDefault()
                if (!event.repeat) void send(input)
              }}
            />
          </Field>
          <div className="sprite-composer-actions">
            {busy && controller.current ? (
              <Button onClick={() => controller.current?.abort()}>
                <Square size={15} /> 停止生成
              </Button>
            ) : (
              <Button
                variant="primary"
                type="submit"
                disabled={busy || !input.trim() || enabled !== true}
              >
                <Send size={16} /> 发送
              </Button>
            )}
          </div>
        </form>
      </div>
    </SpriteDrawer>
  )
}
