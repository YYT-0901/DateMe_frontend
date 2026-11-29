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
import { friendsOf, nameOf, pendingInviteCount } from '../../lib/snapshot'

export type FriendsView = 'friends' | 'invites'

function InvitationRow({ item, state, action }: { item: Invitation; state: Snapshot; action: Action }) {
  const incoming = item.to === state.viewer
  const name = nameOf(state, incoming ? item.from : item.to)
  const operation = useOperation()
  const reply = (accept: boolean) =>
    void operation.run(() =>
      action(
        '/api/friends/reply',
        { id: item.id, accept },
        accept ? '已经成为好友，可以互相预约。' : '已暂不接受这次好友邀请。',
      ),
    )
  return (
    <article className="panel invite-card">
      <Avatar name={name} />
      <div className="record-main">
        <h2>{incoming ? `${name} 想加你为好友` : `发给 ${name} 的邀请`}</h2>
        <p>
          {item.status === 'pending'
            ? '对方接受后，双方可以查看忙闲与发起预约。'
            : item.status === 'accepted'
              ? '你们已互为好友。'
              : '这次邀请未被接受。'}
        </p>
        {operation.error && <Notice error>{operation.error}</Notice>}
      </div>
      <div className="actions">
        {incoming && item.status === 'pending' ? (
          <>
            <Button disabled={operation.busy} onClick={() => reply(false)}>
              暂不接受
            </Button>
            <Button disabled={operation.busy} variant="primary" onClick={() => reply(true)}>
              接受好友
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
  const friends = friendsOf(state)
  const invites = state.invites.filter((item) => item.from === state.viewer || item.to === state.viewer)
  const pending = pendingInviteCount(state)
  return (
    <>
      <PageHeading title="好友" description="接受邀请后，就能查看彼此的忙闲并发起预约。">
        <Button variant="primary" onClick={onInvite}>
          <Plus size={18} aria-hidden="true" />
          邀请好友
        </Button>
      </PageHeading>
      <Panel className="filter-panel">
        <Choices
          label="好友分类"
          value={view}
          onChange={setView}
          options={[
            ['friends', `我的好友 (${friends.length})`],
            ['invites', `好友邀请${pending ? ` (${pending})` : ''}`],
          ]}
        />
      </Panel>
      {view === 'friends' ? (
        <div className="friend-grid">
          {friends.map((person) => (
            <article className="panel friend-card" key={person.id}>
              <div className="between">
                <Avatar name={person.name} />
                <Badge tone="green">互为好友</Badge>
              </div>
              <h2>{person.name}</h2>
              <p className="muted">{person.email}</p>
              <div className="friend-footer">
                <span className="with-icon">
                  <Globe2 size={15} aria-hidden="true" />
                  {person.region}
                </span>
                <Button onClick={() => onCalendar(person.id)}>
                  查看日历 <ArrowRight size={16} aria-hidden="true" />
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
          <Empty title={view === 'friends' ? '还没有好友' : '暂时没有好友邀请'}>
            可以用已注册的邮箱邀请朋友。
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
  const operation = useOperation()
  return (
    <Modal
      title="邀请好友"
      description="请填写好友注册 DateMe 时使用的邮箱。"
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
              '邀请已发出，等待对方接受。',
            )
            onSent()
            onClose()
          })
        }
      >
        <Field label="好友的邮箱">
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
          接受邀请后，双方才会成为好友。
        </Notice>
        <div className="dialog-actions">
          <Button onClick={onClose}>取消</Button>
          <Button type="submit" variant="primary">
            发送好友邀请
          </Button>
        </div>
      </Form>
    </Modal>
  )
}
