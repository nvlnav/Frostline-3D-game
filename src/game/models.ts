import * as THREE from 'three';
import type { BuildingDef } from './townLayout';
import type { ProceduralTextures } from './textures';
import { TRUCK_PAINTS } from './types';

export interface PlowTruckRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  bladePivot: THREE.Group;
  bladeMeshGroup: THREE.Group;
  beaconGroup: THREE.Group;
  frontLeftPivot: THREE.Group;
  frontRightPivot: THREE.Group;
  wheels: THREE.Mesh[];
  chainMeshes: THREE.Mesh[];
  paintMaterials: THREE.MeshStandardMaterial[];
  stripeMaterial: THREE.MeshStandardMaterial;
  bladeMainMat: THREE.MeshStandardMaterial;
  bladeEdgeMat: THREE.MeshStandardMaterial;
  wingLeft: THREE.Mesh;
  wingRight: THREE.Mesh;
  vNose: THREE.Mesh;
  headlightGlows: THREE.Mesh[];
  saltSpinner: THREE.Mesh;
  updateUpgrades: (bladeLevel: number, tireLevel: number, saltLevel: number, paintId: string) => void;
}

export function createPlowTruck(textures: ProceduralTextures): PlowTruckRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshStandardMaterial({
    color: 0xe9731e,
    roughness: 0.34,
    metalness: 0.22,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xf6c24a,
    roughness: 0.38,
    metalness: 0.28,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x252d36,
    roughness: 0.56,
    metalness: 0.72,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ec,
    roughness: 0.16,
    metalness: 0.92,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x1d2126,
    roughness: 0.92,
    metalness: 0.04,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d3549,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const chainMat = new THREE.MeshStandardMaterial({
    color: 0xd9a841,
    roughness: 0.25,
    metalness: 0.88,
  });

  // Soft contact shadow directly under truck
  const shadowGeo = new THREE.PlaneGeometry(3.4, 4.9);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.04, 0.15);
  root.add(shadowPlane);

  // Chassis rails (+Z is forward for vehicle)
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.32, 3.15), darkMetal);
  chassis.position.set(0, 0.52, -0.05);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // Rear flatbed deck
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.22, 1.55), darkMetal);
  bed.position.set(0, 0.78, -0.82);
  bed.castShadow = true;
  bed.receiveShadow = true;
  bodyGroup.add(bed);

  // Salt spreader hopper on flatbed
  const hopperGeo = new THREE.CylinderGeometry(0.68, 0.42, 0.76, 4);
  const hopper = new THREE.Mesh(hopperGeo, new THREE.MeshStandardMaterial({
    color: 0xd49b28,
    roughness: 0.44,
    metalness: 0.28,
  }));
  hopper.rotation.y = Math.PI / 4;
  hopper.scale.set(1.25, 1, 1.25);
  hopper.position.set(0, 1.24, -0.92);
  hopper.castShadow = true;
  bodyGroup.add(hopper);

  // Snow/salt pile mound inside hopper
  const saltPile = new THREE.Mesh(
    new THREE.SphereGeometry(0.56, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xf4f8fd, roughness: 0.9, metalness: 0.0 })
  );
  saltPile.scale.set(1.0, 0.45, 1.0);
  saltPile.position.set(0, 1.6, -0.92);
  bodyGroup.add(saltPile);

  // Rear spinning salt chute disc
  const saltSpinner = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 8), chromeMat);
  saltSpinner.position.set(0, 0.56, -1.72);
  bodyGroup.add(saltSpinner);

  // Main truck cab lower body (Extrude beveled side profile for charming rounded proportions)
  const cabLower = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.72, 1.68), paintMat);
  cabLower.position.set(0, 1.04, 0.52);
  cabLower.castShadow = true;
  cabLower.receiveShadow = true;
  bodyGroup.add(cabLower);

  // Front hood sloping slightly
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.54, 0.95), paintMat);
  hood.position.set(0, 0.98, 1.25);
  hood.rotation.x = 0.09;
  hood.castShadow = true;
  bodyGroup.add(hood);

  // Accent safety stripe across doors & hood edge
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 1.15), stripeMat);
  stripe.position.set(0, 0.98, 0.48);
  bodyGroup.add(stripe);

  // Upper cab greenhouse
  const cabTop = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.76, 1.16), paintMat);
  cabTop.position.set(0, 1.66, 0.26);
  cabTop.castShadow = true;
  bodyGroup.add(cabTop);

  // Cozy rounded cab roof cap with light snow dusting
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.12, 1.26), paintMat);
  roofCap.position.set(0, 2.06, 0.26);
  roofCap.castShadow = true;
  bodyGroup.add(roofCap);

  // Windshield (front)
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.52, 0.08), glassMat);
  windshield.position.set(0, 1.68, 0.85);
  windshield.rotation.x = -0.18;
  bodyGroup.add(windshield);

  // Side windows
  const sideWinGeo = new THREE.BoxGeometry(0.08, 0.44, 0.82);
  const leftWin = new THREE.Mesh(sideWinGeo, glassMat);
  leftWin.position.set(0.82, 1.68, 0.26);
  bodyGroup.add(leftWin);
  const rightWin = new THREE.Mesh(sideWinGeo, glassMat);
  rightWin.position.set(-0.82, 1.68, 0.26);
  bodyGroup.add(rightWin);

  // Chrome front grille & bumper
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.38, 0.12), chromeMat);
  grille.position.set(0, 0.95, 1.72);
  bodyGroup.add(grille);

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 0.26), chromeMat);
  bumper.position.set(0, 0.62, 1.72);
  bumper.castShadow = true;
  bodyGroup.add(bumper);

  // Side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.18, 0.24, 0.1);
  const lMir = new THREE.Mesh(mirrorGeo, darkMetal);
  lMir.position.set(1.02, 1.56, 0.72);
  bodyGroup.add(lMir);
  const rMir = new THREE.Mesh(mirrorGeo, darkMetal);
  rMir.position.set(-1.02, 1.56, 0.72);
  bodyGroup.add(rMir);

  // Exhaust stack behind cab
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.25, 10), chromeMat);
  exhaust.position.set(-0.82, 1.66, -0.34);
  exhaust.castShadow = true;
  bodyGroup.add(exhaust);

  // Headlights (warm amber-white glowing lenses)
  const hlMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d4,
    emissive: 0xffd27a,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const hlGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.1, 14);
  hlGeo.rotateX(Math.PI / 2);
  const hlL = new THREE.Mesh(hlGeo, hlMat);
  hlL.position.set(0.68, 0.96, 1.73);
  const hlR = new THREE.Mesh(hlGeo, hlMat);
  hlR.position.set(-0.68, 0.96, 1.73);
  bodyGroup.add(hlL, hlR);

  // Soft headlight pools projected onto snow ahead
  const coneGeo = new THREE.PlaneGeometry(1.7, 3.8);
  const coneMat = new THREE.MeshBasicMaterial({
    map: textures.glowDiscMap,
    color: 0xffe8b0,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const coneL = new THREE.Mesh(coneGeo, coneMat);
  coneL.rotation.x = -Math.PI / 2;
  coneL.position.set(0.62, 0.06, 3.6);
  const coneR = new THREE.Mesh(coneGeo, coneMat);
  coneR.rotation.x = -Math.PI / 2;
  coneR.position.set(-0.62, 0.06, 3.6);
  root.add(coneL, coneR);

  // Taillights
  const tlMat = new THREE.MeshStandardMaterial({
    color: 0xd9382e,
    emissive: 0xff2b20,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  const tlGeo = new THREE.BoxGeometry(0.28, 0.16, 0.08);
  const tlL = new THREE.Mesh(tlGeo, tlMat);
  tlL.position.set(0.72, 0.78, -1.62);
  const tlR = new THREE.Mesh(tlGeo, tlMat);
  tlR.position.set(-0.72, 0.78, -1.62);
  bodyGroup.add(tlL, tlR);

  // Roof rotating amber hazard beacon bar
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(0, 2.24, 0.26);
  bodyGroup.add(beaconGroup);

  const beaconBase = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.1, 0.28), darkMetal);
  beaconGroup.add(beaconBase);

  const beaconLensMat = new THREE.MeshStandardMaterial({
    color: 0xffa62b,
    emissive: 0xff8c1a,
    emissiveIntensity: 2.0,
    roughness: 0.18,
    metalness: 0.1,
  });
  const beaconDome = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.22, 12), beaconLensMat);
  beaconDome.position.set(0, 0.14, 0);
  beaconGroup.add(beaconDome);

  // Small spinning reflector wedge inside beacon vibe
  const beaconWing = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.06, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xffea9f, transparent: true, opacity: 0.85 })
  );
  beaconWing.position.set(0, 0.16, 0);
  beaconGroup.add(beaconWing);

  // Chunky treaded winter wheels
  const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.36, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.39, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const chainRingGeo = new THREE.TorusGeometry(0.465, 0.036, 6, 12);
  chainRingGeo.rotateY(Math.PI / 2);

  const wheels: THREE.Mesh[] = [];
  const chainMeshes: THREE.Mesh[] = [];

  const makeWheel = (): THREE.Group => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, rubberMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    tire.add(rim);
    const chain = new THREE.Mesh(chainRingGeo, chainMat);
    chain.visible = false;
    tire.add(chain);
    wheels.push(tire);
    chainMeshes.push(chain);
    wg.add(tire);
    return wg;
  };

  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(0.95, 0.46, 1.02);
  frontLeftPivot.add(makeWheel());
  root.add(frontLeftPivot);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(-0.95, 0.46, 1.02);
  frontRightPivot.add(makeWheel());
  root.add(frontRightPivot);

  const rearLeft = makeWheel();
  rearLeft.position.set(0.95, 0.46, -0.92);
  root.add(rearLeft);

  const rearRight = makeWheel();
  rearRight.position.set(-0.95, 0.46, -0.92);
  root.add(rearRight);

  // Curved Heavy-Duty Snow Plow Blade mounted on hydraulic push arms
  const bladePivot = new THREE.Group();
  bladePivot.position.set(0, 0.42, 1.65);
  bodyGroup.add(bladePivot);

  // Dual hydraulic push arms
  const armGeo = new THREE.BoxGeometry(0.14, 0.14, 0.92);
  const armL = new THREE.Mesh(armGeo, darkMetal);
  armL.position.set(0.55, 0.06, 0.42);
  const armR = new THREE.Mesh(armGeo, darkMetal);
  armR.position.set(-0.55, 0.06, 0.42);
  bladePivot.add(armL, armR);

  const bladeMeshGroup = new THREE.Group();
  bladeMeshGroup.position.set(0, 0.0, 0.88);
  bladePivot.add(bladeMeshGroup);

  // Curved C-profile ExtrudeGeometry for authentic snow plow silhouette
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, -0.36);
  bladeShape.quadraticCurveTo(0.32, 0.02, 0.08, 0.48);
  bladeShape.lineTo(-0.08, 0.48);
  bladeShape.quadraticCurveTo(0.16, 0.02, -0.12, -0.36);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 2.58,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 10,
  });
  bladeGeo.center();
  bladeGeo.rotateY(Math.PI / 2);

  const bladeMainMat = new THREE.MeshStandardMaterial({
    color: 0xf0a629,
    roughness: 0.34,
    metalness: 0.48,
  });
  const bladeEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x2a3138,
    roughness: 0.45,
    metalness: 0.84,
  });

  const mainBlade = new THREE.Mesh(bladeGeo, bladeMainMat);
  mainBlade.castShadow = true;
  mainBlade.receiveShadow = true;
  bladeMeshGroup.add(mainBlade);

  // Hardened steel scraper edge at bottom
  const scrapeEdge = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.12, 0.16), bladeEdgeMat);
  scrapeEdge.position.set(0, -0.36, 0.08);
  bladeMeshGroup.add(scrapeEdge);

  // Side guide flags on blade tips
  const flagGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.85, 8);
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xff5a36, roughness: 0.4 });
  const flagL = new THREE.Mesh(flagGeo, flagMat);
  flagL.position.set(1.26, 0.56, 0);
  const flagR = new THREE.Mesh(flagGeo, flagMat);
  flagR.position.set(-1.26, 0.56, 0);
  bladeMeshGroup.add(flagL, flagR);

  // Upgradeable side wings (appear at Blade Lv 4+)
  const wingGeo = new THREE.BoxGeometry(0.75, 0.72, 0.14);
  const wingLeft = new THREE.Mesh(wingGeo, bladeMainMat);
  wingLeft.position.set(1.56, 0.02, 0.16);
  wingLeft.rotation.y = -0.36;
  wingLeft.castShadow = true;
  wingLeft.visible = false;
  bladeMeshGroup.add(wingLeft);

  const wingRight = new THREE.Mesh(wingGeo, bladeMainMat);
  wingRight.position.set(-1.56, 0.02, 0.16);
  wingRight.rotation.y = 0.36;
  wingRight.castShadow = true;
  wingRight.visible = false;
  bladeMeshGroup.add(wingRight);

  // Upgradeable V-plow center prow (appears at Blade Lv 3+)
  const vNose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.92, 4), bladeMainMat);
  vNose.rotation.x = Math.PI / 2;
  vNose.rotation.y = Math.PI / 4;
  vNose.scale.set(1.2, 1.0, 0.82);
  vNose.position.set(0, 0.02, 0.34);
  vNose.visible = false;
  bladeMeshGroup.add(vNose);

  const updateUpgrades = (bladeLevel: number, tireLevel: number, saltLevel: number, paintId: string) => {
    const paint = TRUCK_PAINTS.find((p) => p.id === paintId) ?? TRUCK_PAINTS[0];
    paintMat.color.set(paint.hex);
    stripeMat.color.set(paint.accentHex);

    // Blade visibly scales wider and upgrades material tier!
    const widthScale = 1 + (bladeLevel - 1) * 0.17;
    bladeMeshGroup.scale.set(widthScale, 1 + (bladeLevel - 1) * 0.05, 1 + (bladeLevel - 1) * 0.08);
    vNose.visible = bladeLevel >= 3;
    wingLeft.visible = bladeLevel >= 4;
    wingRight.visible = bladeLevel >= 4;

    if (bladeLevel >= 5) {
      bladeMainMat.color.set(0xf5c542);
      bladeMainMat.metalness = 0.88;
      bladeMainMat.roughness = 0.18;
      bladeEdgeMat.color.set(0xdbe8f5);
    } else if (bladeLevel >= 3) {
      bladeMainMat.color.set(0xe36222);
      bladeMainMat.metalness = 0.56;
      bladeMainMat.roughness = 0.28;
      bladeEdgeMat.color.set(0x2d3540);
    } else {
      bladeMainMat.color.set(0xf0a629);
      bladeMainMat.metalness = 0.48;
      bladeMainMat.roughness = 0.34;
    }

    // Tire chains appear at Winter Chains Lv 2+
    chainMeshes.forEach((m) => {
      m.visible = tireLevel >= 2;
      if (tireLevel >= 5) {
        (m.material as THREE.MeshStandardMaterial).color.set(0xf7c948);
      } else {
        (m.material as THREE.MeshStandardMaterial).color.set(0xb8c4cf);
      }
    });

    // Salt hopper tint reflects salt upgrade tier
    const hopMat = hopper.material as THREE.MeshStandardMaterial;
    if (saltLevel >= 4) {
      hopMat.color.set(0x4ba9c8);
    } else if (saltLevel >= 2) {
      hopMat.color.set(0xe0a52c);
    } else {
      hopMat.color.set(0xc98a22);
    }
  };

  return {
    root,
    bodyGroup,
    bladePivot,
    bladeMeshGroup,
    beaconGroup,
    frontLeftPivot,
    frontRightPivot,
    wheels,
    chainMeshes,
    paintMaterials: [paintMat],
    stripeMaterial: stripeMat,
    bladeMainMat,
    bladeEdgeMat,
    wingLeft,
    wingRight,
    vNose,
    headlightGlows: [coneL, coneR],
    saltSpinner,
    updateUpgrades,
  };
}

export function createBuilding(def: BuildingDef, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const s = def.scale ?? 1;

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneMap,
    color: 0xd0d4da,
    roughness: 0.9,
    metalness: 0.05,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.timberWallMap,
    color: def.wallColor,
    roughness: 0.82,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xf4eee6,
    roughness: 0.72,
    metalness: 0.02,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: textures.roofShingleMap,
    color: def.roofColor,
    roughness: 0.86,
    metalness: 0.05,
  });
  const snowRoofMat = new THREE.MeshStandardMaterial({
    map: textures.snowGrainMap,
    color: 0xf5f9ff,
    roughness: 0.78,
    metalness: 0.02,
  });
  const winGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe2a3,
    emissive: 0xffb347,
    emissiveIntensity: 1.75,
    roughness: 0.25,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: def.kind === 'bakery' ? 0x9c2f2c : 0x5c3a28,
    roughness: 0.68,
    metalness: 0.05,
  });

  if (def.kind === 'clocktower') {
    // Iconic cozy alpine village clocktower / chapel
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.0, 3.8), stoneMat);
    base.position.y = 0.5;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.1, 6.2, 3.1), wallMat);
    tower.position.y = 4.1;
    tower.castShadow = true;
    tower.receiveShadow = true;
    g.add(tower);

    // Timber belt cornice
    const belt = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.28, 3.45), trimMat);
    belt.position.y = 5.4;
    g.add(belt);

    // Glowing clock faces on all 4 sides
    const clockFaceGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.12, 16);
    clockFaceGeo.rotateX(Math.PI / 2);
    const clockMat = new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: 0xffd27a,
      emissiveIntensity: 1.1,
      roughness: 0.3,
    });
    const handMat = new THREE.MeshBasicMaterial({ color: 0x26323d });
    for (let i = 0; i < 4; i++) {
      const faceGroup = new THREE.Group();
      faceGroup.position.y = 6.25;
      faceGroup.rotation.y = (i * Math.PI) / 2;
      const face = new THREE.Mesh(clockFaceGeo, clockMat);
      face.position.z = 1.56;
      const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.05), handMat);
      h1.position.set(0, 0.14, 1.64);
      const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.05), handMat);
      h2.position.set(0.11, 0, 1.64);
      faceGroup.add(face, h1, h2);
      g.add(faceGroup);
    }

    // Tall copper-slate spire roof with snow dusting
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.65, 3.8, 4), roofMat);
    spire.position.y = 9.0;
    spire.rotation.y = Math.PI / 4;
    spire.castShadow = true;
    g.add(spire);

    const spireSnow = new THREE.Mesh(new THREE.ConeGeometry(2.1, 2.5, 4), snowRoofMat);
    spireSnow.position.y = 9.85;
    spireSnow.rotation.y = Math.PI / 4;
    g.add(spireSnow);

    // Golden finial orb
    const finial = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xf4c44e, metalness: 0.85, roughness: 0.22 })
    );
    finial.position.y = 11.05;
    g.add(finial);

    // Arched glowing door on front
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.75, 0.16), doorMat);
    door.position.set(0, 0.95, 1.58);
    g.add(door);

    const archWin = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.2, 0.14), winGlowMat);
    archWin.position.set(0, 3.6, 1.56);
    g.add(archWin);

    g.scale.setScalar(s);
    g.position.set(def.x, 0, def.z);
    g.rotation.y = def.rot;
    return g;
  }

  // Standard gabled alpine cottage / lodge / bakery / post office
  const w = def.kind === 'lodge' ? 6.6 : def.kind === 'bakery' ? 5.6 : 4.6;
  const d = def.kind === 'lodge' ? 4.8 : 4.0;
  const h = def.kind === 'lodge' ? 3.2 : 2.55;

  // Stone foundation plinth
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 0.55, d + 0.25), stoneMat);
  foundation.position.y = 0.275;
  foundation.castShadow = true;
  foundation.receiveShadow = true;
  g.add(foundation);

  // Main wall block
  const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  walls.position.y = 0.55 + h / 2;
  walls.castShadow = true;
  walls.receiveShadow = true;
  g.add(walls);

  // Extruded gabled triangular prism roof with overhanging snow cap
  const peakH = def.kind === 'lodge' ? 2.5 : 2.1;
  const overhang = 0.48;
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-(w * 0.5 + overhang), 0);
  roofShape.lineTo(0, peakH);
  roofShape.lineTo(w * 0.5 + overhang, 0);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: d + overhang * 2,
    bevelEnabled: false,
  });
  roofGeo.translate(0, 0, -(d * 0.5 + overhang));
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 0.55 + h - 0.1;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Fluffy snow blanket resting right over the pitched roof slopes
  const snowShape = new THREE.Shape();
  snowShape.moveTo(-(w * 0.5 + overhang + 0.12), -0.05);
  snowShape.lineTo(0, peakH + 0.34);
  snowShape.lineTo(w * 0.5 + overhang + 0.12, -0.05);
  snowShape.lineTo(w * 0.5 + overhang - 0.12, -0.2);
  snowShape.lineTo(0, peakH - 0.02);
  snowShape.lineTo(-(w * 0.5 + overhang - 0.12), -0.2);
  snowShape.closePath();

  const snowGeo = new THREE.ExtrudeGeometry(snowShape, {
    depth: d + overhang * 2 + 0.18,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  snowGeo.translate(0, 0, -(d * 0.5 + overhang + 0.09));
  const snowCap = new THREE.Mesh(snowGeo, snowRoofMat);
  snowCap.position.y = 0.55 + h + 0.06;
  snowCap.receiveShadow = true;
  g.add(snowCap);

  // Brick chimney
  if (def.chimneyOffset) {
    const ch = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 1.85, 0.72),
      new THREE.MeshStandardMaterial({ color: 0x8a483a, roughness: 0.9 })
    );
    ch.position.set(def.chimneyOffset[0], def.chimneyOffset[1] - 0.75, def.chimneyOffset[2]);
    ch.castShadow = true;
    g.add(ch);

    const chRim = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.18, 0.88), snowRoofMat);
    chRim.position.set(def.chimneyOffset[0], def.chimneyOffset[1] + 0.22, def.chimneyOffset[2]);
    g.add(chRim);
  }

  // Front doorway
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.55, 0.14), doorMat);
  door.position.set(0, 0.55 + 0.78, d * 0.5 + 0.04);
  g.add(door);

  // Small porch lantern glowing warmly beside door
  const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.24), winGlowMat);
  lantern.position.set(0.75, 0.55 + 1.38, d * 0.5 + 0.2);
  g.add(lantern);

  // Striped red/cream awning for Bakery!
  if (def.kind === 'bakery') {
    const awningMat = new THREE.MeshStandardMaterial({
      map: textures.awningMap,
      roughness: 0.78,
    });
    const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, 0.12, 1.05), awningMat);
    awning.position.set(0, 2.28, d * 0.5 + 0.52);
    awning.rotation.x = 0.35;
    awning.castShadow = true;
    g.add(awning);
  }

  // Glowing cozy multi-pane windows with timber frames on front, back, and sides
  const addWindow = (wx: number, wy: number, wz: number, ry: number) => {
    const wg = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.96, 0.1), trimMat);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.13), winGlowMat);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.78, 0.15), trimMat);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.06, 0.15), trimMat);
    wg.add(frame, pane, barV, barH);
    wg.position.set(wx, wy, wz);
    wg.rotation.y = ry;
    g.add(wg);
  };

  addWindow(-w * 0.3, 1.85, d * 0.5 + 0.02, 0);
  addWindow(w * 0.3, 1.85, d * 0.5 + 0.02, 0);
  addWindow(-w * 0.28, 1.85, -(d * 0.5 + 0.02), Math.PI);
  addWindow(w * 0.28, 1.85, -(d * 0.5 + 0.02), Math.PI);
  addWindow(w * 0.5 + 0.02, 1.85, 0, Math.PI / 2);
  addWindow(-(w * 0.5 + 0.02), 1.85, 0, -Math.PI / 2);

  // Festive front gable wreath on lodges & cabins
  if (def.kind === 'lodge' || def.kind === 'cabin') {
    const wreath = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.09, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0x2c6642, roughness: 0.88 })
    );
    wreath.position.set(0, 0.55 + h + 0.65, d * 0.5 + 0.08);
    g.add(wreath);
    const bow = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.16, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xc93b32, roughness: 0.6 })
    );
    bow.position.set(0, 0.55 + h + 0.36, d * 0.5 + 0.14);
    g.add(bow);
  }

  g.scale.setScalar(s);
  g.position.set(def.x, 0, def.z);
  g.rotation.y = def.rot;
  return g;
}

export function createStreetLamp(x: number, z: number, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x2b343d,
    roughness: 0.45,
    metalness: 0.78,
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.55, 8), ironMat);
  base.position.y = 0.275;
  base.castShadow = true;
  g.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.0, 8), ironMat);
  pole.position.y = 1.9;
  pole.castShadow = true;
  g.add(pole);

  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 12, 10),
    new THREE.MeshStandardMaterial({
      color: 0xfff2cc,
      emissive: 0xffc15e,
      emissiveIntensity: 2.3,
      roughness: 0.2,
    })
  );
  globe.position.y = 3.55;
  g.add(globe);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.26, 8), ironMat);
  cap.position.y = 3.82;
  g.add(cap);

  // Soft warm light pool on snow
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 4.6),
    new THREE.MeshBasicMaterial({
      map: textures.glowDiscMap,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.34;
  g.add(glow);

  g.position.set(x, 0, z);
  return g;
}

export interface SnowmanRig {
  group: THREE.Group;
  hat: THREE.Mesh;
  x: number;
  z: number;
  radius: number;
  tiltVel: number;
  tiltAngle: number;
  tiltAxisX: number;
  tiltAxisZ: number;
  hatOffset: number;
  cooldown: number;
}

export function createSnowman(x: number, z: number, rot: number, radius: number): SnowmanRig {
  const g = new THREE.Group();
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf6f9ff,
    roughness: 0.85,
    metalness: 0.02,
  });
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x202428, roughness: 0.7 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xc93b32, roughness: 0.8 });
  const carrotMat = new THREE.MeshStandardMaterial({ color: 0xf07a24, roughness: 0.6 });

  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 12), snowMat);
  b1.position.y = 0.5;
  b1.castShadow = true;
  g.add(b1);

  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.41, 14, 12), snowMat);
  b2.position.y = 1.2;
  b2.castShadow = true;
  g.add(b2);

  const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), snowMat);
  b3.position.y = 1.72;
  b3.castShadow = true;
  g.add(b3);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.08, 6, 12), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.48;
  g.add(scarf);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 8), carrotMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.72, 0.34);
  g.add(nose);

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), coalMat);
  eyeL.position.set(0.1, 1.8, 0.24);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), coalMat);
  eyeR.position.set(-0.1, 1.8, 0.24);
  g.add(eyeL, eyeR);

  // Cute top hat
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.32, 10), coalMat);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 10), coalMat);
  brim.position.y = -0.15;
  hat.add(brim);
  hat.position.y = 2.08;
  hat.castShadow = true;
  g.add(hat);

  g.position.set(x, 0, z);
  g.rotation.y = rot;

  return {
    group: g,
    hat,
    x,
    z,
    radius,
    tiltVel: 0,
    tiltAngle: 0,
    tiltAxisX: 0,
    tiltAxisZ: 1,
    hatOffset: 0,
    cooldown: 0,
  };
}

export function createGiftCrate(): THREE.Group {
  const g = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({
    color: 0xf4b63a,
    roughness: 0.32,
    metalness: 0.26,
    emissive: 0x704505,
    emissiveIntensity: 0.45,
  });
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0xd13834,
    roughness: 0.42,
    metalness: 0.15,
  });

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), boxMat);
  box.position.y = 0.65;
  box.castShadow = true;
  g.add(box);

  const rib1 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 0.22), ribbonMat);
  rib1.position.y = 0.65;
  const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.0, 1.0), ribbonMat);
  rib2.position.y = 0.65;
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.07, 6, 10), ribbonMat);
  bow.position.y = 1.24;
  g.add(rib1, rib2, bow);

  return g;
}

export function createPineTreeParts(): {
  trunkGeo: THREE.CylinderGeometry;
  tierGeos: THREE.ConeGeometry[];
  snowCapGeos: THREE.ConeGeometry[];
} {
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 1.5, 7);
  trunkGeo.translate(0, 0.75, 0);

  const tier1 = new THREE.ConeGeometry(1.75, 2.3, 8);
  tier1.translate(0, 2.25, 0);
  const tier2 = new THREE.ConeGeometry(1.38, 2.0, 8);
  tier2.translate(0, 3.55, 0);
  const tier3 = new THREE.ConeGeometry(0.96, 1.85, 8);
  tier3.translate(0, 4.75, 0);

  const cap1 = new THREE.ConeGeometry(1.32, 1.05, 8);
  cap1.translate(0, 2.95, 0);
  const cap2 = new THREE.ConeGeometry(1.02, 0.95, 8);
  cap2.translate(0, 4.18, 0);
  const cap3 = new THREE.ConeGeometry(0.76, 0.92, 8);
  cap3.translate(0, 5.25, 0);

  return {
    trunkGeo,
    tierGeos: [tier1, tier2, tier3],
    snowCapGeos: [cap1, cap2, cap3],
  };
}
