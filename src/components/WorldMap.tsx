import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe, LocateFixed, Minus, Plus } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CELL_H,
  CELL_W,
  TERRITORY_DEFINITIONS,
  TERRITORY_MAP,
} from '../game/data';
import { getFactionShortName } from '../game/engine';
import type {
  BattleReport,
  FactionId,
  GridPiece,
  PieceType,
  PlayableFactionId,
  TerritoryState,
} from '../game/types';
import { BOARD_COLORS, buildTabletopBoard, type BoardAssets } from './map3d/boardGeometry';
import { BOARD_D, BOARD_W, LAND_TOP_Y, mapToWorldXZ } from './map3d/svgToThree';
import { createTokenLibrary, type TokenLibrary } from './map3d/tokenModels';
import { WorldMapFallback25D, type WorldMapProps } from './WorldMapFallback25D';

export type { WorldMapProps };

const GLOBAL_CAM_DIST = 114;
const PLAY_CAM_DIST = 34;
const MIN_CAM_DIST = 16;
const MAX_CAM_DIST = 138;
const DEFAULT_POLAR = 0.78; // ~45 deg tabletop desktop tilt

const PLACEMENT_PIECE_LABEL: Record<PieceType, string> = {
  truck: 'camión',
  oilPump: 'bomba',
  factory: 'fábrica',
  army: 'ejército',
};

interface TokenAnimItem {
  group: THREE.Group;
  targetScale: number;
  currentScale: number;
  worldLocalPos: THREE.Vector3;
  pieceType: PieceType;
  count: number;
  territoryId: string;
  key: string;
}

// Reusable math objects (zero GC per frame)
const _projVec = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

function isSoftwareWebglContext(gl: WebGL2RenderingContext | WebGLRenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

/** Create a single WebGL2 context directly so older Mesa/Intel drivers never fail from double-context probing. */
function createSingleWebgl2Context(canvas: HTMLCanvasElement): WebGL2RenderingContext | null {
  try {
    if (typeof WebGL2RenderingContext === 'undefined') return null;
    const attrs: WebGLContextAttributes = {
      alpha: false,
      antialias: true,
      depth: true,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    };
    const gl = canvas.getContext('webgl2', attrs);
    if (!gl || gl.isContextLost()) return null;
    return gl;
  } catch {
    return null;
  }
}

function distToZoomLabel(dist: number): number {
  const z = GLOBAL_CAM_DIST / Math.max(MIN_CAM_DIST, dist);
  return Math.max(0.8, Math.min(6, Number(z.toFixed(1))));
}

function computeCameraForRegion(
  regionId: string | null | undefined,
  distance: number,
  outPos: THREE.Vector3,
  outTarget: THREE.Vector3,
) {
  const def = regionId ? TERRITORY_MAP[regionId] : null;
  const cx = def ? mapToWorldXZ(def.cx, def.cy).x : 0;
  const cz = def ? mapToWorldXZ(def.cx, def.cy).z : 0;
  outTarget.set(cx, 0.85, cz);
  const y = Math.cos(DEFAULT_POLAR) * distance;
  const zOff = Math.sin(DEFAULT_POLAR) * distance;
  outPos.set(cx, outTarget.y + y, cz + zOff);
}

interface ProjectedLabelSlot {
  id: string;
  shortName: string;
  armyCount: number;
  econ: Array<{ key: string; type: PieceType; count: number; localOffset: THREE.Vector3 }>;
  compact: boolean;
  flagLocalPos: THREE.Vector3;
  labelLocalPos: THREE.Vector3;
}

interface WorldMap3DProps extends WorldMapProps {
  onWebglUnavailable: () => void;
}

function WorldMap3D({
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
  onWebglUnavailable,
}: WorldMap3DProps) {
  const onWebglUnavailableRef = useRef(onWebglUnavailable);
  onWebglUnavailableRef.current = onWebglUnavailable;
  const mountRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const [zoomLabel, setZoomLabel] = useState(() => (isTitle ? 1.0 : 2.8));

  // Mutable refs so state updates never tear down the WebGL context
  const propsRef = useRef({
    territories,
    playerFaction,
    selectedId,
    targetId,
    hoveredFactionId,
    placementTool,
    lastBattle,
    interactive,
    isTitle,
    focusRegionId,
    worldWarUnlocked,
    onSelectTerritory,
    onPlaceAtCell,
  });
  propsRef.current = {
    territories,
    playerFaction,
    selectedId,
    targetId,
    hoveredFactionId,
    placementTool,
    lastBattle,
    interactive,
    isTitle,
    focusRegionId,
    worldWarUnlocked,
    onSelectTerritory,
    onPlaceAtCell,
  };

  // Label DOM element maps (updated directly per frame without React re-renders)
  const regionLabelElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const armyBadgeElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const econBadgeElsRef = useRef<Map<string, HTMLDivElement>>(new Map());

  const sceneApiRef = useRef<{
    requestRender: () => void;
    syncTokens: () => void;
    syncBoardStates: () => void;
    syncPlacementPads: () => void;
    syncRouteArc: () => void;
    focusRegion: (regionId: string | null | undefined, distance: number, immediate?: boolean) => void;
    zoomByFactor: (factor: number) => void;
    resetGlobal: () => void;
  } | null>(null);

  const lastFocusKeyRef = useRef<string | null>(null);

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

  const validNeighborsRef = useRef<Set<string>>(validNeighbors);
  validNeighborsRef.current = validNeighbors;

  // Initialize Three.js WebGL tabletop scene once (with safe fallback on non-WebGL2 GPUs)
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const canvas = document.createElement('canvas');
    const gl = createSingleWebgl2Context(canvas);
    if (!gl) {
      onWebglUnavailableRef.current();
      return;
    }

    const isSoftwareGl = isSoftwareWebglContext(gl);
    const width = Math.max(1, mount.clientWidth);
    const height = Math.max(1, mount.clientHeight);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        context: gl,
        antialias: !isSoftwareGl,
        powerPreference: 'default',
      });
    } catch {
      onWebglUnavailableRef.current();
      return;
    }

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      onWebglUnavailableRef.current();
    };
    canvas.addEventListener('webglcontextlost', onContextLost, false);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.appendChild(renderer.domElement);

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b121b);
    scene.fog = new THREE.Fog(0x0b121b, 145, 310);

    // Mandatory studio environment map for crisp metallic/bevel specular response
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // 3-point warm/cool studio desktop lighting rig (balanced so gray board stays medium-light gray)
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.68);
    hemi.position.set(0, 80, 0);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.08);
    keyLight.position.set(36, 68, 44);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 15;
    keyLight.shadow.camera.far = 185;
    keyLight.shadow.camera.left = -72;
    keyLight.shadow.camera.right = 72;
    keyLight.shadow.camera.top = 46;
    keyLight.shadow.camera.bottom = -46;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.03;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    rimLight.position.set(-48, 38, -50);
    scene.add(rimLight);

    // Perspective camera at desktop tabletop tilt
    const camera = new THREE.PerspectiveCamera(38, width / height, 1, 520);
    const startIsTitle = propsRef.current.isTitle;
    const startRegion = propsRef.current.focusRegionId ?? propsRef.current.selectedId;
    if (startIsTitle) {
      computeCameraForRegion(null, GLOBAL_CAM_DIST, camera.position, _camGoalTarget);
    } else {
      computeCameraForRegion(startRegion, PLAY_CAM_DIST, camera.position, _camGoalTarget);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(_camGoalTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.screenSpacePanning = false;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = 1.22;
    controls.minDistance = MIN_CAM_DIST;
    controls.maxDistance = MAX_CAM_DIST;
    controls.zoomSpeed = 0.9;
    controls.panSpeed = 0.85;
    controls.rotateSpeed = 0.55;
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    controls.update();

    // Build 3D tabletop board + token library
    const board: BoardAssets = buildTabletopBoard(maxAnisotropy);
    scene.add(board.root);
    const tokenLib: TokenLibrary = createTokenLibrary(maxAnisotropy);

    // Token container per territory (attached to territory.group so tokens lift with the slab)
    const tokenGroups = new Map<string, THREE.Group>();
    const activeTokens = new Map<string, TokenAnimItem>();
    const tokenCountsCache = new Map<string, string>();
    const labelSlots = new Map<string, ProjectedLabelSlot>();

    for (const def of TERRITORY_DEFINITIONS) {
      const entry = board.territoryEntries.get(def.id);
      if (!entry) continue;
      const tg = new THREE.Group();
      tg.name = `tokens-${def.id}`;
      entry.group.add(tg);
      tokenGroups.set(def.id, tg);
    }

    // Placement grid pads group (shown only when placementTool is active)
    const placementGroup = new THREE.Group();
    placementGroup.name = 'placement-pads';
    scene.add(placementGroup);
    let placementMeshes: THREE.Mesh[] = [];
    const padGeo = new THREE.BoxGeometry(CELL_W * 0.088, 0.14, CELL_H * 0.088);
    const padMatFree = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      transparent: true,
      opacity: 0.34,
      roughness: 0.4,
      metalness: 0.2,
    });
    const padMatHover = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      roughness: 0.3,
      metalness: 0.35,
    });
    const padMatBlocked = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.35,
      roughness: 0.5,
      metalness: 0.1,
    });

    // Active / recent 3D arched route tube + gliding marker bead
    const routeGroup = new THREE.Group();
    routeGroup.name = 'route-arc';
    scene.add(routeGroup);
    let routeCurve: THREE.QuadraticBezierCurve3 | null = null;
    let routeMesh: THREE.Mesh | null = null;
    let routeHead: THREE.Mesh | null = null;
    let routeBead: THREE.Mesh | null = null;
    let routePhase = 0;
    let routeHasLoop = false;

    const clearRouteArc = () => {
      if (routeMesh) {
        routeMesh.geometry.dispose();
        (routeMesh.material as THREE.Material).dispose();
        routeGroup.remove(routeMesh);
        routeMesh = null;
      }
      if (routeHead) {
        routeHead.geometry.dispose();
        (routeHead.material as THREE.Material).dispose();
        routeGroup.remove(routeHead);
        routeHead = null;
      }
      if (routeBead) {
        routeBead.geometry.dispose();
        (routeBead.material as THREE.Material).dispose();
        routeGroup.remove(routeBead);
        routeBead = null;
      }
      routeCurve = null;
      routeHasLoop = false;
    };

    const syncRouteArc = () => {
      clearRouteArc();
      const { selectedId: selId, targetId: tgtId, territories: tMap, playerFaction: pf, lastBattle: lb, isTitle: titleMode } =
        propsRef.current;
      if (titleMode) return;

      let fromDef = selId && tgtId ? TERRITORY_MAP[selId] : null;
      let toDef = selId && tgtId ? TERRITORY_MAP[tgtId] : null;
      let colorHex = 0xdc2626;
      let animateBead = false;

      if (fromDef && toDef) {
        colorHex = tMap[toDef.id]?.owner === pf ? 0x1d4ed8 : 0xdc2626;
        animateBead = true;
      } else if (lb && TERRITORY_MAP[lb.fromId] && TERRITORY_MAP[lb.toId]) {
        fromDef = TERRITORY_MAP[lb.fromId];
        toDef = TERRITORY_MAP[lb.toId];
        colorHex = lb.isMove ? 0x1d4ed8 : lb.conquered ? 0x15803d : 0xdc2626;
      } else {
        return;
      }

      const a = mapToWorldXZ(fromDef.cx, fromDef.cy);
      const b = mapToWorldXZ(toDef.cx, toDef.cy);
      const dist = Math.hypot(b.x - a.x, b.z - a.z);
      const arcH = Math.min(9.5, Math.max(2.6, dist * 0.24));

      const p0 = new THREE.Vector3(a.x, LAND_TOP_Y + 0.55, a.z);
      const p1 = new THREE.Vector3((a.x + b.x) / 2, LAND_TOP_Y + arcH, (a.z + b.z) / 2);
      const p2 = new THREE.Vector3(b.x, LAND_TOP_Y + 0.55, b.z);
      routeCurve = new THREE.QuadraticBezierCurve3(p0, p1, p2);

      const tubeGeo = new THREE.TubeGeometry(routeCurve, 28, animateBead ? 0.22 : 0.16, 6, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.25,
        roughness: 0.35,
        metalness: 0.3,
        transparent: true,
        opacity: animateBead ? 0.96 : 0.78,
      });
      routeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      routeGroup.add(routeMesh);

      const headGeo = new THREE.ConeGeometry(0.45, 1.05, 8);
      headGeo.rotateX(Math.PI / 2);
      const headMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.3,
        roughness: 0.3,
        metalness: 0.4,
      });
      routeHead = new THREE.Mesh(headGeo, headMat);
      routeHead.position.copy(p2);
      const tangent = routeCurve.getTangent(0.98);
      routeHead.lookAt(p2.clone().add(tangent));
      routeGroup.add(routeHead);

      if (animateBead) {
        const beadGeo = new THREE.SphereGeometry(0.32, 10, 8);
        const beadMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: colorHex,
          emissiveIntensity: 0.65,
          roughness: 0.2,
          metalness: 0.2,
        });
        routeBead = new THREE.Mesh(beadGeo, beadMat);
        routeBead.position.copy(p0);
        routeGroup.add(routeBead);
        routePhase = 0;
        routeHasLoop = true;
      }
    };

    const syncPlacementPads = () => {
      for (const m of placementMeshes) {
        placementGroup.remove(m);
      }
      placementMeshes = [];

      const { interactive: canAct, placementTool: tool, territories: tMap, playerFaction: pf } =
        propsRef.current;
      if (!canAct || !tool) return;

      for (const def of TERRITORY_DEFINITIONS) {
        const tState = tMap[def.id];
        if (!tState || tState.owner !== pf) continue;
        for (const [col, row] of def.cells) {
          const existing = tState.gridPieces.find((p) => p.col === col && p.row === row);
          const blocked = Boolean(existing) && existing?.type !== tool && def.cells.length > 2;
          const world = mapToWorldXZ(col * CELL_W + CELL_W / 2, row * CELL_H + CELL_H / 2);
          const pad = new THREE.Mesh(padGeo, blocked ? padMatBlocked : padMatFree);
          pad.position.set(world.x, LAND_TOP_Y + 0.14, world.z);
          pad.userData = { padTerritoryId: def.id, col, row, blocked };
          placementGroup.add(pad);
          placementMeshes.push(pad);
        }
      }
    };

    // Sync 3D tokens inside every territory group (smart fan-out on compact regions)
    const syncTokens = () => {
      const { territories: tMap } = propsRef.current;

      for (const def of TERRITORY_DEFINITIONS) {
        const tState = tMap[def.id];
        const tg = tokenGroups.get(def.id);
        if (!tState || !tg) continue;

        const signature = `${tState.owner}|${tState.gridPieces
          .map((p) => `${p.type}:${p.col},${p.row}:${p.count}`)
          .join(';')}`;
        const prevSig = tokenCountsCache.get(def.id);
        if (prevSig === signature) continue;
        const isFirstBuild = prevSig === undefined;
        tokenCountsCache.set(def.id, signature);

        // Remove old tokens for this territory
        for (let i = tg.children.length - 1; i >= 0; i--) {
          tg.remove(tg.children[i]);
        }
        for (const [k, item] of activeTokens.entries()) {
          if (item.territoryId === def.id) activeTokens.delete(k);
        }

        const compact =
          def.cells.length <= 1 ||
          (def.id === 'japan' &&
            tState.gridPieces.some(
              (p, i) => tState.gridPieces.findIndex((q) => q.col === p.col && q.row === p.row) !== i,
            ));

        const slot: ProjectedLabelSlot = {
          id: def.id,
          shortName: def.shortName,
          armyCount: tState.armies,
          econ: [],
          compact,
          flagLocalPos: new THREE.Vector3(),
          labelLocalPos: new THREE.Vector3(),
        };

        const anchorXZ = mapToWorldXZ(def.cx, def.cy);
        slot.labelLocalPos.set(
          anchorXZ.x,
          LAND_TOP_Y + 0.35,
          anchorXZ.z +
            (def.id === 'south_korea'
              ? 2.85
              : def.id === 'north_korea'
                ? -2.2
                : def.id === 'japan'
                  ? -2.35
                  : def.id === 'italy_alps'
                    ? 1.75
                    : -1.95),
        );

        const placePiece = (
          gp: GridPiece,
          wx: number,
          wz: number,
          scale: number,
          key: string,
        ) => {
          const obj = tokenLib.createToken(gp.type, tState.owner);
          obj.position.set(wx, LAND_TOP_Y, wz);
          const startScale = isFirstBuild ? scale : scale * 0.52;
          obj.scale.setScalar(startScale);
          tg.add(obj);
          const localPos = new THREE.Vector3(wx, LAND_TOP_Y + (gp.type === 'army' ? 0.95 : 0.65), wz);
          activeTokens.set(key, {
            group: obj,
            targetScale: scale,
            currentScale: startScale,
            worldLocalPos: localPos,
            pieceType: gp.type,
            count: gp.count,
            territoryId: def.id,
            key,
          });
          if (gp.type === 'army') {
            slot.flagLocalPos.set(wx, LAND_TOP_Y + 1.05 * scale, wz);
          } else {
            slot.econ.push({
              key,
              type: gp.type,
              count: gp.count,
              localOffset: new THREE.Vector3(wx, LAND_TOP_Y + 0.68 * scale, wz + 0.45 * scale),
            });
          }
        };

        if (compact) {
          const armyPiece = tState.gridPieces.find((p) => p.type === 'army');
          const econPieces = tState.gridPieces.filter((p) => p.type !== 'army');
          if (armyPiece) {
            placePiece(armyPiece, anchorXZ.x, anchorXZ.z - 0.62, 0.78, `${def.id}-army`);
          }
          const spacing = 1.48;
          const startX = anchorXZ.x - ((econPieces.length - 1) * spacing) / 2;
          econPieces.forEach((gp, idx) => {
            placePiece(
              gp,
              startX + idx * spacing,
              anchorXZ.z + 1.08,
              0.62,
              `${def.id}-${gp.type}-${idx}`,
            );
          });
        } else {
          const seenCell = new Map<string, number>();
          tState.gridPieces.forEach((gp, idx) => {
            const cellKey = `${gp.col},${gp.row}`;
            const dup = seenCell.get(cellKey) ?? 0;
            seenCell.set(cellKey, dup + 1);
            const cellXZ = mapToWorldXZ(gp.col * CELL_W + CELL_W / 2, gp.row * CELL_H + CELL_H / 2);
            const ox = dup === 0 ? 0 : (dup % 2 === 1 ? 1 : -1) * 1.15;
            const oz = dup === 0 ? 0 : 1.05;
            placePiece(
              gp,
              cellXZ.x + ox,
              cellXZ.z + oz,
              gp.type === 'army' ? 0.92 : 0.85,
              `${def.id}-${gp.type}-${gp.col}-${gp.row}-${idx}`,
            );
          });
        }

        if (slot.flagLocalPos.lengthSq() === 0) {
          slot.flagLocalPos.set(anchorXZ.x, LAND_TOP_Y + 0.9, anchorXZ.z);
        }
        labelSlots.set(def.id, slot);
      }
    };

    let hoveredTerritoryId: string | null = null;
    let hoveredPadMesh: THREE.Mesh | null = null;

    const syncBoardStates = () => {
      const {
        selectedId: selId,
        targetId: tgtId,
        hoveredFactionId: hovFac,
        territories: tMap,
        playerFaction: pf,
        interactive: canAct,
      } = propsRef.current;
      const valid = validNeighborsRef.current;

      for (const def of TERRITORY_DEFINITIONS) {
        const entry = board.territoryEntries.get(def.id);
        const tState = tMap[def.id];
        if (!entry || !tState) continue;

        const isSel = selId === def.id;
        const isTgt = tgtId === def.id;
        const isHov = canAct && hoveredTerritoryId === def.id;
        const isValid = valid.has(def.id);
        const isEnemy = isValid && tState.owner !== pf;
        const isAlly = isValid && tState.owner === pf;
        const isPreview = hovFac != null && tState.owner === hovFac;

        entry.topMaterial.color.setHex(
          isSel
            ? BOARD_COLORS.landSelected
            : isHov
              ? BOARD_COLORS.landHover
              : isPreview
                ? BOARD_COLORS.landPreview
                : BOARD_COLORS.landBase,
        );
        entry.sideMaterial.color.setHex(
          isSel || isPreview ? BOARD_COLORS.landSideSelected : BOARD_COLORS.landSide,
        );
        entry.borderMaterial.color.setHex(
          isSel
            ? BOARD_COLORS.borderSelected
            : isTgt
              ? isEnemy
                ? BOARD_COLORS.borderEnemy
                : BOARD_COLORS.borderSelected
              : isEnemy
                ? BOARD_COLORS.borderEnemy
                : isAlly
                  ? BOARD_COLORS.borderAlly
                  : isPreview
                    ? BOARD_COLORS.borderSelected
                    : isHov
                      ? BOARD_COLORS.borderAlly
                      : tState.owner === 'neutral'
                        ? BOARD_COLORS.borderNeutralBlue
                        : BOARD_COLORS.borderBlue,
        );
        entry.borderGlowMaterial.color.copy(entry.borderMaterial.color);
        entry.borderGlowMaterial.opacity = isSel || isEnemy || isTgt ? 0.72 : 0.34;
        entry.targetY = isSel ? 0.32 : isTgt ? 0.24 : isHov ? 0.14 : isPreview ? 0.16 : 0;
      }
    };

    // Update projected HTML overlay labels directly via DOM transforms (zero React re-renders!)
    let lastZoomRounded = -1;
    const updateOverlayPositions = () => {
      const cw = mount.clientWidth || 1;
      const ch = mount.clientHeight || 1;
      const dist = camera.position.distanceTo(controls.target);
      const zLabel = distToZoomLabel(dist);
      if (zLabel !== lastZoomRounded) {
        lastZoomRounded = zLabel;
        setZoomLabel(zLabel);
      }

      const showLabels = !propsRef.current.isTitle;
      const { selectedId: selId, targetId: tgtId } = propsRef.current;

      for (const def of TERRITORY_DEFINITIONS) {
        const entry = board.territoryEntries.get(def.id);
        const slot = labelSlots.get(def.id);
        if (!entry || !slot) continue;

        const lblEl = regionLabelElsRef.current.get(def.id);
        const armyEl = armyBadgeElsRef.current.get(def.id);
        const isSel = selId === def.id || tgtId === def.id;

        if (lblEl) {
          const denseRegion =
            def.id === 'north_korea' ||
            def.id === 'south_korea' ||
            def.id === 'israel_levant' ||
            def.id === 'eu_central' ||
            def.id === 'italy_alps' ||
            def.id === 'balkans_greece';
          const hideLabel =
            !showLabels || (dist > 62 && slot.compact && !isSel) || (dist > 52 && denseRegion && !isSel);
          if (hideLabel) {
            lblEl.style.opacity = '0';
          } else {
            _projVec.copy(slot.labelLocalPos);
            _projVec.y += entry.currentY;
            _projVec.project(camera);
            if (_projVec.z > 1 || _projVec.z < -1) {
              lblEl.style.opacity = '0';
            } else {
              const px = (_projVec.x * 0.5 + 0.5) * cw;
              const py = (-_projVec.y * 0.5 + 0.5) * ch;
              lblEl.style.opacity = '1';
              lblEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
            }
          }
        }

        if (armyEl) {
          if (!showLabels) {
            armyEl.style.opacity = '0';
          } else {
            _projVec.copy(slot.flagLocalPos);
            _projVec.y += entry.currentY;
            _projVec.project(camera);
            if (_projVec.z > 1 || _projVec.z < -1) {
              armyEl.style.opacity = '0';
            } else {
              const px = (_projVec.x * 0.5 + 0.5) * cw + (dist < 46 ? 20 : 12);
              const py = (-_projVec.y * 0.5 + 0.5) * ch - (dist < 46 ? 6 : 2);
              armyEl.style.opacity = '1';
              armyEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
            }
          }
        }

        // Econ count badges (only when zoomed close enough to keep global tabletop view uncluttered)
        for (const e of slot.econ) {
          const eEl = econBadgeElsRef.current.get(e.key);
          if (!eEl) continue;
          if (!showLabels || e.count <= 1 || dist > 45) {
            eEl.style.opacity = '0';
          } else {
            _projVec.copy(e.localOffset);
            _projVec.y += entry.currentY;
            _projVec.project(camera);
            if (_projVec.z > 1 || _projVec.z < -1) {
              eEl.style.opacity = '0';
            } else {
              const px = (_projVec.x * 0.5 + 0.5) * cw + 8;
              const py = (-_projVec.y * 0.5 + 0.5) * ch + 4;
              eEl.style.opacity = '1';
              eEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
            }
          }
        }
      }
    };

    // Scripted camera glide state (canceled immediately on manual OrbitControls interaction)
    let camTransitionActive = false;
    const cancelCamTransition = () => {
      camTransitionActive = false;
    };
    controls.addEventListener('start', cancelCamTransition);

    // On-demand render scheduler with software-WebGL afterDraw pacing
    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const clampTargetToBoard = () => {
      controls.target.x = THREE.MathUtils.clamp(controls.target.x, -BOARD_W / 2 + 2, BOARD_W / 2 - 2);
      controls.target.z = THREE.MathUtils.clamp(controls.target.z, -BOARD_D / 2 + 2, BOARD_D / 2 - 2);
      controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.2, 2.5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;

        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        let needsMore = false;

        // Smooth camera glide (focus / global view / zoom button)
        if (camTransitionActive) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, 7.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, 7.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, 7.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, 7.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, 7.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, 7.5, dt);
          if (
            camera.position.distanceTo(_camGoalPos) < 0.08 &&
            controls.target.distanceTo(_camGoalTarget) < 0.05
          ) {
            camera.position.copy(_camGoalPos);
            controls.target.copy(_camGoalTarget);
            camTransitionActive = false;
          } else {
            needsMore = true;
          }
        }

        // Smooth territory slab elevation damping
        for (const entry of board.territoryEntries.values()) {
          if (Math.abs(entry.currentY - entry.targetY) > 0.004) {
            entry.currentY = THREE.MathUtils.damp(entry.currentY, entry.targetY, 10, dt);
            entry.group.position.y = entry.currentY;
            needsMore = true;
          } else if (entry.currentY !== entry.targetY) {
            entry.currentY = entry.targetY;
            entry.group.position.y = entry.currentY;
          }
        }

        // Smooth token spawn pop-in bounce
        for (const item of activeTokens.values()) {
          if (Math.abs(item.currentScale - item.targetScale) > 0.006) {
            item.currentScale = THREE.MathUtils.damp(item.currentScale, item.targetScale, 11, dt);
            item.group.scale.setScalar(item.currentScale);
            needsMore = true;
          } else if (item.currentScale !== item.targetScale) {
            item.currentScale = item.targetScale;
            item.group.scale.setScalar(item.currentScale);
          }
        }

        // Simple gliding bead along active attack/move 3D arc
        if (routeHasLoop && routeBead && routeCurve && !isSoftwareGl) {
          routePhase = (routePhase + dt * 0.65) % 1;
          routeCurve.getPointAt(routePhase, routeBead.position);
          needsMore = true;
        }

        controls.update();
        clampTargetToBoard();
        renderer.render(scene, camera);
        updateOverlayPositions();

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMore) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const focusRegion = (
      regionId: string | null | undefined,
      distance: number,
      immediate = false,
    ) => {
      computeCameraForRegion(regionId, distance, _camGoalPos, _camGoalTarget);
      if (immediate) {
        camTransitionActive = false;
        camera.position.copy(_camGoalPos);
        controls.target.copy(_camGoalTarget);
        controls.update();
      } else {
        camTransitionActive = true;
      }
      requestRender();
    };

    const zoomByFactor = (factor: number) => {
      const dir = camera.position.clone().sub(controls.target);
      const curDist = dir.length();
      const nextDist = THREE.MathUtils.clamp(curDist * factor, MIN_CAM_DIST, MAX_CAM_DIST);
      dir.normalize().multiplyScalar(nextDist);
      _camGoalTarget.copy(controls.target);
      _camGoalPos.copy(controls.target).add(dir);
      camTransitionActive = true;
      requestRender();
    };

    const resetGlobal = () => {
      focusRegion(null, GLOBAL_CAM_DIST, false);
    };

    controls.addEventListener('change', requestRender);

    // Raycasting pointer input (distinguish click vs pan drag)
    let downX = 0;
    let downY = 0;
    let lastHoverCheck = 0;

    const updateNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 50) return;
      lastHoverCheck = now;
      if (!propsRef.current.interactive) return;

      updateNdc(e);
      _raycaster.setFromCamera(_pointerNdc, camera);

      if (propsRef.current.placementTool && placementMeshes.length > 0) {
        const hits = _raycaster.intersectObjects(placementMeshes, false);
        const nextPad = (hits[0]?.object as THREE.Mesh) ?? null;
        if (nextPad !== hoveredPadMesh) {
          if (hoveredPadMesh && !hoveredPadMesh.userData.blocked) {
            hoveredPadMesh.material = padMatFree;
          }
          hoveredPadMesh = nextPad;
          if (hoveredPadMesh && !hoveredPadMesh.userData.blocked) {
            hoveredPadMesh.material = padMatHover;
          }
          renderer.domElement.style.cursor = hoveredPadMesh
            ? hoveredPadMesh.userData.blocked
              ? 'not-allowed'
              : 'crosshair'
            : 'grab';
          requestRender();
        }
        return;
      }

      const hits = _raycaster.intersectObjects(board.clickableMeshes, false);
      const nextId = (hits[0]?.object?.userData?.territoryId as string) ?? null;
      if (nextId !== hoveredTerritoryId) {
        hoveredTerritoryId = nextId;
        renderer.domElement.style.cursor = nextId ? 'pointer' : 'grab';
        syncBoardStates();
        requestRender();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (!propsRef.current.interactive) return;
      const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (moved > 6) return;

      updateNdc(e);
      _raycaster.setFromCamera(_pointerNdc, camera);

      if (propsRef.current.placementTool && placementMeshes.length > 0) {
        const hits = _raycaster.intersectObjects(placementMeshes, false);
        const ud = hits[0]?.object?.userData;
        if (ud?.padTerritoryId) {
          propsRef.current.onPlaceAtCell(ud.padTerritoryId, ud.col, ud.row);
        }
        return;
      }

      const hits = _raycaster.intersectObjects(board.clickableMeshes, false);
      const tId = hits[0]?.object?.userData?.territoryId as string | undefined;
      if (tId) {
        propsRef.current.onSelectTerritory(tId);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      const nw = Math.max(1, mount.clientWidth);
      const nh = Math.max(1, mount.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    // Pre-warm shaders on GPU devices only
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Initial sync & render
    syncTokens();
    syncBoardStates();
    syncPlacementPads();
    syncRouteArc();
    requestRender();

    sceneApiRef.current = {
      requestRender,
      syncTokens,
      syncBoardStates,
      syncPlacementPads,
      syncRouteArc,
      focusRegion,
      zoomByFactor,
      resetGlobal,
    };

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', onContextLost, false);
      controls.removeEventListener('change', requestRender);
      controls.removeEventListener('start', cancelCamTransition);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      clearRouteArc();
      padGeo.dispose();
      padMatFree.dispose();
      padMatHover.dispose();
      padMatBlocked.dispose();
      tokenLib.dispose();
      board.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
  }, []);

  // Sync camera framing when entering/exiting title screen
  useEffect(() => {
    const api = sceneApiRef.current;
    if (!api) return;
    if (isTitle) {
      lastFocusKeyRef.current = null;
      api.focusRegion(null, GLOBAL_CAM_DIST, true);
      return;
    }
    const targetRegion = focusRegionId ?? selectedId;
    const key = `${playerFaction}:${targetRegion ?? ''}`;
    if (lastFocusKeyRef.current === null && targetRegion) {
      lastFocusKeyRef.current = key;
      api.focusRegion(targetRegion, PLAY_CAM_DIST, true);
    }
  }, [focusRegionId, isTitle, playerFaction, selectedId]);

  // Keep 3D scene synced with React game state
  useEffect(() => {
    const api = sceneApiRef.current;
    if (!api) return;
    api.syncTokens();
    api.syncBoardStates();
    api.syncPlacementPads();
    api.syncRouteArc();
    api.requestRender();
  }, [
    territories,
    playerFaction,
    selectedId,
    targetId,
    hoveredFactionId,
    placementTool,
    lastBattle,
    interactive,
    isTitle,
    validNeighbors,
  ]);

  const handleZoom = useCallback((factor: number) => {
    sceneApiRef.current?.zoomByFactor(factor);
  }, []);

  const handleCenterPlayer = useCallback(() => {
    const fallback =
      selectedId && TERRITORY_MAP[selectedId]
        ? selectedId
        : Object.values(territories).find((t) => t.owner === playerFaction)?.id;
    sceneApiRef.current?.focusRegion(fallback, PLAY_CAM_DIST, false);
  }, [playerFaction, selectedId, territories]);

  const handleResetGlobal = useCallback(() => {
    sceneApiRef.current?.resetGlobal();
  }, []);

  // Build econ badge keys so React mounts one reusable badge element per active multi-count econ piece
  const econBadgeSpecs = useMemo(() => {
    const list: Array<{ key: string; count: number }> = [];
    for (const def of TERRITORY_DEFINITIONS) {
      const tState = territories[def.id];
      if (!tState) continue;
      const compact =
        def.cells.length <= 1 ||
        (def.id === 'japan' &&
          tState.gridPieces.some(
            (p, i) => tState.gridPieces.findIndex((q) => q.col === p.col && q.row === p.row) !== i,
          ));
      const econPieces = tState.gridPieces.filter((p) => p.type !== 'army');
      if (compact) {
        econPieces.forEach((gp, idx) => {
          if (gp.count > 1) list.push({ key: `${def.id}-${gp.type}-${idx}`, count: gp.count });
        });
      } else {
        tState.gridPieces.forEach((gp, idx) => {
          if (gp.type !== 'army' && gp.count > 1) {
            list.push({ key: `${def.id}-${gp.type}-${gp.col}-${gp.row}-${idx}`, count: gp.count });
          }
        });
      }
    }
    return list;
  }, [territories]);

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#0b121b] select-none"
      data-testid="campaign-map-container"
    >
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={mountRef}
        className="h-full w-full"
        role="region"
        aria-label="Tablero 3D de campaña 2027"
        data-testid="world-map-3d"
        data-zoom={zoomLabel.toFixed(1)}
      />

      {/* Crisp Projected HTML Overlay Labels & Army Count Badges (no backdrop-blur over WebGL) */}
      <div
        ref={overlayRef}
        className="pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      >
        {TERRITORY_DEFINITIONS.map((def) => {
          const tState = territories[def.id];
          const isSel = selectedId === def.id;
          return (
            <div key={`ov-${def.id}`}>
              <div
                ref={(el) => {
                  if (el) regionLabelElsRef.current.set(def.id, el);
                  else regionLabelElsRef.current.delete(def.id);
                }}
                className={`absolute left-0 top-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-bold leading-none transition-opacity duration-100 ${
                  isSel
                    ? 'border border-[#1e3a8a] bg-white text-[#0a0f18] shadow'
                    : 'bg-[#0d1621]/85 text-slate-100 border border-[#2563eb]/55'
                }`}
                style={{ opacity: 0, willChange: 'transform' }}
              >
                {def.shortName}
              </div>

              <div
                ref={(el) => {
                  if (el) armyBadgeElsRef.current.set(def.id, el);
                  else armyBadgeElsRef.current.delete(def.id);
                }}
                className="absolute left-0 top-0 rounded border-[1.5px] border-[#0a0f18] bg-white px-1.5 py-0.5 font-mono-num text-[11px] font-extrabold leading-none text-[#0a0f18] shadow"
                style={{ opacity: 0, willChange: 'transform' }}
                data-territory-badge={def.id}
              >
                {tState.armies}
              </div>
            </div>
          );
        })}

        {econBadgeSpecs.map((b) => (
          <div
            key={b.key}
            ref={(el) => {
              if (el) econBadgeElsRef.current.set(b.key, el);
              else econBadgeElsRef.current.delete(b.key);
            }}
            className="absolute left-0 top-0 rounded border border-white/80 bg-[#0a0f18] px-1 py-px font-mono-num text-[9px] font-extrabold leading-none text-white"
            style={{ opacity: 0, willChange: 'transform' }}
          >
            {b.count}
          </div>
        ))}
      </div>

      {/* Screen-Reader Accessible Territory Controls */}
      <div className="sr-only">
        {TERRITORY_DEFINITIONS.map((def) => {
          const tState = territories[def.id];
          const ariaLabel = `${def.name}, ${getFactionShortName(tState.owner)}, ${tState.armies} ${tState.armies === 1 ? 'ejército' : 'ejércitos'}, ${tState.trucks} ${tState.trucks === 1 ? 'camión' : 'camiones'}, ${tState.oilPumps} ${tState.oilPumps === 1 ? 'bomba' : 'bombas'}, ${tState.factories} ${tState.factories === 1 ? 'fábrica' : 'fábricas'}`;
          return (
            <button
              key={`sr-${def.id}`}
              type="button"
              data-territory-id={def.id}
              aria-label={ariaLabel}
              aria-pressed={interactive ? selectedId === def.id : undefined}
              onClick={() => interactive && !placementTool && onSelectTerritory(def.id)}
            >
              {def.shortName}
            </button>
          );
        })}
      </div>

      {/* Active Placement Banner */}
      {interactive && placementTool && (
        <div className="pointer-events-none absolute left-1/2 top-2.5 z-20 -translate-x-1/2 rounded-md border border-sky-400/60 bg-[#0d1621] px-3 py-1 text-xs font-semibold text-sky-200 shadow-lg whitespace-nowrap">
          Colocar {PLACEMENT_PIECE_LABEL[placementTool]}: clic en una casilla propia
        </div>
      )}

      {/* Dark Map Zoom & Camera Navigation Controls */}
      {interactive && (
        <div
          className="absolute right-3 top-3 flex flex-col items-center gap-1 rounded-lg border border-[#24364a] bg-[#0d1621] p-1 shadow-xl"
          aria-label="Controles de cámara del tablero 3D"
        >
          <button
            type="button"
            onClick={() => handleZoom(0.76)}
            aria-label="Acercar tablero"
            title="Acercar (+)"
            className="flex h-8 w-8 items-center justify-center rounded text-slate-200 hover:bg-[#1d2f44]"
          >
            <Plus size={16} strokeWidth={2.2} />
          </button>
          <span
            className="font-mono-num text-[11px] font-bold text-sky-300 leading-none py-0.5 select-none"
            data-testid="map-zoom-label"
          >
            {zoomLabel.toFixed(1)}×
          </span>
          <button
            type="button"
            onClick={() => handleZoom(1.32)}
            aria-label="Alejar tablero"
            title="Alejar (−)"
            className="flex h-8 w-8 items-center justify-center rounded text-slate-200 hover:bg-[#1d2f44]"
          >
            <Minus size={16} strokeWidth={2.2} />
          </button>
          <div className="my-0.5 h-px w-5 bg-[#24364a]" />
          <button
            type="button"
            onClick={handleCenterPlayer}
            aria-label="Centrar en mi potencia (3x)"
            title="Centrar en mi territorio"
            className="flex h-8 w-8 items-center justify-center rounded text-slate-200 hover:bg-[#1d2f44]"
          >
            <LocateFixed size={14} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            onClick={handleResetGlobal}
            aria-label="Vista global del tablero"
            title="Vista global del tablero"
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
          <span className="text-slate-400">Arrastrar: mover · Clic der.: girar · Rueda: zoom</span>
        </div>
      )}
    </div>
  );
}

/**
 * Campaign WorldMap: renders the low-poly 3D tabletop board when WebGL2 is available,
 * and falls back seamlessly to the tilted 2.5D SVG tabletop board on older GPUs
 * (e.g., Intel HD Graphics / OpenGL 2.1) or if the WebGL context is lost.
 */
export function WorldMap(props: WorldMapProps) {
  const [useFallback25D, setUseFallback25D] = useState(false);

  const handleUnavailable = useCallback(() => {
    setUseFallback25D(true);
  }, []);

  if (useFallback25D) {
    return <WorldMapFallback25D {...props} />;
  }

  return <WorldMap3D {...props} onWebglUnavailable={handleUnavailable} />;
}
