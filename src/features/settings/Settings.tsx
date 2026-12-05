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
import { zonesFor } from '../../lib/copy'
import { normalizeLocale, useI18n } from '../../lib/i18n'
import { person } from '../../lib/snapshot'
import { AISettings } from './AISettings'

function General({ state, zone, action }: { state: Snapshot; zone: string; action: Action }) {
  const { locale, t, setLocale } = useI18n()
  const prefs = state.preferences[state.viewer]
  const operation = useOperation()
  const zones = zonesFor(locale)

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
            t.settings.savedToast,
            fieldValue(data, 'timezone') !== zone ? '' : undefined,
          ),
        )
      }
    >
      <section className="form-group settings-block">
        <h3 className="with-icon">
          <Clock3 size={19} aria-hidden="true" />
          {t.settings.defaultHoursTitle}
        </h3>
        <HoursFields
          prefix="default"
          start={prefs?.defaultAvailability.start || '09:00'}
          end={prefs?.defaultAvailability.end || '21:00'}
        />
        <label className="checkbox">
          <input type="checkbox" name="defaultClosed" defaultChecked={!prefs?.defaultAvailability.enabled} />
          {t.settings.pauseDefaultCheck}
        </label>
        <p className="muted">{t.settings.pauseDefaultHint}</p>
      </section>
      <Field label={t.settings.timezoneLabel} hint={t.settings.timezoneHint}>
        <select name="timezone" defaultValue={zone}>
          {zones.map(([id, name]) => (
            <option key={id} value={id}>
              {name} · {id}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t.language.label} hint={t.language.hint}>
        <select
          value={locale}
          onChange={(event) => {
            const next = normalizeLocale(event.target.value)
            if (next) setLocale(next)
          }}
        >
          <option value="zh-CN">{t.language.zhLabel}</option>
          <option value="en">{t.language.enLabel}</option>
        </select>
      </Field>
      <section className="form-group settings-block" role="group" aria-label={t.settings.defaultVisibilityLabel}>
        <h3>{t.settings.defaultVisibilityLabel}</h3>
        <label className="checkbox">
          <input
            type="radio"
            name="visibility"
            value="private"
            defaultChecked={prefs?.visibility !== 'public-name'}
          />
          {t.settings.visibilityPrivate}
        </label>
        <label className="checkbox">
          <input
            type="radio"
            name="visibility"
            value="public-name"
            defaultChecked={prefs?.visibility === 'public-name'}
          />
          {t.settings.visibilityPublicName}
        </label>
      </section>
      <div className="actions">
        <Button type="submit" variant="primary">
          {t.settings.saveBtn}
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
  const { t } = useI18n()
  const operation = useOperation()
  const me = person(state, state.viewer)
  return (
    <>
      <PageHeading title={t.settings.title} description={t.settings.description} />
      <div className="settings-layout">
        <Panel className="settings-nav">
          <PanelBar>{t.settings.navTitle}</PanelBar>
          <Choices
            label={t.settings.navTitle}
            value={tab}
            onChange={onTabChange}
            options={[
              [
                'account',
                <>
                  <UserRound size={18} aria-hidden="true" />
                  {t.settings.tabAccount}
                </>,
              ],
              [
                'general',
                <>
                  <SlidersHorizontal size={18} aria-hidden="true" />
                  {t.settings.tabGeneral}
                </>,
              ],
              [
                'notifications',
                <>
                  <Bell size={18} aria-hidden="true" />
                  {t.settings.tabNotifications}
                </>,
              ],
              [
                'ai',
                <>
                  <KeyRound size={18} aria-hidden="true" />
                  {t.settings.tabAI}
                </>,
              ],
            ]}
          />
        </Panel>
        <Panel className="settings-content">
          {tab === 'general' && (
            <>
              <PanelBar>{t.settings.tabGeneral}</PanelBar>
              <div className="panel-content">
                <General {...{ state, zone, action }} />
              </div>
            </>
          )}
          {tab === 'notifications' && (
            <>
              <PanelBar>{t.settings.tabNotifications}</PanelBar>
              <div className="panel-content">
                <p>{t.settings.notificationsIntro}</p>
                <div className="setting-line">
                  <Bell size={20} aria-hidden="true" />
                  <strong>{t.settings.inAppMessages}</strong>
                  <Badge tone="green">{t.settings.alwaysOn}</Badge>
                </div>
                <div className="setting-line">
                  <Mail size={20} aria-hidden="true" />
                  <strong>{t.settings.bookingEmails}</strong>
                  <Badge tone="green">{t.settings.alwaysOn}</Badge>
                </div>
                <Notice>{t.settings.mailFailureNotice}</Notice>
              </div>
            </>
          )}
          {tab === 'account' && (
            <>
              <PanelBar>{t.settings.tabAccount}</PanelBar>
              <div className="panel-content">
                <h3>{me?.name}</h3>
                <p>{me?.email}</p>
                <Notice>{t.settings.loginMethodsNotice}</Notice>
                {operation.error && <Notice error>{operation.error}</Notice>}
                <Button
                  variant="danger"
                  disabled={operation.busy}
                  onClick={() => void operation.run(() => action('/api/auth/logout', {}))}
                >
                  <LogOut size={17} aria-hidden="true" />
                  {t.settings.signOut}
                </Button>
              </div>
            </>
          )}
          {tab === 'ai' && (
            <>
              <PanelBar>{t.settings.tabAI}</PanelBar>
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
