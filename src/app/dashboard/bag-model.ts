import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { BagClub } from "./bag-clubs";

function surface(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  draw(ctx);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

// A small studio reflection for shafts and polished heads. It stays camera-relative
// while the bag turns and needs neither a remote environment nor a lighting pass.
function metal(colour: string) {
  return new T.MeshMatcapMaterial({
    color: colour,
    matcap: surface(128, 128, (ctx) => {
      const bands = ctx.createLinearGradient(25, 0, 100, 122);
      [
        "#283734",
        "#a9bdc6",
        "#fff",
        "#e7eff0",
        "#fff",
        "#b5cad4",
        "#40514f",
        "#94a4a3",
        "#fff",
        "#677879",
        "#2d4440",
      ].forEach((tone, i) => bands.addColorStop(i / 10, tone));
      ctx.fillStyle = bands;
      ctx.fillRect(0, 0, 128, 128);
      const rim = ctx.createRadialGradient(64, 64, 32, 64, 64, 64);
      rim.addColorStop(0, "#ffffff00");
      rim.addColorStop(0.8, "#09161133");
      rim.addColorStop(0.95, "#ffffffd9");
      rim.addColorStop(1, "#122d25");
      ctx.fillStyle = rim;
      ctx.fillRect(0, 0, 128, 128);
    }),
  });
}
function leather(colour: string) {
  return new T.MeshPhongMaterial({ color: colour, shininess: 25, specular: 0x323932 });
}
function materials() {
  return {
    pine: leather("#175442"),
    deep: leather("#092b25"),
    black: leather("#111a1c"),
    cream: leather("#ece6cc"),
    steel: metal("#eef5ff"),
    gold: metal("#ffbc55"),
    graphite: metal("#4b5a64"),
    selected: new T.MeshBasicMaterial({ color: "#ffc557" }),
  };
}
type Palette = ReturnType<typeof materials>;

function add(parent: T.Object3D, geo: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geo, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function box(
  parent: T.Object3D,
  material: T.Material,
  w: number,
  h: number,
  d: number,
  r: number,
  x: number,
  y: number,
  z: number,
) {
  return add(parent, new RoundedBoxGeometry(w, h, d, 2, r), material, x, y, z);
}
function tube(
  parent: T.Object3D,
  material: T.Material,
  width: number,
  points: number[][],
  closed = false,
) {
  const curve = new T.CatmullRomCurve3(
    points.map((p) => new T.Vector3(...p)),
    closed,
  );
  return add(parent, new T.TubeGeometry(curve, points.length * 5, width, 6, closed), material);
}

function pockets(parent: T.Group, m: Palette) {
  for (const side of [-1, 1]) {
    const pocket = new T.Group();
    parent.add(pocket);
    pocket.rotation.y = side * 1.32;
    box(pocket, m.deep, 0.84, 2.72, 0.47, 0.22, 0, 1.65, 0.63);
    box(pocket, m.pine, 0.81, 2.66, 0.46, 0.21, 0, 1.65, 0.67);
    tube(pocket, m.cream, 0.014, [
      [-0.28, 0.54, 0.86],
      [-0.34, 1.28, 0.86],
      [-0.34, 2.55, 0.86],
      [-0.23, 2.88, 0.85],
      [0.23, 2.88, 0.85],
      [0.34, 2.55, 0.86],
      [0.34, 1.28, 0.86],
      [0.28, 0.54, 0.86],
    ]);
    tube(pocket, m.black, 0.026, [
      [-0.22, 0.89, 0.9],
      [-0.22, 1.52, 0.9],
      [0.18, 2.42, 0.9],
      [0.19, 2.66, 0.9],
    ]);
    box(pocket, m.gold, 0.066, 0.18, 0.043, 0.02, 0.18, 2.53, 0.94).rotation.z = -0.23;
    box(pocket, m.black, 0.5, 0.31, 0.18, 0.08, 0, 3.52, 0.7);
    box(pocket, m.gold, 0.37, 0.19, 0.06, 0.025, 0, 3.52, 0.79);
    box(pocket, m.black, 0.28, 0.14, 0.06, 0.025, 0, 3.52, 0.81);
  }
  // Two front pouches, a zip pull, contrasting piping and embroidered crest.
  box(parent, m.deep, 1.06, 1.35, 0.55, 0.22, 0, 1.01, 0.68);
  box(parent, m.pine, 1.01, 1.27, 0.49, 0.21, 0, 1, 0.74);
  tube(parent, m.black, 0.023, [
    [-0.48, 0.95, 0.83],
    [-0.43, 1.36, 0.91],
    [-0.28, 1.5, 0.95],
    [0.28, 1.5, 0.95],
    [0.43, 1.36, 0.91],
    [0.48, 0.95, 0.83],
  ]);
  box(parent, m.gold, 0.07, 0.2, 0.045, 0.02, 0.36, 1.36, 0.97).rotation.z = 0.16;
  box(parent, m.cream, 0.86, 0.5, 0.18, 0.09, 0, 0.91, 0.94);
  box(parent, m.deep, 0.86, 1.46, 0.38, 0.18, 0, 2.43, 0.64);
  const crest = surface(256, 512, (ctx) => {
    ctx.fillStyle = "#0e372d";
    ctx.fillRect(0, 0, 256, 512);
    ctx.strokeStyle = "#e3dac1";
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.strokeRect(8, 9, 240, 494);
    ctx.setLineDash([]);
    ctx.strokeStyle = "#edc16f";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(128, 130, 77, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(107, 174);
    ctx.lineTo(123, 82);
    ctx.stroke();
    ctx.fillStyle = "#f8be55";
    ctx.beginPath();
    ctx.moveTo(122, 78);
    ctx.lineTo(182, 99);
    ctx.lineTo(117, 118);
    ctx.fill();
    ctx.fillStyle = "#fff7df";
    ctx.textAlign = "center";
    ctx.font = "bold 114px Arial";
    ctx.fillText("LM", 128, 344);
    ctx.font = "bold 27px Arial";
    ctx.fillText("WORLD TOUR", 128, 397);
  });
  add(
    parent,
    new T.PlaneGeometry(0.61, 1.13),
    new T.MeshBasicMaterial({ map: crest }),
    0,
    2.44,
    0.834,
  );
  // Padded shoulder strap on the back, with two brass anchor rings.
  tube(parent, m.deep, 0.095, [
    [0, 3.58, -0.67],
    [0, 3.33, -1.03],
    [0, 2.49, -1.22],
    [0, 1.41, -1.1],
    [0, 0.51, -0.67],
  ]);
  box(parent, m.pine, 0.39, 1.27, 0.23, 0.11, 0, 2.38, -1.19);
  box(parent, m.cream, 0.09, 1.13, 0.02, 0.01, 0, 2.38, -1.31);
  for (const y of [0.52, 3.57])
    add(parent, new T.TorusGeometry(0.13, 0.034, 6, 20), m.gold, 0, y, -0.72);
}

function bagBody(m: Palette) {
  const body = new T.Group();
  add(body, new T.CylinderGeometry(0.715, 0.655, 3.53, 48), m.pine, 0, 1.99);
  for (const [r, y, h, material] of [
    [0.72, 0.16, 0.28, m.black],
    [0.735, 0.31, 0.065, m.gold],
    [0.73, 3.46, 0.27, m.deep],
    [0.79, 3.78, 0.34, m.cream],
    [0.76, 3.96, 0.06, m.black],
  ] as const)
    add(body, new T.CylinderGeometry(r, r, h, 48), material, 0, y);
  for (const [radius, thickness, y, material] of [
    [0.68, 0.046, 0.07, m.graphite],
    [0.69, 0.042, 0.37, m.deep],
    [0.724, 0.024, 3.37, m.cream],
    [0.77, 0.04, 3.62, m.gold],
    [0.76, 0.055, 3.93, m.deep],
    [0.719, 0.067, 4, m.pine],
  ] as const)
    add(body, new T.TorusGeometry(radius, thickness, 8, 54), material, 0, y).rotation.x =
      Math.PI / 2;
  for (const x of [-0.25, 0.25]) {
    box(body, m.deep, 0.078, 0.09, 1.36, 0.034, x, 4.015, 0);
    box(body, m.deep, 1.36, 0.085, 0.078, 0.034, 0, 4.015, x);
  }
  pockets(body, m);
  return body;
}

function clubHead(kind: string, m: Palette) {
  const head = new T.Group();
  const wood = ["driver", "wood", "hybrid"].includes(kind);
  const face = wood ? m.graphite : m.steel;
  add(head, new T.CylinderGeometry(0.044, 0.03, 0.25, 10), face, 0, -0.042);
  if (wood) {
    const shell = add(head, new T.SphereGeometry(1, 24, 14), m.black, 0.22, 0.08, 0);
    shell.scale.set(0.32, 0.205, 0.29);
    const sole = add(head, new T.SphereGeometry(1, 24, 12), m.graphite, 0.23, 0.148, 0);
    sole.scale.set(0.308, 0.16, 0.27);
    box(head, m.steel, 0.48, 0.225, 0.09, 0.04, 0.21, 0.065, 0.215).rotation.x = -0.18;
    tube(head, m.gold, 0.011, [
      [-0.045, 0.2, 0],
      [0.04, 0.265, 0.063],
      [0.31, 0.302, 0.02],
      [0.502, 0.216, 0],
    ]);
    if (kind !== "driver") head.scale.setScalar(kind === "wood" ? 0.86 : 0.72);
  } else if (kind === "putter") {
    box(head, m.graphite, 0.63, 0.16, 0.29, 0.042, 0.23, 0.055, 0);
    box(head, m.cream, 0.49, 0.12, 0.03, 0.014, 0.23, 0.055, 0.147);
    box(head, m.gold, 0.02, 0.022, 0.23, 0.006, 0.23, 0.136, 0);
  } else {
    const outline = new T.Shape();
    outline.moveTo(-0.02, -0.055);
    outline.lineTo(0.36, -0.11);
    outline.quadraticCurveTo(0.46, -0.11, 0.47, 0.045);
    outline.quadraticCurveTo(0.48, 0.176, 0.37, 0.18);
    outline.lineTo(0.05, 0.152);
    outline.quadraticCurveTo(-0.035, 0.15, -0.02, -0.055);
    const blade = add(
      head,
      new T.ExtrudeGeometry(outline, {
        depth: 0.068,
        bevelSegments: 2,
        bevelSize: 0.022,
        bevelThickness: 0.025,
        curveSegments: 5,
      }),
      m.steel,
      0,
      0,
      -0.037,
    );
    blade.rotation.x = 0.33;
    box(head, m.graphite, 0.327, 0.111, 0.037, 0.018, 0.229, 0.04, -0.066).rotation.x = 0.33;
    box(head, m.steel, 0.29, 0.031, 0.039, 0.014, 0.229, 0.032, -0.086);
    for (const y of [-0.025, 0.028, 0.081])
      box(head, m.graphite, 0.32, 0.009, 0.012, 0.003, 0.237, y, 0.059 + y * 0.34);
  }
  return head;
}

export function createBagModel(clubs: BagClub[]) {
  const m = materials(),
    body = bagBody(m);
  const rack = clubs.map((club, index) => {
    const group = new T.Group();
    body.add(group);
    // Spread the longer woods behind the irons and wedges. Two rings
    // keep heads separate as a full fourteen-club bag rotates.
    const inner = index >= 10;
    const count = inner ? clubs.length - 10 : Math.min(10, clubs.length);
    const angle =
      ((inner ? index - 10 + 0.5 : index) * Math.PI * 2) / count + (count === 1 ? 0 : 0.24);
    const length =
      club.kind === "driver"
        ? 2.13
        : club.kind === "wood"
          ? 1.92
          : club.kind === "hybrid"
            ? 1.69
            : 1.54 - index * 0.051;
    const radius = inner ? 0.22 : count < 4 ? 0.38 : 0.54;
    group.rotation.y = angle;
    group.position.set(Math.sin(angle) * radius, 3.93, Math.cos(angle) * radius);
    const shaft = new T.Group();
    shaft.rotation.x = inner ? 0.19 : count < 5 ? 0.32 : 0.42;
    group.add(shaft);
    const head = clubHead(club.kind, m);
    head.position.y = length;
    head.rotation.y = index % 2 === 0 ? -0.2 : 0.14;
    const dark = ["driver", "wood", "hybrid"].includes(club.kind);
    add(
      shaft,
      new T.CylinderGeometry(0.023, 0.032, length + 0.9, 10),
      dark ? m.graphite : m.steel,
      0,
      length / 2 - 0.45,
    );
    add(shaft, new T.CylinderGeometry(0.039, 0.03, 0.13, 10), m.black, 0, length - 0.19);
    const band = add(
      shaft,
      new T.CylinderGeometry(0.038, 0.038, 0.067, 10),
      m.gold,
      0,
      length - 0.278,
    );
    shaft.add(head);
    const tip = new T.Object3D();
    tip.position.set(0.22, 0.09, 0);
    head.add(tip);
    return { group, band, tip, angle };
  });
  return { body, rack, materials: m };
}
