import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { PageBackground } from '../components/PageBackground';

interface CollectionsPageProps {
  navigate: (path: string) => void;
}

export function CollectionsPage({ navigate }: CollectionsPageProps) {
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/products')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setCategories(data.categories || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PageBackground>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="pb-8 border-b border-primary/40">
        <p className="text-xs uppercase tracking-widest text-muted mb-2">Collection Index</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
          Collections
        </h1>
        <p className="mt-3 text-sm sm:text-base text-muted max-w-xl leading-relaxed">
          Browse every fit in the DOOMSDAY catalog by collection.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 pt-8">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 bg-surface border border-primary/40 animate-pulse" />
          ))}
        </div>
      ) : categories.length === 0 ? (
        <div className="mt-8 py-16 text-center border border-dashed border-primary/40 bg-surface px-6">
          <h2 className="font-display text-lg font-medium text-ink">No collections yet</h2>
          <p className="text-sm text-muted mt-1">
            Add products in Admin Studio to build your first collection.
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="mt-5 px-5 py-2.5 bg-accent text-bg text-xs font-medium hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59]"
          >
            Browse All T-Shirts
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 pt-8">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => navigate(`/shop?category=${encodeURIComponent(category)}`)}
              data-hover-lift
              className="group flex items-center justify-between gap-3 px-4 py-5 sm:gap-4 sm:px-5 sm:py-6 bg-surface border border-primary/40 text-left hover:border-accent transition-colors"
            >
              <span className="min-w-0">
                <span className="block text-xs uppercase tracking-widest text-muted">
                  Collection
                </span>
                <span className="mt-1 block font-display text-base sm:text-xl font-semibold text-ink group-hover:text-accent transition-colors">
                  {category}
                </span>
              </span>
              <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 text-muted group-hover:text-accent transition-colors" />
            </button>
          ))}
        </div>
      )}

      <div className="mt-10 flex justify-center">
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="inline-flex items-center gap-2 px-6 py-3 border border-accent text-sm font-medium text-ink hover:bg-accent hover:text-bg transition-colors"
        >
          <span>View All T-Shirts</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
      </div>
    </PageBackground>
  );
}
