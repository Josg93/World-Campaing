import * as THREE from 'three';
import { createFlagTexture } from './textures';
import type { FactionId, PieceType } from '../../game/types';

/** Shared PBR materials and cached geometries for fast, low-poly tabletop tokens. */
export interface TokenLibrary {
  createToken(type: PieceType, faction: FactionId): THREE.Group;
  dispose(): void;
}

export function createTokenLibrary(maxAnisotropy: number): TokenLibrary {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- Shared PBR materials (clear roughness/metalness contrast between adjacent parts) ---
  const matBaseSlate = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x162230, roughness: 0.78, metalness: 0.12 }),
  );
  const matBaseRim = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b637f, roughness: 0.34, metalness: 0.72 }),
  );
  const matFlagBack = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f1722, roughness: 0.58, metalness: 0.25 }),
  );
  const matTruckCab = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.38 }),
  );
  const matTruckBed = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7, metalness: 0.1 }),
  );
  const matOre = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92, metalness: 0.15 }),
  );
  const matTire = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.94, metalness: 0.05 }),
  );
  const matGlass = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.85 }),
  );
  const matPumpBlue = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.32, metalness: 0.65 }),
  );
  const matPumpDark = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.48, metalness: 0.45 }),
  );
  const matSteel = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.82 }),
  );
  const matConcrete = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.92, metalness: 0.04 }),
  );
  const matFactoryWall = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.82, metalness: 0.06 }),
  );
  const matFactoryAmber = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.36, metalness: 0.55 }),
  );
  const matFactoryRoof = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.62, metalness: 0.32 }),
  );

  // Flag face materials cached per faction (pole-less standee tile)
  const flagMatCache = new Map<FactionId, THREE.MeshStandardMaterial>();
  const getFlagMaterial = (faction: FactionId): THREE.MeshStandardMaterial => {
    const existing = flagMatCache.get(faction);
    if (existing) return existing;
    const tex = createFlagTexture(faction, maxAnisotropy);
    textures.push(tex);
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.48,
        metalness: 0.08,
      }),
    );
    flagMatCache.set(faction, mat);
    return mat;
  };

  // --- Shared low-poly base geometries (grounded at y = 0) ---
  const geoPedestal = trackGeo(new THREE.CylinderGeometry(0.68, 0.78, 0.16, 12));
  const geoRim = trackGeo(new THREE.CylinderGeometry(0.7, 0.72, 0.04, 12));
  const geoFlagPedestal = trackGeo(new THREE.BoxGeometry(1.48, 0.16, 0.88));
  const geoFlagRim = trackGeo(new THREE.BoxGeometry(1.52, 0.04, 0.92));

  // Army pole-less flag standee geometries
  const geoFlagBody = trackGeo(new THREE.BoxGeometry(1.56, 1.08, 0.14));
  const geoFlagFace = trackGeo(new THREE.PlaneGeometry(1.52, 1.04));

  // Truck geometries
  const geoTruckChassis = trackGeo(new THREE.BoxGeometry(1.06, 0.14, 0.52));
  const geoTruckCab = trackGeo(new THREE.BoxGeometry(0.38, 0.38, 0.48));
  const geoTruckWindshield = trackGeo(new THREE.BoxGeometry(0.05, 0.18, 0.4));
  const geoTruckBed = trackGeo(new THREE.BoxGeometry(0.62, 0.3, 0.52));
  const geoOreChunk = trackGeo(new THREE.DodecahedronGeometry(0.14, 0));
  const geoWheel = trackGeo(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 8));
  geoWheel.rotateX(Math.PI / 2);

  // Oil pumpjack geometries
  const geoPad = trackGeo(new THREE.BoxGeometry(1.06, 0.1, 0.66));
  const geoLeg = trackGeo(new THREE.BoxGeometry(0.09, 0.82, 0.09));
  const geoCrossbar = trackGeo(new THREE.BoxGeometry(0.28, 0.08, 0.34));
  const geoBeam = trackGeo(new THREE.BoxGeometry(0.96, 0.1, 0.14));
  const geoHead = trackGeo(new THREE.BoxGeometry(0.18, 0.34, 0.18));
  const geoCounter = trackGeo(new THREE.BoxGeometry(0.24, 0.24, 0.28));
  const geoRod = trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.62, 6));

  // Factory geometries
  const geoHall = trackGeo(new THREE.BoxGeometry(0.94, 0.48, 0.68));
  const geoTrim = trackGeo(new THREE.BoxGeometry(0.98, 0.09, 0.72));
  const geoSaw = trackGeo(new THREE.BoxGeometry(0.28, 0.2, 0.66));
  const geoStack = trackGeo(new THREE.CylinderGeometry(0.1, 0.14, 0.92, 8));
  const geoStackCap = trackGeo(new THREE.CylinderGeometry(0.12, 0.11, 0.09, 8));
  const geoDoor = trackGeo(new THREE.BoxGeometry(0.2, 0.24, 0.04));

  function addRoundPedestal(group: THREE.Group, scale = 1) {
    const base = new THREE.Mesh(geoPedestal, matBaseSlate);
    base.position.y = 0.08;
    base.scale.set(scale, 1, scale);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const rim = new THREE.Mesh(geoRim, matBaseRim);
    rim.position.y = 0.17;
    rim.scale.set(scale, 1, scale);
    rim.receiveShadow = true;
    group.add(rim);
  }

  function buildArmyFlag(faction: FactionId): THREE.Group {
    const g = new THREE.Group();
    g.name = `token-army-${faction}`;

    // Rectangular bevel-style pedestal
    const base = new THREE.Mesh(geoFlagPedestal, matBaseSlate);
    base.position.y = 0.08;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const rim = new THREE.Mesh(geoFlagRim, matBaseRim);
    rim.position.y = 0.17;
    rim.receiveShadow = true;
    g.add(rim);

    // Pole-less raised flag tablet tilted gently toward the camera
    const tablet = new THREE.Group();
    tablet.position.set(0, 0.74, 0);
    tablet.rotation.x = -0.18;

    const slab = new THREE.Mesh(geoFlagBody, matFlagBack);
    slab.castShadow = true;
    slab.receiveShadow = true;
    tablet.add(slab);

    const flagMat = getFlagMaterial(faction);
    const front = new THREE.Mesh(geoFlagFace, flagMat);
    front.position.z = 0.072;
    tablet.add(front);

    const back = new THREE.Mesh(geoFlagFace, flagMat);
    back.position.z = -0.072;
    back.rotation.y = Math.PI;
    tablet.add(back);

    g.add(tablet);
    return g;
  }

  function buildTruck(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'token-truck';
    addRoundPedestal(g, 1.0);

    const y0 = 0.19;
    const chassis = new THREE.Mesh(geoTruckChassis, matBaseSlate);
    chassis.position.set(0, y0 + 0.14, 0);
    chassis.castShadow = true;
    g.add(chassis);

    const cab = new THREE.Mesh(geoTruckCab, matTruckCab);
    cab.position.set(0.32, y0 + 0.36, 0);
    cab.castShadow = true;
    g.add(cab);

    const glass = new THREE.Mesh(geoTruckWindshield, matGlass);
    glass.position.set(0.51, y0 + 0.4, 0);
    g.add(glass);

    const bed = new THREE.Mesh(geoTruckBed, matTruckBed);
    bed.position.set(-0.2, y0 + 0.34, 0);
    bed.rotation.z = 0.12;
    bed.castShadow = true;
    g.add(bed);

    const orePositions: Array<[number, number, number]> = [
      [-0.28, y0 + 0.52, -0.08],
      [-0.12, y0 + 0.5, 0.09],
      [-0.2, y0 + 0.56, 0.0],
    ];
    for (const [ox, oy, oz] of orePositions) {
      const ore = new THREE.Mesh(geoOreChunk, matOre);
      ore.position.set(ox, oy, oz);
      ore.scale.set(1.1, 0.8, 1);
      g.add(ore);
    }

    const wheels: Array<[number, number]> = [
      [-0.32, -0.27],
      [-0.32, 0.27],
      [0.32, -0.27],
      [0.32, 0.27],
    ];
    for (const [wx, wz] of wheels) {
      const w = new THREE.Mesh(geoWheel, matTire);
      w.position.set(wx, y0 + 0.13, wz);
      w.castShadow = true;
      g.add(w);
    }
    return g;
  }

  function buildOilPump(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'token-oilPump';
    addRoundPedestal(g, 1.0);

    const y0 = 0.19;
    const pad = new THREE.Mesh(geoPad, matConcrete);
    pad.position.set(0, y0 + 0.05, 0);
    pad.receiveShadow = true;
    g.add(pad);

    // A-frame derrick legs
    const legOffsets: Array<[number, number, number]> = [
      [-0.12, -0.14, 0.18],
      [-0.12, 0.14, 0.18],
      [0.12, -0.14, -0.18],
      [0.12, 0.14, -0.18],
    ];
    for (const [lx, lz, rz] of legOffsets) {
      const leg = new THREE.Mesh(geoLeg, matPumpDark);
      leg.position.set(lx, y0 + 0.45, lz);
      leg.rotation.z = rz;
      leg.castShadow = true;
      g.add(leg);
    }

    const cross = new THREE.Mesh(geoCrossbar, matSteel);
    cross.position.set(0, y0 + 0.82, 0);
    g.add(cross);

    // Pivoted walking beam + horsehead + counterweight
    const beamGroup = new THREE.Group();
    beamGroup.position.set(0, y0 + 0.88, 0);
    beamGroup.rotation.z = 0.24;

    const beam = new THREE.Mesh(geoBeam, matPumpBlue);
    beam.castShadow = true;
    beamGroup.add(beam);

    const head = new THREE.Mesh(geoHead, matPumpBlue);
    head.position.set(0.46, -0.04, 0);
    head.castShadow = true;
    beamGroup.add(head);

    const counter = new THREE.Mesh(geoCounter, matBaseSlate);
    counter.position.set(-0.42, -0.02, 0);
    counter.castShadow = true;
    beamGroup.add(counter);

    g.add(beamGroup);

    const rod = new THREE.Mesh(geoRod, matSteel);
    rod.position.set(0.46, y0 + 0.44, 0);
    g.add(rod);

    return g;
  }

  function buildFactory(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'token-factory';
    addRoundPedestal(g, 1.0);

    const y0 = 0.19;
    const hall = new THREE.Mesh(geoHall, matFactoryWall);
    hall.position.set(-0.04, y0 + 0.24, 0);
    hall.castShadow = true;
    hall.receiveShadow = true;
    g.add(hall);

    const trim = new THREE.Mesh(geoTrim, matFactoryAmber);
    trim.position.set(-0.04, y0 + 0.48, 0);
    g.add(trim);

    // Sawtooth roof bays
    for (let i = 0; i < 3; i++) {
      const bay = new THREE.Mesh(geoSaw, matFactoryRoof);
      bay.position.set(-0.32 + i * 0.28, y0 + 0.56, 0);
      bay.rotation.z = 0.22;
      bay.castShadow = true;
      g.add(bay);
    }

    // Tall smokestack with amber collar
    const stack = new THREE.Mesh(geoStack, matFactoryRoof);
    stack.position.set(0.32, y0 + 0.62, -0.18);
    stack.castShadow = true;
    g.add(stack);

    const cap = new THREE.Mesh(geoStackCap, matFactoryAmber);
    cap.position.set(0.32, y0 + 1.08, -0.18);
    g.add(cap);

    const door = new THREE.Mesh(geoDoor, matPumpDark);
    door.position.set(-0.18, y0 + 0.12, 0.34);
    g.add(door);

    return g;
  }

  return {
    createToken(type: PieceType, faction: FactionId) {
      if (type === 'army') return buildArmyFlag(faction);
      if (type === 'truck') return buildTruck();
      if (type === 'oilPump') return buildOilPump();
      return buildFactory();
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
