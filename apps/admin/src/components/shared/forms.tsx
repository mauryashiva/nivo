import { friendlyError } from '@nivo/api-client';
import type { AdminUser } from '@nivo/types';
import { Button } from '@nivo/ui';
import { Eye, EyeOff } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';

type Schema = {
  safeParse: (
    value: unknown,
  ) => { success: true; data: unknown } | { success: false; error: { issues: { message: string }[] } };
};
export function AdminForm({
  schema,
  save,
  submit,
  children,
}: {
  schema: Schema;
  save: (data: unknown) => Promise<unknown>;
  submit: string;
  children: ReactNode;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const result = schema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
        if (!result.success) {
          setError(result.error.issues[0]?.message ?? 'Check your details.');
          return;
        }
        setBusy(true);
        setError('');
        try {
          await save(result.data);
        } catch (e) {
          setError(friendlyError(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      {error && <p role="alert">{error}</p>}
      <Button type="submit" disabled={busy} className="mt-1">
        {busy ? 'Please wait…' : submit}
      </Button>
    </form>
  );
}
export function PasswordField({
  name = 'password',
  label = 'Password',
  current = false,
}: {
  name?: string;
  label?: string;
  current?: boolean;
}) {
  const [visible, reveal] = useState(false);
  const id = useId();
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="relative mt-1.5">
        <input
          type={visible ? 'text' : 'password'}
          id={id}
          name={name}
          required
          className="pr-12"
          autoComplete={current ? 'current-password' : 'new-password'}
          placeholder={current ? 'Enter your password' : 'At least 12 characters'}
          maxLength={128}
        />
        <button
          type="button"
          className="icon absolute right-1 top-0.5 muted"
          onClick={() => reveal(!visible)}
          aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}
export function PasswordPair({ create = false }: { create?: boolean }) {
  return (
    <>
      <PasswordField label={create ? 'Password' : 'New password'} />
      <PasswordField label="Confirm password" name="confirmPassword" />
    </>
  );
}
export function ProfileFields({ user }: { user?: AdminUser }) {
  return (
    <>
      <div className="profile-names">
        <label>
          First name
          <input
            name="firstName"
            autoComplete="given-name"
            maxLength={60}
            defaultValue={user?.firstName}
            required
          />
        </label>
        <label>
          Last name
          <input
            name="lastName"
            autoComplete="family-name"
            maxLength={60}
            defaultValue={user?.lastName}
            required
          />
        </label>
      </div>
      <label>
        Username
        <input
          name="username"
          autoComplete="username"
          maxLength={30}
          defaultValue={user?.username}
          autoCapitalize="none"
          required
        />
      </label>
      <label>
        Mobile number
        <span className="phone-field">
          <span aria-hidden="true">
            <svg aria-hidden="true" viewBox="0 0 30 20" width="24" height="16">
              <path fill="var(--flag-saffron)" d="M0 0h30v7H0z" />
              <path fill="var(--flag-white)" d="M0 7h30v6H0z" />
              <path fill="var(--flag-green)" d="M0 13h30v7H0z" />
              <circle cx="15" cy="10" r="2.5" fill="none" stroke="var(--flag-navy)" />
              <path stroke="var(--flag-navy)" d="M15 8v4m-2-2h4" />
            </svg>
            +91
          </span>
          <input
            name="phone"
            aria-label="Mobile number"
            autoComplete="tel-national"
            type="tel"
            inputMode="numeric"
            pattern="[6-9][0-9]{9}"
            title="Enter exactly 10 digits starting with 6, 7, 8 or 9"
            placeholder="10-digit number"
            defaultValue={user?.phone.slice(-10)}
            onInput={(e) => {
              e.currentTarget.value = e.currentTarget.value.replace(/\D/g, '');
            }}
            maxLength={10}
            required
          />
        </span>
      </label>
      <label>
        Email
        <input
          name="email"
          type="email"
          maxLength={254}
          autoComplete="email"
          defaultValue={user?.email}
          required
        />
      </label>
      {!user && <PasswordPair create />}
    </>
  );
}
