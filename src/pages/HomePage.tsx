import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Star } from 'lucide-react';
import type { Product } from '../types';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { Countdown } from '../components/Countdown';

interface HomePageProps {
  navigate: (path: string) => void;
}

interface FeaturedReview {
  id: number;
  customer_name: string;
  rating: number;
  comment: string;
  product_name?: string;
  product_slug?: string;
}

export function HomePage({ navigate }: HomePageProps) {
  const { settings, notify } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [reviews, setReviews] = useState<FeaturedReview[]>([]);
  const [activeTab, setActiveTab] = useState<'all' | 'new' | 'bestseller'>('all');
  const [loading, setLoading] = useState(true);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);
  const heroVideoRef = useRef<HTMLVideoElement>(null);
  const sectionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const video = heroVideoRef.current;
    if (!video) return;

    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute('muted', '');

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const connection = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection;
    let inView = true;

    const updatePreload = () => {
      if (connection?.saveData) {
        video.preload = 'none';
        video.removeAttribute('autoplay');
        return;
      }
      video.preload = window.matchMedia('(max-width: 767px)').matches ? 'metadata' : 'auto';
    };

    const syncPlayback = () => {
      if (motionQuery.matches || document.hidden || connection?.saveData || !inView) {
        video.pause();
        return;
      }
      video.play().catch(() => {});
    };

    updatePreload();
    syncPlayback();

    let observer: IntersectionObserver | null = null;
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => {
          inView = entries[0]?.isIntersecting ?? true;
          syncPlayback();
        },
        { threshold: 0.05 }
      );
      observer.observe(video);
    }

    document.addEventListener('visibilitychange', syncPlayback);
    motionQuery.addEventListener('change', syncPlayback);
    window.addEventListener('resize', updatePreload);

    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', syncPlayback);
      motionQuery.removeEventListener('change', syncPlayback);
      window.removeEventListener('resize', updatePreload);
    };
  }, []);

  useEffect(() => {
    const node = sectionsRef.current;
    if (!node || !('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        node.dataset.paused = entries[0].isIntersecting ? 'false' : 'true';
      },
      { threshold: 0 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/products').then((r) => r.json()),
      fetch('/api/reviews/featured').then((r) => r.json()),
    ])
      .then(([prodData, revData]) => {
        if (!active) return;
        setProducts(prodData.products || []);
        setCategories(prodData.categories || []);
        setReviews(revData.reviews || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const displayedProducts = products.filter((p) => {
    if (activeTab === 'new') return p.is_new_arrival;
    if (activeTab === 'bestseller') return p.is_best_seller;
    return true;
  });

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubscribing(true);
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newsletterEmail }),
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to subscribe');
      notify(data.message || 'Subscribed.', 'success');
      setNewsletterEmail('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Subscription failed', 'error');
    } finally {
      setSubscribing(false);
    }
  };

  const heroImage = '/hero-poster.jpg';
  const promoImage =
    settings?.promo_image || '/src/assets/images/promo_atelier_fabric_1795155417513.jpg';

  return (
    <div>
      {/* 1. Architectural Hero Banner */}
      <section className="hero-section relative w-full min-h-[calc(100svh-var(--header-height,64px))] sm:min-h-[620px] lg:min-h-[660px] bg-[#050706] overflow-hidden flex flex-col justify-end">
        <video
          ref={heroVideoRef}
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          poster={heroImage}
          aria-hidden="true"
          className="hero-video absolute inset-0 z-0 w-full h-full object-cover object-[56%_38%] sm:object-center"
          style={{ filter: 'brightness(1.15) saturate(1.2)' }}
        >
          <source src="/hero.mp4" type="video/mp4" />
        </video>
        <div className="absolute inset-0 z-[1] bg-gradient-to-r from-black/90 via-black/45 to-transparent" />
        <div className="absolute inset-0 z-[1] bg-gradient-to-t from-black/90 via-black/50 to-black/20 md:hidden" />

        <div className="hero-copy relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-10 sm:pb-14">
          <div className="max-w-xl space-y-4">
            <p className="text-xs font-medium tracking-widest uppercase text-muted/70">
              LIMITED DOOMSDAY DROP
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold text-ink leading-[1.08] tracking-tight text-balance">
              {settings?.hero_title || 'HELL ANSWERS TO ME . FOR I AM DOOM '}
            </h1>
            <Countdown />
          </div>
        </div>
      </section>

      <div ref={sectionsRef} className="home-sections">
        <div className="home-sections__bg" aria-hidden="true" />
        <div className="home-sections__shade" aria-hidden="true" />
        <div className="home-flames" aria-hidden="true">
          <span className="flame flame--left" />
          <span className="flame flame--right" />
          <span className="flame flame--bottom-a" />
          <span className="flame flame--bottom-b" />
        </div>

        <div className="relative z-10">
          {/* 2. New Arrivals & Best Sellers Curated Grid */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-8 border-b border-primary/40">
          <div>
            <p className="text-xs uppercase tracking-widest text-muted mb-2">Studio Catalog</p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
              {activeTab === 'new'
                ? 'New Arrivals'
                : activeTab === 'bestseller'
                ? 'Best Sellers'
                : 'Featured Editions'}
            </h2>
          </div>

          <div className="flex items-center gap-1 p-1 bg-surface border border-primary/40 self-start sm:self-auto">
            {(
              [
                { id: 'all', label: 'All Pieces' },
                { id: 'new', label: 'New Arrivals' },
                { id: 'bestseller', label: 'Best Sellers' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-accent text-bg shadow-xs'
                    : 'text-muted hover:text-accent'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-8 pt-10">
            {[1, 2, 3].map((n) => (
              <div key={n} className="space-y-3 animate-pulse">
                <div className="aspect-[4/3] bg-surface" />
                <div className="h-3 w-24 bg-surface" />
                <div className="h-5 w-48 bg-surface" />
              </div>
            ))}
          </div>
        ) : displayedProducts.length === 0 ? (
          <div className="py-20 text-center border border-dashed border-primary/40 mt-10 px-6 bg-surface">
            <h3 className="font-display text-lg font-medium text-ink">
              Store catalog is ready for your first T-shirts
            </h3>
            <p className="text-sm text-muted mt-1 max-w-md mx-auto">
              Add T-shirt products, upload multiple photos, and configure sizes, colours, pricing,
              and stock directly in your Admin Studio dashboard.
            </p>
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="mt-5 px-5 py-2.5 bg-accent text-bg text-xs font-medium hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59]"
            >
              Add Products in Admin Studio
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-8 sm:gap-x-8 sm:gap-y-12 pt-10">
            {displayedProducts.slice(0, 6).map((product) => (
              <ProductCard key={product.id} product={product} navigate={navigate} />
            ))}
          </div>
        )}

        <div className="mt-12 flex justify-center">
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="inline-flex items-center gap-2 px-6 py-3 border border-accent text-sm font-medium text-ink hover:bg-accent hover:text-bg transition-colors"
          >
            <span>View Full Catalog</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

          {/* 3. Editorial Promotional Banner & Featured Collections */}
          <section className="border-y border-primary/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-stretch">
            <div className="relative min-h-[340px] bg-surface overflow-hidden">
              <img
                src={promoImage}
                alt="Heavyweight cotton jersey stack"
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex flex-col justify-between py-2 space-y-8">
              <div className="space-y-4">
                <p className="text-xs uppercase tracking-widest text-muted">
                  Craft & Collections
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-ink tracking-tight text-balance">
                  Built on 280 GSM combed cotton and zero-torque collar ribbing.
                </h2>
                <p className="text-sm sm:text-base text-muted leading-relaxed">
                  Every silhouette is cut to hold structure across seasons, dispatched directly from
                  our Mumbai studio with live Shiprocket courier tracking across India.
                </p>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Browse by Fit Collection
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  {(categories.length > 0
                    ? categories
                    : ['Boxy Fit', 'Oversized', 'Heavyweight Crew']
                  ).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => navigate(`/shop?category=${encodeURIComponent(cat)}`)}
                      data-hover-lift
                      className="flex items-center justify-between px-4 py-3.5 bg-surface border border-primary/40 text-sm font-medium text-ink hover:border-accent transition-colors text-left"
                    >
                      <span>{cat}</span>
                      <ArrowRight className="w-4 h-4 text-muted" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Customer Reviews & Newsletter */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-7 space-y-8">
            <div>
              <p className="text-xs uppercase tracking-widest text-muted mb-2">
                Verified Impressions
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
                Worn across India.
              </h2>
            </div>

            {reviews.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {reviews.slice(0, 4).map((rev) => (
                  <div
                    key={rev.id}
                    data-hover-lift
                    className="p-6 bg-surface border border-primary/40 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center gap-1 text-ink">
                        {Array.from({ length: rev.rating }).map((_, idx) => (
                          <Star key={idx} className="w-3.5 h-3.5 fill-accent" />
                        ))}
                      </div>
                      <p className="text-sm text-muted leading-relaxed">“{rev.comment}”</p>
                    </div>
                    <div className="text-xs text-muted pt-2 border-t border-primary/20">
                      <span className="font-medium text-ink">{rev.customer_name}</span>
                      {rev.product_name && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{rev.product_name}</span>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">
                Customer reviews appear here as buyers rate their orders.
              </p>
            )}
          </div>

          <div className="lg:col-span-5 bg-surface text-ink border border-primary/40 p-8 sm:p-10 flex flex-col justify-between">
            <div className="space-y-3">
              <p className="text-xs uppercase tracking-widest text-muted">Studio Dispatch</p>
              <h3 className="font-display text-2xl font-semibold tracking-tight text-balance">
                First access to small-batch drops and restocks.
              </h3>
              <p className="text-sm text-muted leading-relaxed">
                Receive restock alerts and early access codes. Zero spam—strictly garment releases.
              </p>
            </div>

            <form onSubmit={handleNewsletter} className="mt-8 space-y-3">
              <label htmlFor="newsletter-email" className="sr-only">
                Email address
              </label>
              <input
                id="newsletter-email"
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full px-4 py-3 bg-bg border border-primary/40 text-sm text-ink placeholder:text-muted focus:outline-none focus:border-accent"
              />
              <button
                type="submit"
                disabled={subscribing}
                className="w-full py-3 bg-accent text-bg text-sm font-semibold hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59] transition-colors disabled:opacity-60"
              >
                {subscribing ? 'Subscribing...' : 'Join Dispatch List'}
              </button>
            </form>
          </div>
        </div>
          </section>
        </div>
      </div>
    </div>
  );
}
