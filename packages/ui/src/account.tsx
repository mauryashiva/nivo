'use client';
import { accountApi, friendlyError } from '@nivo/api-client';
import type { Session, User } from '@nivo/types';
import { useEffect, useState } from 'react';
import { Button } from './primitives';

export function useAccount() {
  const [session, setSession] = useState<Session>();
  const [error, setError] = useState('');
  useEffect(() => {
    accountApi
      .session()
      .then(setSession)
      .catch((e) => setError(friendlyError(e)));
  }, []);
  function setUser(user: User | null) {
    setSession((prev) => (prev ? { ...prev, user } : prev));
  }
  async function logout() {
    try {
      await accountApi.logout();
      setUser(null);
    } catch (error) {
      setError(friendlyError(error));
    }
  }
  return { session, setUser, error, logout };
}
export function Login({
  demo,
  admin = false,
  onLogin,
}: {
  demo: boolean;
  admin?: boolean;
  onLogin: (u: User) => void;
}) {
  const [register, setRegister] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(email: string, password: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (register) {
        await accountApi.register({ email, password });
        setRegister(false);
        setMessage('Check your inbox for a confirmation link before signing in.');
      } else onLogin(await accountApi.login({ email, password }));
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-4">
      {demo ? (
        <>
          <p className="muted">Local preview · Changes reset when the API restarts.</p>
          <Button
            disabled={busy}
            onClick={() =>
              submit(admin ? 'admin@example.test' : 'shopper@example.test', crypto.randomUUID())
            }
          >
            Continue as {admin ? 'demo admin' : 'demo shopper'}
          </Button>
        </>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            void submit(String(form.get('email')), String(form.get('password')));
          }}
        >
          <label>
            Email address
            <input required type="email" name="email" autoComplete="email" />
          </label>
          <label>
            Password
            <input
              required
              type="password"
              minLength={8}
              maxLength={128}
              name="password"
              autoComplete={register ? 'new-password' : 'current-password'}
            />
          </label>
          <Button type="submit" disabled={busy}>
            {register ? 'Create account' : 'Sign in'}
          </Button>
          {!admin && (
            <button type="button" className="link" onClick={() => setRegister(!register)}>
              {register ? 'Sign in instead' : 'Create a new account'}
            </button>
          )}
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
