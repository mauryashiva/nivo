import type { Category } from '@nivo/types';
import { Brand, ThemeControls } from '@nivo/ui';
import {
  ChevronDown,
  CircleHelp,
  Heart,
  House,
  LayoutGrid,
  MapPin,
  Menu,
  Search,
  ShoppingBag,
  Tag,
  UserRound,
} from 'lucide-react';
import Link from 'next/link';
import type { Panel } from '@/types/store';

function trackHeaderHeight(header: HTMLElement) {
  const root = document.documentElement;
  const measure = () => root.style.setProperty('--store-header-height', `${header.offsetHeight}px`);
  const observer = new ResizeObserver(measure);
  measure();
  observer.observe(header, { box: 'border-box' });
  return () => {
    observer.disconnect();
    root.style.removeProperty('--store-header-height');
  };
}

type Props = {
  open: (p: Panel) => void;
  count: number;
  query: string;
  pin: string;
  loggedIn: boolean;
  categories: Category[];
};
export function Header({ open, count, query, pin, loggedIn, categories }: Props) {
  return (
    <>
      <header ref={trackHeaderHeight} className="site-header">
        <div className="wrap header-inner">
          <div className="top">
            <Link aria-label="Nivo home" href="/">
              <Brand />
            </Link>
            <button
              type="button"
              className={pin ? 'location has-pin' : 'location'}
              aria-label={pin ? `Deliver to ${pin}` : 'Set postcode'}
              onClick={() => open('location')}
            >
              <MapPin size={21} />
              <span>
                <small>Deliver to</small>
                {pin || 'Set postcode'} <ChevronDown size={14} className="inline" />
              </span>
            </button>
            <search className="contents">
              <form className="search" action="/">
                <input
                  key={query}
                  defaultValue={query}
                  type="search"
                  name="q"
                  aria-label="Search products"
                  maxLength={80}
                  placeholder="Search for products, brands and more"
                />
                <button type="submit" aria-label="Search">
                  <Search size={21} />
                </button>
              </form>
            </search>
            <div className="actions">
              <button
                type="button"
                onClick={() => open('account')}
                aria-label="Account"
                className="account"
              >
                <UserRound />
                <span>{loggedIn ? 'Account' : 'Sign in'}</span>
              </button>
              <button
                type="button"
                onClick={() => open('wishlist')}
                aria-label="Wishlist"
                className="icon header-wishlist"
              >
                <Heart />
              </button>
              <button
                type="button"
                onClick={() => open('bag')}
                aria-label={`Bag with ${count} items`}
                className="icon relative"
              >
                <ShoppingBag />
                <span className="count">{count}</span>
              </button>
            </div>
          </div>
          <nav className="desktop-nav" aria-label="Departments">
            <button
              type="button"
              className="flex items-center gap-2 font-extrabold"
              onClick={() => open('categories')}
            >
              <Menu size={19} />
              All categories
            </button>
            {categories
              .filter((category) => !category.parent)
              .slice(0, 6)
              .map(({ name: label, id }) => (
                <Link key={id} href={`/?category=${id}`}>
                  {label}
                </Link>
              ))}
            <Link href="/?deals=yes" className="ml-auto flex gap-2 items-center text-accent">
              <Tag size={17} />
              Today’s deals
            </Link>
          </nav>
          <div className="store-tools">
            <Link
              href="/help"
              className="shop-help"
              aria-label="Help and policies"
              title="Help and policies"
            >
              <CircleHelp size={20} aria-hidden="true" />
              <span>Help</span>
            </Link>
            <ThemeControls />
          </div>
        </div>
      </header>
      <nav className="tabs" aria-label="Main">
        <Link href="/">
          <House />
          Home
        </Link>
        <button type="button" onClick={() => open('categories')}>
          <LayoutGrid />
          Categories
        </button>
        <button type="button" onClick={() => open('wishlist')}>
          <Heart />
          Wishlist
        </button>
        <button type="button" onClick={() => open('bag')}>
          <ShoppingBag />
          Bag ({count})
        </button>
        <button type="button" onClick={() => open('account')}>
          <UserRound />
          Account
        </button>
      </nav>
    </>
  );
}
