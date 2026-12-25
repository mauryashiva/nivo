import { friendlyError } from '@nivo/api-client';
import { type AdminSession, type AdminUser, adminCredentials, adminSignup } from '@nivo/types';
import { Brand, Button, Dialog } from '@nivo/ui';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { useState } from 'react';
import { adminApi } from '@/api/admin.api';
import { Parcel } from '@/components/auth/parcel';
import { ThemeControls } from '@/components/layout/theme-controls';
import { AdminForm, PasswordField, ProfileFields } from '@/components/shared/forms';

export function Access({
  session,
  onLogin,
  refresh,
  notice,
}: {
  session?: AdminSession;
  onLogin: (user: AdminUser) => void;
  refresh: () => void;
  notice: string;
}) {
  const [register, open] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const setup = session?.initial;
  return (
    <main className="access">
      <section className="illustration">
        <div className="flex items-center gap-4">
          <Brand />
          <span className="brand-tag">Admin</span>
        </div>
        <Parcel />
        <div className="intro">
          <h2>Store management</h2>
          <p>Manage products, orders and your team in one place.</p>
        </div>
      </section>
      <div className="entry">
        <div className="entry-toolbar">
          <span className="flex items-center gap-3">
            <Brand />
            <b>Admin</b>
          </span>
          <ThemeControls />
        </div>
        <section className="login">
          <div className="lock">
            <LockKeyhole size={24} />
          </div>
          <h1>Admin sign in</h1>
          <p className="muted mb-7">Sign in to manage your Nivo store.</p>
          {(message || notice) && (
            <p className="mb-4" role="status">
              {message || notice}
            </p>
          )}
          {session ? (
            <>
              <AdminForm
                schema={adminCredentials}
                submit="Sign in"
                save={async (input) => onLogin(await adminApi.login(input))}
              >
                <label>
                  Username or email
                  <input
                    name="identifier"
                    placeholder="Enter your username or email"
                    autoComplete="username"
                    autoCapitalize="none"
                    required
                    maxLength={254}
                  />
                </label>
                <PasswordField current />
              </AdminForm>
              {session.demo && (
                <Button
                  className="ghost mt-3 w-full"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      onLogin(
                        await adminApi.login({ identifier: 'admin', password: 'demo-only-admin' }),
                      );
                    } catch (e) {
                      setError(friendlyError(e));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Continue as demo admin
                </Button>
              )}
              {error && <p role="alert">{error}</p>}
              {(session.signup || setup) && (
                <div className="mt-6 border-t border-line pt-4 text-center">
                  <button type="button" className="link" onClick={() => open(true)}>
                    {setup ? 'Set up first admin' : 'Sign up with an invitation'}
                    <ArrowRight size={16} />
                  </button>
                </div>
              )}
            </>
          ) : notice ? (
            <Button onClick={refresh}>Try again</Button>
          ) : (
            <p>Checking access…</p>
          )}
        </section>
      </div>
      {register && (
        <Dialog title={setup ? 'Set up first admin' : 'Admin signup'} onClose={() => open(false)}>
          <AdminForm
            schema={adminSignup}
            submit="Create account"
            save={async (data) => {
              await adminApi.signup(data);
              setMessage('Account created. Sign in with your new details.');
              open(false);
              refresh();
            }}
          >
            {setup ? (
              <p className="muted">
                Run <code>pnpm admin:setup</code> from the project folder. Enter the private code below
                within 15 minutes.
              </p>
            ) : (
              <p className="muted">Enter the one-time code from your store administrator.</p>
            )}
            <label>
              {setup ? 'Setup code' : 'Invitation code'}
              <input name="code" autoComplete="one-time-code" required />
            </label>
            <ProfileFields />
          </AdminForm>
        </Dialog>
      )}
    </main>
  );
}
