import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, readState, request } from '../api/client'
import type { Snapshot } from '../api/types'
import { errorMessage, InputError } from '../lib/copy'

export type Action = (path: `/api/${string}`, body: object, success?: string, week?: string) => Promise<void>

export function useWorkspace() {
  const [state, setState] = useState<Snapshot | null | undefined>(undefined)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [working, setWorking] = useState(false)
  const [reading, setReading] = useState(false)
  const snapshot = useRef<Snapshot | null>(null)
  const busy = useRef(false)
  const sequence = useRef(0)
  const clock = useRef({ instant: Date.now(), sampled: performance.now() })

  const clear = useCallback(() => {
    ++sequence.current
    snapshot.current = null
    setState(null)
    setReading(false)
    setError('')
    setToast('')
  }, [])

  const refresh = useCallback(
    async (week?: string, quiet = false) => {
      const id = ++sequence.current
      if (!quiet) setReading(true)
      try {
        const next = await readState(week)
        if (id !== sequence.current) return
        clock.current = { instant: Date.parse(next.now), sampled: performance.now() }
        snapshot.current = next
        setState(next)
        setError('')
        return next
      } catch (failure) {
        if (id !== sequence.current) return
        if (failure instanceof ApiError && failure.status === 401) clear()
        else if (!quiet) setError(errorMessage(failure))
      } finally {
        if (id === sequence.current) setReading(false)
      }
    },
    [clear],
  )

  useEffect(() => {
    void refresh()
    return () => {
      ++sequence.current
    }
  }, [refresh])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 4500)
    return () => window.clearTimeout(timer)
  }, [toast])

  const action: Action = async (path, body, success, week) => {
    const activeSession = snapshot.current
    if (busy.current || !activeSession) throw new InputError('请等待当前操作完成。')
    busy.current = true
    ++sequence.current
    setReading(false)
    setWorking(true)
    try {
      await request(path, body, activeSession.csrf)
      if (snapshot.current?.viewer !== activeSession.viewer) return
      if (path === '/api/auth/logout') clear()
      else {
        const next = await refresh(week ?? snapshot.current.week)
        if (next && success) setToast(success)
        else if (!next && snapshot.current) setToast('操作已完成。日程暂未更新，请刷新。')
      }
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) clear()
      throw failure
    } finally {
      busy.current = false
      setWorking(false)
    }
  }

  async function authenticate(path: `/api/auth/${string}`, body: object) {
    await request(path, body)
    if (!(await refresh())) throw new InputError('登录会话未能建立，请检查连接与浏览器 Cookie 设置。')
  }

  const poll = () => {
    if (snapshot.current && !busy.current && !document.hidden) void refresh(snapshot.current.week, true)
  }

  return {
    state,
    error,
    toast,
    setToast,
    working,
    reading,
    refresh,
    authenticate,
    action,
    poll,
    clear,
    now: clock.current.instant + performance.now() - clock.current.sampled,
  }
}
