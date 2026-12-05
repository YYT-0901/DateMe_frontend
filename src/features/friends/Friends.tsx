import { ArrowRight, Globe2, Plus, UserRoundPlus } from 'lucide-react'
import type { Invitation, Snapshot } from '../../api/types'
import type { Action } from '../../app/useWorkspace'
import {
  Avatar,
  Badge,
  Button,
  Choices,
  Empty,
  Field,
  Form,
  Modal,
  Notice,
  PageHeading,
  Panel,
  Status,
} from '../../components/ui'
import { fieldValue } from '../../lib/forms'
import { useOperation } from '../../components/useOperation'
import { useI18n } from '../../lib/i18n'
import { friendsOf, nameOf, pendingInviteCount } from '../../lib/snapshot'

export type FriendsView = 'friends' | 'invites'

function InvitationRow({ item, state, action }: { item: Invitation; state: Snapshot; action: Action }) {
  const { locale, t } = useI18n()
  const incoming = item.to === state.viewer
  const name = nameOf(state, incoming ? item.from : item.to, locale)
  const operation = useOperation()
  const reply = (accept: boolean) =>
    void operation.run(() =>
      action(
        '/api/friends/reply',
        { id: item.id, accept },
        accept ? t.friends.acceptToast : t.friends.declineToast,
      ),
    )
  return (
    <article className="panel invite-card">
      <Avatar name={name} />
      <div className="record-main">
        <h2>{incoming ? t.friends.wantsToConnect(name) : t.friends.sentInviteTo(name)}</h2>
        <p>
          {item.status === 'pending'
            ? t.friends.pendingDesc
            : item.status === 'accepted'
              ? t.friends.acceptedDesc
              : t.friends.rejectedDesc}
        </p>
        {operation.error && <Notice error>{operation.error}</Notice>}
      </div>
      <div className="actions">
        {incoming && item.status === 'pending' ? (
          <>
            <Button disabled={operation.busy} onClick={() => reply(false)}>
              {t.friends.declineInvite}
            </Button>
            <Button disabled={operation.busy} variant="primary" onClick={() => reply(true)}>
              {t.friends.acceptInvite}
            </Button>
          </>
        ) : (
          <Status status={item.status} />
        )}
      </div>
    </article>
  )
}

export function Friends({
  state,
  action,
  view,
  setView,
  onInvite,
  onCalendar,
}: {
  state: Snapshot
  action: Action
  view: FriendsView
  setView: (view: FriendsView) => void
  onInvite: () => void
  onCalendar: (id: string) => void
}) {
  const { t } = useI18n()
  const friends = friendsOf(state)
  const invites = state.invites.filter((item) => item.from === state.viewer || item.to === state.viewer)
  const pending = pendingInviteCount(state)
  return (
    <>
      <PageHeading title={t.friends.title} description={t.friends.description}>
        <Button variant="primary" onClick={onInvite}>
          <Plus size={18} aria-hidden="true" />
          {t.friends.inviteBtn}
        </Button>
      </PageHeading>
      <Panel className="filter-panel">
        <Choices
          label={t.friends.categoryLabel}
          value={view}
          onChange={setView}
          options={[
            ['friends', t.friends.myFriendsTab(friends.length)],
            ['invites', t.friends.invitesTab(pending)],
          ]}
        />
      </Panel>
      {view === 'friends' ? (
        <div className="friend-grid">
          {friends.map((person) => (
            <article className="panel friend-card" key={person.id}>
              <div className="between">
                <Avatar name={person.name} />
                <Badge tone="green">{t.friends.mutualBadge}</Badge>
              </div>
              <h2>{person.name}</h2>
              <p className="muted">{person.email}</p>
              <div className="friend-footer">
                <span className="with-icon">
                  <Globe2 size={15} aria-hidden="true" />
                  {person.region}
                </span>
                <Button onClick={() => onCalendar(person.id)}>
                  {t.friends.viewCalendar} <ArrowRight size={16} aria-hidden="true" />
                </Button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="records">
          {invites.map((item) => (
            <InvitationRow key={item.id} {...{ item, state, action }} />
          ))}
        </div>
      )}
      {!(view === 'friends' ? friends : invites).length && (
        <Panel>
          <Empty title={view === 'friends' ? t.friends.emptyFriendsTitle : t.friends.emptyInvitesTitle}>
            {t.friends.emptyDesc}
          </Empty>
        </Panel>
      )}
    </>
  )
}

export function InviteForm({
  action,
  onClose,
  onSent,
}: {
  action: Action
  onClose: () => void
  onSent: () => void
}) {
  const { t } = useI18n()
  const operation = useOperation()
  return (
    <Modal
      title={t.friends.inviteModalTitle}
      description={t.friends.inviteModalDesc}
      onClose={onClose}
      busy={operation.busy}
    >
      <Form
        id="invite-form"
        busy={operation.busy}
        error={operation.error}
        onSubmit={(data) =>
          void operation.run(async () => {
            await action(
              '/api/friends/invite',
              { email: fieldValue(data, 'email').trim().toLowerCase() },
              t.friends.inviteSentToast,
            )
            onSent()
            onClose()
          })
        }
      >
        <Field label={t.friends.friendEmailLabel}>
          <input
            name="email"
            type="email"
            autoComplete="off"
            required
            maxLength={254}
            placeholder="you@example.com"
          />
        </Field>
        <Notice>
          <UserRoundPlus size={17} aria-hidden="true" />
          {t.friends.inviteNotice}
        </Notice>
        <div className="dialog-actions">
          <Button onClick={onClose}>{t.app.cancel}</Button>
          <Button type="submit" variant="primary">
            {t.friends.sendInviteBtn}
          </Button>
        </div>
      </Form>
    </Modal>
  )
}
