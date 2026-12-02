import React, { useCallback, useEffect, useState } from 'react';
import { StoreProvider } from './context/StoreContext';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { ScrollAnimations } from './components/ScrollAnimations';
import { HomePage } from './pages/HomePage';
import { ShopPage } from './pages/ShopPage';
import { CollectionsPage } from './pages/CollectionsPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CustomTShirtPage } from './pages/CustomTShirtPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { TrackOrderPage } from './pages/TrackOrderPage';
import { AccountPage } from './pages/AccountPage';
import { AdminPage } from './pages/AdminPage';
import { ContactPage, PolicyPage } from './pages/PolicyPages';

function AppRouter() {
  const [locationUrl, setLocationUrl] = useState(
    () => window.location.pathname + window.location.search
  );

  useEffect(() => {
    const onPopState = () => {
      setLocationUrl(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const connection = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection;
    if (connection?.saveData) {
      document.documentElement.classList.add('save-data');
    }
  }, []);

  const navigate = useCallback((path: string) => {
    if (path === window.location.pathname + window.location.search) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    window.history.pushState({}, '', path);
    setLocationUrl(path);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const [pathname, queryString = ''] = locationUrl.split('?');

  let content: React.ReactNode = null;
  if (pathname === '/' || pathname === '') {
    content = <HomePage navigate={navigate} />;
  } else if (pathname === '/shop') {
    content = <ShopPage queryString={queryString} navigate={navigate} />;
  } else if (pathname === '/collection' || pathname === '/collections') {
    content = <CollectionsPage navigate={navigate} />;
  } else if (pathname === '/custom-tshirt') {
    content = <CustomTShirtPage navigate={navigate} />;
  } else if (pathname.startsWith('/product/')) {
    const slug = pathname.replace('/product/', '');
    content = <ProductDetailPage slug={slug} navigate={navigate} />;
  } else if (pathname === '/checkout') {
    content = <CheckoutPage navigate={navigate} />;
  } else if (pathname === '/track-order') {
    content = <TrackOrderPage queryString={queryString} />;
  } else if (pathname === '/account') {
    content = <AccountPage navigate={navigate} />;
  } else if (pathname === '/admin') {
    content = <AdminPage navigate={navigate} />;
  } else if (pathname === '/contact') {
    content = <ContactPage />;
  } else if (pathname === '/privacy-policy') {
    content = <PolicyPage type="privacy" />;
  } else if (pathname === '/terms') {
    content = <PolicyPage type="terms" />;
  } else if (pathname === '/shipping-policy') {
    content = <PolicyPage type="shipping" />;
  } else if (pathname === '/refund-policy') {
    content = <PolicyPage type="refund" />;
  } else {
    content = <HomePage navigate={navigate} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-bg text-ink">
      <ScrollAnimations routeKey={locationUrl} />
      <Header currentPath={locationUrl} navigate={navigate} />
      <main className="flex-1">{content}</main>
      <Footer navigate={navigate} />
      <CartDrawer navigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppRouter />
    </StoreProvider>
  );
}
