// Company branding. The logo (public/brand/logo.jpg) and name (public/brand/brand.json, {"name": "..."}) live only
// on the hosting PC and are not in the repository; without them the neutral "CA" mark and "Assessment" are shown.
import { useEffect, useState, type ReactNode } from 'react';

const LOGO_SRC = '/brand/logo.jpg';
const NAME_SRC = '/brand/brand.json';
export const DEFAULT_BRAND_NAME = 'Assessment';

let namePromise: Promise<string | null> | undefined;
function loadName() {
  namePromise ??= fetch(NAME_SRC)
    .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? r.json() : null))
    .then((j: { name?: unknown } | null) => (typeof j?.name === 'string' && j.name.trim() ? j.name.trim() : null))
    .catch(() => null);
  return namePromise;
}

/** The company name from brand.json, or null while loading / when there is none. */
export function useBrandName() {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => { let live = true; loadName().then((n) => { if (live) setName(n); }); return () => { live = false; }; }, []);
  return name;
}

/** Full-width logo, for sign-in pages and the candidate header. */
export function BrandLogo({ caption, fallback }: { caption?: string; fallback: ReactNode }) {
  const [state, setState] = useState<'loading' | 'ok' | 'missing'>('loading');
  if (state === 'missing') return <>{fallback}</>;
  return (
    <span className={`brand-logo-wrap${state === 'loading' ? ' loading' : ''}`}>
      <span className="brand-logo-chip">
        <img className="brand-logo" src={LOGO_SRC} alt="Company logo"
          onLoad={() => setState('ok')} onError={() => setState('missing')} />
      </span>
      {caption && <small className="brand-logo-caption">{caption}</small>}
    </span>
  );
}

/** Round badge: the circled mark from the logo, or the "CA" mark without a logo. */
export function BrandBadge() {
  const [state, setState] = useState<'loading' | 'ok' | 'missing'>('loading');
  if (state === 'missing') return <span className="brand-mark brand-badge-fallback" aria-hidden="true">CA</span>;
  return (
    <span className={`brand-badge${state === 'loading' ? ' loading' : ''}`} aria-hidden="true">
      <img src={LOGO_SRC} alt="" onLoad={() => setState('ok')} onError={() => setState('missing')} />
    </span>
  );
}
