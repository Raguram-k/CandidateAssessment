import type { ReactNode } from 'react';
import './dashboard.css';

/** A summary card in the dashboard's KPI style: icon tile, tinted background, coloured top edge and corner glow. */
export function StatCard({ tone, icon, label, value, sub }: { tone: string; icon: ReactNode; label: string; value: ReactNode; sub: ReactNode }) {
  return (
    <div className={`card kpi kpi-${tone}`}>
      <div className="kpi-row">
        <span className="kpi-icon" aria-hidden="true">{icon}</span>
        <div className="kpi-main">
          <div className="kpi-label">{label}</div>
          <div className="kpi-value">{value}</div>
        </div>
      </div>
      <div className="kpi-sub">{sub}</div>
    </div>
  );
}

const iconProps = { viewBox: '0 0 24 24', width: 22, height: 22, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
export const IconAttempts = () => <svg {...iconProps}><path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1z" /><path d="M8 6H6a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-2" /><path d="M9 12h6M9 16h4" /></svg>;
export const IconCheck = () => <svg {...iconProps}><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.7 2.7L16 9.8" /></svg>;
export const IconTrophy = () => <svg {...iconProps}><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3" /><path d="M12 13v4M8.5 20h7M10 17h4v3h-4z" /></svg>;
export const IconShield = () => <svg {...iconProps}><path d="M12 3 5 6v5c0 4.4 3 8.2 7 10 4-1.8 7-5.6 7-10V6z" /><path d="m9 12 2 2 4-4" /></svg>;
export const IconCode = () => <svg {...iconProps}><path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14" /></svg>;
export const IconDatabase = () => <svg {...iconProps}><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6" /><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" /></svg>;
export const IconPuzzle = () => <svg {...iconProps}><path d="M10 4a2 2 0 1 1 4 0v1h4a1 1 0 0 1 1 1v4h-1a2 2 0 1 0 0 4h1v4a1 1 0 0 1-1 1h-4v-1a2 2 0 1 0-4 0v1H6a1 1 0 0 1-1-1v-4h1a2 2 0 1 0 0-4H5V6a1 1 0 0 1 1-1h4z" /></svg>;
export const IconLayers = () => <svg {...iconProps}><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></svg>;
export const IconClock = () => <svg {...iconProps}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
export const IconList = () => <svg {...iconProps}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></svg>;
