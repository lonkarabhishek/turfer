import { useId } from "react";

/**
 * The Founding Player badge: for everyone on the app's waitlist before the
 * app launched (lib/appWaitlist/waitlist.ts). One drawing for every size:
 * a scalloped gold seal on deep turf green, three stumps and a ball at
 * first light, the words on the ring from 64 px up. Plain SVG, no image,
 * no script. Decorative by default: pass `title` where it stands alone.
 */
export function FoundingBadge({ size = 96, title, className }: { size?: number; title?: string; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const words = size >= 64;
  // A scalloped edge: 20 soft points round the seal.
  const edge = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 98 : 91;
    return `${(100 + r * Math.cos(a)).toFixed(2)},${(100 + r * Math.sin(a)).toFixed(2)}`;
  }).join(" ");
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FDE68A" />
          <stop offset="0.45" stopColor="#F5C542" />
          <stop offset="1" stopColor="#B7791F" />
        </linearGradient>
        <radialGradient id={`${id}e`} cx="0.5" cy="0.36" r="0.75">
          <stop offset="0" stopColor="#1F9D55" />
          <stop offset="0.55" stopColor="#0B5D32" />
          <stop offset="1" stopColor="#052E16" />
        </radialGradient>
        <path id={`${id}t`} d="M 100 100 m -66 0 a 66 66 0 1 1 132 0" />
        <path id={`${id}b`} d="M 100 100 m -70 0 a 70 70 0 0 0 140 0" />
      </defs>
      <polygon points={edge} fill={`url(#${id}g)`} />
      <circle cx="100" cy="100" r="84" fill={`url(#${id}e)`} stroke="#FDE68A" strokeOpacity="0.55" strokeWidth="1.5" />
      <circle cx="100" cy="100" r={words ? 52 : 70} fill="none" stroke={`url(#${id}g)`} strokeWidth={words ? 1.5 : 3} strokeOpacity="0.9" />
      {/* First light behind the stumps. */}
      <g opacity="0.5" stroke="#FDE68A" strokeWidth="2" strokeLinecap="round">
        {[-60, -30, 0, 30, 60].map((d) => {
          const a = ((d - 90) * Math.PI) / 180;
          return <line key={d} x1={100 + 30 * Math.cos(a)} y1={118 + 30 * Math.sin(a)} x2={100 + 42 * Math.cos(a)} y2={118 + 42 * Math.sin(a)} />;
        })}
      </g>
      {/* Three stumps and the bails. */}
      {/* A plain gold, not the gradient: a gradient has no box to fill on a straight line. */}
      <g stroke="#F5C542" strokeWidth="6" strokeLinecap="round">
        <line x1="86" y1="84" x2="86" y2="128" />
        <line x1="100" y1="84" x2="100" y2="128" />
        <line x1="114" y1="84" x2="114" y2="128" />
        <line x1="83" y1="78" x2="99" y2="78" strokeWidth="4" />
        <line x1="101" y1="78" x2="117" y2="78" strokeWidth="4" />
      </g>
      {/* The ball. */}
      <circle cx="131" cy="122" r="9" fill="#DC2626" />
      <path d="M 124.6 116.2 q 5.2 6.2 3.4 13.8" fill="none" stroke="#FEE2E2" strokeWidth="1.1" strokeLinecap="round" strokeDasharray="1.6 1.8" />
      <path d="M 127.6 114.4 q 5.2 7 3 15.6" fill="none" stroke="#FEE2E2" strokeWidth="1.1" strokeLinecap="round" strokeDasharray="1.6 1.8" />
      {words && (
        <g fill="#FDE68A" fontFamily="-apple-system, BlinkMacSystemFont, Inter, 'Segoe UI', sans-serif" fontWeight="800" letterSpacing="3.2">
          <text fontSize="14.5" textAnchor="middle">
            <textPath href={`#${id}t`} startOffset="50%">
              FOUNDING PLAYER
            </textPath>
          </text>
          <text fontSize="10.5" textAnchor="middle" letterSpacing="4" opacity="0.85">
            <textPath href={`#${id}b`} startOffset="50%" dominantBaseline="hanging">
              TAPTURF
            </textPath>
          </text>
        </g>
      )}
    </svg>
  );
}
