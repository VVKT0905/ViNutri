/**
 * Bộ icon nét mảnh (SVG, stroke 1.75) dùng thay emoji trong toàn giao diện.
 * Vẽ trên lưới 24×24, màu theo currentColor.
 */
const PATHS = {
  home: <path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z" />,
  book: (
    <>
      <path d="M5 4.5h10a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z" />
      <path d="M5 17a3 3 0 0 1 3-3h10M9 8h5" />
    </>
  ),
  activity: <path d="M3 12h4l2.5-6 5 12 2.5-6h4" />,
  tray: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="2.6" />
      <circle cx="12" cy="6.6" r="1.4" />
      <circle cx="16.7" cy="14.7" r="1.4" />
      <circle cx="7.3" cy="14.7" r="1.4" />
    </>
  ),
  plan: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="1.5" />
      <path d="M4 9.5h16M9 3.5v3M15 3.5v3M8 13h3M8 16.5h6" />
    </>
  ),
  trend: <path d="M4 17l5-5 3.5 3.5L20 8M15 8h5v5" />,
  bars: <path d="M5 20V11M10 20V5M15 20v-7M20 20V9M3.5 20h17" />,
  leaf: (
    <>
      <path d="M5 19c0-8 5.5-13.5 14-14-.5 8.5-6 14-14 14z" />
      <path d="M5 19c3-4 6-6.5 9.5-8.5" />
    </>
  ),
  doctor: (
    <>
      <path d="M7 4v5a5 5 0 0 0 10 0V4" />
      <path d="M12 14v2.5a3.5 3.5 0 0 0 7 0V15" />
      <circle cx="19" cy="13" r="1.8" />
    </>
  ),
  chat: <path d="M5 5.5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-4.5 3.5V16.5H5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z" />,
  user: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="9" r="3.2" />
      <path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
      <path d="M15.5 6.2a3 3 0 0 1 0 5.6M17 14.8c1.9.6 3.1 2.2 3.5 4.7" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2H4.5z" />
      <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
    </>
  ),
  logout: <path d="M14 4.5H6.5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1H14M10.5 12H20M16.5 8.5 20 12l-3.5 3.5" />,
  drop: <path d="M12 3.5c3.5 4.4 5.5 7.6 5.5 10.2a5.5 5.5 0 0 1-11 0c0-2.6 2-5.8 5.5-10.2z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  camera: (
    <>
      <path d="M4 8.5a1 1 0 0 1 1-1h3l1.5-2.5h5L16 7.5h3a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />
      <circle cx="12" cy="13" r="3.4" />
    </>
  ),
  barcode: <path d="M4 6v12M7 6v12M10 6v12M13.5 6v12M16 6v12M20 6v12M4 4h3M17 4h3M4 20h3M17 20h3" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="m15.5 15.5 4 4" />
    </>
  ),
  basket: (
    <>
      <path d="M4 10h16l-1.6 8.3a1 1 0 0 1-1 .7H6.6a1 1 0 0 1-1-.7z" />
      <path d="M8.5 10 11 4.5M15.5 10 13 4.5M9.5 13.5v3M14.5 13.5v3" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6" />
    </>
  ),
  moon: <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  alert: (
    <>
      <path d="M12 4 3.5 19h17z" />
      <path d="M12 10v4M12 16.8v.2" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5M12 8v.2" />
    </>
  ),
  spark: <path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.5 6.5l2.5 2.5M15 15l2.5 2.5M6.5 17.5 9 15M15 9l2.5-2.5" />,
  download: <path d="M12 4.5v10M8 10.5l4 4 4-4M5 19.5h14" />,
  more: (
    <>
      <rect x="4.5" y="4.5" width="6" height="6" rx="1.5" />
      <rect x="13.5" y="4.5" width="6" height="6" rx="1.5" />
      <rect x="4.5" y="13.5" width="6" height="6" rx="1.5" />
      <rect x="13.5" y="13.5" width="6" height="6" rx="1.5" />
    </>
  ),
  chevron: <path d="m9 6 6 6-6 6" />,
};

export default function Icon({ name, size = 20, className = '', title }) {
  const body = PATHS[name];
  if (!body) return null;
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title && <title>{title}</title>}
      {body}
    </svg>
  );
}

/** Logo ViNutri: mâm cơm nhìn từ trên xuống – nồi cơm ở giữa, ba đĩa quanh mâm. */
export function BrandMark({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="14.5" fill="#233F8C" />
      <circle cx="16" cy="16" r="11.5" fill="none" stroke="#9fb0dc" strokeWidth="1" />
      <circle cx="16" cy="16" r="4.2" fill="#fff" />
      <circle cx="16" cy="8.4" r="2.3" fill="#e9eef9" />
      <circle cx="22.6" cy="19.8" r="2.3" fill="#e9eef9" />
      <circle cx="9.4" cy="19.8" r="2.3" fill="#e9eef9" />
    </svg>
  );
}
