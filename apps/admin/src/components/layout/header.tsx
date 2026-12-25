import type { AdminUser } from '@nivo/types';
import { Menu } from 'lucide-react';
import { ThemeControls } from '@/components/layout/theme-controls';

export function AdminHeader({ user, onMenu }: { user: AdminUser; onMenu: () => void }) {
  return (
    <header className="topbar">
      <button type="button" className="icon mobile" aria-label="Open menu" onClick={onMenu}>
        <Menu size={22} />
      </button>
      <b className="muted">Store admin</b>
      <ThemeControls />
      <a href="#Settings" className="admin-profile" aria-label="Account settings">
        <span className="avatar">
          {user.firstName[0]}
          {user.lastName[0]}
        </span>
        <b>{user.firstName}</b>
      </a>
    </header>
  );
}
