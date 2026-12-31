import { friendlyError } from '@nivo/api-client';
import type { AdminDirectory, AdminUser } from '@nivo/types';
import { Button, Dialog, LoadingRows, useVersions } from '@nivo/ui';
import { Check, Copy, KeyRound, MailPlus, Pencil, Plus, Power, Search, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminApi } from '@/api/admin.api';
import { AdminForm, PasswordPair, ProfileFields } from '@/components/shared/forms';
import { Pager } from '@/components/shared/pager';

type Action =
  | { kind: 'add' }
  | { kind: 'edit' | 'reset' | 'status'; user: AdminUser }
  | { kind: 'invite'; code: string };
export function Users({ me, onEdit }: { me: AdminUser; onEdit: (user: AdminUser) => void }) {
  const [query, search] = useState('');
  const [page, setPage] = useState(1);
  const [directory, setDirectory] = useState<AdminDirectory>();
  const [version, refresh] = useState(0);
  const [action, setAction] = useState<Action>();
  const [message, notice] = useState('');
  const [error, fail] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, copy] = useState(false);
  const enabled = directory?.signup ?? false;
  const revision = useVersions()?.staff;
  // biome-ignore lint/correctness/useExhaustiveDependencies: refresh after a write
  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      () => {
        adminApi
          .directory(query, page)
          .then((result) => {
            if (active) setDirectory(result);
          })
          .catch((e) => {
            if (active) fail(friendlyError(e));
          });
      },
      query ? 180 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, page, version, revision]);
  function close() {
    setAction(undefined);
    fail('');
  }
  function done(text: string) {
    close();
    notice(text);
    refresh((n) => n + 1);
  }
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    fail('');
    notice('');
    try {
      await fn();
    } catch (e) {
      fail(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  const target = action && 'user' in action ? action.user : undefined;
  return (
    <>
      <div className="page-title">
        <h1>Users</h1>
        <Button onClick={() => setAction({ kind: 'add' })}>
          <Plus size={18} />
          Add user
        </Button>
      </div>
      <section className="panel signup-row">
        <span className="lock">
          <UserPlus size={21} />
        </span>
        <div className="flex-1">
          <h3>Admin signup</h3>
          <p className="muted">
            {enabled
              ? 'New admins need an invitation code. Switching off cancels unused codes.'
              : 'Only signed-in admins can add users.'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-label="Admin signup"
          aria-checked={enabled}
          disabled={!directory || busy}
          onClick={() =>
            run(async () => {
              await adminApi.toggle(!enabled);
              setDirectory((d) => d && { ...d, signup: !enabled });
              done(enabled ? 'Signup disabled.' : 'Create a code to invite an admin.');
            })
          }
        >
          <span />
        </button>
        {enabled && (
          <Button
            className="ghost"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const { code } = await adminApi.invite();
                copy(false);
                setAction({ kind: 'invite', code });
              })
            }
          >
            <MailPlus size={18} />
            Invite user
          </Button>
        )}
      </section>
      {message && (
        <p className="text-positive mb-4" role="status">
          {message}
        </p>
      )}
      {error && !action && (
        <p className="mb-4" role="alert">
          {error}
        </p>
      )}
      <section className="panel overflow-hidden">
        <div className="toolbar">
          <h2 className="text-lg">
            Admin users <small className="muted">({directory?.total ?? '…'})</small>
          </h2>
          <label>
            <Search size={18} />
            <input
              type="search"
              aria-label="Search users"
              maxLength={80}
              value={query}
              onChange={(e) => {
                search(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, email or phone"
            />
          </label>
        </div>
        {!directory && !error && <LoadingRows />}
        {directory && !directory.users.length && <p className="p-6">No users found.</p>}
        <div className="user-row labels">
          <span>User</span>
          <span>Contact</span>
          <span>Status</span>
          <span>Actions</span>
        </div>
        {directory?.users.map((user) => (
          <div className="user-row" key={user.id}>
            <div className="flex gap-3 items-center">
              <span className="avatar">
                {user.firstName[0]}
                {user.lastName[0]}
              </span>
              <div>
                <b>
                  {user.firstName} {user.lastName}
                  {me.id === user.id ? ' (you)' : ''}
                </b>
                <p className="muted">@{user.username}</p>
              </div>
            </div>
            <div>
              {user.email}
              <p className="muted">+91 {user.phone.slice(-10)}</p>
            </div>
            <strong className={user.active ? 'status text-positive' : 'status text-negative'}>
              {user.active ? 'Active' : 'Inactive'}
            </strong>
            <div className="flex">
              <button
                type="button"
                className="icon"
                title="Edit user"
                aria-label={`Edit ${user.username}`}
                onClick={() => setAction({ kind: 'edit', user })}
              >
                <Pencil size={17} />
              </button>
              {me.id !== user.id && (
                <>
                  <button
                    type="button"
                    className="icon"
                    title="Reset password"
                    aria-label={`Reset password for ${user.username}`}
                    onClick={() => setAction({ kind: 'reset', user })}
                  >
                    <KeyRound size={18} />
                  </button>
                  <button
                    type="button"
                    className="icon"
                    title={user.active ? 'Deactivate' : 'Activate'}
                    aria-label={`${user.active ? 'Deactivate' : 'Activate'} ${user.username}`}
                    onClick={() => setAction({ kind: 'status', user })}
                  >
                    <Power size={18} />
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
        <Pager total={directory?.total ?? 0} page={page} setPage={setPage} />
      </section>
      {(action?.kind === 'add' || action?.kind === 'edit') && (
        <Dialog title={target ? 'Edit user' : 'Add user'} onClose={close}>
          <AdminForm
            schema={target ? 'adminProfile' : 'adminCreate'}
            submit={target ? 'Save changes' : 'Save user'}
            save={async (input) => {
              const user = await adminApi.save(input, target?.id);
              if (me.id === user.id) onEdit(user);
              if (!target) {
                setPage(1);
                search('');
              }
              done(target ? 'User updated.' : 'User added. They can now sign in.');
            }}
          >
            <ProfileFields user={target} />
          </AdminForm>
        </Dialog>
      )}
      {action?.kind === 'reset' && (
        <Dialog title="Reset password" onClose={close}>
          <AdminForm
            schema="adminPassword"
            submit="Reset password"
            save={async (input) => {
              await adminApi.reset(action.user.id, input);
              done('Password reset.');
            }}
          >
            <p>All sessions for @{action.user.username} will end.</p>
            <PasswordPair />
          </AdminForm>
        </Dialog>
      )}
      {action?.kind === 'status' && (
        <Dialog title={action.user.active ? 'Deactivate user' : 'Activate user'} onClose={close}>
          <p className="mb-5">
            @{action.user.username}{' '}
            {action.user.active
              ? 'will be signed out and lose admin access.'
              : 'will be able to sign in again.'}
          </p>
          {error && <p role="alert">{error}</p>}
          <Button
            disabled={busy}
            onClick={() =>
              run(async () => {
                await adminApi.status(action.user.id, !action.user.active);
                done(action.user.active ? 'User deactivated.' : 'User activated.');
              })
            }
          >
            {action.user.active ? 'Deactivate' : 'Activate'}
          </Button>
        </Dialog>
      )}
      {action?.kind === 'invite' && (
        <Dialog title="Invite user" onClose={close}>
          <p>Share this one-time code privately. It grants full admin access and expires in 24 hours.</p>
          <input
            aria-label="Invitation code"
            className="my-5"
            value={action.code}
            readOnly
            onFocus={(e) => e.currentTarget.select()}
          />
          <Button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(action.code);
                copy(true);
              } catch {
                fail('Select and copy the code manually.');
              }
            }}
          >
            {copied ? <Check /> : <Copy />}
            {copied ? 'Copied' : 'Copy code'}
          </Button>
          {error && <p role="alert">{error}</p>}
        </Dialog>
      )}
    </>
  );
}
