import { Bell, Clock3, KeyRound, LogOut, Mail, SlidersHorizontal, UserRound } from 'lucide-react'
import { useState } from 'react'
import type { Snapshot } from '../../api/types'
import type { Action } from '../../app/useWorkspace'
import { HoursFields } from '../../components/HoursFields'
import {
  Badge,
  Button,
  Choices,
  Field,
  Form,
  Modal,
  Notice,
  PageHeading,
  Panel,
  PanelBar,
} from '../../components/ui'
import { fieldValue } from '../../lib/forms'
import { useOperation } from '../../components/useOperation'
import { zones } from '../../lib/copy'
import { person } from '../../lib/snapshot'
import { AISettings } from './AISettings'

function General({ state, zone, action }: { state: Snapshot; zone: string; action: Action }) {
  const prefs = state.preferences[state.viewer]
  const operation = useOperation()
  return (
    <Form
      id="settings-form"
      busy={operation.busy}
      error={operation.error}
      onSubmit={(data) =>
        void operation.run(() =>
          action(
            '/api/preferences',
            {
              timezone: fieldValue(data, 'timezone'),
              visibility: fieldValue(data, 'visibility'),
              defaultAvailability: {
                enabled: !data.has('defaultClosed'),
                start: fieldValue(data, 'defaultStart'),
                end: fieldValue(data, 'defaultEnd'),
              },
            },
            '偏好已保存。',
            fieldValue(data, 'timezone') !== zone ? '' : undefined,
          ),
        )
      }
    >
      <section className="form-group settings-block">
        <h3 className="with-icon">
          <Clock3 size={19} aria-hidden="true" />
          默认预约时间
        </h3>
        <HoursFields
          prefix="default"
          start={prefs?.defaultAvailability.start || '09:00'}
          end={prefs?.defaultAvailability.end || '21:00'}
        />
        <label className="checkbox">
          <input type="checkbox" name="defaultClosed" defaultChecked={!prefs?.defaultAvailability.enabled} />
          不开放预约时间
        </label>
        <p className="muted">暂停开放后仍可编辑并保存时间。当天设置优先。</p>
      </section>
      <Field label="所在地区与时区" hint="切换展示时区不会改变已保存的实际时间。">
        <select name="timezone" defaultValue={zone}>
          {zones.map(([id, name]) => (
            <option key={id} value={id}>
              {name} · {id}
            </option>
          ))}
        </select>
      </Field>
      <Field label="界面语言">
        <input value="简体中文" disabled readOnly />
      </Field>
      <section className="form-group settings-block" role="group" aria-label="新活动的默认可见性">
        <h3>新活动的默认可见性</h3>
        <label className="checkbox">
          <input
            type="radio"
            name="visibility"
            value="private"
            defaultChecked={prefs?.visibility !== 'public-name'}
          />
          好友只看忙闲
        </label>
        <label className="checkbox">
          <input
            type="radio"
            name="visibility"
            value="public-name"
            defaultChecked={prefs?.visibility === 'public-name'}
          />
          向好友公开名称，详情另行授权
        </label>
      </section>
      <div className="actions">
        <Button type="submit" variant="primary">
          保存偏好
        </Button>
      </div>
    </Form>
  )
}

function NotificationSettings({ state, action }: { state: Snapshot; action: Action }) {
  const operation = useOperation()
  const [confirmDisableOpen, setConfirmDisableOpen] = useState(false)
  const [permissionNotice, setPermissionNotice] = useState('')
  const systemEnabled = state.notificationsEnabled.system
  const emailEnabled = state.notificationsEnabled.email

  function toggleSystem() {
    if (operation.busy) return
    setPermissionNotice('')
    if (systemEnabled) {
      setConfirmDisableOpen(true)
      return
    }
    void operation.run(async () => {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        const result =
          window.Notification.permission === 'granted'
            ? 'granted'
            : await window.Notification.requestPermission()
        if (result !== 'granted') {
          setPermissionNotice('浏览器未授予通知权限，请在浏览器设置中允许通知后再开启。')
          return
        }
      }
      await action('/api/preferences/notifications', { systemNotifications: true }, '系统消息通知已开启。')
    })
  }

  function confirmDisableSystem() {
    void operation.run(async () => {
      await action('/api/preferences/notifications', { systemNotifications: false }, '系统消息通知已关闭。')
      setConfirmDisableOpen(false)
    })
  }

  function toggleEmail() {
    if (operation.busy) return
    const next = !emailEnabled
    void operation.run(() =>
      action(
        '/api/preferences/notifications',
        { emailNotifications: next },
        next ? '邮件消息通知已开启。' : '邮件消息通知已关闭。',
      ),
    )
  }

  return (
    <>
      <p>管理好友请求、预约请求与预约确认的系统消息通知和邮件消息通知。</p>
      <div className="setting-line">
        <Bell size={20} aria-hidden="true" />
        <div className="setting-line-copy">
          <div className="setting-line-title">
            <strong>系统消息通知</strong>
            <Badge tone={systemEnabled ? 'green' : 'neutral'}>{systemEnabled ? '已开启' : '已关闭'}</Badge>
          </div>
          <small className="muted">好友请求、预约请求和预约确认时通过系统消息提醒。</small>
        </div>
        <Button variant={systemEnabled ? 'secondary' : 'primary'} disabled={operation.busy} onClick={toggleSystem}>
          {systemEnabled ? '关闭' : '开启'}
        </Button>
      </div>
      {permissionNotice && <Notice error>{permissionNotice}</Notice>}
      <div className="setting-line">
        <Mail size={20} aria-hidden="true" />
        <div className="setting-line-copy">
          <div className="setting-line-title">
            <strong>邮件消息通知</strong>
            <Badge tone={emailEnabled ? 'green' : 'neutral'}>{emailEnabled ? '已开启' : '已关闭'}</Badge>
          </div>
          <small className="muted">预约动态与好友邀请同时发送邮件（默认关闭；验证码和安全邮件不受影响）。</small>
        </div>
        <Button variant={emailEnabled ? 'secondary' : 'primary'} disabled={operation.busy} onClick={toggleEmail}>
          {emailEnabled ? '关闭' : '开启'}
        </Button>
      </div>
      {operation.error && <Notice error>{operation.error}</Notice>}
      <Notice>开启邮件消息通知后，如发送异常可在消息页重新加入发送队列。</Notice>
      {confirmDisableOpen && (
        <Modal
          title="关闭系统消息通知？"
          description="关闭后，好友请求、预约请求与预约确认将不再弹出系统消息提醒，可能错过重要动态。确认要关闭吗？"
          onClose={() => {
            if (!operation.busy) setConfirmDisableOpen(false)
          }}
        >
          {operation.error && <Notice error>{operation.error}</Notice>}
          <div className="dialog-actions">
            <Button variant="secondary" disabled={operation.busy} onClick={() => setConfirmDisableOpen(false)}>
              保持开启
            </Button>
            <Button variant="danger" disabled={operation.busy} onClick={confirmDisableSystem}>
              确认关闭
            </Button>
          </div>
        </Modal>
      )}
    </>
  )
}

export type SettingsTab = 'general' | 'notifications' | 'account' | 'ai'

export function Settings({
  state,
  zone,
  action,
  tab,
  onTabChange,
  onSessionExpired,
}: {
  state: Snapshot
  zone: string
  action: Action
  tab: SettingsTab
  onTabChange: (tab: SettingsTab) => void
  onSessionExpired: () => void
}) {
  const operation = useOperation()
  const me = person(state, state.viewer)
  return (
    <>
      <PageHeading title="偏好设置" description="管理开放时间、日程可见性、账号和 AI 接入。" />
      <div className="settings-layout">
        <Panel className="settings-nav">
          <PanelBar>设置分类</PanelBar>
          <Choices
            label="设置分类"
            value={tab}
            onChange={onTabChange}
            options={[
              [
                'account',
                <>
                  <UserRound size={18} aria-hidden="true" />
                  账号与登录
                </>,
              ],
              [
                'general',
                <>
                  <SlidersHorizontal size={18} aria-hidden="true" />
                  日程与可见性
                </>,
              ],
              [
                'notifications',
                <>
                  <Bell size={18} aria-hidden="true" />
                  通知方式
                </>,
              ],
              [
                'ai',
                <>
                  <KeyRound size={18} aria-hidden="true" />
                  AI 接入
                </>,
              ],
            ]}
          />
        </Panel>
        <Panel className="settings-content">
          {tab === 'general' && (
            <>
              <PanelBar>日程与可见性</PanelBar>
              <div className="panel-content">
                <General {...{ state, zone, action }} />
              </div>
            </>
          )}
          {tab === 'notifications' && (
            <>
              <PanelBar>通知方式</PanelBar>
              <div className="panel-content">
                <NotificationSettings {...{ state, action }} />
              </div>
            </>
          )}
          {tab === 'account' && (
            <>
              <PanelBar>账号与登录</PanelBar>
              <div className="panel-content">
                <h3>{me?.name}</h3>
                <p>{me?.email}</p>
                <Notice>邮箱密码和邮箱验证码均可登录同一个账号。</Notice>
                {operation.error && <Notice error>{operation.error}</Notice>}
                <Button
                  variant="danger"
                  disabled={operation.busy}
                  onClick={() => void operation.run(() => action('/api/auth/logout', {}))}
                >
                  <LogOut size={17} aria-hidden="true" />
                  退出登录
                </Button>
              </div>
            </>
          )}
          {tab === 'ai' && (
            <>
              <PanelBar>AI 接入</PanelBar>
              <div className="panel-content">
                <AISettings csrf={state.csrf} zone={zone} onSessionExpired={onSessionExpired} />
              </div>
            </>
          )}
        </Panel>
      </div>
    </>
  )
}
