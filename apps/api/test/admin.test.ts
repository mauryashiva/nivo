import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'dotenv';
import { createApp } from '@/app';
import { validate } from '@/config/environment';
import { AdminRepository } from '@/modules/admin/admin.ports';
import { digest, invitationCode } from '@/modules/admin/password';

test('admin setup, invitations, account changes and independent JWT sessions', async (t) => {
  const app = await createApp(validate({ ...parse(readFileSync('.env.demo')), NODE_ENV: 'test' }, true));
  await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  const base = await app.getUrl();
  const call = (
    path: string,
    method = 'GET',
    cookie = '',
    body?: unknown,
    origin = 'http://localhost:3001',
  ) =>
    fetch(`${base}/api/admin/${path}`, {
      method,
      headers: { cookie, origin, 'x-nivo-request': '1', 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  const password = randomUUID();
  const profile = {
    firstName: 'Test',
    lastName: 'User',
    email: 'user@example.test',
    username: 'tester',
    phone: '9876543210',
  };
  const data = { ...profile, password, confirmPassword: password };
  const login = async (identifier: string, password: string) => {
    const result = await call('auth/login', 'POST', '', { identifier, password });
    assert.equal(result.status, 201);
    assert.match(result.headers.get('set-cookie') ?? '', /HttpOnly/);
    return result.headers.get('set-cookie')?.split(';')[0] ?? '';
  };
  const repo = app.get(AdminRepository);
  await assert.rejects(repo.invite(digest(invitationCode()), true, new Date(Date.now() + 50000)));
  const admin = await login('admin', 'demo-only-admin');
  const session = await (await call('auth/session', 'GET', admin)).json();
  assert.equal(session.signup, false);
  assert.equal((await call('users', 'GET', admin, undefined, 'http://localhost:3000')).status, 403);
  assert.equal((await call('users', 'GET', `${admin}bad`)).status, 401);
  assert.equal((await call('signup', 'PATCH', '', { enabled: true })).status, 401);
  assert.equal(
    (await call(`users/${session.user.id}/status`, 'PATCH', admin, { active: false })).status,
    403,
  );
  assert.equal(
    (
      await call(`users/${session.user.id}/password`, 'PATCH', admin, {
        password,
        confirmPassword: password,
      })
    ).status,
    403,
  );
  const signup = (code: string) => call('auth/signup', 'POST', '', { ...data, code });
  assert.equal((await signup(invitationCode())).status, 403);
  for (const bad of [
    { phone: '1234567890' },
    { phone: '987654321' },
    { phone: '98765432100' },
    { confirmPassword: 'wrong' },
    { role: 'admin' },
  ]) {
    assert.equal((await call('users', 'POST', admin, { ...data, ...bad })).status, 400);
  }
  const second = { ...data, phone: '7896541230', username: 'created', email: 'created@example.test' };
  const created = await call('users', 'POST', admin, second);
  assert.equal(created.status, 201);
  const user = await created.json();
  assert.equal(user.phone, `+91${second.phone}`);
  assert.ok(!('passwordHash' in user));
  assert.equal((await call('users', 'POST', admin, second)).status, 409);
  const userPath = `users/${user.id}`;
  const secondSession = await login('CREATED', password);
  assert.equal(
    (
      await call(userPath, 'PATCH', admin, {
        ...profile,
        phone: second.phone,
        username: 'renamed',
        email: second.email,
      })
    ).status,
    200,
  );
  assert.equal((await call(`${userPath}/status`, 'PATCH', admin, { active: false })).status, 200);
  assert.equal((await call('users', 'GET', secondSession)).status, 401);
  assert.equal(
    (await call('auth/login', 'POST', '', { identifier: second.email, password })).status,
    401,
  );
  assert.equal((await call(`${userPath}/status`, 'PATCH', admin, { active: true })).status, 200);
  const thirdSession = await login(second.email, password);
  const next = randomUUID();
  assert.equal(
    (await call(`${userPath}/password`, 'PATCH', admin, { password: next, confirmPassword: next }))
      .status,
    200,
  );
  assert.equal((await call('users', 'GET', thirdSession)).status, 401);
  const fourthSession = await login('renamed', next);
  assert.equal(
    (
      await call('password', 'PATCH', fourthSession, {
        currentPassword: 'wrong',
        password,
        confirmPassword: password,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await call('password', 'PATCH', fourthSession, {
        currentPassword: next,
        password,
        confirmPassword: password,
      })
    ).status,
    200,
  );
  assert.equal((await call('users', 'GET', fourthSession)).status, 401);
  const toggle = (enabled: boolean) => call('signup', 'PATCH', admin, { enabled });
  const invite = async () => (await (await call('invitations', 'POST', admin)).json()).code;
  await toggle(true);
  const stale = await invite();
  await toggle(false);
  await toggle(true);
  assert.equal((await signup(stale)).status, 403);
  const code = await invite();
  assert.equal((await signup(code)).status, 201);
  assert.equal((await signup(code)).status, 403);
  await toggle(false);
  const final = await login(profile.email, password);
  assert.equal((await (await call('users?q=tester', 'GET', final)).json()).total, 1);
  assert.equal((await call('auth/logout', 'POST', final)).status, 201);
  assert.equal((await call('users', 'GET', final)).status, 401);
});
