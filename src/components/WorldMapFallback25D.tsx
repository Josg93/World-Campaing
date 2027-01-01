import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe, LocateFixed, Minus, Plus } from 'lucide-react';
import {
  CELL_H,
  CELL_W,
  GRID_COLS,
  GRID_ROWS,
  MAP_VIEWBOX,
  SEA_ROUTES,
  TERRITORY_DEFINITIONS,
  TERRITORY_MAP,
} from '../game/data';
import { GRATICULE_PATH } from '../game/mapGeometry';
import { getFactionShortName } from '../game/engine';
import type {
  BattleReport,
  FactionId,
  GridPiece,
  PieceType,
  PlayableFactionId,
  TerritoryState,
} from '../game/types';

export interface WorldMapProps {
  territories: Record<string, TerritoryState>;
  playerFaction: PlayableFactionId;
  selectedId: string | null;
  targetId: string | null;
  hoveredFactionId?: PlayableFactionId | null;
  placementTool: PieceType | null;
  lastBattle: BattleReport | null;
  interactive: boolean;
  isTitle?: boolean;
  focusRegionId?: string | null;
  worldWarUnlocked?: boolean;
  onSelectTerritory: (id: string) => void;
  onPlaceAtCell: (territoryId: string, col: number, row: number) => void;
}

const MIN_ZOOM = 1;
const DEFAULT_PLAY_ZOOM = 2.8;
const MAX_ZOOM = 5.5;
const CENTER_X = MAP_VIEWBOX.width / 2;
const CENTER_Y = MAP_VIEWBOX.height / 2;

const PLACEMENT_PIECE_LABEL: Record<PieceType, string> = {
  truck: 'camión',
  oilPump: 'bomba',
  factory: 'fábrica',
  army: 'ejército',
};

function clampPan(x: number, y: number, z: number) {
  if (z <= 1) return { x: 0, y: 0 };
  const maxX = ((z - 1) * MAP_VIEWBOX.width) / (2 * z) + 80;
  const maxY = ((z - 1) * MAP_VIEWBOX.height) / (2 * z) + 55;
  return {
    x: Math.max(-maxX, Math.min(maxX, x)),
    y: Math.max(-maxY, Math.min(maxY, y)),
  };
}

/** Pole-less rectangular flag token with pedestal look (compatible with non-WebGL GPUs) */
function FlagStandee({
  x,
  y,
  faction,
  count,
  scale = 1,
}: {
  x: number;
  y: number;
  faction: FactionId;
  count: number;
  scale?: number;
}) {
  const s = 12;
  const h = s * 0.72;
  const x0 = -s - 0.3;
  const y0 = -h / 2;
  const badgeW = count >= 100 ? 18 : count >= 10 ? 14 : 11;

  return (
    <g
      transform={`translate(${x}, ${y}) scale(${scale})`}
      pointerEvents="none"
      aria-hidden="true"
    >
      {/* Pedestal shadow grounding the flag token */}
      <ellipse cx="0" cy={h * 0.5 + 1.9} rx={s * 0.92} ry="2.2" fill="#0f172a" fillOpacity="0.32" />
      {/* Thin standee bevel underneath flag */}
      <rect x={x0} y={y0 + 1.2} width={s} height={h} fill="#0a0f18" />
      {/* Pole-less flag body */}
      <rect
        x={x0}
        y={y0}
        width={s}
        height={h}
        fill={faction === 'neutral' ? '#cbd5e1' : '#ffffff'}
      />
      {faction === 'usa' && (
        <g>
          <rect x={x0} y={y0} width={s} height={h * 0.2} fill="#b91c1c" />
          <rect x={x0} y={y0 + h * 0.4} width={s} height={h * 0.2} fill="#b91c1c" />
          <rect x={x0} y={y0 + h * 0.8} width={s} height={h * 0.2} fill="#b91c1c" />
          <rect x={x0} y={y0} width={s * 0.45} height={h * 0.56} fill="#1e3a8a" />
        </g>
      )}
      {faction === 'china' && (
        <g>
          <rect x={x0} y={y0} width={s} height={h} fill="#dc2626" />
          <circle cx={x0 + s * 0.28} cy={y0 + h * 0.32} r={s * 0.13} fill="#facc15" />
        </g>
      )}
      {faction === 'russia' && (
        <g>
          <rect x={x0} y={y0} width={s} height={h / 3} fill="#ffffff" />
          <rect x={x0} y={y0 + h / 3} width={s} height={h / 3} fill="#1d4ed8" />
          <rect x={x0} y={y0 + (2 * h) / 3} width={s} height={h / 3} fill="#dc2626" />
        </g>
      )}
      {faction === 'eu' && (
        <g>
          <rect x={x0} y={y0} width={s} height={h} fill="#1d4ed8" />
          <circle
            cx={x0 + s * 0.5}
            cy={y0 + h * 0.5}
            r={h * 0.3}
            fill="none"
            stroke="#facc15"
            strokeWidth="0.85"
            strokeDasharray="1.05 1.1"
          />
        </g>
      )}
      {faction === 'latam' && (
        <g>
          <rect x={x0} y={y0} width={s} height={h} fill="#15803d" />
          <polygon
            points={`${x0},${y0 + h * 0.5} ${x0 + s * 0.5},${y0 + h * 0.12} ${x0 + s},${y0 + h * 0.5} ${x0 + s * 0.5},${y0 + h * 0.88}`}
            fill="#facc15"
          />
          <circle cx={x0 + s * 0.5} cy={y0 + h * 0.5} r={h * 0.18} fill="#1d4ed8" />
        </g>
      )}
      {faction === 'japan' && (
        <g>
          <rect x={x0} y={y0} width={s} height={h} fill="#ffffff" />
          <circle cx={x0 + s * 0.5} cy={y0 + h * 0.5} r={h * 0.3} fill="#dc2626" />
        </g>
      )}
      {faction === 'sk' && (
        <g>
          <rect x={x0} y={y0} width={s} height={h} fill="#ffffff" />
          <circle cx={x0 + s * 0.5} cy={y0 + h * 0.5} r={h * 0.25} fill="#1d4ed8" />
          <path
            d={`M${x0 + s * 0.5 - h * 0.25},${y0 + h * 0.5} A${h * 0.25},${h * 0.25} 0 0 1 ${x0 + s * 0.5 + h * 0.25},${y0 + h * 0.5} Z`}
            fill="#dc2626"
          />
        </g>
      )}
      {faction === 'india' && (
        <g>
          <rect x={x0} y={y0} width={s} height={h / 3} fill="#ea580c" />
          <rect x={x0} y={y0 + h / 3} width={s} height={h / 3} fill="#ffffff" />
          <rect x={x0} y={y0 + (2 * h) / 3} width={s} height={h / 3} fill="#15803d" />
          <circle cx={x0 + s * 0.5} cy={y0 + h * 0.5} r={h * 0.13} fill="none" stroke="#1e3a8a" strokeWidth="0.6" />
        </g>
      )}
      {faction === 'iran' && (
        <g>
          <rect x={x0} y={y0} width={s} height={h / 3} fill="#15803d" />
          <rect x={x0} y={y0 + h / 3} width={s} height={h / 3} fill="#ffffff" />
          <rect x={x0} y={y0 + (2 * h) / 3} width={s} height={h / 3} fill="#dc2626" />
          <circle cx={x0 + s * 0.5} cy={y0 + h * 0.5} r={h * 0.1} fill="#dc2626" />
        </g>
      )}
      {faction === 'israel' && (
        <g>
          <rect x={x0} y={y0} width={s} height={h} fill="#ffffff" />
          <rect x={x0} y={y0 + h * 0.13} width={s} height={h * 0.15} fill="#1d4ed8" />
          <rect x={x0} y={y0 + h * 0.72} width={s} height={h * 0.15} fill="#1d4ed8" />
          <circle cx={x0 + s * 0.5} cy={y0 + h * 0.5} r={h * 0.14} fill="none" stroke="#1d4ed8" strokeWidth="0.7" />
        </g>
      )}
      {faction === 'nk' && (
        <g>
          <rect x={x0} y={y0} width={s} height={h} fill="#1e3a8a" />
          <rect x={x0} y={y0 + h * 0.2} width={s} height={h * 0.6} fill="#dc2626" stroke="#ffffff" strokeWidth="0.55" />
          <circle cx={x0 + s * 0.36} cy={y0 + h * 0.5} r={h * 0.18} fill="#ffffff" />
          <circle cx={x0 + s * 0.36} cy={y0 + h * 0.5} r={h * 0.08} fill="#dc2626" />
        </g>
      )}
      <rect x={x0} y={y0} width={s} height={h} fill="none" stroke="#0a0f18" strokeWidth="0.95" />
      <rect
        x={x0 + s + 0.6}
        y={y0 - 0.5}
        width={badgeW}
        height={h + 1}
        rx="1.6"
        fill="#ffffff"
        stroke="#0a0f18"
        strokeWidth="1.05"
      />
      <text
        x={x0 + s + 0.6 + badgeW / 2}
        y={y0 + h * 0.78}
        textAnchor="middle"
        fill="#0a0f18"
        fontSize="8"
        fontWeight="800"
        className="font-mono-num"
      >
        {count}
      </text>
    </g>
  );
}

/** Raised 2.5D tabletop econ token */
function Token25D({
  piece,
  faction,
  scale,
  overrideX,
  overrideY,
}: {
  piece: GridPiece;
  faction: FactionId;
  scale: number;
  overrideX?: number;
  overrideY?: number;
}) {
  const cx = overrideX ?? piece.col * CELL_W + CELL_W / 2;
  const cy = overrideY ?? piece.row * CELL_H + CELL_H / 2;

  if (piece.type === 'army') {
    return <FlagStandee x={cx} y={cy} faction={faction} count={piece.count} scale={scale} />;
  }

  return (
    <g
      transform={`translate(${cx}, ${cy}) scale(${scale}) translate(-8, -8)`}
      pointerEvents="none"
      aria-hidden="true"
    >
      {/* Tabletop thickness bevel under token */}
      <rect x="0.5" y="2.2" width="15" height="15" rx="2.4" fill="#1e293b" />
      <rect
        x="0.5"
        y="0.5"
        width="15"
        height="15"
        rx="2.2"
        fill="#ffffff"
        stroke="#0a0f18"
        strokeWidth="1.05"
      />
      {piece.type === 'truck' && (
        <g transform="translate(2.5, 4)">
          <rect x="0" y="1" width="6.2" height="4.4" fill="#0f172a" fillOpacity="0.85" />
          <polygon points="6.2,2.2 8.8,2.2 10.1,3.9 10.1,5.4 6.2,5.4" fill="#475569" />
          <circle cx="2.2" cy="6.4" r="1.15" fill="#ffffff" stroke="#0f172a" strokeWidth="0.9" />
          <circle cx="8" cy="6.4" r="1.15" fill="#ffffff" stroke="#0f172a" strokeWidth="0.9" />
        </g>
      )}
      {piece.type === 'oilPump' && (
        <g transform="translate(2.2, 2.8)">
          <path d="M1,9.2 H10.5" stroke="#1d4ed8" strokeWidth="1.1" strokeLinecap="round" />
          <path d="M3.2,9.2 L5.6,3.8 L8,9.2" fill="none" stroke="#1d4ed8" strokeWidth="1.1" />
          <path d="M1.4,4.6 L9.8,2" stroke="#1e3a8a" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M9.8,2 V5.8" stroke="#1d4ed8" strokeWidth="1" />
        </g>
      )}
      {piece.type === 'factory' && (
        <g transform="translate(2.4, 2.6)">
          <path
            d="M1,10 V4.8 L4.4,6.4 V4.8 L7.8,6.4 V1.4 H10 L10.5,10 Z"
            fill="#d97706"
            stroke="#0a0f18"
            strokeWidth="0.65"
          />
        </g>
      )}
      {piece.count > 1 && (
        <g>
          <rect
            x="8.8"
            y="8.6"
            width={piece.count >= 10 ? 9.2 : 7.4}
            height="7.4"
            rx="1.4"
            fill="#0a0f18"
            stroke="#ffffff"
            strokeWidth="0.7"
          />
          <text
            x={8.8 + (piece.count >= 10 ? 4.6 : 3.7)}
            y="14.2"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="5.8"
            fontWeight="800"
            className="font-mono-num"
          >
            {piece.count}
          </text>
        </g>
      )}
    </g>
  );
}

/**
 * Tilted 2.5D tabletop fallback rendered purely with SVG + CSS perspective.
 * Used automatically whenever WebGL2 is unavailable (e.g., older Intel HD / OpenGL 2.1 GPUs).
 */
export function WorldMapFallback25D({
  territories,
  playerFaction,
  selectedId,
  targetId,
  hoveredFactionId = null,
  placementTool,
  lastBattle,
  interactive,
  isTitle = false,
  focusRegionId = null,
  worldWarUnlocked = true,
  onSelectTerritory,
  onPlaceAtCell,
}: WorldMapProps) {
  const [zoom, setZoom] = useState(() => (isTitle ? MIN_ZOOM : DEFAULT_PLAY_ZOOM));
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hoveredCell, setHoveredCell] = useState<string | null>(null);
  const lastFocusKeyRef = useRef<string | null>(null);

  const dragRef = useRef({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const centerOnRegion = useCallback((regionId: string | null | undefined, targetZoom = DEFAULT_PLAY_ZOOM) => {
    const def = regionId ? TERRITORY_MAP[regionId] : null;
    if (!def) {
      setZoom(targetZoom);
      setPan({ x: 0, y: 0 });
      return;
    }
    setZoom(targetZoom);
    setPan(clampPan(CENTER_X - def.cx, CENTER_Y - def.cy, targetZoom));
  }, []);

  useEffect(() => {
    if (isTitle) {
      lastFocusKeyRef.current = null;
      setZoom(MIN_ZOOM);
      setPan({ x: 0, y: 0 });
      return;
    }
    const targetRegion = focusRegionId ?? selectedId;
    const key = `${playerFaction}:${targetRegion ?? ''}`;
    if (lastFocusKeyRef.current === null && targetRegion) {
      lastFocusKeyRef.current = key;
      centerOnRegion(targetRegion, DEFAULT_PLAY_ZOOM);
    }
  }, [centerOnRegion, focusRegionId, isTitle, playerFaction, selectedId]);

  const selectedState = selectedId ? territories[selectedId] : null;
  const selectedDef = selectedId ? TERRITORY_MAP[selectedId] : null;
  const validNeighbors = useMemo(() => {
    const canCmd =
      interactive &&
      !placementTool &&
      selectedState &&
      selectedState.owner === playerFaction &&
      selectedState.armies >= 2;
    if (!canCmd || !selectedDef) return new Set<string>();
    return new Set(
      selectedDef.neighbors.filter((nId) => {
        const neighbor = territories[nId];
        if (!neighbor) return false;
        if (neighbor.owner === playerFaction || neighbor.owner === 'neutral') return true;
        return worldWarUnlocked;
      }),
    );
  }, [interactive, placementTool, playerFaction, selectedDef, selectedState, territories, worldWarUnlocked]);

  const fineGridPath = useMemo(() => {
    const parts: string[] = [];
    for (let c = 1; c < GRID_COLS; c++) parts.push(`M${c * CELL_W},0V${MAP_VIEWBOX.height}`);
    for (let r = 1; r < GRID_ROWS; r++) parts.push(`M0,${r * CELL_H}H${MAP_VIEWBOX.width}`);
    return parts.join('');
  }, []);

  const handleZoom = (delta: number) => {
    setZoom((prev) => {
      const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((prev + delta).toFixed(2))));
      setPan((p) => clampPan(p.x, p.y, next));
      return next;
    });
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (zoom <= 1) return;
    dragRef.current = { active: true, moved: false, startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
  };

  const padX = isTitle ? 38 : 32;
  const padY = isTitle ? 36 : 32;
  const baseViewW = MAP_VIEWBOX.width + padX * 2;
  const baseViewH = MAP_VIEWBOX.height + padY * 2;

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragRef.current.moved = true;
    const rect = e.currentTarget.getBoundingClientRect();
    const viewW = baseViewW / zoom;
    const viewH = baseViewH / zoom;
    const worldPerPx = Math.max(viewW / (rect.width || viewW), viewH / (rect.height || viewH));
    setPan(clampPan(dragRef.current.origX + dx * worldPerPx, dragRef.current.origY + dy * worldPerPx, zoom));
  };

  const onPointerUp = () => {
    dragRef.current.active = false;
  };

  const onWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    if (!interactive) return;
    e.preventDefault();
    handleZoom(e.deltaY < 0 ? 0.45 : -0.45);
  };

  const markerScale = zoom >= 4 ? 0.56 : zoom >= 2.6 ? 0.68 : zoom >= 1.7 ? 0.8 : 0.72;
  const labelSize = zoom >= 4 ? 4.4 : zoom >= 2.6 ? 5.2 : zoom >= 1.7 ? 5.8 : 6.2;

  const activeRoute =
    selectedId && targetId && TERRITORY_MAP[selectedId] && TERRITORY_MAP[targetId]
      ? {
          from: TERRITORY_MAP[selectedId],
          to: TERRITORY_MAP[targetId],
          isAttack: territories[targetId]?.owner !== playerFaction,
        }
      : null;

  const recentBattleArrow =
    lastBattle && !activeRoute && TERRITORY_MAP[lastBattle.fromId] && TERRITORY_MAP[lastBattle.toId]
      ? {
          from: TERRITORY_MAP[lastBattle.fromId],
          to: TERRITORY_MAP[lastBattle.toId],
          conquered: lastBattle.conquered,
          isMove: Boolean(lastBattle.isMove),
        }
      : null;

  const camViewW = baseViewW / zoom;
  const camViewH = baseViewH / zoom;
  const camCenterX = CENTER_X - pan.x;
  const camCenterY = CENTER_Y - pan.y;
  const viewBoxStr = `${(camCenterX - camViewW / 2).toFixed(2)} ${(camCenterY - camViewH / 2).toFixed(2)} ${camViewW.toFixed(2)} ${camViewH.toFixed(2)}`;

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0b121b] select-none"
      data-testid="campaign-map-container"
    >
      {/* Single rigid tabletop board in world coordinates; only the SVG camera viewBox moves */}
      <svg
        viewBox={viewBoxStr}
        preserveAspectRatio="xMidYMid meet"
        className={`block h-full w-full ${
          placementTool
            ? 'cursor-crosshair'
            : zoom > 1
              ? 'cursor-grab active:cursor-grabbing'
              : 'cursor-default'
        }`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        onWheel={onWheel}
        role="region"
        aria-label="Tablero 2.5D de campaña 2027"
        data-testid="world-map-25d"
        data-zoom={zoom.toFixed(1)}
      >
        <defs>
          <radialGradient
            id="deskOcean"
            gradientUnits="userSpaceOnUse"
            cx={CENTER_X}
            cy={CENTER_Y - 24}
            r="820"
          >
            <stop offset="0%" stopColor="#9ea7b4" />
            <stop offset="58%" stopColor="#8f99a7" />
            <stop offset="100%" stopColor="#7f8a99" />
          </radialGradient>
          <clipPath id="boardOceanClip">
            <rect x="0" y="0" width={MAP_VIEWBOX.width} height={MAP_VIEWBOX.height} />
          </clipPath>
          <marker id="arrowAttack25d" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="#dc2626" />
          </marker>
          <marker id="arrowMove25d" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="#1d4ed8" />
          </marker>
        </defs>

        {/* Physical board thickness & drop shadow resting on the dark desk */}
        <g pointerEvents="none" aria-hidden="true">
          <rect
            x="-20"
            y="-4"
            width={MAP_VIEWBOX.width + 40}
            height={MAP_VIEWBOX.height + 34}
            rx="16"
            fill="#04080e"
            fillOpacity="0.65"
          />
          <rect
            x="-16"
            y="-8"
            width={MAP_VIEWBOX.width + 32}
            height={MAP_VIEWBOX.height + 28}
            rx="12"
            fill="#070c12"
          />
          <rect
            x="-16"
            y="-16"
            width={MAP_VIEWBOX.width + 32}
            height={MAP_VIEWBOX.height + 28}
            rx="12"
            fill="#0d1621"
            stroke="#24364a"
            strokeWidth="1.8"
          />
          {/* Printed blue perimeter border fixed onto the board frame */}
          <rect
            x="-4"
            y="-4"
            width={MAP_VIEWBOX.width + 8}
            height={MAP_VIEWBOX.height + 8}
            rx="4"
            fill="none"
            stroke="#2563eb"
            strokeOpacity="0.62"
            strokeWidth="2.4"
          />
        </g>

        {/* Fixed gray ocean plate painted directly onto the board */}
        <rect x="0" y="0" width={MAP_VIEWBOX.width} height={MAP_VIEWBOX.height} fill="url(#deskOcean)" />

        <g clipPath="url(#boardOceanClip)">
              {/* Extruded 2.5D thickness base strictly for the 51 playable regions (excludes Antarctica) */}
              <g transform="translate(0, 3.2)" pointerEvents="none" aria-hidden="true">
                {TERRITORY_DEFINITIONS.map((def) => (
                  <path
                    key={`base-${def.id}`}
                    d={def.path}
                    fill="#5a677a"
                    stroke="#334155"
                    strokeWidth="1.1"
                    strokeLinejoin="round"
                  />
                ))}
              </g>

              {/* Curved Blue Graticule */}
              <path
                d={GRATICULE_PATH}
                fill="none"
                stroke="#2563eb"
                strokeWidth={0.55 / Math.sqrt(zoom)}
                opacity="0.28"
                pointerEvents="none"
              />

              {/* 51 Uniform Medium-Light Gray Regions with Blue Borders Only */}
              <g>
                {TERRITORY_DEFINITIONS.map((def) => {
                  const tState = territories[def.id];
                  const isSelected = selectedId === def.id;
                  const isTarget = targetId === def.id;
                  const isHovered = hoveredId === def.id;
                  const isValidTarget = validNeighbors.has(def.id);
                  const isEnemyTarget = isValidTarget && tState.owner !== playerFaction;
                  const isAllyTarget = isValidTarget && tState.owner === playerFaction;
                  const isFactionPreview = hoveredFactionId != null && tState.owner === hoveredFactionId;
                  const isDimmed = hoveredFactionId != null && tState.owner !== hoveredFactionId;

                  const tileFill = isSelected
                    ? '#c7d0dc'
                    : isHovered && interactive
                      ? '#b8c1ce'
                      : isFactionPreview
                        ? '#c0c9d5'
                        : '#aab4c1';

                  const strokeColor = isSelected
                    ? '#1e3a8a'
                    : isTarget
                      ? isEnemyTarget
                        ? '#dc2626'
                        : '#1e3a8a'
                      : isEnemyTarget
                        ? '#dc2626'
                        : isAllyTarget
                          ? '#1e40af'
                          : isFactionPreview
                            ? '#1e3a8a'
                            : isHovered && interactive
                              ? '#1e40af'
                              : tState.owner === 'neutral'
                                ? '#2563eb'
                                : '#1d4ed8';

                  const ariaLabel = `${def.name}, ${getFactionShortName(tState.owner)}, ${tState.armies} ejércitos`;

                  return (
                    <g
                      key={def.id}
                      transform={isSelected ? 'translate(0, -1.6)' : isHovered && interactive ? 'translate(0, -0.8)' : undefined}
                    >
                      <path
                        d={def.path}
                        fill={tileFill}
                        fillOpacity={isDimmed ? 0.55 : 1}
                        stroke={strokeColor}
                        strokeWidth={(isSelected || isTarget ? 2.0 : isValidTarget ? 1.4 : 0.95) / Math.pow(zoom, 0.35)}
                        strokeDasharray={isValidTarget && !isTarget ? '3.5 2' : undefined}
                        strokeLinejoin="round"
                        role={interactive && !placementTool ? 'button' : undefined}
                        tabIndex={interactive && !placementTool ? 0 : -1}
                        aria-label={ariaLabel}
                        data-territory-id={def.id}
                        className={interactive && !placementTool ? 'cursor-pointer focus:outline-none' : undefined}
                        onMouseEnter={() => interactive && setHoveredId(def.id)}
                        onMouseLeave={() => setHoveredId((prev) => (prev === def.id ? null : prev))}
                        onClick={() => {
                          if (!interactive || placementTool || dragRef.current.moved) return;
                          onSelectTerritory(def.id);
                        }}
                      />
                    </g>
                  );
                })}
              </g>

              {/* Subtle Campaign Grid */}
              <path
                d={fineGridPath}
                fill="none"
                stroke="#2563eb"
                strokeWidth={placementTool ? 0.38 : 0.24}
                opacity={placementTool ? 0.32 : 0.14}
                pointerEvents="none"
              />

              {/* Placement Cells */}
              {interactive && placementTool && (
                <g>
                  {TERRITORY_DEFINITIONS.map((def) => {
                    const tState = territories[def.id];
                    if (tState.owner !== playerFaction) return null;
                    return def.cells.map(([col, row]) => {
                      const key = `${def.id}-${col}-${row}`;
                      const existing = tState.gridPieces.find((p) => p.col === col && p.row === row);
                      const blocked = Boolean(existing) && existing?.type !== placementTool && def.cells.length > 2;
                      const isHov = hoveredCell === key;
                      return (
                        <rect
                          key={key}
                          x={col * CELL_W + 0.5}
                          y={row * CELL_H + 0.5}
                          width={CELL_W - 1}
                          height={CELL_H - 1}
                          rx="1.2"
                          fill={blocked ? '#ef4444' : isHov ? '#fbbf24' : '#2563eb'}
                          fillOpacity={blocked ? 0.24 : isHov ? 0.48 : 0.18}
                          stroke={blocked ? '#b91c1c' : isHov ? '#0f172a' : '#1d4ed8'}
                          strokeWidth={isHov ? 1.0 : 0.55}
                          className={blocked ? 'cursor-not-allowed' : 'cursor-crosshair'}
                          onMouseEnter={() => setHoveredCell(key)}
                          onMouseLeave={() => setHoveredCell((prev) => (prev === key ? null : prev))}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (dragRef.current.moved) return;
                            onPlaceAtCell(def.id, col, row);
                          }}
                        />
                      );
                    });
                  })}
                </g>
              )}

              {/* Maritime Sea Routes */}
              <g strokeDasharray="3 3.5" pointerEvents="none">
                {SEA_ROUTES.map(([aId, bId]) => {
                  const a = TERRITORY_MAP[aId];
                  const b = TERRITORY_MAP[bId];
                  if (!a || !b) return null;
                  const highlighted =
                    (selectedId === aId && validNeighbors.has(bId)) ||
                    (selectedId === bId && validNeighbors.has(aId));
                  return (
                    <line
                      key={`sea-${aId}-${bId}`}
                      x1={a.cx}
                      y1={a.cy}
                      x2={b.cx}
                      y2={b.cy}
                      stroke={highlighted ? '#1e40af' : '#2563eb'}
                      strokeWidth={highlighted ? 1.2 : 0.72}
                      opacity={highlighted ? 0.92 : 0.42}
                    />
                  );
                })}
              </g>

              {/* Raised 2.5D Tokens */}
              <g pointerEvents="none">
                {TERRITORY_DEFINITIONS.map((def) => {
                  const tState = territories[def.id];
                  const compact =
                    def.cells.length === 1 ||
                    (def.id === 'japan' &&
                      tState.gridPieces.some(
                        (p, i) => tState.gridPieces.findIndex((q) => q.col === p.col && q.row === p.row) !== i,
                      ));

                  if (compact) {
                    const armyPiece = tState.gridPieces.find((p) => p.type === 'army');
                    const econPieces = tState.gridPieces.filter((p) => p.type !== 'army');
                    const s = markerScale * 0.92;
                    const spacing = 12.2 * s;
                    const startX =
                      econPieces.length > 0 ? def.cx - ((econPieces.length - 1) * spacing) / 2 : def.cx;
                    const showEcon = zoom >= 1.75;
                    return (
                      <g key={`c-${def.id}`}>
                        {armyPiece && (
                          <FlagStandee
                            x={def.cx}
                            y={showEcon && econPieces.length > 0 ? def.cy - 4.2 * s : def.cy}
                            faction={tState.owner}
                            count={armyPiece.count}
                            scale={s}
                          />
                        )}
                        {showEcon &&
                          econPieces.map((gp, idx) => (
                            <Token25D
                              key={`${def.id}-${gp.type}-${idx}`}
                              piece={gp}
                              faction={tState.owner}
                              scale={s * 0.72}
                              overrideX={startX + idx * spacing}
                              overrideY={def.cy + 7.2 * s}
                            />
                          ))}
                      </g>
                    );
                  }

                  const seen = new Map<string, number>();
                  return tState.gridPieces.map((gp, idx) => {
                    if (gp.type !== 'army' && zoom < 1.25) return null;
                    const ck = `${gp.col},${gp.row}`;
                    const dup = seen.get(ck) ?? 0;
                    seen.set(ck, dup + 1);
                    return (
                      <Token25D
                        key={`${def.id}-${gp.type}-${gp.col}-${gp.row}-${idx}`}
                        piece={gp}
                        faction={tState.owner}
                        scale={markerScale}
                        overrideX={dup === 0 ? undefined : gp.col * CELL_W + CELL_W / 2 + (dup % 2 === 1 ? 10 : -10) * markerScale}
                        overrideY={dup === 0 ? undefined : gp.row * CELL_H + CELL_H / 2 + 10 * markerScale}
                      />
                    );
                  });
                })}
              </g>

              {/* Labels */}
              <g pointerEvents="none">
                {TERRITORY_DEFINITIONS.map((def) => {
                  const isSelected = selectedId === def.id;
                  const compact = def.cells.length <= 2;
                  if (compact && zoom < 1.35 && !isSelected) return null;
                  const yOff =
                    def.id === 'south_korea' ? 12.5 : def.id === 'north_korea' || def.id === 'japan' ? -10.5 : -8.5;
                  return (
                    <text
                      key={`l-${def.id}`}
                      x={def.cx}
                      y={def.cy + yOff}
                      textAnchor="middle"
                      fill="#0f172a"
                      fontSize={compact ? labelSize * 0.88 : labelSize}
                      fontWeight="800"
                      style={{ paintOrder: 'stroke', stroke: '#e2e8f0', strokeWidth: 1.5, strokeLinejoin: 'round' }}
                    >
                      {def.shortName}
                    </text>
                  );
                })}
              </g>

              {/* Arched Route Arrow */}
              {(activeRoute || recentBattleArrow) && (() => {
                const route = activeRoute ?? recentBattleArrow!;
                const mx = (route.from.cx + route.to.cx) / 2;
                const my = (route.from.cy + route.to.cy) / 2 - 14;
                const color = activeRoute
                  ? activeRoute.isAttack
                    ? '#dc2626'
                    : '#1d4ed8'
                  : recentBattleArrow!.isMove
                    ? '#1d4ed8'
                    : recentBattleArrow!.conquered
                      ? '#15803d'
                      : '#dc2626';
                const marker =
                  activeRoute?.isAttack || (!activeRoute && !recentBattleArrow?.isMove)
                    ? 'url(#arrowAttack25d)'
                    : 'url(#arrowMove25d)';
                return (
                  <path
                    d={`M${route.from.cx},${route.from.cy} Q${mx},${my} ${route.to.cx},${route.to.cy}`}
                    fill="none"
                    stroke={color}
                    strokeWidth="2"
                    strokeDasharray="4 2.5"
                    markerEnd={marker}
                    pointerEvents="none"
                  />
                );
              })()}
        </g>
      </svg>

      {/* Placement Banner */}
      {interactive && placementTool && (
        <div className="pointer-events-none absolute left-1/2 top-2.5 z-20 -translate-x-1/2 rounded-md border border-sky-400/60 bg-[#0d1621] px-3 py-1 text-xs font-semibold text-sky-200 shadow-lg whitespace-nowrap">
          Colocar {PLACEMENT_PIECE_LABEL[placementTool]}: clic en una casilla propia
        </div>
      )}

      {/* Dark Zoom Controls */}
      {interactive && (
        <div
          className="absolute right-3 top-3 flex flex-col items-center gap-1 rounded-lg border border-[#24364a] bg-[#0d1621] p-1 shadow-xl"
          aria-label="Controles de cámara del tablero"
        >
          <button
            type="button"
            onClick={() => handleZoom(0.6)}
            aria-label="Acercar tablero"
            className="flex h-8 w-8 items-center justify-center rounded text-slate-200 hover:bg-[#1d2f44]"
          >
            <Plus size={16} strokeWidth={2.2} />
          </button>
          <span className="font-mono-num text-[11px] font-bold text-sky-300 leading-none py-0.5 select-none">
            {zoom.toFixed(1)}×
          </span>
          <button
            type="button"
            onClick={() => handleZoom(-0.6)}
            aria-label="Alejar tablero"
            className="flex h-8 w-8 items-center justify-center rounded text-slate-200 hover:bg-[#1d2f44]"
          >
            <Minus size={16} strokeWidth={2.2} />
          </button>
          <div className="my-0.5 h-px w-5 bg-[#24364a]" />
          <button
            type="button"
            onClick={() => {
              const fallback =
                selectedId && TERRITORY_MAP[selectedId]
                  ? selectedId
                  : Object.values(territories).find((t) => t.owner === playerFaction)?.id;
              centerOnRegion(fallback, DEFAULT_PLAY_ZOOM);
            }}
            aria-label="Centrar en mi potencia (3x)"
            className="flex h-8 w-8 items-center justify-center rounded text-slate-200 hover:bg-[#1d2f44]"
          >
            <LocateFixed size={14} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(MIN_ZOOM);
              setPan({ x: 0, y: 0 });
            }}
            aria-label="Vista global del tablero"
            className="flex h-8 w-8 items-center justify-center rounded text-slate-200 hover:bg-[#1d2f44]"
          >
            <Globe size={14} strokeWidth={2.2} />
          </button>
        </div>
      )}

      {/* Compact Dark Legend */}
      {interactive && (
        <div className="pointer-events-none absolute bottom-2.5 left-3 hidden items-center gap-3 rounded-md border border-[#24364a] bg-[#0d1621] px-2.5 py-1 text-[11px] text-slate-200 shadow-lg sm:flex">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-xs bg-slate-300" /> Minerales
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-xs bg-sky-400" /> Petróleo
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-xs bg-amber-400" /> Dinero
          </span>
          <span className="text-slate-600">·</span>
          <span className="text-sky-300/90">Modo mesa 2.5D</span>
        </div>
      )}
    </div>
  );
}
