// Cloudflare Pages Function: dynamic PWA manifest so the installed app
// carries the name + logo of the office selected at install time.
// Query: ?name=&short_name=&logo=&code=&slogan=&iconHash=
// Icons generated client-side (data-URL logos) are served by the service
// worker from Cache Storage under /api/pwa-icon/<hash>/...; when an
// iconHash is present we point there. Otherwise the office logo URL/path
// itself is the icon. 155 UASU uses the pre-sized shield icons.
export function onRequestGet(context) {
  const url = new URL(context.request.url);
  const q = url.searchParams;
  const origin = url.origin;
  const rawName = (q.get('name') || '').trim();
  const generic =
    !rawName ||
    rawName === 'Office Management' ||
    rawName === 'Office Management Application' ||
    rawName === 'Office Management System';
  const name = generic ? 'Office Management' : rawName;
  const shortName =
    (generic ? 'Office Mgmt' : '') ||
    (q.get('short_name') || '').trim() ||
    (name.length <= 12 ? name : name.slice(0, 12).trim());
  const code = (q.get('code') || '').trim();
  const slogan = (q.get('slogan') || '').trim();
  const logo = (q.get('logo') || '').trim();
  const iconHash = (q.get('iconHash') || '').trim();
  const is155 =
    code.toUpperCase().includes('155') ||
    name.toUpperCase().includes('155') ||
    logo.includes('155-uasu-baf-logo');

  let icons;
  if (iconHash && !generic) {
    icons = [
      { src: `/api/pwa-icon/${iconHash}/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `/api/pwa-icon/${iconHash}/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: `/api/pwa-icon/${iconHash}/maskable-192.png`, sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: `/api/pwa-icon/${iconHash}/maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ];
  } else if (is155 && !generic) {
    icons = [
      { src: '/pwa-192x192-trans.png?v=26', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-512x512-trans.png?v=26', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-192x192-full.png?v=26', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/pwa-512x512-full.png?v=26', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ];
  } else if (logo && !logo.startsWith('data:') && !logo.startsWith('blob:')) {
    const src = logo.startsWith('http') ? logo : logo.startsWith('/') ? logo : `/${logo}`;
    icons = [
      { src, sizes: 'any', type: 'image/png', purpose: 'any' },
      { src, sizes: 'any', type: 'image/png', purpose: 'maskable' },
    ];
  } else {
    icons = [
      { src: '/pwa-192x192-trans.png?v=26', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-512x512-trans.png?v=26', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-192x192-full.png?v=26', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/pwa-512x512-full.png?v=26', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ];
  }

  const manifest = {
    id: '/',
    name,
    short_name: shortName,
    description: slogan
      ? `${name} — ${slogan}`
      : `Official PWA for ${name} duty register, parade state, and personnel management.`,
    start_url: code && !is155 ? `/?office=${encodeURIComponent(code)}` : '/',
    scope: '/',
    display: 'standalone',
    background_color: '#020617',
    theme_color: '#020617',
    orientation: 'any',
    prefer_related_applications: false,
    related_applications: [
      {
        platform: 'play',
        id: 'baf.officemanagement.app',
        url: 'https://play.google.com/store/apps/details?id=baf.officemanagement.app',
      },
      { platform: 'webapp', url: `${origin}/api/pwa-manifest` },
      { platform: 'webapp', url: `${origin}/manifest.json` },
    ],
    icons,
  };
  return new Response(JSON.stringify(manifest), {
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    },
  });
}
