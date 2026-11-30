import React, { useMemo, useRef, useState } from 'react';
import { Check, ImagePlus, Minus, Plus, ShoppingBag, Upload, X } from 'lucide-react';
import type { SizeCode } from '../types';
import { useStore } from '../context/StoreContext';
import { PageBackground } from '../components/PageBackground';

interface CustomTShirtPageProps {
  navigate: (path: string) => void;
}

const CUSTOM_PRICE = 1499;
const CUSTOM_WEIGHT_KG = 0.25;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TEXT_LENGTH = 28;

const SIZE_OPTIONS: SizeCode[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

const COLOR_OPTIONS = [
  { name: 'Obsidian', hex: '#0B0F0D', text: '#F1F4F2' },
  { name: 'Chalk', hex: '#E9EDEA', text: '#0B0F0D' },
  { name: 'Acid', hex: '#39E58C', text: '#050706' },
  { name: 'Cobalt', hex: '#1E3A8A', text: '#F1F4F2' },
  { name: 'Moss', hex: '#14532D', text: '#F1F4F2' },
  { name: 'Oxblood', hex: '#7F1D1D', text: '#F1F4F2' },
];

function makeThumbnail(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const maxSide = 320;
      const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) {
        resolve(dataUrl);
        return;
      }
      context.drawImage(image, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    };
    image.onerror = () => resolve(dataUrl);
    image.src = dataUrl;
  });
}

export function CustomTShirtPage({ navigate }: CustomTShirtPageProps) {
  const { addToCart, notify } = useStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedColorName, setSelectedColorName] = useState(COLOR_OPTIONS[0].name);
  const [selectedSize, setSelectedSize] = useState<SizeCode | ''>('');
  const [customText, setCustomText] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [imageName, setImageName] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [permissionAccepted, setPermissionAccepted] = useState(false);
  const [error, setError] = useState('');

  const selectedColor =
    COLOR_OPTIONS.find((color) => color.name === selectedColorName) || COLOR_OPTIONS[0];

  const canAdd = useMemo(
    () => Boolean(selectedSize) && permissionAccepted,
    [selectedSize, permissionAccepted]
  );

  const handleFile = (file: File | undefined) => {
    setError('');
    if (!file) return;

    const isPng = file.type === 'image/png' || /\.png$/i.test(file.name);
    const isJpg = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name);
    if (!isPng && !isJpg) {
      const message = 'Only PNG or JPG files are allowed.';
      setError(message);
      notify(message, 'error');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      const message = 'Image must be 5 MB or smaller.';
      setError(message);
      notify(message, 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setImageDataUrl(typeof reader.result === 'string' ? reader.result : '');
      setImageName(file.name);
    };
    reader.onerror = () => {
      const message = 'Could not read that image. Please try another file.';
      setError(message);
      notify(message, 'error');
    };
    reader.readAsDataURL(file);
  };

  const removeImage = () => {
    setImageDataUrl('');
    setImageName('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAddToBag = async () => {
    if (!selectedSize) {
      notify('Please select a size before adding to bag.', 'error');
      return;
    }
    if (!permissionAccepted) {
      notify('Please confirm you own this design or have permission to use it.', 'error');
      return;
    }

    const trimmedText = customText.trim();
    const cartImage = imageDataUrl ? await makeThumbnail(imageDataUrl) : '/hero.jpg';

    addToCart({
      productId: 0,
      name: trimmedText ? `Custom T-Shirt — "${trimmedText}"` : 'Custom T-Shirt',
      slug: 'custom-tshirt',
      image: cartImage,
      price: CUSTOM_PRICE,
      discount_price: null,
      size: selectedSize,
      color: selectedColor.name,
      sku: `CUSTOM-${selectedColor.name.toUpperCase()}-${selectedSize}-${Date.now().toString(36)}`,
      quantity,
      weight_kg: CUSTOM_WEIGHT_KG,
    });
  };

  return (
    <PageBackground>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        <nav className="text-xs text-muted mb-8 flex items-center gap-2">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate('/');
          }}
          className="hover:text-accent"
        >
          Home
        </a>
        <span>/</span>
        <span className="text-ink font-medium">Custom T-Shirt</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-4">
          <div className="relative border border-primary/40 bg-surface overflow-hidden p-4 sm:p-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(57,229,140,0.12),transparent_62%)]"
            />
            <div className="relative mx-auto w-full max-w-[380px]">
              <svg viewBox="0 0 400 460" className="w-full h-auto drop-shadow-[0_18px_38px_rgba(0,0,0,0.45)]" role="img" aria-label={`${selectedColor.name} T-shirt front preview`}>
                <defs>
                  <linearGradient id="custom-tee-shade" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.10" />
                    <stop offset="52%" stopColor="#000000" stopOpacity="0" />
                    <stop offset="100%" stopColor="#000000" stopOpacity="0.26" />
                  </linearGradient>
                </defs>
                <path
                  d="M142 34 L96 50 L34 104 L74 158 L112 136 L112 424 C112 432 118 438 126 438 L274 438 C282 438 288 432 288 424 L288 136 L326 158 L366 104 L304 50 L258 34 C246 62 218 74 200 74 C182 74 154 62 142 34 Z"
                  fill={selectedColor.hex}
                  stroke="rgba(57,229,140,0.45)"
                  strokeWidth="2"
                />
                <path
                  d="M142 34 L96 50 L34 104 L74 158 L112 136 L112 424 C112 432 118 438 126 438 L274 438 C282 438 288 432 288 424 L288 136 L326 158 L366 104 L304 50 L258 34 C246 62 218 74 200 74 C182 74 154 62 142 34 Z"
                  fill="url(#custom-tee-shade)"
                />
                <path
                  d="M142 34 C154 62 182 74 200 74 C218 74 246 62 258 34"
                  fill="none"
                  stroke="rgba(0,0,0,0.35)"
                  strokeWidth="3"
                />
                <path
                  d="M112 136 L112 168 M288 136 L288 168"
                  fill="none"
                  stroke="rgba(0,0,0,0.22)"
                  strokeWidth="2"
                />
              </svg>

              <div className="absolute left-1/2 top-[29%] w-[46%] h-[38%] -translate-x-1/2 flex flex-col items-center justify-center gap-2">
                {imageDataUrl ? (
                  <img
                    src={imageDataUrl}
                    alt="Uploaded artwork preview"
                    className="max-h-[62%] max-w-full object-contain"
                  />
                ) : null}
                {customText.trim() ? (
                  <p
                    className="font-display text-center uppercase leading-[1.05] tracking-wide break-words max-w-full"
                    style={{
                      color: selectedColor.text,
                      fontSize: 'clamp(0.75rem, 3.2vw, 1.5rem)',
                    }}
                  >
                    {customText.trim()}
                  </p>
                ) : null}
                {!imageDataUrl && !customText.trim() ? (
                  <span className="text-[10px] uppercase tracking-[0.2em] text-ink/30">
                    Your design
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          <p className="text-center text-xs text-muted">
            Live front preview · 280 GSM heavyweight cotton · Print area approx. 30 × 40 cm
          </p>
        </div>

        <div className="lg:col-span-6 space-y-7">
          <div className="space-y-2 border-b border-primary/40 pb-6">
            <p className="text-xs uppercase tracking-widest text-muted">Made To Order</p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
              Custom T-Shirt
            </h1>
            <div className="flex items-baseline gap-2 pt-1 font-mono-tabular">
              <span className="text-xl font-semibold text-ink">
                ₹{CUSTOM_PRICE.toLocaleString('en-IN')}
              </span>
              <span className="text-xs text-muted">Inclusive of all taxes</span>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold uppercase tracking-wider text-muted">T-Shirt Colour</span>
              <span className="font-medium text-ink">{selectedColor.name}</span>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {COLOR_OPTIONS.map((color) => (
                <button
                  key={color.name}
                  type="button"
                  onClick={() => setSelectedColorName(color.name)}
                  className={`flex items-center gap-2 px-3 py-2 border text-xs font-medium transition-colors ${
                    selectedColorName === color.name
                      ? 'border-accent bg-surface text-ink'
                      : 'border-primary/40 bg-surface text-muted hover:border-accent'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-primary/40 shrink-0"
                    style={{ backgroundColor: color.hex }}
                  />
                  <span>{color.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <span className="block text-xs font-semibold uppercase tracking-wider text-muted">
              Select Size
            </span>
            <div className="grid grid-cols-6 gap-2">
              {SIZE_OPTIONS.map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setSelectedSize(size)}
                  className={`py-2.5 text-xs font-medium border transition-colors ${
                    selectedSize === size
                      ? 'border-accent bg-accent text-bg'
                      : 'border-primary/40 bg-surface text-ink hover:border-accent'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="custom-text" className="block text-xs font-semibold uppercase tracking-wider text-muted">
              Custom Text
            </label>
            <input
              id="custom-text"
              type="text"
              maxLength={MAX_TEXT_LENGTH}
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder="e.g. DOOM PATROL"
              className="w-full px-3 py-2.5 bg-surface border border-primary/40 text-sm text-ink placeholder:text-muted focus:outline-none focus:border-accent"
            />
            <p className="text-[11px] text-muted text-right font-mono-tabular">
              {customText.length}/{MAX_TEXT_LENGTH}
            </p>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wider text-muted">
              Upload Artwork
            </span>
            <input
              ref={fileInputRef}
              id="custom-image"
              type="file"
              accept="image/png,image/jpeg"
              className="sr-only"
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.currentTarget.value = '';
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 border border-accent text-xs font-medium text-ink hover:bg-accent hover:text-bg transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>{imageDataUrl ? 'Replace Image' : 'Choose PNG / JPG'}</span>
              </button>
              {imageName ? (
                <span className="inline-flex items-center gap-2 px-2 py-1 bg-surface border border-primary/40 text-xs text-muted max-w-full">
                  <ImagePlus className="w-3.5 h-3.5 shrink-0 text-accent" />
                  <span className="truncate max-w-[180px]">{imageName}</span>
                  <button
                    type="button"
                    onClick={removeImage}
                    aria-label="Remove uploaded image"
                    className="text-muted hover:text-red-400"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ) : null}
            </div>
            <p className="text-[11px] text-muted">PNG or JPG only, up to 5 MB.</p>
          </div>

          <div className="space-y-2.5">
            <span className="block text-xs font-semibold uppercase tracking-wider text-muted">
              Quantity
            </span>
            <div className="inline-flex items-center border border-primary/40 bg-surface">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="p-3 text-muted hover:text-accent"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="px-4 text-sm font-mono-tabular font-medium">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                aria-label="Increase quantity"
                className="p-3 text-muted hover:text-accent"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <label className="flex items-start gap-3 p-4 bg-surface border border-primary/40 cursor-pointer">
            <input
              type="checkbox"
              checked={permissionAccepted}
              onChange={(e) => setPermissionAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#39E58C]"
            />
            <span className="text-xs text-muted leading-relaxed">
              I own this design or have permission to use it.
            </span>
          </label>

          {error ? <p className="text-xs font-medium text-red-400">{error}</p> : null}

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleAddToBag}
              disabled={!canAdd}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 bg-accent text-bg text-sm font-semibold hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59] transition-colors disabled:bg-primary/30 disabled:text-muted disabled:cursor-not-allowed disabled:shadow-none"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Add to Bag</span>
            </button>
            {!canAdd ? (
              <p className="text-[11px] text-muted text-center">
                {!selectedSize
                  ? 'Select a size and confirm the design permission to continue.'
                  : 'Confirm the design permission to continue.'}
              </p>
            ) : (
              <p className="text-[11px] text-muted text-center inline-flex w-full items-center justify-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-accent" />
                Ready to add to your bag.
              </p>
            )}
          </div>
        </div>
      </div>
      </div>
    </PageBackground>
  );
}
