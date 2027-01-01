import * as THREE from 'three';
import { MAP_WIDTH, SEA_ROUTES, TERRITORY_DEFINITIONS, TERRITORY_MAP } from '../../game/data';
import {
  BOARD_D,
  BOARD_W,
  LAND_BEVEL,
  LAND_THICKNESS,
  LAND_TOP_Y,
  OCEAN_Y,
  buildTerritoryShapes,
  mapToWorldXZ,
} from './svgToThree';
import { createDeskTexture, createOceanTexture } from './textures';

export interface TerritoryMeshEntry {
  id: string;
  group: THREE.Group;
  meshes: THREE.Mesh[];
  topMaterial: THREE.MeshStandardMaterial;
  sideMaterial: THREE.MeshStandardMaterial;
  borderMaterial: THREE.LineBasicMaterial;
  borderGlowMaterial: THREE.LineBasicMaterial;
  anchorWorld: THREE.Vector3;
  baseY: number;
  currentY: number;
  targetY: number;
}

export interface BoardAssets {
  root: THREE.Group;
  territoryEntries: Map<string, TerritoryMeshEntry>;
  clickableMeshes: THREE.Object3D[];
  dispose(): void;
}

export const BOARD_COLORS = {
  landBase: 0xaab4c1,
  landHover: 0xb7c0cc,
  landSelected: 0xc5ceda,
  landPreview: 0xbdc6d2,
  landSide: 0x67758a,
  landSideSelected: 0x3b5b8d,
  borderBlue: 0x1d4ed8,
  borderNeutralBlue: 0x2563eb,
  borderSelected: 0x1e3a8a,
  borderEnemy: 0xdc2626,
  borderAlly: 0x1e40af,
};

/**
 * Builds the entire low-poly 3D tabletop campaign board:
 * - Dark matte desktop surface extending into the fog
 * - Anodized dark frame tray with blue perimeter pinstripe
 * - Medium-light gray ocean plate with procedural graticule & campaign grid
 * - 51 extruded real-geography territory slabs with crisp blue borders
 * - Dashed maritime sea-route arcs over the ocean
 */
export function buildTabletopBoard(maxAnisotropy: number): BoardAssets {
  const root = new THREE.Group();
  root.name = 'campaign-tabletop-board';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const clickableMeshes: THREE.Object3D[] = [];
  const territoryEntries = new Map<string, TerritoryMeshEntry>();

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- 1. Dark desk surface extending seamlessly into horizon fog ---
  const deskTex = createDeskTexture(maxAnisotropy);
  deskTex.repeat.set(8, 8);
  textures.push(deskTex);
  const deskGeo = trackGeo(new THREE.PlaneGeometry(520, 420));
  deskGeo.rotateX(-Math.PI / 2);
  const deskMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: deskTex,
      roughness: 0.9,
      metalness: 0.06,
    }),
  );
  const desk = new THREE.Mesh(deskGeo, deskMat);
  desk.position.y = -2.35;
  desk.receiveShadow = true;
  root.add(desk);

  // --- 2. Physical board tray & dark anodized frame ---
  const trayW = BOARD_W + 4.4;
  const trayD = BOARD_D + 4.4;
  const trayGeo = trackGeo(new THREE.BoxGeometry(trayW, 1.85, trayD));
  const trayMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0d1621,
      roughness: 0.56,
      metalness: 0.28,
    }),
  );
  const tray = new THREE.Mesh(trayGeo, trayMat);
  tray.position.y = -1.35;
  tray.castShadow = true;
  tray.receiveShadow = true;
  root.add(tray);

  // Lower plinth base resting flush on the desk
  const plinthGeo = trackGeo(new THREE.BoxGeometry(trayW - 2.6, 0.5, trayD - 2.6));
  const plinthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x090f17,
      roughness: 0.72,
      metalness: 0.22,
    }),
  );
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = -2.1;
  plinth.receiveShadow = true;
  root.add(plinth);

  // Thin crisp blue inlaid pinstripe framing the board edge
  const frameEdgeGeo = trackGeo(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(BOARD_W + 1.4, 0.08, BOARD_D + 1.4)),
  );
  const frameEdgeMat = trackMat(
    new THREE.LineBasicMaterial({ color: 0x2563eb, transparent: true, opacity: 0.68 }),
  );
  const frameEdge = new THREE.LineSegments(frameEdgeGeo, frameEdgeMat);
  frameEdge.position.y = OCEAN_Y + 0.04;
  root.add(frameEdge);

  // Raised perimeter rim rails around ocean plate
  const railMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x162436, roughness: 0.44, metalness: 0.45 }),
  );
  const railH = 0.68;
  const railThick = 1.6;
  const horizRailGeo = trackGeo(new THREE.BoxGeometry(trayW, railH, railThick));
  const vertRailGeo = trackGeo(new THREE.BoxGeometry(railThick, railH, BOARD_D));

  const northRail = new THREE.Mesh(horizRailGeo, railMat);
  northRail.position.set(0, OCEAN_Y - 0.12, -(BOARD_D / 2 + railThick / 2));
  northRail.receiveShadow = true;
  root.add(northRail);

  const southRail = new THREE.Mesh(horizRailGeo, railMat);
  southRail.position.set(0, OCEAN_Y - 0.12, BOARD_D / 2 + railThick / 2);
  southRail.receiveShadow = true;
  root.add(southRail);

  const westRail = new THREE.Mesh(vertRailGeo, railMat);
  westRail.position.set(-(BOARD_W / 2 + railThick / 2), OCEAN_Y - 0.12, 0);
  westRail.receiveShadow = true;
  root.add(westRail);

  const eastRail = new THREE.Mesh(vertRailGeo, railMat);
  eastRail.position.set(BOARD_W / 2 + railThick / 2, OCEAN_Y - 0.12, 0);
  eastRail.receiveShadow = true;
  root.add(eastRail);

  // --- 3. Medium-light gray Ocean Plate ---
  const oceanTex = createOceanTexture(maxAnisotropy);
  textures.push(oceanTex);
  const oceanGeo = trackGeo(new THREE.PlaneGeometry(BOARD_W, BOARD_D));
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: oceanTex,
      roughness: 0.84,
      metalness: 0.05,
    }),
  );
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.y = OCEAN_Y;
  ocean.receiveShadow = true;
  root.add(ocean);

  // --- 4. Maritime Sea Routes sitting just above ocean surface ---
  const seaRouteGroup = new THREE.Group();
  seaRouteGroup.name = 'sea-routes';
  const seaMat = trackMat(
    new THREE.LineDashedMaterial({
      color: 0x1d4ed8,
      dashSize: 0.9,
      gapSize: 0.75,
      transparent: true,
      opacity: 0.55,
    }),
  );

  for (const [aId, bId] of SEA_ROUTES) {
    const a = TERRITORY_MAP[aId];
    const b = TERRITORY_MAP[bId];
    if (!a || !b) continue;
    const isPacificWrap =
      (aId === 'alaska' && bId === 'russia_fareast') || (aId === 'usa_west' && bId === 'japan');

    const y = OCEAN_Y + 0.16;
    if (isPacificWrap) {
      const left = a.cx < b.cx ? a : b;
      const right = a.cx < b.cx ? b : a;
      const midY = (left.cy + right.cy) / 2;
      const pL = mapToWorldXZ(left.cx, left.cy);
      const pLEdge = mapToWorldXZ(0, midY);
      const pR = mapToWorldXZ(right.cx, right.cy);
      const pREdge = mapToWorldXZ(MAP_WIDTH, midY);

      const g1 = trackGeo(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(pL.x, y, pL.z),
          new THREE.Vector3(pLEdge.x, y, pLEdge.z),
        ]),
      );
      const l1 = new THREE.Line(g1, seaMat);
      l1.computeLineDistances();
      seaRouteGroup.add(l1);

      const g2 = trackGeo(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(pREdge.x, y, pREdge.z),
          new THREE.Vector3(pR.x, y, pR.z),
        ]),
      );
      const l2 = new THREE.Line(g2, seaMat);
      l2.computeLineDistances();
      seaRouteGroup.add(l2);
    } else {
      const pa = mapToWorldXZ(a.cx, a.cy);
      const pb = mapToWorldXZ(b.cx, b.cy);
      const geo = trackGeo(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(pa.x, y, pa.z),
          new THREE.Vector3(pb.x, y, pb.z),
        ]),
      );
      const line = new THREE.Line(geo, seaMat);
      line.computeLineDistances();
      seaRouteGroup.add(line);
    }
  }
  root.add(seaRouteGroup);

  // --- 5. 51 Extruded Low-Poly Territory Slabs (Uniform gray, Blue borders only) ---
  for (const def of TERRITORY_DEFINITIONS) {
    const group = new THREE.Group();
    group.name = `territory-${def.id}`;

    const topMaterial = trackMat(
      new THREE.MeshStandardMaterial({
        color: BOARD_COLORS.landBase,
        roughness: 0.78,
        metalness: 0.04,
      }),
    );
    const sideMaterial = trackMat(
      new THREE.MeshStandardMaterial({
        color: BOARD_COLORS.landSide,
        roughness: 0.66,
        metalness: 0.14,
      }),
    );
    const borderMaterial = trackMat(
      new THREE.LineBasicMaterial({
        color: def.initialOwner === 'neutral' ? BOARD_COLORS.borderNeutralBlue : BOARD_COLORS.borderBlue,
        transparent: true,
        opacity: 0.95,
      }),
    );
    const borderGlowMaterial = trackMat(
      new THREE.LineBasicMaterial({
        color: BOARD_COLORS.borderBlue,
        transparent: true,
        opacity: 0.35,
      }),
    );

    const { shapes, borderLoops } = buildTerritoryShapes(def.path);
    const meshes: THREE.Mesh[] = [];

    if (shapes.length > 0) {
      const extrudeGeo = trackGeo(
        new THREE.ExtrudeGeometry(shapes, {
          depth: LAND_THICKNESS,
          bevelEnabled: true,
          bevelThickness: LAND_BEVEL,
          bevelSize: 0.08,
          bevelSegments: 1,
          curveSegments: 1,
        }),
      );
      // Local XY extruded along +Z rotated to XZ rising along +Y
      extrudeGeo.rotateX(-Math.PI / 2);

      const mesh = new THREE.Mesh(extrudeGeo, [topMaterial, sideMaterial]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = { territoryId: def.id };
      group.add(mesh);
      meshes.push(mesh);
      clickableMeshes.push(mesh);
    }

    // Crisp blue top-edge outline loops sitting slightly above the slab face
    const borderY = LAND_TOP_Y + 0.045;
    for (const loop of borderLoops) {
      const worldPts = loop.map((p) => new THREE.Vector3(p.x, borderY, -p.y));
      worldPts.push(worldPts[0].clone());
      const lineGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(worldPts));
      const line = new THREE.Line(lineGeo, borderMaterial);
      line.renderOrder = 2;
      group.add(line);

      // Subtle inner rim offset slightly lower for clearer thickness at shallow angles
      const basePts = loop.map((p) => new THREE.Vector3(p.x, OCEAN_Y + 0.14, -p.y));
      basePts.push(basePts[0].clone());
      const baseGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(basePts));
      const baseLine = new THREE.Line(baseGeo, borderGlowMaterial);
      baseLine.renderOrder = 1;
      group.add(baseLine);
    }

    const c = mapToWorldXZ(def.cx, def.cy);
    territoryEntries.set(def.id, {
      id: def.id,
      group,
      meshes,
      topMaterial,
      sideMaterial,
      borderMaterial,
      borderGlowMaterial,
      anchorWorld: new THREE.Vector3(c.x, LAND_TOP_Y, c.z),
      baseY: 0,
      currentY: 0,
      targetY: 0,
    });

    root.add(group);
  }

  return {
    root,
    territoryEntries,
    clickableMeshes,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
