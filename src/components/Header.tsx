import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Menu, Search, ShoppingBag, User as UserIcon, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

interface HeaderProps {
  currentPath: string;
  navigate: (path: string) => void;
}

export function Header({ currentPath, navigate }: HeaderProps) {
  const { settings, user, cartCount, setCartOpen } = useStore();
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [headerHeight, setHeaderHeight] = useState(64);
  const headerRootRef = useRef<HTMLDivElement>(null);

  const brandName = settings?.brand_name || 'DOOMSDAY';
  const promoText = settings?.promo_banner_text;

  const activePath = currentPath.split('?')[0];
  const navItems = [
    { label: 'Home', path: '/' },
    { label: 'Shop', path: '/shop' },
    { label: 'Collection', path: '/collection' },
    { label: 'Custom T-Shirt', path: '/custom-tshirt' },
    { label: 'Contact', path: '/contact' },
  ];

  useEffect(() => {
    const node = headerRootRef.current;
    if (!node) return;

    const measure = () => {
      const height = node.getBoundingClientRect().height;
      setHeaderHeight(height);
      document.documentElement.style.setProperty('--header-height', `${Math.round(height)}px`);
    };
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(node);
    window.addEventListener('resize', measure);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    const desktopQuery = window.matchMedia('(min-width: 768px)');
    const onChange = () => {
      if (desktopQuery.matches) setMobileMenuOpen(false);
    };
    desktopQuery.addEventListener('change', onChange);
    return () => desktopQuery.removeEventListener('change', onChange);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/shop?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchOpen(false);
      setSearchQuery('');
    }
  };

  return (
    <div
      ref={headerRootRef}
      className="site-header sticky top-0 z-40 bg-surface/95 backdrop-blur-md border-b border-primary/40"
    >
      {!bannerDismissed && promoText && (
        <div className="bg-accent text-bg text-xs h-8 px-4 flex items-center justify-center relative">
          <p className="truncate pr-8 tracking-wide">{promoText}</p>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss announcement"
            data-compact
            className="absolute right-3 p-1 text-bg/70 hover:text-bg transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle menu"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-panel"
            className="md:hidden p-2 -ml-2 text-ink"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              navigate('/');
            }}
            className="font-display text-lg sm:text-xl font-semibold tracking-tight text-ink whitespace-nowrap shrink-0"
          >
            {brandName}
          </a>
        </div>

        {/* Zone 2: 5 Single-Line Nav Links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-muted">
          {navItems.map((item) => {
            const isActive = activePath === item.path;
            return (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(item.path);
                }}
                className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 border-b ${
                  isActive
                    ? 'text-accent border-accent'
                    : 'border-transparent hover:text-accent hover:border-primary/40'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Primary Action & Utility Triggers */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setSearchOpen(!searchOpen);
            }}
            aria-label="Search catalog"
            className="p-2 text-muted hover:text-accent transition-colors"
          >
            <Search className="w-4 h-4" />
          </button>
          <a
            href={user?.role === 'admin' ? '/admin' : '/account'}
            onClick={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              navigate(user?.role === 'admin' ? '/admin' : '/account');
            }}
            aria-label="Account"
            className="p-2 text-muted hover:text-accent transition-colors flex items-center gap-1.5 text-sm font-medium whitespace-nowrap shrink-0"
          >
            <UserIcon className="w-4 h-4" />
            <span className="hidden lg:inline">
              {user ? (user.role === 'admin' ? 'Admin' : user.name.split(' ')[0]) : 'Account'}
            </span>
          </a>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setCartOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-accent text-bg text-xs sm:text-sm font-medium hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59] transition-colors whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Bag</span>
            <span className="font-mono-tabular">({cartCount})</span>
          </button>
        </div>
      </header>

      {/* Expandable Search Bar */}
      {searchOpen && (
        <div className="border-t border-primary/40 bg-surface px-4 sm:px-6 lg:px-8 py-3">
          <form onSubmit={handleSearchSubmit} className="max-w-3xl mx-auto flex items-center gap-3">
            <Search className="w-4 h-4 text-muted shrink-0" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search heavyweight tees, fits, or colors..."
              className="w-full text-sm py-1.5 bg-transparent focus:outline-none text-ink placeholder:text-muted"
            />
            <button
              type="submit"
              className="px-4 py-1.5 bg-accent text-bg text-xs font-medium whitespace-nowrap shrink-0"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className="p-1.5 text-muted hover:text-accent"
            >
              <X className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Mobile Nav Drawer */}
      {mobileMenuOpen &&
        createPortal(
          <div className="md:hidden">
            <div
              onClick={() => setMobileMenuOpen(false)}
              style={{ top: headerHeight }}
              className="mobile-menu-overlay fixed inset-x-0 bottom-0 z-20 bg-black/55 backdrop-blur-[2px]"
              aria-hidden="true"
            />
            <div
              id="mobile-nav-panel"
              style={{ top: headerHeight }}
              className="mobile-menu-panel fixed bottom-0 left-0 z-30 w-[82%] max-w-xs bg-surface border-r border-primary/40 shadow-2xl flex flex-col"
            >
              <div className="flex-1 overflow-y-auto px-5 py-6">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-muted mb-3">
                  Navigate
                </p>
                <nav className="space-y-1">
                  {navItems.map((item) => {
                    const isActive = activePath === item.path;
                    return (
                      <a
                        key={item.path}
                        href={item.path}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(item.path);
                          setMobileMenuOpen(false);
                        }}
                        className={`flex items-center py-3 text-sm font-medium border-b border-primary/20 ${
                          isActive ? 'text-accent' : 'text-ink'
                        }`}
                      >
                        {item.label}
                      </a>
                    );
                  })}
                </nav>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-muted mt-6 mb-3">
                  Orders & Account
                </p>
                <nav className="space-y-1">
                  <a
                    href="/track-order"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/track-order');
                      setMobileMenuOpen(false);
                    }}
                    className="flex items-center py-3 text-sm font-medium border-b border-primary/20 text-ink"
                  >
                    Track Order
                  </a>
                  <a
                    href={user?.role === 'admin' ? '/admin' : '/account'}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(user?.role === 'admin' ? '/admin' : '/account');
                      setMobileMenuOpen(false);
                    }}
                    className="flex items-center py-3 text-sm font-medium border-b border-primary/20 text-ink"
                  >
                    {user ? 'My Account' : 'Sign In / Register'}
                  </a>
                </nav>
              </div>
              <div className="px-5 py-4 border-t border-primary/40">
                <p className="text-[11px] text-muted leading-relaxed">
                  {settings?.brand_tagline ||
                    'Architectural heavyweight cotton essentials engineered in India.'}
                </p>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
