import React from 'react';
import { useStore } from '../context/StoreContext';

interface FooterProps {
  navigate: (path: string) => void;
}

export function Footer({ navigate }: FooterProps) {
  const { settings } = useStore();
  const brandName = settings?.brand_name || 'DOOMSDAY';

  const link = (label: string, path: string) => (
    <a
      href={path}
      onClick={(e) => {
        e.preventDefault();
        navigate(path);
      }}
      className="text-sm text-muted hover:text-ink transition-colors block py-1"
    >
      {label}
    </a>
  );

  return (
    <footer className="site-footer bg-surface text-ink border-t border-primary/40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 sm:gap-12">
          <div className="md:col-span-1 space-y-4">
            <div className="font-display text-xl font-semibold tracking-tight">{brandName}</div>
            <p className="text-sm text-muted leading-relaxed">
              {settings?.brand_tagline || 'Architectural heavyweight cotton essentials engineered in India.'}
            </p>
            <div className="text-xs text-muted space-y-1 pt-2">
              <p>{settings?.store_address || 'Mumbai, India'}</p>
              <p>{settings?.support_email || 'care@koraatelier.in'}</p>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-wider text-muted/70 uppercase mb-4">
              Catalog
            </h3>
            {link('All T-Shirts', '/shop')}
            {link('New Arrivals', '/shop?filter=new')}
            {link('Best Sellers', '/shop?filter=bestseller')}
            {link('Track Order', '/track-order')}
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-wider text-muted/70 uppercase mb-4">
              Policies & Care
            </h3>
            {link('Shipping Policy', '/shipping-policy')}
            {link('Return & Refund Policy', '/refund-policy')}
            {link('Privacy Policy', '/privacy-policy')}
            {link('Terms & Conditions', '/terms')}
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-wider text-muted/70 uppercase mb-4">
              Connect & Studio
            </h3>
            {link('Contact Support', '/contact')}
            {link('Customer Account', '/account')}
            {link('Admin Dashboard', '/admin')}
            <div className="flex items-center gap-4 pt-4 text-xs text-muted">
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noreferrer"
                className="hover:text-ink transition-colors"
              >
                Instagram
              </a>
              <span aria-hidden="true">·</span>
              <a
                href="https://x.com"
                target="_blank"
                rel="noreferrer"
                className="hover:text-ink transition-colors"
              >
                X / Twitter
              </a>
              <span aria-hidden="true">·</span>
              <a
                href="https://youtube.com"
                target="_blank"
                rel="noreferrer"
                className="hover:text-ink transition-colors"
              >
                YouTube
              </a>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-primary/40 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted">
          <p>
            © {new Date().getFullYear()} {brandName}. All rights reserved.
          </p>
          <p>Pan-India Prepaid Delivery via Shiprocket · UPI, Cards & Net Banking via Razorpay</p>
        </div>
      </div>
    </footer>
  );
}
