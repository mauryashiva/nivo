'use client';
import { friendlyError } from '@nivo/api-client';
import type { AdminSession, AdminUser } from '@nivo/types';
import { Button, LiveContext, LoadingRows, useLiveConnection } from '@nivo/ui';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { adminApi, clearAdminCache } from '@/api/admin.api';
import { Access } from '@/components/auth/access';
import { AdminHeader } from '@/components/layout/header';
import { isSection, Navigation, type Section } from '@/components/layout/navigation';
import { AdminForm, PasswordField, PasswordPair } from '@/components/shared/forms';

const Overview = dynamic(() => import('@/components/layout/overview').then((m) => m.Overview), {
  loading: LoadingRows,
});
const Users = dynamic(() => import('@/components/users/users').then((m) => m.Users), {
  loading: LoadingRows,
});
const ProductWorkspace = dynamic(
  () => import('@/components/products/workspace').then((m) => m.ProductWorkspace),
  { loading: LoadingRows },
);
const PaymentList = dynamic(() => import('@/components/payments/payments').then((m) => m.PaymentList), {
  loading: LoadingRows,
});
const PaymentSettings = dynamic(
  () => import('@/components/payments/payments').then((m) => m.PaymentSettings),
  { loading: LoadingRows },
);

export default function Page() {
  const [session, setSession] = useState<AdminSession>();
  const [message, notice] = useState('');
  const [page, navigate] = useState<Section>('Dashboard');
  const [open, show] = useState(false);
  const owner = useRef<string | undefined>(undefined);
  const request = useRef(0);
  const refresh = useCallback(async () => {
    try {
      const current = ++request.current;
      const next = await adminApi.session();
      if (current !== request.current) return;
      if (owner.current !== next.user?.id || !next.user) clearAdminCache();
      owner.current = next.user?.id;
      setSession(next);
    } catch (e) {
      notice(friendlyError(e));
    }
  }, []);
  const end = useCallback(
    (text: string) => {
      clearAdminCache();
      owner.current = undefined;
      setSession((s) => s && { ...s, user: null });
      notice(text);
      show(false);
      window.location.hash = '';
      void refresh();
    },
    [refresh],
  );
  useEffect(() => {
    function route() {
      const key = location.hash.slice(1).replaceAll('%20', ' ');
      navigate(key.startsWith('Products/') ? 'Products' : isSection(key) ? key : 'Dashboard');
      window.scrollTo(0, 0);
    }
    function expired() {
      end('Your session ended. Sign in again.');
    }
    route();
    void refresh();
    window.addEventListener('hashchange', route);
    window.addEventListener('admin-expired', expired);
    window.addEventListener('focus', refresh);
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 60000);
    return () => {
      window.removeEventListener('hashchange', route);
      window.removeEventListener('admin-expired', expired);
      window.removeEventListener('focus', refresh);
      clearInterval(timer);
    };
  }, [end, refresh]);
  function update(user: AdminUser) {
    ++request.current;
    clearAdminCache();
    owner.current = user.id;
    setSession((s) => s && { ...s, user, initial: false });
    notice('');
  }
  async function logout() {
    try {
      await adminApi.logout();
      end('');
    } catch (e) {
      notice(friendlyError(e));
    }
  }
  const versions = useLiveConnection('admin', session?.user?.id);
  if (!session?.user)
    return <Access session={session} onLogin={update} refresh={refresh} notice={message} />;
  const user = session.user;
  return (
    <div className="workspace" key={user.id}>
      <Navigation current={page} open={open} close={() => show(false)} logout={logout} />
      <div className="min-w-0">
        <AdminHeader user={user} onMenu={() => show(true)} />
        <LiveContext value={versions}>
          <main className="content">
            {message && (
              <p role="alert" className="mb-4">
                {message}
              </p>
            )}
            {page === 'Users' ? (
              <Users me={user} onEdit={update} />
            ) : page === 'Products' ? (
              <ProductWorkspace />
            ) : page === 'Payments' || page === 'Refunds' ? (
              <PaymentList key={page} refunds={page === 'Refunds'} />
            ) : page === 'Settings' ? (
              <>
                <div className="page-title">
                  <h1>Settings</h1>
                </div>
                <div className="grid gap-4 max-w-xl">
                  <PaymentSettings />
                  <section className="panel p-6">
                    <h2 className="text-lg mb-3">Your account</h2>
                    <b>
                      {user.firstName} {user.lastName}
                    </b>
                    <p className="muted">
                      @{user.username} · {user.email}
                    </p>
                    <div className="flex flex-wrap gap-4 mt-4">
                      <a className="link" href="#Users">
                        Manage users
                      </a>
                      <a className="link" href="#Change%20password">
                        Change password
                      </a>
                    </div>
                  </section>
                  <Button className="ghost justify-self-start" onClick={logout}>
                    Sign out
                  </Button>
                </div>
              </>
            ) : page === 'Change password' ? (
              <>
                <div className="page-title">
                  <h1>Change password</h1>
                </div>
                <section className="panel max-w-md p-6">
                  <AdminForm
                    schema="adminChange"
                    submit="Change password"
                    save={async (data) => {
                      await adminApi.change(data);
                      end('Password changed. Sign in again.');
                    }}
                  >
                    <p className="muted">Changing your password signs you out on every device.</p>
                    <PasswordField current label="Current password" name="currentPassword" />
                    <PasswordPair />
                  </AdminForm>
                </section>
              </>
            ) : (
              <Overview key={page} section={page} />
            )}
          </main>
        </LiveContext>
      </div>
    </div>
  );
}
