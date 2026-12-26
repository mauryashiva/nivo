import { Brand } from '@nivo/ui';
import {
  Boxes,
  CreditCard,
  FolderTree,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Pin,
  PinOff,
  ReceiptText,
  Settings,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { productPages } from '@/types/products';

const pinKey = 'nivo.admin.sidebar.pinned';

export const sections = {
  Dashboard: LayoutDashboard,
  Products: Boxes,
  Categories: FolderTree,
  Orders: ShoppingBag,
  Payments: CreditCard,
  Refunds: ReceiptText,
  Users,
  Settings,
  'Change password': KeyRound,
};
export type Section = keyof typeof sections;
export function isSection(key: string): key is Section {
  return Object.hasOwn(sections, key);
}
export function Navigation({
  current,
  logout,
  open,
  close,
}: {
  current: Section;
  logout: () => void;
  open: boolean;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [pinned, setPinned] = useState(false);
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    setPinned(localStorage.getItem(pinKey) === 'true');
  }, []);
  function togglePin() {
    // Close immediately on unpin, even while the pointer is still over the logo.
    setPreview(false);
    setPinned(!pinned);
    localStorage.setItem(pinKey, String(!pinned));
  }
  useEffect(() => {
    const drawer = ref.current;
    if (open) drawer?.showModal();
    else drawer?.close();
    return () => drawer?.close();
  }, [open]);
  const content = (
    <>
      <nav aria-label="Admin navigation">
        {Object.entries(sections).map(([name, Icon]) => (
          <Fragment key={name}>
            <a
              className="side-link"
              href={`#${encodeURIComponent(name)}`}
              onClick={close}
              aria-current={name === current ? 'page' : undefined}
            >
              <Icon size={19} />
              <span>{name}</span>
            </a>
            {name === 'Products' && current === 'Products' && (
              <div className="product-nav">
                {productPages.map(([label, href]) => (
                  <a href={href} key={href} onClick={close}>
                    {label}
                  </a>
                ))}
              </div>
            )}
          </Fragment>
        ))}
      </nav>
      <button
        type="button"
        className="logout"
        onClick={() => {
          close();
          logout();
        }}
      >
        <LogOut size={19} />
        <span>Sign out</span>
      </button>
    </>
  );
  return (
    <>
      <aside
        className="sidebar"
        data-pinned={pinned}
        data-preview={preview}
        onPointerEnter={(event) => {
          if (event.pointerType !== 'touch') setPreview(true);
        }}
        onPointerLeave={() => setPreview(false)}
      >
        <button
          type="button"
          className="side-brand"
          aria-label="Pin Nivo sidebar"
          aria-pressed={pinned}
          title={pinned ? 'Unpin and collapse sidebar' : 'Pin sidebar open'}
          onClick={togglePin}
        >
          <Brand />
          <b>Admin</b>
          {pinned ? <PinOff size={16} /> : <Pin size={16} />}
        </button>
        {content}
      </aside>
      <dialog className="sidebar drawer" ref={ref} aria-label="Menu" onCancel={close}>
        {open && (
          <>
            <div className="side-brand">
              <Brand />
              <b>Admin</b>
              <button aria-label="Close menu" type="button" className="icon ml-auto" onClick={close}>
                <X />
              </button>
            </div>
            {content}
          </>
        )}
      </dialog>
    </>
  );
}
