import React, { useEffect, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { Product, SizeCode } from '../types';
import { ProductCard } from '../components/ProductCard';
import { PageBackground } from '../components/PageBackground';

interface ShopPageProps {
  queryString: string;
  navigate: (path: string) => void;
}

const ALL_SIZES: SizeCode[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export function ShopPage({ queryString, navigate }: ShopPageProps) {
  const params = new URLSearchParams(queryString);
  const initialSearch = params.get('q') || '';
  const initialCategory = params.get('category') || 'all';
  const initialFilter = params.get('filter') || '';

  const [search, setSearch] = useState(initialSearch);
  const [category, setCategory] = useState(initialCategory);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('newest');
  const [onlyNew, setOnlyNew] = useState(initialFilter === 'new');
  const [onlyBest, setOnlyBest] = useState(initialFilter === 'bestseller');

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    const nextParams = new URLSearchParams(queryString);
    if (nextParams.get('q') !== null) setSearch(nextParams.get('q') || '');
    if (nextParams.get('category')) setCategory(nextParams.get('category') || 'all');
    const f = nextParams.get('filter');
    if (f === 'new') {
      setOnlyNew(true);
      setOnlyBest(false);
    } else if (f === 'bestseller') {
      setOnlyBest(true);
      setOnlyNew(false);
    }
  }, [queryString]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (category && category !== 'all') qs.set('category', category);
    if (selectedSize) qs.set('size', selectedSize);
    if (selectedColor.trim()) qs.set('color', selectedColor.trim());
    if (maxPrice) qs.set('maxPrice', maxPrice);
    if (sort) qs.set('sort', sort);
    if (onlyNew) qs.set('newArrival', '1');
    if (onlyBest) qs.set('bestSeller', '1');

    fetch(`/api/products?${qs.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setProducts(data.products || []);
        if (data.categories) setCategories(data.categories);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, category, selectedSize, selectedColor, maxPrice, sort, onlyNew, onlyBest]);

  const resetFilters = () => {
    setSearch('');
    setCategory('all');
    setSelectedSize('');
    setSelectedColor('');
    setMaxPrice('');
    setSort('newest');
    setOnlyNew(false);
    setOnlyBest(false);
  };

  return (
    <PageBackground>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-primary/40">
        <div>
          <p className="text-xs uppercase tracking-widest text-muted mb-2">Collection</p>
          <h1 className="font-display text-3xl font-semibold text-ink tracking-tight">
            All T-Shirts
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64 sm:flex-1">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tees..."
              className="w-full pl-9 pr-3 py-2 bg-surface border border-primary/40 text-sm focus:outline-none focus:border-accent"
            />
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen(!filtersOpen)}
            className="inline-flex items-center gap-2 px-4 py-2 border border-primary/40 bg-surface text-sm font-medium text-ink hover:border-accent lg:hidden"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filters</span>
          </button>

          <select
            aria-label="Sort products"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="max-w-full px-3 py-2 bg-surface border border-primary/40 text-sm text-ink focus:outline-none focus:border-accent"
          >
            <option value="newest">Sort: Newest</option>
            <option value="popular">Sort: Popularity</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-8">
        {/* Sidebar Filters */}
        <aside
          className={`lg:col-span-3 space-y-8 ${
            filtersOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
              Filter Catalog
            </h2>
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs text-muted hover:text-accent underline"
            >
              Reset All
            </button>
          </div>

          {/* Categories */}
          <div className="space-y-2.5 border-t border-primary/40 pt-5">
            <h3 className="text-xs font-semibold text-ink uppercase tracking-wider">
              Category
            </h3>
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setCategory('all')}
                className={`block w-full text-left text-sm py-1 ${
                  category === 'all' ? 'font-semibold text-ink' : 'text-muted hover:text-accent'
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`block w-full text-left text-sm py-1 ${
                    category.toLowerCase() === cat.toLowerCase()
                      ? 'font-semibold text-ink'
                      : 'text-muted hover:text-accent'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Size Filter */}
          <div className="space-y-3 border-t border-primary/40 pt-5">
            <h3 className="text-xs font-semibold text-ink uppercase tracking-wider">
              Available Size
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {ALL_SIZES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSelectedSize(selectedSize === s ? '' : s)}
                  className={`py-2 text-xs font-medium border transition-colors ${
                    selectedSize === s
                      ? 'bg-accent text-bg border-accent'
                      : 'bg-surface text-muted border-primary/40 hover:border-accent'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Color & Price */}
          <div className="space-y-4 border-t border-primary/40 pt-5">
            <div>
              <label
                htmlFor="color-filter"
                className="block text-xs font-semibold text-ink uppercase tracking-wider mb-2"
              >
                Colour
              </label>
              <input
                id="color-filter"
                type="text"
                value={selectedColor}
                onChange={(e) => setSelectedColor(e.target.value)}
                placeholder="e.g. Obsidian, Chalk"
                className="w-full px-3 py-2 bg-surface border border-primary/40 text-sm focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label
                htmlFor="max-price"
                className="block text-xs font-semibold text-ink uppercase tracking-wider mb-2"
              >
                Max Price (₹)
              </label>
              <input
                id="max-price"
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="e.g. 2500"
                className="w-full px-3 py-2 bg-surface border border-primary/40 text-sm font-mono-tabular focus:outline-none focus:border-accent"
              />
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-sm text-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyNew}
                  onChange={(e) => setOnlyNew(e.target.checked)}
                  className="accent-accent"
                />
                <span>New Arrivals Only</span>
              </label>
              <label className="flex items-center gap-2 text-sm text-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyBest}
                  onChange={(e) => setOnlyBest(e.target.checked)}
                  className="accent-accent"
                />
                <span>Best Sellers Only</span>
              </label>
            </div>
          </div>
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9">
          {loading ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-8">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="space-y-3 animate-pulse">
                  <div className="aspect-[4/3] bg-surface" />
                  <div className="h-4 w-32 bg-surface" />
                  <div className="h-5 w-48 bg-surface" />
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="py-20 text-center border border-primary/40 bg-surface px-6">
              <X className="w-8 h-8 text-muted/70 mx-auto mb-3" />
              <p className="font-display text-lg font-medium text-ink">
                No T-shirts match your current filters
              </p>
              <p className="text-sm text-muted mt-1">
                Try clearing a size, color, or price constraint.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-5 px-5 py-2.5 bg-accent text-bg text-xs font-medium hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59]"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-8 sm:gap-x-8 sm:gap-y-12">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} navigate={navigate} />
              ))}
            </div>
          )}
        </div>
      </div>
      </div>
    </PageBackground>
  );
}
