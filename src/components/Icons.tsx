import type { FactionId } from '../game/types';

interface IconProps {
  className?: string;
  size?: number;
  color?: string;
}

/** Camión minero — Minerales */
export function TruckIcon({ className = '', size = 18, color = '#e2e8f0' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M2.5 7.5H13.5V15H2.5V7.5Z"
        fill={color}
        fillOpacity="0.24"
        stroke={color}
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d="M13.5 10.2H18.1L21 13.3V15H13.5V10.2Z"
        fill={color}
        fillOpacity="0.16"
        stroke={color}
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="M4.5 7.5L6.5 5H11.5L13 7.5" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="7" cy="17.2" r="2.1" fill="#0d1621" stroke={color} strokeWidth="1.9" />
      <circle cx="17.2" cy="17.2" r="2.1" fill="#0d1621" stroke={color} strokeWidth="1.9" />
      <path d="M9.1 17.2H15.1" stroke={color} strokeWidth="1.8" />
    </svg>
  );
}

/** Bomba de petróleo — Petróleo */
export function OilPumpIcon({ className = '', size = 18, color = '#38bdf8' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M3 19.5H21" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
      <path
        d="M7.5 19.5L11.5 10L15.5 19.5"
        stroke={color}
        strokeWidth="1.9"
        strokeLinejoin="round"
        fill={color}
        fillOpacity="0.2"
      />
      <path d="M9.2 15.6H13.8" stroke={color} strokeWidth="1.7" />
      <path d="M4.5 11.2L18.8 6.4" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M18.6 6.4V11.8C18.6 12.6 19.6 12.6 19.6 11.8V6.4" fill={color} />
      <path d="M4.7 11.2V19.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="11.5" cy="9" r="1.5" fill={color} />
    </svg>
  );
}

/** Fábrica — Dinero */
export function FactoryIcon({ className = '', size = 18, color = '#fbbf24' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M3 19.5V10.5L9 13.5V10.5L15 13.5V6H19.5L20.5 19.5H3Z"
        fill={color}
        fillOpacity="0.24"
        stroke={color}
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="M6.2 16.5H8.5M10.8 16.5H13.1M15.4 16.5H17.7" stroke={color} strokeWidth="1.7" strokeLinecap="round" />
      <path d="M16.8 6V3.5H18.8" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Bandera sin mástil — solo colores de la bandera con trazo oscuro */
export function FlagIcon({
  className = '',
  size = 18,
  color = '#3b82f6',
  faction,
}: IconProps & { faction?: FactionId }) {
  const x = 1.5;
  const y = 4.5;
  const w = 21;
  const h = 15;

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        fill={faction ? '#ffffff' : color}
        fillOpacity={faction ? 1 : 0.22}
      />

      {faction === 'usa' && (
        <>
          <rect x={x} y={y} width={w} height={2.15} fill="#b91c1c" />
          <rect x={x} y={y + 4.3} width={w} height={2.15} fill="#b91c1c" />
          <rect x={x} y={y + 8.6} width={w} height={2.15} fill="#b91c1c" />
          <rect x={x} y={y + 12.85} width={w} height={2.15} fill="#b91c1c" />
          <rect x={x} y={y} width={9.5} height={8.5} fill="#1e3a8a" />
          <circle cx={x + 2.8} cy={y + 2.7} r="0.7" fill="#ffffff" />
          <circle cx={x + 6.4} cy={y + 2.7} r="0.7" fill="#ffffff" />
          <circle cx={x + 4.6} cy={y + 5.7} r="0.7" fill="#ffffff" />
        </>
      )}

      {faction === 'china' && (
        <>
          <rect x={x} y={y} width={w} height={h} fill="#dc2626" />
          <circle cx={x + 5.5} cy={y + 5} r="2.2" fill="#facc15" />
          <circle cx={x + 9.2} cy={y + 3.2} r="0.75" fill="#facc15" />
          <circle cx={x + 10.2} cy={y + 5.5} r="0.75" fill="#facc15" />
          <circle cx={x + 9.2} cy={y + 7.6} r="0.75" fill="#facc15" />
        </>
      )}

      {faction === 'russia' && (
        <>
          <rect x={x} y={y} width={w} height={h / 3} fill="#ffffff" />
          <rect x={x} y={y + h / 3} width={w} height={h / 3} fill="#1d4ed8" />
          <rect x={x} y={y + (2 * h) / 3} width={w} height={h / 3} fill="#dc2626" />
        </>
      )}

      {faction === 'eu' && (
        <>
          <rect x={x} y={y} width={w} height={h} fill="#1d4ed8" />
          <circle cx={12} cy={12} r="4.3" stroke="#facc15" strokeWidth="1.35" strokeDasharray="1.5 2.0" />
        </>
      )}

      {faction === 'latam' && (
        <>
          <rect x={x} y={y} width={w} height={h} fill="#15803d" />
          <polygon points={`${x},${y + h / 2} 12,${y + 2.2} ${x + w},${y + h / 2} 12,${y + h - 2.2}`} fill="#facc15" />
          <circle cx="12" cy="12" r="2.5" fill="#1d4ed8" />
        </>
      )}

      {faction === 'japan' && (
        <>
          <rect x={x} y={y} width={w} height={h} fill="#ffffff" />
          <circle cx="12" cy="12" r="4.4" fill="#dc2626" />
        </>
      )}

      {faction === 'sk' && (
        <>
          <rect x={x} y={y} width={w} height={h} fill="#ffffff" />
          <circle cx="12" cy="12" r="3.8" fill="#1d4ed8" />
          <path d="M8.2 12 A3.8 3.8 0 0 1 15.8 12 Z" fill="#dc2626" />
          <line x1="4.2" y1="6.8" x2="6.8" y2="9.2" stroke="#0f172a" strokeWidth="1.1" />
          <line x1="17.2" y1="9.2" x2="19.8" y2="6.8" stroke="#0f172a" strokeWidth="1.1" />
          <line x1="4.2" y1="17.2" x2="6.8" y2="14.8" stroke="#0f172a" strokeWidth="1.1" />
          <line x1="17.2" y1="14.8" x2="19.8" y2="17.2" stroke="#0f172a" strokeWidth="1.1" />
        </>
      )}

      {faction === 'india' && (
        <>
          <rect x={x} y={y} width={w} height={h / 3} fill="#ea580c" />
          <rect x={x} y={y + h / 3} width={w} height={h / 3} fill="#ffffff" />
          <rect x={x} y={y + (2 * h) / 3} width={w} height={h / 3} fill="#15803d" />
          <circle cx="12" cy="12" r="1.9" stroke="#1e3a8a" strokeWidth="0.95" fill="none" />
        </>
      )}

      {faction === 'iran' && (
        <>
          <rect x={x} y={y} width={w} height={h / 3} fill="#15803d" />
          <rect x={x} y={y + h / 3} width={w} height={h / 3} fill="#ffffff" />
          <rect x={x} y={y + (2 * h) / 3} width={w} height={h / 3} fill="#dc2626" />
          <circle cx="12" cy="12" r="1.5" fill="#dc2626" />
        </>
      )}

      {faction === 'israel' && (
        <>
          <rect x={x} y={y} width={w} height={h} fill="#ffffff" />
          <rect x={x} y={y + 2} width={w} height={2.3} fill="#1d4ed8" />
          <rect x={x} y={y + h - 4.3} width={w} height={2.3} fill="#1d4ed8" />
          <polygon points="12,9.1 14.5,13.6 9.5,13.6" fill="none" stroke="#1d4ed8" strokeWidth="0.95" />
          <polygon points="12,14.9 14.5,10.4 9.5,10.4" fill="none" stroke="#1d4ed8" strokeWidth="0.95" />
        </>
      )}

      {faction === 'nk' && (
        <>
          <rect x={x} y={y} width={w} height={h} fill="#1e3a8a" />
          <rect x={x} y={y + 3} width={w} height={9} fill="#dc2626" stroke="#ffffff" strokeWidth="1" />
          <circle cx="8.6" cy="12" r="2.6" fill="#ffffff" />
          <circle cx="8.6" cy="12" r="1.15" fill="#dc2626" />
        </>
      )}

      {faction === 'neutral' && (
        <rect x={x} y={y} width={w} height={h} fill="#94a3b8" />
      )}

      {!faction && (
        <path d="M8.5 12H15.5M12 8.5V15.5" stroke={color} strokeWidth="1.8" />
      )}

      <rect x={x} y={y} width={w} height={h} fill="none" stroke="#0f172a" strokeWidth="1.1" />
    </svg>
  );
}

/** Dark compass emblem for Campaña 2027 */
export function CompassEmblem({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="19" fill="#13202f" stroke="#38bdf8" strokeWidth="1.7" />
      <circle cx="24" cy="24" r="15.2" stroke="#47627d" strokeWidth="0.9" strokeDasharray="2 2.5" />
      <polygon points="24,6 27.6,24 24,20.5 20.4,24" fill="#dc2626" />
      <polygon points="24,42 27.6,24 24,27.5 20.4,24" fill="#38bdf8" />
      <polygon points="6,24 24,20.4 20.5,24 24,27.6" fill="#64748b" />
      <polygon points="42,24 24,20.4 27.5,24 24,27.6" fill="#64748b" />
      <circle cx="24" cy="24" r="2.6" fill="#0d1621" stroke="#f1f5f9" strokeWidth="1.5" />
    </svg>
  );
}
