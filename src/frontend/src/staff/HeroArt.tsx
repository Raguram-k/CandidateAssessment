// Decorative art for the navy page banners: soft light glows and floating glass spheres. Hidden from screen readers.
import { useId } from 'react';

const SPHERES: [number, number, number][] = [
  // cx, cy, r on a 600 x 200 canvas (the right side shows most)
  [372, 34, 7], [452, 150, 4], [500, 52, 11], [528, 112, 6], [556, 30, 4],
  [570, 160, 9], [590, 84, 5], [418, 98, 3], [476, 18, 3], [540, 186, 3],
];

export default function HeroArt() {
  const id = useId().replace(/:/g, '');
  return (
    <svg className="dash-hero-art" viewBox="0 0 600 200" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`${id}-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#5b8cff" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#5b8cff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-glow2`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-sphere`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="35%" stopColor="#b9d3ff" />
          <stop offset="100%" stopColor="#2f6cf0" />
        </radialGradient>
      </defs>
      <ellipse cx="520" cy="40" rx="220" ry="140" fill={`url(#${id}-glow)`} />
      <ellipse cx="300" cy="210" rx="200" ry="90" fill={`url(#${id}-glow2)`} />
      <path d="M0 175 C 140 140, 260 205, 400 165 S 560 130, 600 150" fill="none" stroke="rgb(255 255 255 / 10%)" strokeWidth="1.2" />
      <path d="M0 188 C 150 160, 280 215, 420 180 S 570 150, 600 168" fill="none" stroke="rgb(255 255 255 / 6%)" strokeWidth="1" />
      {SPHERES.map(([cx, cy, r], i) => (
        <g key={i} className="hero-sphere" style={{ animationDelay: `${(i % 5) * 0.7}s` }}>
          <circle cx={cx} cy={cy} r={r * 2.4} fill="rgb(120 170 255 / 12%)" />
          <circle cx={cx} cy={cy} r={r} fill={`url(#${id}-sphere)`} />
        </g>
      ))}
    </svg>
  );
}
