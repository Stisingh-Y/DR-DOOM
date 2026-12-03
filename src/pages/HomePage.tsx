import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Volume2, VolumeX } from 'lucide-react';
import type { Product } from '../types';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { Countdown } from '../components/Countdown';

interface HomePageProps {
  navigate: (path: string) => void;
}

const HERO_SOUND_KEY = 'doomsday-hero-sound';

export function HomePage({ navigate }: HomePageProps) {
  const { settings } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'all' | 'new' | 'bestseller'>('all');
  const [loading, setLoading] = useState(true);
  const [soundOn, setSoundOn] = useState(false);
  const [heroReady, setHeroReady] = useState(false);
  const heroVideoRef = useRef<HTMLVideoElement>(null);
  const sectionsRef = useRef<HTMLDivElement>(null);
  const heroInViewRef = useRef(true);
  const soundPreferenceRef = useRef(true);
  const soundUnlockedRef = useRef(false);

  useEffect(() => {
    try {
      soundPreferenceRef.current = window.sessionStorage.getItem(HERO_SOUND_KEY) !== 'off';
    } catch {
      soundPreferenceRef.current = true;
    }
  }, []);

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
        video.muted = true;
        return;
      }
      video.muted = !(soundUnlockedRef.current && soundPreferenceRef.current);
      video.play().catch(() => {});
    };

    const handleCanPlay = () => {
      syncPlayback();
    };

    updatePreload();
    syncPlayback();

    let observer: IntersectionObserver | null = null;
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => {
          inView = entries[0]?.isIntersecting ?? true;
          heroInViewRef.current = inView;
          syncPlayback();
        },
        { threshold: 0.05 }
      );
      observer.observe(video);
    }

    document.addEventListener('visibilitychange', syncPlayback);
    motionQuery.addEventListener('change', syncPlayback);
    video.addEventListener('canplay', handleCanPlay);
    window.addEventListener('resize', updatePreload);

    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', syncPlayback);
      motionQuery.removeEventListener('change', syncPlayback);
      video.removeEventListener('canplay', handleCanPlay);
      window.removeEventListener('resize', updatePreload);
      video.muted = true;
    };
  }, []);

  useEffect(() => {
    const video = heroVideoRef.current;
    if (!video) return;

    const onFirstInteraction = (event: Event) => {
      const target = event.target as Element | null;
      cleanup();
      if (target?.closest('[data-hero-sound-control]')) return;
      if (!soundPreferenceRef.current) return;

      soundUnlockedRef.current = true;
      if (heroInViewRef.current) video.muted = false;
      setSoundOn(true);
      try {
        window.sessionStorage.setItem(HERO_SOUND_KEY, 'on');
      } catch {
        /* session storage unavailable */
      }
    };

    const cleanup = () => {
      document.removeEventListener('pointerdown', onFirstInteraction, true);
      document.removeEventListener('keydown', onFirstInteraction, true);
    };

    document.addEventListener('pointerdown', onFirstInteraction, true);
    document.addEventListener('keydown', onFirstInteraction, true);

    return cleanup;
  }, []);

  useEffect(() => {
    const video = heroVideoRef.current;
    if (!video) return;

    const muteOnExit = () => {
      video.muted = true;
    };

    window.addEventListener('pagehide', muteOnExit);
    window.addEventListener('beforeunload', muteOnExit);

    return () => {
      window.removeEventListener('pagehide', muteOnExit);
      window.removeEventListener('beforeunload', muteOnExit);
      video.muted = true;
    };
  }, []);

  const toggleHeroSound = () => {
    const video = heroVideoRef.current;
    if (!video) return;

    if (video.muted) {
      soundPreferenceRef.current = true;
      soundUnlockedRef.current = true;
      video.muted = false;
      video.play().catch(() => {});
      setSoundOn(true);
      try {
        window.sessionStorage.setItem(HERO_SOUND_KEY, 'on');
      } catch {
        /* session storage unavailable */
      }
    } else {
      soundPreferenceRef.current = false;
      video.muted = true;
      setSoundOn(false);
      try {
        window.sessionStorage.setItem(HERO_SOUND_KEY, 'off');
      } catch {
        /* session storage unavailable */
      }
    }
  };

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
    fetch('/api/products')
      .then((r) => r.json())
      .then((prodData) => {
        if (!active) return;
        setProducts(prodData.products || []);
        setCategories(prodData.categories || []);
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

  const heroImage = '/hero-poster.jpg';
  const promoImage =
    settings?.promo_image || '/src/assets/images/promo_atelier_fabric_1795155417513.jpg';

  return (
    <div>
      {/* 1. Architectural Hero Banner */}
      <section className="hero-section relative w-full min-h-[100svh] bg-[#050706] overflow-hidden flex flex-col justify-end">
        <img
          src={heroImage}
          alt=""
          aria-hidden="true"
          className="hero-poster absolute inset-0 z-0 w-full h-full object-cover object-[36%_center] md:object-center"
        />
        <video
          ref={heroVideoRef}
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          poster={heroImage}
          aria-hidden="true"
          onCanPlay={() => setHeroReady(true)}
          onPlaying={() => setHeroReady(true)}
          className={`hero-video absolute inset-0 z-0 w-full h-full object-cover object-center ${
            heroReady ? 'is-ready' : ''
          }`}
          style={{ filter: 'brightness(1.15) saturate(1.2)' }}
        >
          <source src="/hero.mp4" type="video/mp4" />
        </video>
        <div className="absolute inset-0 z-[1] bg-gradient-to-r from-black/90 via-black/45 to-transparent" />
        <div className="absolute inset-0 z-[1] bg-gradient-to-t from-black/90 via-black/50 to-black/20 md:hidden" />

        <button
          type="button"
          onClick={toggleHeroSound}
          aria-pressed={soundOn}
          aria-label={soundOn ? 'Turn hero video sound off' : 'Turn hero video sound on'}
          data-hero-sound-control
          className="hero-sound-toggle absolute top-3 right-3 z-20 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/25 bg-black/55 px-3.5 py-2 text-sm font-medium text-ink backdrop-blur-sm transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#39E58C]"
        >
          {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          <span>{soundOn ? 'Sound On' : 'Sound Off'}</span>
        </button>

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
        </div>
      </div>
    </div>
  );
}
