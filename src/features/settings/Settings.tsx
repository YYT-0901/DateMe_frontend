import { Bell, Clock3, KeyRound, LogOut, Mail, SlidersHorizontal, UserRound } from 'lucide-react'
import type { Snapshot } from '../../api/types'
import type { Action } from '../../app/useWorkspace'
import { HoursFields } from '../../components/HoursFields'
import {
  Badge,
  Button,
  Choices,
  Field,
  Form,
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
                <p>预约提交、处理与变更会通知双方。</p>
                <div className="setting-line">
                  <Bell size={20} aria-hidden="true" />
                  <strong>站内消息</strong>
                  <Badge tone="green">保持开启</Badge>
                </div>
                <div className="setting-line">
                  <Mail size={20} aria-hidden="true" />
                  <strong>预约邮件通知</strong>
                  <Badge tone="green">保持开启</Badge>
                </div>
                <Notice>邮件发送异常时，可在消息页重新加入发送队列。</Notice>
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
