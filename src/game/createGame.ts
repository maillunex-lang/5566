import {
  Color3,
  Color4,
  DefaultRenderingPipeline,
  DirectionalLight,
  DynamicTexture,
  Engine,
  FreeCamera,
  HemisphericLight,
  Material,
  Matrix,
  Mesh,
  MeshBuilder,
  ParticleSystem,
  PointLight,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
  type InstancedMesh,
} from "@babylonjs/core";
import { ARENA, classById, type ClassId, type GameApi } from "@/game/content";
import { createAudio } from "@/game/audio";
import { patchHud, setGameApi } from "@/game/hud";
import { loadSave, writeSave } from "@/game/save";

declare global {
  interface Window {
    __gameReady?: boolean;
    __controlsTest?: {
      getYaw: () => number;
      getSpeed: () => number;
      setKeys: (codes: string[]) => void;
      setSteer: (v: number) => void;
    };
  }
}

type Mode = "title" | "play" | "pause" | "dead" | "win";
type Fight = "camp" | "boss" | "clear";
type Kind = "imp" | "wolf" | "boss";
type Weapon = "sword" | "bow" | "staff" | "mace" | "none";

type Rig = {
  root: TransformNode;
  bob: TransformNode;
  hipL: TransformNode;
  hipR: TransformNode;
  armL: TransformNode;
  armR: TransformNode;
  weaponPivot: TransformNode;
  barRoot: TransformNode | null;
  barFill: Mesh | null;
  kind: "human" | "wolf";
  sx: number;
  sy: number;
  sz: number;
};

type Actor = {
  kind: Kind;
  rig: Rig;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  hpMax: number;
  radius: number;
  speed: number;
  dmg: number;
  range: number;
  windup: number;
  recover: number;
  aggro: number;
  state: "idle" | "chase" | "windup" | "recover" | "dead";
  timer: number;
  stun: number;
  flash: number;
  homeX: number;
  homeZ: number;
  wanderX: number;
  wanderZ: number;
  wanderT: number;
  alert: boolean;
  tel: Mesh;
  telR: number;
  pattern: number;
  deadT: number;
};

type Proj = {
  alive: boolean;
  mesh: Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  dmg: number;
  radius: number;
  pierce: boolean;
  homing: number;
  delay: number;
  aoe: number;
  boomed: boolean;
  meteor: boolean;
  hit: Actor[];
};

type Act = {
  k: "none" | "swing" | "whirl" | "charge" | "slam" | "shot" | "dodge";
  t: number;
  dur: number;
  step: number;
  hit: boolean;
  fired: boolean;
  dx: number;
  dz: number;
  tag: string;
};

const STEP = 1 / 60;

export function startGame(opts: {
  canvas: HTMLCanvasElement;
  fx: HTMLDivElement;
  mini: HTMLCanvasElement;
  vignette: HTMLElement;
}): () => void {
  const { canvas, fx, mini, vignette } = opts;
  const audio = createAudio();
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 840;

  const engine = new Engine(canvas, true, {
    preserveDrawingBuffer: false,
    stencil: true,
    powerPreference: "high-performance",
    adaptToDeviceRatio: false,
  });
  engine.setHardwareScalingLevel(coarse ? 1.35 : 1);

  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.skipPointerMovePicking = true;
  scene.clearColor = new Color4(0.55, 0.34, 0.22, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.014;
  scene.fogColor = new Color3(0.62, 0.4, 0.28);
  scene.ambientColor = new Color3(0.18, 0.14, 0.1);

  const camera = new FreeCamera("cam", new Vector3(0, 6, 16), scene);
  camera.minZ = 0.15;
  camera.maxZ = 120;
  camera.fov = 0.86;

  const hemi = new HemisphericLight("hemi", new Vector3(0, 1, 0.15), scene);
  hemi.intensity = 0.72;
  hemi.diffuse = new Color3(1, 0.9, 0.76);
  hemi.groundColor = new Color3(0.22, 0.16, 0.11);
  hemi.specular = Color3.Black();

  const sun = new DirectionalLight("sun", new Vector3(0.4, -1, 0.25), scene);
  sun.position = new Vector3(-18, 28, 10);
  sun.intensity = 1.25;
  sun.diffuse = new Color3(1, 0.84, 0.62);

  let shadows: ShadowGenerator | null = null;
  try {
    sun.autoUpdateExtends = true;
    sun.autoCalcShadowZBounds = true;
    sun.shadowMinZ = 0.2;
    sun.shadowMaxZ = 70;
    shadows = new ShadowGenerator(coarse ? 512 : 1024, sun);
    shadows.usePercentageCloserFiltering = true;
    shadows.setDarkness(0.42);
    shadows.bias = 0.01;
    shadows.normalBias = 0.03;
  } catch {
    shadows = null;
  }

  if (!coarse) {
    try {
      const pipe = new DefaultRenderingPipeline("pipe", true, scene, [camera]);
      pipe.bloomEnabled = true;
      pipe.bloomThreshold = 0.75;
      pipe.bloomWeight = 0.22;
      pipe.bloomKernel = 42;
      pipe.fxaaEnabled = true;
      pipe.imageProcessingEnabled = true;
      if (pipe.imageProcessing) {
        pipe.imageProcessing.contrast = 1.08;
        pipe.imageProcessing.exposure = 1.04;
        pipe.imageProcessing.toneMappingEnabled = true;
      }
    } catch {
      /* pipeline is optional */
    }
  }

  const mats = new Map<string, StandardMaterial>();
  function mat(
    name: string,
    hex: string,
    extra?: { em?: string; spec?: number; alpha?: number; lit?: boolean },
  ) {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromHexString(hex);
    const spec = extra?.spec ?? 0.05;
    m.specularColor = new Color3(spec, spec, spec);
    if (extra?.em) m.emissiveColor = Color3.FromHexString(extra.em);
    if (extra?.lit === false) {
      m.disableLighting = true;
      m.emissiveColor = Color3.FromHexString(extra.em ?? hex);
    }
    if (extra?.alpha != null) {
      m.alpha = extra.alpha;
      m.transparencyMode = Material.MATERIAL_ALPHABLEND;
      m.backFaceCulling = false;
    }
    mats.set(name, m);
    return m;
  }

  const skin = mat("skin", "#c48a62", { spec: 0.08 });
  const cloth = mat("cloth", "#2c261f");
  const clothBow = mat("clothBow", "#3e3428");
  const clothMage = mat("clothMage", "#241c18");
  const steel = mat("steel", "#8d97a3", { spec: 0.45, em: "#1a1e24" });
  const goldMat = mat("gold", "#c4a15a", { spec: 0.4, em: "#3a2c12" });
  const ember = mat("ember", "#c4492c", { em: "#c4492c", spec: 0.1 });
  const fur = mat("fur", "#5c4638");
  const armor = mat("armor", "#2a2724", { spec: 0.3, em: "#140e0c" });
  const horn = mat("horn", "#1a120e");
  const stone = mat("stone", "#6e655c", { spec: 0.04 });
  const stoneDark = mat("stoneDark", "#4a433c");
  const leaf = mat("leaf", "#3f5334");
  const wood = mat("wood", "#5a3e2b");
  const flameMat = mat("flame", "#e6d3a1", { em: "#c4492c", lit: false });
  const telMat = mat("tel", "#c4492c", { em: "#c4492c", alpha: 0.38, lit: false });
  const slashMat = mat("slash", "#e6d3a1", { em: "#c4a15a", alpha: 0.55, lit: false });
  const barBg = mat("barBg", "#140e0c", { lit: false });
  const barFill = mat("barFill", "#c23b3b", { em: "#c23b3b", lit: false });
  const arrowMat = mat("arrow", "#e6d3a1", { em: "#8a7040", lit: false });
  const boltMat = mat("bolt", "#c4492c", { em: "#e6d3a1", lit: false });

  const obstacles: { x: number; z: number; r: number }[] = [];

  function prep<T extends Mesh | InstancedMesh>(mesh: T): T {
    mesh.isPickable = false;
    return mesh;
  }

  const groundTex = new DynamicTexture("ground", { width: 1024, height: 1024 }, scene, false);
  const gctx = groundTex.getContext() as CanvasRenderingContext2D;
  let seed = 1337;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed & 2147483647) / 2147483647;
  };
  gctx.fillStyle = "#c4a574";
  gctx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 7000; i++) {
    const shade = rnd() > 0.5 ? "rgba(90,60,32,0.18)" : "rgba(255,236,200,0.08)";
    gctx.fillStyle = shade;
    gctx.fillRect(rnd() * 1024, rnd() * 1024, 2 + rnd() * 3, 2);
  }
  gctx.beginPath();
  gctx.arc(512, 512, 150, 0, Math.PI * 2);
  gctx.fillStyle = "#6a6258";
  gctx.fill();
  gctx.lineWidth = 8;
  gctx.strokeStyle = "#c4a15a";
  gctx.stroke();
  gctx.beginPath();
  gctx.arc(512, 512, 220, 0, Math.PI * 2);
  gctx.lineWidth = 3;
  gctx.strokeStyle = "rgba(90,70,48,0.45)";
  gctx.stroke();
  groundTex.update();
  groundTex.wrapU = Texture.CLAMP_ADDRESSMODE;
  groundTex.wrapV = Texture.CLAMP_ADDRESSMODE;
  const groundMat = mat("ground", "#c4a574", { spec: 0.03 });
  groundMat.diffuseTexture = groundTex;
  const ground = prep(MeshBuilder.CreateGround("ground", { width: 72, height: 72, subdivisions: 1 }, scene));
  ground.material = groundMat;
  ground.receiveShadows = true;
  ground.freezeWorldMatrix();

  function instanced(proto: Mesh, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
    const inst = proto.createInstance(proto.name + "i");
    inst.position.set(x, y, z);
    inst.scaling.set(sx, sy, sz);
    prep(inst);
    inst.freezeWorldMatrix();
    inst.doNotSyncBoundingInfo = true;
    return inst;
  }

  const trunkProto = prep(MeshBuilder.CreateCylinder("trunk", { height: 1.5, diameter: 0.32, tessellation: 6 }, scene));
  trunkProto.material = wood;
  trunkProto.isVisible = false;
  trunkProto.position.y = -40;
  const leafProto = prep(
    MeshBuilder.CreateCylinder("leaf", { height: 1.7, diameterTop: 0.08, diameterBottom: 1.35, tessellation: 7 }, scene),
  );
  leafProto.material = leaf;
  leafProto.isVisible = false;
  leafProto.position.y = -40;
  const rockProto = prep(MeshBuilder.CreateSphere("rock", { diameter: 1, segments: 5 }, scene));
  rockProto.material = stone;
  rockProto.isVisible = false;
  rockProto.position.y = -40;
  const tuftProto = prep(MeshBuilder.CreateCylinder("tuft", { height: 0.45, diameterTop: 0, diameterBottom: 0.28, tessellation: 4 }, scene));
  tuftProto.material = leaf;
  tuftProto.isVisible = false;
  tuftProto.position.y = -40;

  const treeSpots = [
    [14, 8], [-15, 6], [16, -8], [-16, -6], [10, -16], [-12, -15], [18, -2], [-18, 2],
    [8, 16], [-7, 17], [20, 12], [-20, -12], [4, -20], [-6, 20],
  ];
  for (const [x, z] of treeSpots) {
    const s = 1.1 + ((Math.abs(x) + Math.abs(z)) % 5) * 0.12;
    instanced(trunkProto, x, 0.75 * s, z, s, s, s);
    instanced(leafProto, x, 1.85 * s, z, s, s * 1.05, s);
    instanced(leafProto, x, 2.55 * s, z, s * 0.72, s * 0.8, s * 0.72);
  }

  const rockSpots: [number, number, number][] = [
    [7.2, 5.5, 1.3], [-7.5, 4.2, 1.1], [8, -1, 0.8], [-8.4, -1.5, 1.4],
    [11, -10, 1.2], [-11, -9, 1], [3.5, -12, 0.7], [-4, 9, 0.85],
  ];
  for (const [x, z, s] of rockSpots) {
    instanced(rockProto, x, 0.25 * s, z, s * 1.2, s * 0.7, s);
    if (s > 0.9) obstacles.push({ x, z, r: 0.55 * s });
  }
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const r = 30 + (i % 3);
    instanced(rockProto, Math.sin(a) * r, 0.4, Math.cos(a) * r, 1.4, 0.8, 1.2);
  }
  for (let i = 0; i < 40; i++) {
    const a = (i * 2.399) % (Math.PI * 2);
    const r = 6 + (i % 9) * 1.4;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (Math.abs(x) < 2.2 && z > 2) continue;
    instanced(tuftProto, x, 0.2, z, 0.8, 0.7 + (i % 4) * 0.15, 0.8);
  }

  function column(x: number, z: number, h: number) {
    const c = prep(MeshBuilder.CreateCylinder("col", { height: h, diameter: 0.55, tessellation: 8 }, scene));
    c.material = stone;
    c.position.set(x, h / 2, z);
    c.receiveShadows = true;
    c.freezeWorldMatrix();
    if (shadows) shadows.addShadowCaster(c);
    obstacles.push({ x, z, r: 0.48 });
  }
  column(3.1, -2.6, 2.4);
  column(-3.2, -2.4, 1.5);
  column(2.2, -6.4, 2.8);
  column(-2.3, -6.2, 1.2);
  column(4.6, -5.2, 2.1);
  column(-4.7, -4.6, 2.6);

  const altar = prep(MeshBuilder.CreateCylinder("altar", { height: 0.38, diameter: 2.6, tessellation: 10 }, scene));
  altar.material = stoneDark;
  altar.position.set(0, 0.19, -3);
  altar.receiveShadows = true;
  altar.freezeWorldMatrix();
  if (shadows) shadows.addShadowCaster(altar);
  obstacles.push({ x: 0, z: -3, r: 1.15 });
  const stoneSlab = prep(MeshBuilder.CreateBox("slab", { width: 0.7, height: 1.5, depth: 0.28 }, scene));
  stoneSlab.material = stone;
  stoneSlab.position.set(0, 1.05, -3.7);
  stoneSlab.freezeWorldMatrix();
  if (shadows) shadows.addShadowCaster(stoneSlab);

  const wallA = prep(MeshBuilder.CreateBox("wall", { width: 3.2, height: 1.1, depth: 0.4 }, scene));
  wallA.material = stoneDark;
  wallA.position.set(-6.2, 0.55, -7.5);
  wallA.rotation.y = 0.4;
  wallA.freezeWorldMatrix();
  const wallB = prep(MeshBuilder.CreateBox("wall2", { width: 2.4, height: 0.7, depth: 0.35 }, scene));
  wallB.material = stone;
  wallB.position.set(6.4, 0.35, -8);
  wallB.rotation.y = -0.5;
  wallB.freezeWorldMatrix();

  const flame = prep(MeshBuilder.CreateCylinder("flame", { height: 0.55, diameterTop: 0.02, diameterBottom: 0.28, tessellation: 6 }, scene));
  flame.material = flameMat;
  flame.position.set(2.5, 0.45, 1.2);
  const logA = prep(MeshBuilder.CreateCapsule("log", { height: 0.9, radius: 0.08, tessellation: 5, capSubdivisions: 1 }, scene));
  logA.material = wood;
  logA.position.set(2.5, 0.12, 1.2);
  logA.rotation.z = Math.PI / 2;
  logA.rotation.y = 0.4;
  const fireLight = new PointLight("fire", new Vector3(2.5, 0.8, 1.2), scene);
  fireLight.diffuse = new Color3(1, 0.55, 0.25);
  fireLight.intensity = 0.55;
  fireLight.range = 7;

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const r = 40;
    const h = 7 + (i % 3) * 2.2;
    const mnt = prep(
      MeshBuilder.CreateCylinder("mnt", { height: h, diameterTop: 0.2, diameterBottom: 11, tessellation: 5 }, scene),
    );
    mnt.material = i % 2 ? stoneDark : stone;
    mnt.position.set(Math.sin(a) * r, h / 2 - 2, Math.cos(a) * r);
    mnt.freezeWorldMatrix();
  }

  const soft = new DynamicTexture("soft", { width: 64, height: 64 }, scene, false);
  const sctx = soft.getContext() as CanvasRenderingContext2D;
  const grad = sctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,244,220,1)");
  grad.addColorStop(1, "rgba(255,244,220,0)");
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 64, 64);
  soft.hasAlpha = true;
  soft.update();

  const sparkPos = new Vector3();
  const sparks = new ParticleSystem("sparks", 48, scene);
  sparks.particleTexture = soft;
  sparks.emitter = sparkPos;
  sparks.minEmitBox = Vector3.Zero();
  sparks.maxEmitBox = Vector3.Zero();
  sparks.color1 = new Color4(1, 0.82, 0.45, 1);
  sparks.color2 = new Color4(0.77, 0.29, 0.17, 1);
  sparks.colorDead = new Color4(0.4, 0.15, 0.08, 0);
  sparks.minSize = 0.06;
  sparks.maxSize = 0.22;
  sparks.minLifeTime = 0.12;
  sparks.maxLifeTime = 0.38;
  sparks.emitRate = 0;
  sparks.direction1 = new Vector3(-1.2, 0.4, -1.2);
  sparks.direction2 = new Vector3(1.2, 2.4, 1.2);
  sparks.gravity = new Vector3(0, -3, 0);
  sparks.blendMode = ParticleSystem.BLENDMODE_ADD;
  sparks.minEmitPower = 1;
  sparks.maxEmitPower = 2.4;
  sparks.start();

  const motes = new ParticleSystem("motes", 40, scene);
  motes.particleTexture = soft;
  motes.emitter = new Vector3(0, 1.5, -1);
  motes.minEmitBox = new Vector3(-16, 0, -16);
  motes.maxEmitBox = new Vector3(16, 2.5, 16);
  motes.color1 = new Color4(1, 0.86, 0.6, 0.35);
  motes.color2 = new Color4(0.9, 0.7, 0.4, 0.15);
  motes.minSize = 0.04;
  motes.maxSize = 0.14;
  motes.minLifeTime = 2;
  motes.maxLifeTime = 4.5;
  motes.emitRate = coarse ? 6 : 12;
  motes.direction1 = new Vector3(-0.15, 0.15, -0.15);
  motes.direction2 = new Vector3(0.15, 0.45, 0.15);
  motes.minEmitPower = 0.2;
  motes.maxEmitPower = 0.6;
  motes.blendMode = ParticleSystem.BLENDMODE_ADD;
  motes.start();

  function burst(x: number, y: number, z: number, count: number) {
    sparkPos.set(x, y, z);
    sparks.manualEmitCount += count;
  }

  const slash = prep(MeshBuilder.CreateBox("slash", { width: 1.5, height: 0.12, depth: 0.4 }, scene));
  slash.material = slashMat;
  slash.setEnabled(false);

  let seq = 0;
  function joint(parent: TransformNode, x: number, y: number, z: number) {
    const n = new TransformNode("j" + seq++, scene);
    n.parent = parent;
    n.position.set(x, y, z);
    return n;
  }
  function capsule(
    parent: TransformNode,
    material: StandardMaterial,
    height: number,
    radius: number,
    x: number,
    y: number,
    z: number,
  ) {
    const mesh = prep(
      MeshBuilder.CreateCapsule("cap" + seq++, { height, radius, tessellation: 8, capSubdivisions: 2, subdivisions: 1 }, scene),
    );
    mesh.material = material;
    mesh.parent = parent;
    mesh.position.set(x, y, z);
    return mesh;
  }
  function sphere(parent: TransformNode, material: StandardMaterial, d: number, x: number, y: number, z: number) {
    const mesh = prep(MeshBuilder.CreateSphere("sp" + seq++, { diameter: d, segments: 6 }, scene));
    mesh.material = material;
    mesh.parent = parent;
    mesh.position.set(x, y, z);
    return mesh;
  }

  function emptyRig(kind: Rig["kind"]): Rig {
    const root = new TransformNode("rig" + seq++, scene);
    const bob = new TransformNode("bob" + seq++, scene);
    bob.parent = root;
    return {
      root,
      bob,
      hipL: joint(bob, 0, 0, 0),
      hipR: joint(bob, 0, 0, 0),
      armL: joint(bob, 0, 0, 0),
      armR: joint(bob, 0, 0, 0),
      weaponPivot: joint(bob, 0, 0, 0),
      barRoot: null,
      barFill: null,
      kind,
      sx: 1,
      sy: 1,
      sz: 1,
    };
  }

  function addBar(rig: Rig, y: number) {
    const barRoot = new TransformNode("bar" + seq++, scene);
    barRoot.parent = rig.root;
    barRoot.position.y = y;
    barRoot.billboardMode = TransformNode.BILLBOARDMODE_ALL;
    const bg = prep(MeshBuilder.CreatePlane("barbg", { width: 0.72, height: 0.09 }, scene));
    bg.material = barBg;
    bg.parent = barRoot;
    const fill = prep(MeshBuilder.CreatePlane("barfill", { width: 0.66, height: 0.055 }, scene));
    fill.material = barFill;
    fill.parent = barRoot;
    fill.position.z = 0.02;
    rig.barRoot = barRoot;
    rig.barFill = fill;
  }

  function addWeapon(pivot: TransformNode, weapon: Weapon) {
    if (weapon === "sword" || weapon === "mace") {
      const blade = capsule(pivot, weapon === "mace" ? armor : steel, weapon === "mace" ? 1.35 : 1.2, weapon === "mace" ? 0.07 : 0.045, 0, 0, -0.15);
      blade.rotation.x = -Math.PI / 2;
      const guard = prep(MeshBuilder.CreateBox("guard" + seq++, { width: 0.28, height: 0.06, depth: 0.08 }, scene));
      guard.material = goldMat;
      guard.parent = pivot;
      guard.position.set(0, 0, -0.12);
      if (weapon === "mace") {
        sphere(pivot, ember, 0.28, 0, 0, -1.15);
      }
    } else if (weapon === "bow") {
      const upper = capsule(pivot, wood, 0.7, 0.035, 0.05, 0.22, -0.25);
      upper.rotation.z = 0.7;
      const lower = capsule(pivot, wood, 0.7, 0.035, 0.05, -0.22, -0.25);
      lower.rotation.z = -0.7;
      const string = prep(MeshBuilder.CreateBox("string" + seq++, { width: 0.02, height: 0.7, depth: 0.02 }, scene));
      string.material = goldMat;
      string.parent = pivot;
      string.position.set(0.2, 0, -0.25);
    } else if (weapon === "staff") {
      const staff = capsule(pivot, wood, 1.7, 0.045, 0.05, 0.15, -0.1);
      staff.rotation.z = 0.15;
      sphere(pivot, ember, 0.22, 0.12, 1.05, -0.12);
    }
  }

  function buildHumanoid(scale: number, clothMat: StandardMaterial, weapon: Weapon, horns: boolean): Rig {
    const rig = emptyRig("human");
    rig.hipL.position.set(-0.15 * scale, 0.78 * scale, 0);
    rig.hipR.position.set(0.15 * scale, 0.78 * scale, 0);
    capsule(rig.hipL, clothMat, 0.7 * scale, 0.09 * scale, 0, -0.32 * scale, 0);
    capsule(rig.hipR, clothMat, 0.7 * scale, 0.09 * scale, 0, -0.32 * scale, 0);
    capsule(rig.bob, clothMat, 0.7 * scale, 0.22 * scale, 0, 1.15 * scale, 0);
    const cape = prep(MeshBuilder.CreateBox("cape" + seq++, { width: 0.36 * scale, height: 0.5 * scale, depth: 0.08 * scale }, scene));
    cape.material = clothMat;
    cape.parent = rig.bob;
    cape.position.set(0, 1.12 * scale, 0.18 * scale);
    sphere(rig.bob, skin, 0.34 * scale, 0, 1.62 * scale, -0.02 * scale);
    sphere(rig.bob, ember, 0.055 * scale, -0.07 * scale, 1.64 * scale, -0.16 * scale);
    sphere(rig.bob, ember, 0.055 * scale, 0.07 * scale, 1.64 * scale, -0.16 * scale);
    if (horns) {
      const h1 = prep(MeshBuilder.CreateCylinder("horn" + seq++, { height: 0.28 * scale, diameterTop: 0.02, diameterBottom: 0.08, tessellation: 5 }, scene));
      h1.material = horn;
      h1.parent = rig.bob;
      h1.position.set(-0.1 * scale, 1.84 * scale, 0);
      h1.rotation.z = 0.5;
      const h2 = prep(MeshBuilder.CreateCylinder("horn" + seq++, { height: 0.28 * scale, diameterTop: 0.02, diameterBottom: 0.08, tessellation: 5 }, scene));
      h2.material = horn;
      h2.parent = rig.bob;
      h2.position.set(0.1 * scale, 1.84 * scale, 0);
      h2.rotation.z = -0.5;
    }
    rig.armL.position.set(-0.34 * scale, 1.28 * scale, 0);
    rig.armR.position.set(0.34 * scale, 1.28 * scale, 0);
    capsule(rig.armL, skin, 0.48 * scale, 0.07 * scale, 0, -0.22 * scale, 0);
    capsule(rig.armR, skin, 0.48 * scale, 0.07 * scale, 0, -0.22 * scale, 0);
    rig.weaponPivot.position.set(0.42 * scale, 1.02 * scale, -0.15 * scale);
    addWeapon(rig.weaponPivot, weapon);
    return rig;
  }

  function buildWolf(): Rig {
    const rig = emptyRig("wolf");
    const body = capsule(rig.bob, fur, 1.15, 0.22, 0, 0.55, 0);
    body.rotation.x = Math.PI / 2;
    sphere(rig.bob, fur, 0.36, 0, 0.66, -0.62);
    const snout = prep(MeshBuilder.CreateBox("snout" + seq++, { width: 0.14, height: 0.12, depth: 0.28 }, scene));
    snout.material = fur;
    snout.parent = rig.bob;
    snout.position.set(0, 0.58, -0.86);
    sphere(rig.bob, ember, 0.06, -0.08, 0.74, -0.74);
    sphere(rig.bob, ember, 0.06, 0.08, 0.74, -0.74);
    const tail = capsule(rig.bob, fur, 0.45, 0.05, 0, 0.7, 0.7);
    tail.rotation.x = 0.8;
    rig.hipL.position.set(-0.16, 0.46, 0.34);
    rig.hipR.position.set(0.16, 0.46, 0.34);
    rig.armL.position.set(-0.16, 0.46, -0.32);
    rig.armR.position.set(0.16, 0.46, -0.32);
    for (const hip of [rig.hipL, rig.hipR, rig.armL, rig.armR]) {
      capsule(hip, fur, 0.4, 0.055, 0, -0.18, 0);
    }
    return rig;
  }

  function castRig(rig: Rig) {
    if (!shadows) return;
    for (const mesh of rig.root.getChildMeshes(false)) {
      if (mesh.name.startsWith("bar")) continue;
      shadows.addShadowCaster(mesh);
    }
  }
  function dropRig(rig: Rig) {
    if (shadows) {
      for (const mesh of rig.root.getChildMeshes(false)) shadows.removeShadowCaster(mesh);
    }
    rig.root.dispose(false, false);
  }

  const arrows: Proj[] = [];
  const orbs: Proj[] = [];
  function makeProj(mesh: Mesh, pool: Proj[]) {
    mesh.setEnabled(false);
    pool.push({
      alive: false,
      mesh,
      x: 0,
      y: 1,
      z: 0,
      vx: 0,
      vz: 0,
      life: 0,
      dmg: 0,
      radius: 0.3,
      pierce: false,
      homing: 0,
      delay: 0,
      aoe: 0,
      boomed: false,
      meteor: false,
      hit: [],
    });
  }
  for (let i = 0; i < 16; i++) {
    const mesh = prep(MeshBuilder.CreateCylinder("ar" + i, { height: 0.7, diameter: 0.05, tessellation: 5 }, scene));
    mesh.material = arrowMat;
    makeProj(mesh, arrows);
  }
  for (let i = 0; i < 12; i++) {
    const mesh = prep(MeshBuilder.CreateSphere("orb" + i, { diameter: 0.28, segments: 6 }, scene));
    mesh.material = boltMat;
    makeProj(mesh, orbs);
  }

  function makeTel() {
    const disc = prep(MeshBuilder.CreateDisc("tel" + seq++, { radius: 1, tessellation: 18 }, scene));
    disc.rotation.x = Math.PI / 2;
    disc.material = telMat;
    disc.setEnabled(false);
    disc.position.y = 0.08;
    return disc;
  }

  const enemies: Actor[] = [];
  let playerRig: Rig | null = null;
  let shown: ClassId | null = null;
  let classId: ClassId = "blade";
  let mode: Mode = "title";
  let fight: Fight = "camp";
  let night = 1;
  let gold = 0;
  let kills = 0;
  let runTime = 0;
  let campTotal = 0;
  let campKilled = 0;
  let bossSpawned = false;
  let wantBoss = false;
  let clock = 0;
  let acc = 0;
  let hitstop = 0;
  let trauma = 0;
  let camYaw = 0.55;
  let camPitch = 0.48;
  let camDist = 7.6;
  let snapCam = true;
  let userOrbit = 0;
  let joyX = 0;
  let joyY = 0;
  let steerExtra = 0;
  let attackHeld = false;
  let attackQueued = false;
  let dodgeQueued = false;
  let skillQueued = -1;
  let dodgeCd = 0;
  let comboStep = 0;
  let comboTimer = 0;
  let toastText = "";
  let toastT = 0;
  let manaT = 0;
  let hudAcc = 0;
  let shakeOn = !reduceMotion;
  let muted = false;
  const keys = new Set<string>();
  let injected: Set<string> | null = null;
  const hitSet = new Set<Actor>();
  const cds = [0, 0, 0];
  const act: Act = { k: "none", t: 0, dur: 0.3, step: 0, hit: false, fired: false, dx: 0, dz: 0, tag: "" };
  const player = {
    x: 0,
    z: 5,
    yaw: 0,
    vx: 0,
    vz: 0,
    speed: 0,
    hp: 150,
    hpMax: 150,
    mp: 72,
    mpMax: 72,
    stamina: 100,
    staminaMax: 100,
    level: 1,
    xp: 0,
    xpNext: 46,
    iframe: 0,
    flash: 0,
    potions: 2,
    potionCd: 0,
  };
  const pops: { x: number; y: number; z: number; text: string; kind: string }[] = [];
  const desired = new Vector3();
  const look = new Vector3();
  const tmp = new Vector3();
  const proj = new Vector3();
  const ident = Matrix.Identity();
  const mctx = mini.getContext("2d");

  function power() {
    return 1 + (player.level - 1) * 0.1;
  }
  function hpMul() {
    return 1 + (night - 1) * 0.22;
  }
  function dmgMul() {
    return 1 + (night - 1) * 0.12;
  }
  function held(code: string) {
    if (injected) return injected.has(code);
    return keys.has(code);
  }
  function yawFromDir(x: number, z: number) {
    return Math.atan2(-x, -z);
  }
  function toast(message: string) {
    toastText = message;
    toastT = 1.65;
    pushHud(true);
  }
  function clearAct() {
    act.k = "none";
    act.t = 0;
    hitSet.clear();
  }
  function collide(x: number, z: number, radius: number) {
    let cx = x;
    let cz = z;
    for (const o of obstacles) {
      const dx = cx - o.x;
      const dz = cz - o.z;
      const min = radius + o.r;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 1e-8) {
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        cx += dx * push;
        cz += dz * push;
      }
    }
    const dist = Math.hypot(cx, cz);
    if (dist > ARENA) {
      cx = (cx / dist) * ARENA;
      cz = (cz / dist) * ARENA;
    }
    return { x: cx, z: cz };
  }
  function nearest(x: number, z: number, max: number) {
    let best: Actor | null = null;
    let bestD = max;
    for (const e of enemies) {
      if (e.state === "dead") continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }
  function grantXp(amount: number) {
    player.xp += amount;
    let leveled = false;
    while (player.xp >= player.xpNext && player.level < 12) {
      player.xp -= player.xpNext;
      player.level += 1;
      player.hpMax += 12;
      player.mpMax += 8;
      player.hp = Math.min(player.hpMax, player.hp + 30);
      player.mp = player.mpMax;
      player.xpNext = 30 + player.level * 16;
      leveled = true;
    }
    if (leveled) {
      audio.play("level");
      toast("Уровень " + player.level);
      trauma = Math.min(1, trauma + 0.25);
    }
  }
  function damageEnemy(e: Actor, raw: number, stun: number, kind = "hit") {
    if (e.state === "dead") return;
    const dealt = Math.max(1, Math.round(raw * power()));
    e.hp -= dealt;
    e.flash = 1;
    e.alert = true;
    if (stun > 0) e.stun = Math.max(e.stun, stun);
    hitstop = Math.max(hitstop, e.kind === "boss" ? 0.055 : 0.04);
    trauma = Math.min(1, trauma + (kind === "skill" ? 0.22 : 0.12));
    audio.play("hit");
    pops.push({ x: e.x, y: e.kind === "boss" ? 2.6 : 1.7, z: e.z, text: String(dealt), kind });
    for (const other of enemies) {
      if (other.state !== "dead" && Math.hypot(other.x - e.x, other.z - e.z) < 12) other.alert = true;
    }
    burst(e.x, 1.1, e.z, kind === "skill" ? 10 : 6);
    if (e.hp <= 0) killEnemy(e);
  }
  function aoe(x: number, z: number, radius: number, raw: number) {
    for (const e of enemies) {
      if (e.state === "dead") continue;
      if (Math.hypot(e.x - x, e.z - z) <= radius + e.radius) damageEnemy(e, raw, 0.3, "skill");
    }
  }
  function killEnemy(e: Actor) {
    if (e.state === "dead") return;
    e.state = "dead";
    e.deadT = 0;
    kills += 1;
    const gain = e.kind === "boss" ? 48 : e.kind === "wolf" ? 9 : 6;
    gold += gain;
    pops.push({ x: e.x, y: 2.2, z: e.z, text: "+" + gain, kind: "gold" });
    grantXp(e.kind === "boss" ? 70 : e.kind === "wolf" ? 20 : 14);
    if (e.kind !== "boss") campKilled += 1;
    if (Math.random() < 0.22 && player.potions < 5 && e.kind !== "boss") {
      player.potions += 1;
      toast("Нашли зелье");
    }
    audio.play("death");
    if (e.kind === "boss") {
      winNight();
      return;
    }
    if (fight === "camp" && !bossSpawned && !enemies.some((o) => o.kind !== "boss" && o.state !== "dead")) {
      wantBoss = true;
    }
  }
  function winNight() {
    fight = "clear";
    mode = "win";
    audio.play("win");
    const save = loadSave();
    save.clears += 1;
    save.bestNight = Math.max(save.bestNight, night);
    save.bestGold = Math.max(save.bestGold, gold);
    writeSave(save);
    toast("Страж пал");
    trauma = Math.min(1, trauma + 0.6);
    pushHud(true);
  }
  function hurtPlayer(amount: number) {
    if (player.iframe > 0 || mode !== "play" || player.hp <= 0) return;
    const dealt = Math.max(1, Math.round(amount));
    player.hp -= dealt;
    player.iframe = 0.5;
    player.flash = 1;
    trauma = Math.min(1, trauma + 0.38);
    hitstop = Math.max(hitstop, 0.045);
    audio.play("hurt");
    pops.push({ x: player.x, y: 1.8, z: player.z, text: "-" + dealt, kind: "hurt" });
    if (player.hp <= 0) {
      player.hp = 0;
      mode = "dead";
      clearAct();
      audio.play("death");
      pushHud(true);
    }
  }
  function melee(radius: number, arc: number, raw: number, stun: number, kind = "hit") {
    const fx = -Math.sin(player.yaw);
    const fz = -Math.cos(player.yaw);
    for (const e of enemies) {
      if (e.state === "dead" || hitSet.has(e)) continue;
      const dx = e.x - player.x;
      const dz = e.z - player.z;
      const dist = Math.hypot(dx, dz);
      if (dist > radius + e.radius || dist < 0.001) continue;
      if (arc < 6) {
        const dot = (fx * dx + fz * dz) / dist;
        if (dot < Math.cos(arc * 0.5)) continue;
      }
      hitSet.add(e);
      damageEnemy(e, raw, stun, kind);
    }
  }
  function alloc(pool: Proj[]) {
    for (const p of pool) if (!p.alive) return p;
    return null;
  }
  function armProj(p: Proj) {
    p.alive = true;
    p.hit.length = 0;
    p.boomed = false;
    p.mesh.setEnabled(true);
  }
  function fireArrow(yaw: number, speed: number, dmg: number, life: number, pierce: boolean) {
    const p = alloc(arrows);
    if (!p) return;
    armProj(p);
    p.meteor = false;
    p.pierce = pierce;
    p.homing = 0;
    p.delay = 0;
    p.aoe = 0;
    p.dmg = dmg;
    p.radius = 0.28;
    p.life = life;
    p.x = player.x - Math.sin(yaw) * 0.7;
    p.y = 1.15;
    p.z = player.z - Math.cos(yaw) * 0.7;
    p.vx = -Math.sin(yaw) * speed;
    p.vz = -Math.cos(yaw) * speed;
    p.mesh.scaling.setAll(1);
  }
  function fireOrb(x: number, z: number, vx: number, vz: number, dmg: number, life: number, homing: number, scale: number) {
    const p = alloc(orbs);
    if (!p) return;
    armProj(p);
    p.meteor = false;
    p.pierce = false;
    p.homing = homing;
    p.delay = 0;
    p.aoe = 0;
    p.dmg = dmg;
    p.radius = 0.32 * scale;
    p.life = life;
    p.x = x;
    p.y = 1.2;
    p.z = z;
    p.vx = vx;
    p.vz = vz;
    p.mesh.scaling.setAll(scale);
  }
  function fireMeteor(x: number, z: number, dmg: number, radius: number, delay: number, scale: number) {
    const p = alloc(orbs);
    if (!p) return;
    armProj(p);
    p.meteor = true;
    p.pierce = false;
    p.homing = 0;
    p.delay = delay;
    p.aoe = radius;
    p.dmg = dmg;
    p.radius = radius;
    p.life = delay + 0.35;
    p.x = x;
    p.y = 6;
    p.z = z;
    p.vx = 0;
    p.vz = 0;
    p.mesh.scaling.setAll(scale);
  }
  function releaseBasic() {
    const yaw = player.yaw;
    if (classId === "bow") fireArrow(yaw, 24, 15, 0.8, false);
    else fireOrb(player.x - Math.sin(yaw) * 0.6, player.z - Math.cos(yaw) * 0.6, -Math.sin(yaw) * 15, -Math.cos(yaw) * 15, 16, 1.15, 3.5, 1);
  }
  function castSkill(index: number) {
    const kit = classById(classId);
    const def = kit.skills[index];
    if (!def || cds[index] > 0 || mode !== "play") return;
    if (player.mp < def.cost) {
      if (manaT <= 0) {
        toast("Не хватает маны");
        manaT = 0.8;
      }
      return;
    }
    if (act.k === "dodge") return;
    player.mp -= def.cost;
    cds[index] = def.cd;
    audio.play("skill");
    hitSet.clear();
    const yaw = player.yaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    if (classId === "blade" && index === 0) {
      act.k = "whirl";
      act.t = 0.48;
      act.dur = 0.48;
      act.hit = false;
    } else if (classId === "blade" && index === 1) {
      act.k = "charge";
      act.t = 0.26;
      act.dur = 0.26;
      act.dx = fx;
      act.dz = fz;
      act.hit = false;
    } else if (classId === "blade" && index === 2) {
      act.k = "slam";
      act.t = 0.62;
      act.dur = 0.62;
      act.hit = false;
    } else if (classId === "bow" && index === 0) {
      fireArrow(yaw - 0.2, 22, 11, 0.75, false);
      fireArrow(yaw, 22, 11, 0.75, false);
      fireArrow(yaw + 0.2, 22, 11, 0.75, false);
      recover(0.3);
    } else if (classId === "bow" && index === 1) {
      fireArrow(yaw, 30, 30, 0.55, true);
      recover(0.28);
    } else if (classId === "bow" && index === 2) {
      const target = nearest(player.x, player.z, 16);
      const tx = target ? target.x : player.x + fx * 8;
      const tz = target ? target.z : player.z + fz * 8;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        fireMeteor(tx + Math.cos(a) * 1.7, tz + Math.sin(a) * 1.7, 10, 1.25, 0.08 * i, 0.7);
      }
      recover(0.35);
    } else if (classId === "veil" && index === 0) {
      fireOrb(player.x + fx * 0.6, player.z + fz * 0.6, fx * 12, fz * 12, 20, 1.4, 6, 1.15);
      recover(0.28);
    } else if (classId === "veil" && index === 1) {
      melee(3.7, 6.3, 28, 0.35, "skill");
      burst(player.x, 1, player.z, 18);
      trauma = Math.min(1, trauma + 0.3);
      recover(0.32);
    } else if (classId === "veil" && index === 2) {
      const target = nearest(player.x, player.z, 18);
      const tx = target ? target.x : player.x + fx * 7;
      const tz = target ? target.z : player.z + fz * 7;
      fireMeteor(tx, tz, 64, 3.4, 0.55, 1.8);
      recover(0.4);
    }
  }
  function recover(dur: number) {
    act.k = "shot";
    act.t = dur;
    act.dur = dur;
    act.fired = true;
    act.tag = "done";
  }
  function startSwing() {
    const step = comboTimer > 0 ? comboStep : 0;
    act.k = "swing";
    act.step = step;
    act.dur = step === 2 ? 0.5 : 0.34;
    act.t = act.dur;
    act.hit = false;
    act.fired = false;
    comboStep = (step + 1) % 3;
    comboTimer = 0.85;
    hitSet.clear();
    audio.play("swing");
  }
  function startBasic() {
    if (act.k !== "none") return;
    if (classId === "blade") startSwing();
    else {
      act.k = "shot";
      act.t = 0.3;
      act.dur = 0.3;
      act.fired = false;
      act.tag = "basic";
      audio.play("swing");
    }
  }
  function tryDodge(wx: number, wz: number, len: number) {
    if (player.stamina < 28 || dodgeCd > 0 || mode !== "play" || player.hp <= 0) return;
    let dx = -Math.sin(player.yaw);
    let dz = -Math.cos(player.yaw);
    if (len > 0.2) {
      dx = wx / len;
      dz = wz / len;
    }
    player.stamina -= 28;
    dodgeCd = 0.52;
    player.iframe = 0.3;
    act.k = "dodge";
    act.t = 0.2;
    act.dur = 0.2;
    act.dx = dx;
    act.dz = dz;
    hitSet.clear();
    audio.play("swing");
    burst(player.x, 0.3, player.z, 8);
  }
  function tickAct(dt: number) {
    if (act.k === "none") return;
    const prev = act.t;
    act.t -= dt;
    if (act.k === "swing") {
      const mark = act.dur * 0.5;
      if (prev > mark && act.t <= mark) {
        const step = act.step;
        melee(step === 2 ? 2.6 : 2.1, step === 2 ? 2.5 : 1.45, step === 0 ? 18 : step === 1 ? 24 : 38, step === 2 ? 0.2 : 0);
      }
    } else if (act.k === "whirl") {
      const mark = act.dur * 0.42;
      if (!act.hit && act.t <= mark) {
        act.hit = true;
        melee(3.3, 6.3, 27, 0.25, "skill");
      }
    } else if (act.k === "charge") {
      melee(1.65, 2.6, 30, 0.3, "skill");
    } else if (act.k === "slam") {
      const mark = act.dur * 0.4;
      if (!act.hit && prev > mark && act.t <= mark) {
        act.hit = true;
        melee(4.3, 6.3, 46, 0.95, "skill");
        trauma = Math.min(1, trauma + 0.55);
        hitstop = Math.max(hitstop, 0.07);
        burst(player.x - Math.sin(player.yaw) * 1.4, 0.4, player.z - Math.cos(player.yaw) * 1.4, 16);
      }
    } else if (act.k === "shot" && act.tag === "basic") {
      const mark = act.dur * 0.5;
      if (!act.fired && prev > mark && act.t <= mark) {
        act.fired = true;
        releaseBasic();
      }
    }
    if (act.t <= 0) clearAct();
  }
  function spawnEnemy(kind: Kind, x: number, z: number) {
    const rig = kind === "wolf" ? buildWolf() : buildHumanoid(kind === "boss" ? 1.62 : 0.8, kind === "boss" ? armor : ember, kind === "boss" ? "mace" : "none", true);
    if (kind !== "wolf") addBar(rig, kind === "boss" ? 3.15 : 1.85);
    else addBar(rig, 1.35);
    castRig(rig);
    const tel = makeTel();
    const scale = hpMul();
    const actor: Actor = {
      kind,
      rig,
      x,
      z,
      yaw: Math.PI,
      hp: (kind === "boss" ? 520 : kind === "wolf" ? 86 : 62) * scale,
      hpMax: (kind === "boss" ? 520 : kind === "wolf" ? 86 : 62) * scale,
      radius: kind === "boss" ? 0.95 : kind === "wolf" ? 0.55 : 0.4,
      speed: (kind === "boss" ? 3.15 : kind === "wolf" ? 5.5 : 3.35) * (1 + (night - 1) * 0.04),
      dmg: (kind === "boss" ? 16 : kind === "wolf" ? 11 : 8) * dmgMul(),
      range: kind === "boss" ? 2.35 : kind === "wolf" ? 1.65 : 1.5,
      windup: kind === "boss" ? 0.55 : kind === "wolf" ? 0.32 : 0.52,
      recover: kind === "boss" ? 0.8 : kind === "wolf" ? 0.42 : 0.62,
      aggro: kind === "boss" ? 16 : kind === "wolf" ? 8.2 : 7.4,
      state: "idle",
      timer: 0,
      stun: 0,
      flash: 0,
      homeX: x,
      homeZ: z,
      wanderX: x,
      wanderZ: z,
      wanderT: 1 + Math.random(),
      alert: kind === "boss",
      tel,
      telR: kind === "boss" ? 2.4 : kind === "wolf" ? 1.7 : 1.5,
      pattern: 0,
      deadT: 0,
    };
    actor.hpMax = actor.hp;
    enemies.push(actor);
    return actor;
  }
  function clearEnemies() {
    for (const e of enemies) {
      dropRig(e.rig);
      e.tel.dispose(false, false);
    }
    enemies.length = 0;
  }
  function spawnCamp(which: number) {
    const imps = Math.min(4 + (which - 1), 8);
    const wolves = Math.min(2 + (which - 1), 5);
    campTotal = imps + wolves;
    campKilled = 0;
    for (let i = 0; i < imps; i++) {
      const ang = (i / imps) * Math.PI * 2 - Math.PI / 2;
      const rad = 3.5 + (i % 2) * 0.7;
      spawnEnemy("imp", Math.sin(ang) * rad, -3.2 + Math.cos(ang) * rad * 0.72);
    }
    for (let i = 0; i < wolves; i++) {
      const ang = (i / wolves) * Math.PI * 2;
      const rad = 5.4;
      spawnEnemy("wolf", Math.sin(ang) * rad * 0.95, -3.4 + Math.cos(ang) * rad * 0.62);
    }
  }
  function spawnBoss() {
    wantBoss = false;
    bossSpawned = true;
    fight = "boss";
    spawnEnemy("boss", 0, -6.6);
    toast("Страж Пепла");
    trauma = Math.min(1, trauma + 0.5);
    audio.play("skill");
    pushHud(true);
  }
  function applyKit(id: ClassId) {
    const kit = classById(id);
    classId = id;
    player.hpMax = kit.hp + (player.level - 1) * 12;
    player.mpMax = kit.mp + (player.level - 1) * 8;
    player.hp = player.hpMax;
    player.mp = player.mpMax;
    player.stamina = player.staminaMax;
  }
  function ensureRig(id: ClassId) {
    if (shown === id && playerRig) return;
    if (playerRig) dropRig(playerRig);
    shown = id;
    const kitMat = id === "bow" ? clothBow : id === "veil" ? clothMage : cloth;
    const weapon: Weapon = id === "bow" ? "bow" : id === "veil" ? "staff" : "sword";
    playerRig = buildHumanoid(1, kitMat, weapon, false);
    castRig(playerRig);
  }
  function placePlayer(where: "show" | "fight") {
    player.x = 0;
    player.z = where === "show" ? 5 : 15;
    player.yaw = 0;
    player.vx = 0;
    player.vz = 0;
    player.speed = 0;
  }
  function objective() {
    if (fight === "boss") return "Одолейте Стража Пепла";
    if (fight === "clear") return "Ночь пережита";
    return `Зачистите руины · ${campKilled}/${campTotal}`;
  }
  function pushHud(force: boolean) {
    if (!force) return;
    const kit = classById(classId);
    patchHud({
      screen: mode,
      ready: true,
      classId,
      hp: player.hp,
      hpMax: player.hpMax,
      mp: player.mp,
      mpMax: player.mpMax,
      stamina: player.stamina,
      staminaMax: player.staminaMax,
      level: player.level,
      xp: player.xp,
      xpNext: player.xpNext,
      gold,
      kills,
      night,
      time: runTime,
      potions: player.potions,
      potionCd: player.potionCd,
      skills: kit.skills.map((skill, i) => ({ cd: cds[i] ?? 0, max: skill.cd })),
      toast: toastText,
      combo: comboTimer > 0 ? comboStep : 0,
      objective: objective(),
      bestNight: loadSave().bestNight,
      shakeOn,
      muted,
      bossUp: fight === "boss",
    });
  }
  function tickEnemy(e: Actor, dt: number) {
    if (e.state === "dead") {
      e.deadT += dt;
      return;
    }
    e.flash = Math.max(0, e.flash - dt * 3);
    if (e.stun > 0) {
      e.stun -= dt;
      if (e.state === "windup") {
        e.state = "recover";
        e.timer = 0.35;
      }
      e.tel.setEnabled(false);
      return;
    }
    const dx = player.x - e.x;
    const dz = player.z - e.z;
    const dist = Math.hypot(dx, dz);
    if (dist < e.aggro) e.alert = true;
    if (e.state === "windup") {
      e.timer -= dt;
      if (dist > 0.05) e.yaw = yawFromDir(dx, dz);
      const k = 1 - Math.max(0, e.timer) / e.windup;
      e.tel.setEnabled(true);
      e.tel.position.set(e.x, 0.08, e.z);
      const slam = e.kind === "boss" && e.pattern % 2 === 1;
      const radius = slam ? 3.5 : e.telR;
      e.tel.scaling.set(Math.max(0.2, radius * k), Math.max(0.2, radius * k), 1);
      if (e.timer <= 0) {
        e.tel.setEnabled(false);
        if (slam) {
          if (dist < 3.5 + 0.4 && player.iframe <= 0) hurtPlayer(e.dmg * 1.35);
        } else if (dist < e.range + 0.35) hurtPlayer(e.dmg);
        e.state = "recover";
        e.timer = e.recover;
        e.pattern += 1;
      }
      return;
    }
    if (e.state === "recover") {
      e.timer -= dt;
      e.tel.setEnabled(false);
      if (e.timer <= 0) e.state = e.alert ? "chase" : "idle";
      return;
    }
    e.tel.setEnabled(false);
    const slamReady = e.kind === "boss" && e.pattern % 2 === 1;
    if (e.alert && dist < (slamReady ? 3.6 : e.range)) {
      e.state = "windup";
      const wind = e.kind === "boss" && e.pattern % 2 === 1 ? 0.78 : e.kind === "wolf" ? 0.32 : e.kind === "boss" ? 0.5 : 0.52;
      e.windup = wind;
      e.timer = wind;
      return;
    }
    let mx = 0;
    let mz = 0;
    if (e.alert && dist > 0.3) {
      mx = dx / dist;
      mz = dz / dist;
      e.state = "chase";
    } else {
      e.wanderT -= dt;
      if (e.wanderT <= 0) {
        e.wanderT = 1.8 + Math.random() * 2;
        const a = Math.random() * Math.PI * 2;
        e.wanderX = e.homeX + Math.cos(a) * 2.2;
        e.wanderZ = e.homeZ + Math.sin(a) * 2.2;
      }
      const wx = e.wanderX - e.x;
      const wz = e.wanderZ - e.z;
      const wl = Math.hypot(wx, wz);
      if (wl > 0.35) {
        mx = wx / wl;
        mz = wz / wl;
      }
      e.state = "idle";
    }
    const sp = e.state === "chase" ? e.speed : e.speed * 0.35;
    e.x += mx * sp * dt;
    e.z += mz * sp * dt;
    const c = collide(e.x, e.z, e.radius);
    e.x = c.x;
    e.z = c.z;
    if (mx || mz) e.yaw = yawFromDir(mx, mz);
  }
  function step(dt: number) {
    if (mode !== "play") return;
    runTime += dt;
    player.mp = Math.min(player.mpMax, player.mp + 7 * dt);
    if (act.k !== "dodge") player.stamina = Math.min(player.staminaMax, player.stamina + 20 * dt);
    player.iframe = Math.max(0, player.iframe - dt);
    player.potionCd = Math.max(0, player.potionCd - dt);
    dodgeCd = Math.max(0, dodgeCd - dt);
    manaT = Math.max(0, manaT - dt);
    comboTimer = Math.max(0, comboTimer - dt);
    if (comboTimer <= 0) comboStep = 0;
    for (let i = 0; i < 3; i++) cds[i] = Math.max(0, (cds[i] ?? 0) - dt);

    const kit = classById(classId);
    let ix = joyX - steerExtra;
    let iz = joyY;
    if (held("KeyA") || held("ArrowLeft")) ix -= 1;
    if (held("KeyD") || held("ArrowRight")) ix += 1;
    if (held("KeyW") || held("ArrowUp")) iz += 1;
    if (held("KeyS") || held("ArrowDown")) iz -= 1;
    const fx = -Math.sin(camYaw);
    const fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw);
    const rz = -Math.sin(camYaw);
    let wx = fx * iz + rx * ix;
    let wz = fz * iz + rz * ix;
    let wish = Math.hypot(wx, wz);
    if (wish > 1) {
      wx /= wish;
      wz /= wish;
      wish = 1;
    }

    if (skillQueued >= 0) {
      const index = skillQueued;
      skillQueued = -1;
      castSkill(index);
    }
    if (dodgeQueued) {
      dodgeQueued = false;
      tryDodge(wx, wz, wish);
    }
    if ((attackQueued || attackHeld) && act.k === "none") startBasic();
    attackQueued = false;

    tickAct(dt);
    if (mode !== "play") return;

    if (act.k === "dodge" || act.k === "charge") {
      const sp = act.k === "dodge" ? 16 : 18.5;
      player.vx = act.dx * sp;
      player.vz = act.dz * sp;
      player.speed = sp;
      player.yaw = yawFromDir(act.dx, act.dz);
    } else {
      let mul = 1;
      if (act.k === "swing" || act.k === "shot") mul = 0.45;
      else if (act.k === "whirl") mul = 0.35;
      else if (act.k === "slam") mul = 0;
      const target = wish > 0.08 ? kit.speed * mul * wish : 0;
      player.speed += (target - player.speed) * (1 - Math.exp(-12 * dt));
      if (wish > 0.08) {
        player.vx = (wx / Math.max(wish, 0.001)) * player.speed;
        player.vz = (wz / Math.max(wish, 0.001)) * player.speed;
        if (act.k !== "slam") {
          const face = yawFromDir(wx, wz);
          const diff = Math.atan2(Math.sin(face - player.yaw), Math.cos(face - player.yaw));
          player.yaw += diff * (1 - Math.exp(-14 * dt));
        }
      } else {
        player.vx *= Math.exp(-14 * dt);
        player.vz *= Math.exp(-14 * dt);
        player.speed = Math.hypot(player.vx, player.vz);
      }
    }

    player.x += player.vx * dt;
    player.z += player.vz * dt;
    const slid = collide(player.x, player.z, 0.42);
    player.x = slid.x;
    player.z = slid.z;

    for (const pool of [arrows, orbs]) {
      for (const p of pool) {
        if (!p.alive) continue;
        if (p.meteor) {
          p.delay -= dt;
          p.y = 0.45 + Math.max(0, p.delay) * 11;
          if (p.delay <= 0 && !p.boomed) {
            p.boomed = true;
            aoe(p.x, p.z, p.aoe, p.dmg);
            p.life = 0.16;
            burst(p.x, 0.5, p.z, 14);
            trauma = Math.min(1, trauma + 0.28);
          }
        } else {
          if (p.homing > 0) {
            const n = nearest(p.x, p.z, 14);
            if (n) {
              const dx = n.x - p.x;
              const dz = n.z - p.z;
              const len = Math.hypot(dx, dz) || 1;
              const sp = Math.hypot(p.vx, p.vz) || 12;
              const k = 1 - Math.exp(-p.homing * dt);
              p.vx += ((dx / len) * sp - p.vx) * k;
              p.vz += ((dz / len) * sp - p.vz) * k;
            }
          }
          p.x += p.vx * dt;
          p.z += p.vz * dt;
          for (const e of enemies) {
            if (e.state === "dead" || p.hit.includes(e)) continue;
            if (Math.hypot(e.x - p.x, e.z - p.z) <= e.radius + p.radius) {
              p.hit.push(e);
              damageEnemy(e, p.dmg, 0);
              if (!p.pierce) {
                p.life = 0;
                break;
              }
            }
          }
        }
        p.life -= dt;
        if (p.life <= 0 || Math.hypot(p.x, p.z) > ARENA + 6) {
          p.alive = false;
          p.mesh.setEnabled(false);
        }
        if (mode !== "play") return;
      }
    }

    for (const e of enemies) tickEnemy(e, dt);
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || e.state === "dead") continue;
      for (let j = i + 1; j < enemies.length; j++) {
        const o = enemies[j];
        if (!o || o.state === "dead") continue;
        const dx = e.x - o.x;
        const dz = e.z - o.z;
        const min = e.radius + o.radius + 0.12;
        const d = Math.hypot(dx, dz);
        if (d < min && d > 0.0001) {
          const push = (min - d) / d / 2;
          e.x += dx * push;
          e.z += dz * push;
          o.x -= dx * push;
          o.z -= dz * push;
        }
      }
    }
    if (act.k !== "dodge" && act.k !== "charge") {
      for (const e of enemies) {
        if (e.state === "dead") continue;
        const dx = player.x - e.x;
        const dz = player.z - e.z;
        const min = 0.32 + e.radius * 0.5;
        const d = Math.hypot(dx, dz);
        if (d < min && d > 0.0001) {
          player.x += (dx / d) * (min - d);
          player.z += (dz / d) * (min - d);
        }
      }
      const again = collide(player.x, player.z, 0.42);
      player.x = again.x;
      player.z = again.z;
    }

    if (wantBoss && mode === "play") spawnBoss();

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e && e.state === "dead" && e.deadT > 0.85) {
        dropRig(e.rig);
        e.tel.dispose(false, false);
        enemies.splice(i, 1);
      }
    }
  }

  function present(dt: number) {
    clock += dt;
    if (toastT > 0) {
      toastT -= dt;
      if (toastT <= 0) toastText = "";
    }
    trauma = Math.max(0, trauma - dt * 1.7);
    const shaking = shakeOn ? trauma * trauma : 0;
    const ox = (Math.sin(clock * 43) + Math.sin(clock * 71)) * 0.5 * shaking * 0.38;
    const oy = Math.sin(clock * 57) * shaking * 0.2;
    flame.scaling.y = 0.85 + Math.sin(clock * 15) * 0.2;
    flame.scaling.x = 1 + Math.sin(clock * 9) * 0.08;
    flame.scaling.z = flame.scaling.x;
    fireLight.intensity = 0.45 + Math.sin(clock * 12) * 0.12;
    if (userOrbit > 0) userOrbit = Math.max(0, userOrbit - dt);

    const moving = player.speed > 0.55 && mode === "play";
    const attacking = act.k === "swing" || act.k === "whirl" || act.k === "slam" || act.k === "charge";
    if (playerRig) {
      playerRig.root.position.set(player.x, 0, player.z);
      playerRig.root.rotation.y = player.yaw;
      const phase = moving ? clock * 9 : clock * 1.7;
      const amp = moving ? 0.7 : 0.07;
      playerRig.hipL.rotation.x = Math.sin(phase) * amp;
      playerRig.hipR.rotation.x = Math.sin(phase + Math.PI) * amp;
      playerRig.bob.position.y = Math.abs(Math.sin(phase)) * (moving ? 0.055 : 0.02);
      playerRig.bob.rotation.y = act.k === "whirl" ? clock * 16 : 0;
      playerRig.bob.rotation.x = act.k === "charge" ? 0.35 : 0;
      if (!attacking) {
        playerRig.armL.rotation.x = Math.sin(phase + Math.PI) * amp * 0.65;
        playerRig.armR.rotation.x = 0.2 + Math.sin(phase) * amp * 0.3;
        playerRig.weaponPivot.rotation.y = Math.sin(clock * 1.5) * 0.06;
        playerRig.weaponPivot.rotation.x = 0;
      } else {
        const p = 1 - act.t / Math.max(act.dur, 0.001);
        const sweep = Math.sin(Math.min(1, p) * Math.PI);
        playerRig.armR.rotation.x = -0.4 + sweep * 1.5;
        playerRig.weaponPivot.rotation.y = sweep * (act.k === "slam" ? 0.2 : 1.5);
        playerRig.weaponPivot.rotation.x = sweep * 0.6;
      }
      const f = 1 + Math.max(0, player.flash) * 0.08;
      playerRig.bob.scaling.set(f, (playerRig.sy / f) * (act.k === "dodge" ? 0.85 : 1), playerRig.sz * f);
      player.flash = Math.max(0, player.flash - dt * 2.4);
    }

    const showBars = mode === "play" || mode === "pause" || mode === "dead" || mode === "win";
    for (const e of enemies) {
      e.rig.root.position.set(e.x, e.state === "dead" ? -e.deadT * 1.6 : Math.sin(clock * 2 + e.homeX) * 0.02, e.z);
      e.rig.root.rotation.y = e.yaw;
      const chasing = e.state === "chase" || e.state === "windup";
      const phase = clock * (chasing ? 10 : 1.8) + e.homeX;
      const amp = chasing && e.state !== "windup" ? 0.65 : 0.05;
      e.rig.hipL.rotation.x = Math.sin(phase) * amp;
      e.rig.hipR.rotation.x = Math.sin(phase + Math.PI) * amp;
      e.rig.armL.rotation.x = Math.sin(phase + Math.PI) * amp * 0.8;
      e.rig.armR.rotation.x = e.state === "windup" ? -0.8 : Math.sin(phase) * amp * 0.8;
      e.rig.bob.position.y = Math.abs(Math.sin(phase)) * (chasing ? 0.04 : 0.015);
      const f = 1 + Math.max(0, e.flash) * 0.1;
      e.rig.bob.scaling.set(e.rig.sx * f, e.rig.sy / f, e.rig.sz * f);
      if (e.rig.barRoot && e.rig.barFill) {
        e.rig.barRoot.setEnabled(showBars && e.state !== "dead");
        const ratio = Math.max(0.001, e.hp / e.hpMax);
        e.rig.barFill.scaling.x = ratio;
        e.rig.barFill.position.x = -0.33 * (1 - ratio);
      }
    }

    const slashOn = mode === "play" && (act.k === "swing" || act.k === "whirl" || (act.k === "slam" && act.hit));
    slash.setEnabled(slashOn);
    if (slashOn) {
      const reach = act.k === "whirl" ? 1.3 : 1.15;
      slash.position.set(player.x - Math.sin(player.yaw) * reach, 1.05, player.z - Math.cos(player.yaw) * reach);
      slash.rotation.y = player.yaw + (act.k === "whirl" ? clock * 14 : 0);
      slash.scaling.set(act.k === "slam" ? 2.4 : act.k === "whirl" ? 2 : 1.3, 1, 1);
    }

    for (const pool of [arrows, orbs]) {
      for (const p of pool) {
        if (!p.alive) continue;
        p.mesh.position.set(p.x, p.y, p.z);
        if (!p.meteor) p.mesh.rotation.y = yawFromDir(p.vx, p.vz);
        if (!p.meteor && pool === arrows) p.mesh.rotation.x = -Math.PI / 2;
      }
    }

    if (mode === "title") {
      if (userOrbit <= 0 && !reduceMotion) camYaw += dt * 0.16;
      const dist = 16.5;
      const horiz = Math.cos(0.5) * dist;
      const height = Math.sin(0.5) * dist;
      desired.set(Math.sin(camYaw) * horiz, 1.2 + height, Math.cos(camYaw) * horiz);
      look.set(0, 1.35, 0.4);
    } else {
      const horiz = Math.cos(camPitch) * camDist;
      const height = Math.sin(camPitch) * camDist;
      desired.set(player.x + Math.sin(camYaw) * horiz, 0.55 + height, player.z + Math.cos(camYaw) * horiz);
      look.set(player.x + player.vx * 0.1, 1.3, player.z + player.vz * 0.1);
    }
    if (snapCam) {
      camera.position.copyFrom(desired);
      snapCam = false;
    } else {
      const k = 1 - Math.exp(-6.5 * dt);
      camera.position.x += (desired.x - camera.position.x) * k;
      camera.position.y += (desired.y - camera.position.y) * k;
      camera.position.z += (desired.z - camera.position.z) * k;
    }
    camera.position.x += ox;
    camera.position.y += oy;
    look.x += ox * 0.35;
    camera.setTarget(look);

    const low = player.hpMax > 0 && player.hp / player.hpMax < 0.3 && (mode === "play" || mode === "pause");
    vignette.style.opacity = String(Math.min(0.78, player.flash * 0.75 + (low ? 0.3 : 0)));

    if (mctx && (mode === "play" || mode === "pause")) {
      const w = mini.width;
      mctx.clearRect(0, 0, w, w);
      mctx.fillStyle = "rgba(12,10,8,0.55)";
      mctx.beginPath();
      mctx.arc(w / 2, w / 2, w / 2 - 2, 0, Math.PI * 2);
      mctx.fill();
      mctx.strokeStyle = "rgba(196,161,90,0.7)";
      mctx.stroke();
      const scale = (w / 2 - 10) / ARENA;
      const mapX = (x: number) => w / 2 + x * scale;
      const mapZ = (z: number) => w / 2 + z * scale;
      mctx.fillStyle = "#c4492c";
      for (const e of enemies) {
        if (e.state === "dead") continue;
        mctx.beginPath();
        mctx.arc(mapX(e.x), mapZ(e.z), e.kind === "boss" ? 5 : 3, 0, Math.PI * 2);
        mctx.fillStyle = e.kind === "boss" ? "#e6d3a1" : "#c4492c";
        mctx.fill();
      }
      mctx.save();
      mctx.translate(mapX(player.x), mapZ(player.z));
      mctx.rotate(-player.yaw);
      mctx.fillStyle = "#efe6d4";
      mctx.beginPath();
      mctx.moveTo(0, -7);
      mctx.lineTo(5, 6);
      mctx.lineTo(-5, 6);
      mctx.fill();
      mctx.restore();
    }

    hudAcc += dt;
    if (hudAcc >= 0.05 && mode !== "title") {
      hudAcc = 0;
      pushHud(true);
    }
  }

  function usePotion() {
    if (mode !== "play" || player.potions <= 0 || player.potionCd > 0 || player.hp <= 0) return;
    if (player.hp >= player.hpMax) return;
    player.potions -= 1;
    player.potionCd = 8;
    const heal = 46 + player.level * 4;
    player.hp = Math.min(player.hpMax, player.hp + heal);
    audio.play("potion");
    pops.push({ x: player.x, y: 1.9, z: player.z, text: "+" + heal, kind: "heal" });
    pushHud(true);
  }

  function freshRun(id: ClassId) {
    ensureRig(id);
    night = 1;
    gold = 0;
    kills = 0;
    runTime = 0;
    player.level = 1;
    player.xp = 0;
    player.xpNext = 46;
    applyKit(id);
    player.potions = 2;
    player.potionCd = 0;
    player.iframe = 1.15;
    cds[0] = 0;
    cds[1] = 0;
    cds[2] = 0;
    comboStep = 0;
    comboTimer = 0;
    clearAct();
    clearEnemies();
    bossSpawned = false;
    wantBoss = false;
    fight = "camp";
    spawnCamp(1);
    placePlayer("fight");
    camYaw = 0;
    camPitch = 0.48;
    camDist = 7.5;
    snapCam = true;
  }

  const api: GameApi = {
    preview: (id) => {
      if (mode !== "title") return;
      ensureRig(id);
      classId = id;
      placePlayer("show");
    },
    start: (id) => {
      audio.unlock();
      audio.play("click");
      freshRun(id);
      mode = "play";
      pushHud(true);
    },
    pause: () => {
      if (mode !== "play") return;
      mode = "pause";
      pushHud(true);
    },
    resume: () => {
      if (mode !== "pause") return;
      mode = "play";
      pushHud(true);
    },
    retry: () => {
      if (mode !== "dead") return;
      applyKit(classId);
      player.iframe = 1.2;
      player.potions = Math.max(player.potions, 1);
      cds[0] = 0;
      cds[1] = 0;
      cds[2] = 0;
      clearAct();
      clearEnemies();
      bossSpawned = false;
      wantBoss = false;
      fight = "camp";
      spawnCamp(night);
      placePlayer("fight");
      camYaw = 0;
      snapCam = true;
      mode = "play";
      audio.play("click");
      pushHud(true);
    },
    menu: () => {
      mode = "title";
      clearAct();
      clearEnemies();
      bossSpawned = false;
      wantBoss = false;
      fight = "camp";
      spawnCamp(1);
      ensureRig(classId);
      placePlayer("show");
      snapCam = true;
      toastText = "";
      pushHud(true);
      patchHud({ screen: "title", toast: "" });
    },
    nextNight: () => {
      if (mode !== "win") return;
      night += 1;
      applyKit(classId);
      player.iframe = 1.2;
      player.stamina = player.staminaMax;
      cds[0] = 0;
      cds[1] = 0;
      cds[2] = 0;
      clearAct();
      clearEnemies();
      bossSpawned = false;
      wantBoss = false;
      fight = "camp";
      spawnCamp(night);
      placePlayer("fight");
      camYaw = 0;
      snapCam = true;
      mode = "play";
      toast("Ночь " + night);
    },
    attackDown: () => {
      attackHeld = true;
      attackQueued = true;
    },
    attackUp: () => {
      attackHeld = false;
    },
    skill: (index) => {
      skillQueued = index;
    },
    dodge: () => {
      dodgeQueued = true;
    },
    potion: () => usePotion(),
    setJoy: (x, y) => {
      joyX = Math.max(-1, Math.min(1, x));
      joyY = Math.max(-1, Math.min(1, y));
    },
    toggleShake: () => {
      shakeOn = !shakeOn;
      patchHud({ shakeOn });
    },
    toggleMute: () => {
      muted = !muted;
      audio.setMuted(muted);
      patchHud({ muted });
    },
  };

  function onKeyDown(e: KeyboardEvent) {
    if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
    if (e.repeat) return;
    if (!injected) keys.add(e.code);
    if (e.code === "Escape") {
      if (mode === "play") api.pause();
      else if (mode === "pause") api.resume();
    }
    if (mode !== "play") return;
    if (e.code === "Space") dodgeQueued = true;
    if (e.code === "KeyQ") skillQueued = 0;
    if (e.code === "KeyE") skillQueued = 1;
    if (e.code === "KeyR") skillQueued = 2;
    if (e.code === "Digit1") usePotion();
    if (e.code === "KeyF") {
      attackHeld = true;
      attackQueued = true;
    }
  }
  function onKeyUp(e: KeyboardEvent) {
    keys.delete(e.code);
    if (e.code === "KeyF") attackHeld = false;
  }
  function onBlur() {
    keys.clear();
    attackHeld = false;
    joyX = 0;
    joyY = 0;
  }

  let dragging = false;
  let dragId = -1;
  let dragX = 0;
  let dragY = 0;
  let dragged = false;
  let lastX = 0;
  let lastY = 0;
  function onPointerDown(e: PointerEvent) {
    if (e.button === 2 || e.button === 1) {
      dragging = true;
      dragged = true;
      dragId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    if (e.button !== 0) return;
    dragging = true;
    dragged = false;
    dragId = e.pointerId;
    dragX = e.clientX;
    dragY = e.clientY;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
  }
  function onPointerMove(e: PointerEvent) {
    if (!dragging || e.pointerId !== dragId) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (!dragged && Math.hypot(e.clientX - dragX, e.clientY - dragY) > 7) dragged = true;
    if (dragged || e.pointerType !== "mouse") {
      camYaw -= dx * 0.005;
      camPitch = Math.max(0.22, Math.min(1.15, camPitch + dy * 0.004));
      userOrbit = 2.5;
    }
  }
  function onPointerUp(e: PointerEvent) {
    if (e.pointerId !== dragId) return;
    if (dragging && !dragged && e.button === 0 && mode === "play") attackQueued = true;
    dragging = false;
    dragId = -1;
  }
  function onWheel(e: WheelEvent) {
    e.preventDefault();
    camDist = Math.max(4.4, Math.min(13, camDist + e.deltaY * 0.006));
  }
  function onContext(e: Event) {
    e.preventDefault();
  }
  function onResize() {
    engine.resize();
  }

  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("keyup", onKeyUp, true);
  window.addEventListener("blur", onBlur);
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", onContext);
  window.addEventListener("resize", onResize);
  const ro = new ResizeObserver(onResize);
  ro.observe(canvas);

  scene.onAfterRenderObservable.add(() => {
    if (!pops.length) return;
    const rw = engine.getRenderWidth() || canvas.width || 1;
    const rh = engine.getRenderHeight() || canvas.height || 1;
    const vp = camera.viewport.toGlobal(rw, rh);
    const viewProj = scene.getTransformMatrix();
    const cw = canvas.clientWidth || rw;
    const ch = canvas.clientHeight || rh;
    for (const pop of pops) {
      tmp.set(pop.x, pop.y, pop.z);
      Vector3.ProjectToRef(tmp, ident, viewProj, vp, proj);
      if (proj.z < 0 || proj.z > 1) continue;
      const el = document.createElement("span");
      el.className = `dmg-pop dmg-${pop.kind}`;
      el.textContent = pop.text;
      el.style.left = `${(proj.x / rw) * cw}px`;
      el.style.top = `${(proj.y / rh) * ch}px`;
      fx.appendChild(el);
      window.setTimeout(() => el.remove(), 780);
    }
    pops.length = 0;
    while (fx.childElementCount > 24) fx.firstElementChild?.remove();
  });

  window.__controlsTest = {
    getYaw: () => player.yaw,
    getSpeed: () => Math.hypot(player.vx, player.vz),
    setKeys: (codes) => {
      injected = new Set(codes);
    },
    setSteer: (v) => {
      steerExtra = v;
    },
  };

  ensureRig("blade");
  placePlayer("show");
  spawnCamp(1);
  setGameApi(api);
  const best = loadSave().bestNight;
  patchHud({ ready: true, bestNight: best, screen: "title", classId: "blade" });
  window.__gameReady = true;

  scene.onBeforeRenderObservable.add(() => {
    const frameDt = Math.min(engine.getDeltaTime() / 1000, 0.05);
    if (mode === "play" && hitstop > 0) {
      hitstop = Math.max(0, hitstop - frameDt);
      present(frameDt);
      return;
    }
    if (mode === "play") {
      acc += frameDt;
      let guard = 0;
      while (acc >= STEP && guard++ < 5) {
        step(STEP);
        acc -= STEP;
      }
    }
    present(frameDt);
  });

  engine.runRenderLoop(() => scene.render());
  engine.resize();

  return () => {
    window.__gameReady = false;
    delete window.__controlsTest;
    setGameApi(null);
    window.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("keyup", onKeyUp, true);
    window.removeEventListener("blur", onBlur);
    window.removeEventListener("resize", onResize);
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("pointercancel", onPointerUp);
    canvas.removeEventListener("wheel", onWheel);
    canvas.removeEventListener("contextmenu", onContext);
    ro.disconnect();
    audio.dispose();
    scene.dispose();
    engine.dispose();
  };
}
