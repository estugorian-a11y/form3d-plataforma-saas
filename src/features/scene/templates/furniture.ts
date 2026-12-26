import { material } from "../materials/library";
import {
  bool,
  corners,
  footprint,
  num,
  spread,
  str,
  type MeshSpec,
  type PartSpec,
  type TemplateDef,
  type Vec3,
} from "./types";

const ARM_WIDTH: Record<string, number> = { none: 0, slim: 90, classic: 190, wide: 270 };

export const sofa: TemplateDef = {
  id: "sofa",
  name: "Sofa",
  noun: "sofa",
  kind: "product",
  industry: "Furniture",
  description: "Modular lounge sofa with interchangeable arms, legs and cushions.",
  params: [
    ...footprint([1200, 3400, 2280], [640, 1050, 790], [720, 1250, 960]),
    {
      type: "choice",
      key: "arms",
      label: "Armrests",
      default: "classic",
      options: [
        { value: "none", label: "None" },
        { value: "slim", label: "Slim" },
        { value: "classic", label: "Classic" },
        { value: "wide", label: "Wide" },
      ],
    },
    { type: "count", key: "seats", label: "Seat cushions", min: 1, max: 4, default: 2 },
    { type: "toggle", key: "backrest", label: "Backrest", default: true },
    {
      type: "toggle",
      key: "pillows",
      label: "Throw pillows",
      default: true,
      when: { param: { key: "backrest", in: [true] } },
    },
    {
      type: "choice",
      key: "legs",
      label: "Legs",
      default: "tapered",
      options: [
        { value: "tapered", label: "Tapered" },
        { value: "round", label: "Round" },
        { value: "sled", label: "Sled" },
        { value: "plinth", label: "Plinth" },
      ],
    },
  ],
  slots: [
    {
      key: "upholstery",
      label: "Upholstery",
      categories: [{ category: "leather" }, { category: "fabric" }],
      default: material("leather", "aniline", "Cognac"),
    },
    {
      key: "legs",
      label: "Legs",
      // A sled base is bent tube, so it only comes in metal.
      categories: [
        { category: "wood", when: { not: { param: { key: "legs", in: ["sled"] } } } },
        { category: "metal" },
      ],
      default: material("wood", "walnut", "Dark"),
    },
    {
      key: "accent",
      label: "Pillows",
      categories: [{ category: "fabric" }, { category: "leather" }],
      default: material("fabric", "boucle", "Chalk"),
      when: { param: { key: "pillows", in: [true] } },
    },
  ],
  build(p) {
    const [w, h, d] = [num(p, "width"), num(p, "height"), num(p, "depth")];
    const legStyle = str(p, "legs");
    const seats = num(p, "seats");
    const hasBack = bool(p, "backrest");
    const armW = Math.min(ARM_WIDTH[str(p, "arms")] ?? 0, w * 0.16);
    const legH = legStyle === "plinth" ? 45 : Math.min(150, h * 0.18);
    const seatTop = h * (hasBack ? 0.55 : 0.62);
    const baseH = (seatTop - legH) * 0.42;
    const cushionH = seatTop - legH - baseH;
    const inner = w - armW * 2;
    const backT = hasBack ? 150 : 0;
    const parts: PartSpec[] = [];

    parts.push({
      key: "frame",
      name: "Frame",
      meshes: [
        {
          slot: "upholstery",
          geometry: { type: "cushion", size: [inner + (armW ? 30 : 0), baseH, d - 30], radius: 22 },
          position: [0, legH + baseH / 2, -5],
        },
      ],
    });

    if (hasBack) {
      const backH = h - legH - 70;
      parts.push({
        key: "backrest",
        name: "Backrest",
        meshes: [
          {
            slot: "upholstery",
            geometry: { type: "cushion", size: [inner + (armW ? 30 : 0), backH, backT], radius: 45, crown: 6 },
            position: [0, legH + backH / 2, -d / 2 + backT / 2],
          },
        ],
      });
    }

    if (armW) {
      const armH = (str(p, "arms") === "wide" ? 0.6 : 0.68) * h - legH;
      parts.push({
        key: "armrests",
        name: "Armrests",
        meshes: [-1, 1].map<MeshSpec>((side) => ({
          slot: "upholstery",
          geometry: { type: "cushion", size: [armW, armH, d], radius: Math.min(armW * 0.36, 62), crown: armW * 0.05 },
          position: [side * (w / 2 - armW / 2), legH + armH / 2, 0],
        })),
      });
    }

    const cushionW = inner / seats;
    const cushionD = d - backT + 8;
    const cushions: MeshSpec[] = spread(seats, inner).map((x) => ({
      slot: "upholstery",
      geometry: { type: "cushion", size: [cushionW - 5, cushionH, cushionD], radius: 52, crown: 22 },
      position: [x, legH + baseH + cushionH / 2, backT / 2 + 2],
    }));
    if (hasBack) {
      const backCushionH = h - seatTop + 12;
      for (const x of spread(seats, inner)) {
        cushions.push({
          slot: "upholstery",
          geometry: { type: "cushion", size: [cushionW - 8, backCushionH, 185], radius: 68, crown: 30 },
          position: [x, seatTop + backCushionH / 2 - 8, -d / 2 + backT + 72],
          rotation: [-11, 0, 0],
        });
      }
    }
    parts.push({ key: "cushions", name: "Cushions", meshes: cushions });

    if (hasBack && bool(p, "pillows")) {
      const size = Math.min(430, (h - seatTop) * 1.12);
      const x = inner / 2 - size * 0.55;
      parts.push({
        key: "pillows",
        name: "Throw pillows",
        meshes: [-1, 1].map<MeshSpec>((side) => ({
          slot: "accent",
          geometry: { type: "cushion", size: [size, size, 90], radius: 42, crown: 44 },
          position: [side * x, seatTop + size * 0.47, -d / 2 + backT + 232],
          rotation: [-20, side * -14, side * -5],
        })),
      });
    }

    parts.push({ key: "legs", name: "Legs", meshes: sofaLegs(legStyle, w, d, legH) });
    return parts;
  },
};

function sofaLegs(style: string, w: number, d: number, legH: number): MeshSpec[] {
  if (style === "plinth") {
    return [{ slot: "legs", geometry: { type: "box", size: [w - 120, legH, d - 140], radius: 6 }, position: [0, legH / 2, 0] }];
  }
  if (style === "sled") {
    const x = w / 2 - 150;
    const z = d / 2 - 110;
    return [-1, 1].map<MeshSpec>((side) => ({
      slot: "legs",
      geometry: {
        type: "tube",
        radius: 11,
        closed: true,
        corner: 45,
        points: [
          [side * x, 11, -z],
          [side * x, 11, z],
          [side * x, legH + 4, z],
          [side * x, legH + 4, -z],
        ],
      },
    }));
  }
  const tapered = style === "tapered";
  return corners(w / 2 - 130, d / 2 - 110).map(([x, z]) => ({
    slot: "legs",
    geometry: { type: "cylinder", top: tapered ? 27 : 24, bottom: tapered ? 14 : 24, height: legH + 6, bevel: 2 },
    position: [x, legH / 2 + 2, z],
    rotation: tapered ? [Math.sign(z) * -9, 0, Math.sign(x) * 9] : undefined,
  }));
}

export const chair: TemplateDef = {
  id: "chair",
  name: "Dining chair",
  noun: "chair",
  kind: "product",
  industry: "Furniture",
  description: "Solid wood chair with a bent back, an upholstered seat and visible hardware.",
  params: [
    ...footprint([400, 640, 500], [700, 980, 800], [420, 620, 520]),
    { type: "length", key: "seatHeight", label: "Seat height", min: 400, max: 520, default: 455 },
    {
      type: "choice",
      key: "seat",
      label: "Seat",
      default: "upholstered",
      options: [
        { value: "upholstered", label: "Upholstered" },
        { value: "solid", label: "Solid" },
      ],
    },
    {
      type: "choice",
      key: "back",
      label: "Back",
      default: "panel",
      options: [
        { value: "panel", label: "Panel" },
        { value: "spindle", label: "Spindle" },
      ],
    },
    { type: "toggle", key: "arms", label: "Armrests", default: false },
  ],
  slots: [
    { key: "frame", label: "Frame", categories: [{ category: "wood" }, { category: "metal" }], default: material("wood", "oak", "Natural") },
    {
      key: "seat",
      label: "Seat",
      categories: [{ category: "fabric" }, { category: "leather" }],
      default: material("leather", "nappa", "Black"),
      when: { param: { key: "seat", in: ["upholstered"] } },
    },
    { key: "hardware", label: "Hardware", categories: [{ category: "metal" }], default: material("metal", "brass", "Aged") },
  ],
  build(p) {
    const [w, h, d] = [num(p, "width"), num(p, "height"), num(p, "depth")];
    const seatH = Math.min(num(p, "seatHeight"), h - 240);
    const upholstered = str(p, "seat") === "upholstered";
    const arms = bool(p, "arms");
    const x = w / 2 - 24;
    const zFront = d / 2 - 26;
    const zBack = -d / 2 + 34;
    const railY = seatH - 62;
    const parts: PartSpec[] = [];

    const frame: MeshSpec[] = [
      { slot: "frame", geometry: { type: "box", size: [w - 72, 50, 22], radius: 5 }, position: [0, railY, zFront] },
      { slot: "frame", geometry: { type: "box", size: [w - 72, 50, 22], radius: 5 }, position: [0, railY, zBack] },
      ...[-1, 1].map<MeshSpec>((side) => ({
        slot: "frame",
        geometry: { type: "box", size: [22, 50, zFront - zBack - 20], radius: 5 },
        position: [side * x, railY, (zFront + zBack) / 2],
      })),
    ];
    const armY = Math.min(seatH + 205, h - 60);
    if (arms) {
      for (const side of [-1, 1]) {
        frame.push(
          {
            slot: "frame",
            geometry: { type: "box", size: [44, 22, d - 80], radius: 10 },
            position: [side * (x + 4), armY, 4],
          },
          {
            slot: "frame",
            geometry: { type: "cylinder", top: 13, bottom: 15, height: armY - seatH + 40, bevel: 1 },
            position: [side * x, (armY + seatH - 40) / 2, zFront - 6],
          },
        );
      }
    }
    parts.push({ key: "frame", name: "Frame", meshes: frame });

    parts.push({
      key: "seat",
      name: "Seat",
      meshes: [
        upholstered
          ? {
              slot: "seat",
              geometry: { type: "cushion", size: [w - 10, 52, d - 34], radius: 22, crown: 12 },
              position: [0, seatH - 14, 10],
            }
          : {
              slot: "frame",
              geometry: { type: "cushion", size: [w - 6, 26, d - 30], radius: 11 },
              position: [0, seatH - 24, 10],
            },
      ],
    });

    const lean = 9;
    const postH = h - seatH + 90;
    const postTilt = (y: number) => zBack - Math.tan((lean * Math.PI) / 180) * (y - (seatH - 90));
    const back: MeshSpec[] = [-1, 1].map<MeshSpec>((side) => ({
      slot: "frame",
      geometry: { type: "cylinder", top: 12, bottom: 16, height: postH / Math.cos((lean * Math.PI) / 180), bevel: 4 },
      position: [side * x, seatH - 90 + postH / 2, postTilt(seatH - 90 + postH / 2)],
      rotation: [-lean, 0, 0],
    }));
    const panelY = h - 78;
    if (str(p, "back") === "panel") {
      back.push({
        slot: "frame",
        geometry: { type: "cushion", size: [w - 34, 128, 18], radius: 8, bend: -34 },
        position: [0, panelY, postTilt(panelY) + 16],
        rotation: [-lean, 0, 0],
      });
    } else {
      back.push({
        slot: "frame",
        geometry: { type: "cushion", size: [w - 30, 46, 22], radius: 10, bend: -26 },
        position: [0, h - 34, postTilt(h - 34) + 10],
        rotation: [-lean, 0, 0],
      });
      const count = Math.max(4, Math.round((w - 90) / 62));
      const spindleH = h - 40 - (seatH - 40);
      for (const sx of spread(count, w - 90)) {
        const curve = -26 * (1 - (2 * sx) ** 2 / (w - 30) ** 2);
        back.push({
          slot: "frame",
          geometry: { type: "cylinder", top: 6, bottom: 7.5, height: spindleH, segments: 14 },
          position: [sx, seatH - 40 + spindleH / 2, postTilt(seatH - 40 + spindleH / 2) + 10 + curve * 0.4],
          rotation: [-lean + 1.5, 0, 0],
        });
      }
    }
    parts.push({ key: "back", name: "Back", meshes: back });

    const legH = seatH - 40;
    parts.push({
      key: "legs",
      name: "Legs",
      meshes: [
        [-x, zFront],
        [x, zFront],
        [-x, zBack],
        [x, zBack],
      ].map(([lx, lz]) => ({
        slot: "frame",
        geometry: { type: "cylinder", top: 18, bottom: 11, height: legH, bevel: 2 },
        position: [lx! + Math.sign(lx!) * 5, legH / 2, lz! + Math.sign(lz!) * 8],
        rotation: [Math.sign(lz!) * -2.4, 0, Math.sign(lx!) * 1.6],
      })),
    });

    const screwRows = str(p, "back") === "panel" ? [panelY - 32, panelY + 32] : [h - 34];
    parts.push({
      key: "screws",
      name: "Screws",
      meshes: [-1, 1].flatMap((side) =>
        screwRows.map<MeshSpec>((y) => ({
          slot: "hardware",
          geometry: { type: "cylinder", top: 5.5, bottom: 5.5, height: 6, segments: 20, bevel: 1.5 },
          position: [side * x, y, postTilt(y) - 14],
          rotation: [90 - lean, 0, 0],
        })),
      ),
    });
    return parts;
  },
};

export const table: TemplateDef = {
  id: "table",
  name: "Table",
  noun: "table",
  kind: "product",
  industry: "Furniture",
  description: "Dining, meeting or side table with a choice of top shape and base.",
  params: [
    ...footprint([500, 3200, 2000], [380, 1100, 740], [500, 1400, 950]),
    {
      type: "choice",
      key: "shape",
      label: "Top shape",
      default: "rounded",
      options: [
        { value: "straight", label: "Straight" },
        { value: "rounded", label: "Rounded" },
        { value: "oval", label: "Oval" },
      ],
    },
    { type: "length", key: "thickness", label: "Top thickness", min: 12, max: 60, default: 28 },
    {
      type: "choice",
      key: "base",
      label: "Base",
      default: "legs",
      options: [
        { value: "legs", label: "Four legs", when: { not: { param: { key: "shape", in: ["oval"] } } } },
        { value: "trestle", label: "Trestle" },
        { value: "pedestal", label: "Pedestal" },
      ],
    },
  ],
  slots: [
    {
      key: "top",
      label: "Top",
      categories: [{ category: "wood" }, { category: "stone" }, { category: "glass" }],
      default: material("wood", "walnut", "Natural"),
    },
    {
      key: "base",
      label: "Base",
      categories: [
        { category: "wood", when: { not: { param: { key: "base", in: ["pedestal"] } } } },
        { category: "metal" },
      ],
      default: material("metal", "powder", "Black"),
    },
  ],
  build(p) {
    const [w, h, d] = [num(p, "width"), num(p, "height"), num(p, "depth")];
    const t = num(p, "thickness");
    const shape = str(p, "shape");
    const base = str(p, "base");
    const under = h - t;
    const top: PartSpec = {
      key: "top",
      name: "Top",
      meshes: [
        {
          slot: "top",
          geometry: {
            type: "slab",
            shape: shape === "oval" ? "ellipse" : "rect",
            size: [w, t, d],
            corner: shape === "rounded" ? Math.min(w, d) * 0.16 : 6,
            bevel: Math.min(4, t / 5),
          },
          position: [0, under, 0],
        },
      ],
    };

    let meshes: MeshSpec[];
    if (base === "legs") {
      const inset = shape === "rounded" ? Math.min(w, d) * 0.12 : 60;
      meshes = corners(w / 2 - inset, d / 2 - inset).map(([x, z]) => ({
        slot: "base",
        geometry: { type: "cylinder", top: 30, bottom: 19, height: under, bevel: 2 },
        position: [x, under / 2, z],
        rotation: [Math.sign(z) * -3, 0, Math.sign(x) * 3],
      }));
      const [rx, rz] = [w - inset * 2 - 40, d - inset * 2 - 40];
      for (const side of [-1, 1]) {
        meshes.push(
          { slot: "base", geometry: { type: "box", size: [rx, 60, 20], radius: 4 }, position: [0, under - 31, side * (d / 2 - inset)] },
          { slot: "base", geometry: { type: "box", size: [20, 60, rz], radius: 4 }, position: [side * (w / 2 - inset), under - 31, 0] },
        );
      }
    } else if (base === "trestle") {
      const x = w * 0.28;
      const halfTop = d * 0.2;
      const halfFoot = d * 0.36;
      meshes = [-1, 1].flatMap((side) => [
        ...[-1, 1].map<MeshSpec>((dir) => {
          const run = halfFoot - halfTop;
          const angle = (Math.atan2(run, under) * 180) / Math.PI;
          return {
            slot: "base",
            geometry: { type: "box", size: [46, Math.hypot(run, under) - 6, 34], radius: 5 },
            position: [side * x, under / 2, dir * (halfTop + run / 2)],
            rotation: [-dir * angle, 0, 0],
          };
        }),
        { slot: "base", geometry: { type: "box", size: [54, 34, halfTop * 2 + 60], radius: 5 }, position: [side * x, under - 17, 0] },
        { slot: "base", geometry: { type: "box", size: [30, 34, d * 0.56], radius: 5 }, position: [side * x, under * 0.3, 0] },
      ]);
      meshes.push({ slot: "base", geometry: { type: "box", size: [x * 2, 40, 24], radius: 5 }, position: [0, under * 0.3, 0] });
    } else {
      const columns = w > 1700 ? [-w * 0.25, w * 0.25] : [0];
      const foot = Math.min(d * 0.34, 320);
      meshes = columns.map((x) => ({
        slot: "base",
        geometry: {
          type: "lathe",
          profile: [
            [0, 0],
            [foot, 0],
            [foot, 9],
            [foot * 0.86, 18],
            [foot * 0.4, 46],
            [foot * 0.2, 120],
            [foot * 0.16, under * 0.5],
            [foot * 0.2, under - 90],
            [foot * 0.42, under - 14],
            [foot * 0.52, under],
            [0, under],
          ],
        },
        position: [x, 0, 0],
      }));
    }
    return [top, { key: "base", name: "Base", meshes }];
  },
};

export const shelving: TemplateDef = {
  id: "shelving",
  name: "Shelving system",
  noun: "shelving unit",
  kind: "product",
  industry: "Furniture",
  description: "Modular storage. Columns and rows adapt to the overall size.",
  params: [
    ...footprint([400, 3000, 1600], [400, 2400, 1280], [240, 620, 360]),
    { type: "count", key: "columns", label: "Columns", min: 1, max: 6, default: 3 },
    { type: "count", key: "rows", label: "Rows", min: 1, max: 7, default: 3 },
    { type: "count", key: "doorRows", label: "Rows with doors", min: 0, max: 7, default: 1 },
    { type: "toggle", key: "backPanel", label: "Back panel", default: true },
    {
      type: "choice",
      key: "feet",
      label: "Feet",
      default: "legs",
      options: [
        { value: "none", label: "None" },
        { value: "legs", label: "Legs" },
        { value: "plinth", label: "Plinth" },
      ],
    },
  ],
  slots: [
    { key: "carcass", label: "Carcass", categories: [{ category: "wood" }, { category: "plastic" }], default: material("wood", "ash", "Natural") },
    {
      key: "doors",
      label: "Doors",
      categories: [{ category: "wood" }, { category: "plastic" }, { category: "glass" }],
      default: material("plastic", "matte", "Petrol"),
      when: { not: { param: { key: "doorRows", in: [0] } } },
    },
    { key: "hardware", label: "Hardware", categories: [{ category: "metal" }], default: material("metal", "powder", "Black") },
  ],
  build(p) {
    const [w, h, d] = [num(p, "width"), num(p, "height"), num(p, "depth")];
    const columns = num(p, "columns");
    const rows = num(p, "rows");
    const doorRows = Math.min(num(p, "doorRows"), rows);
    const feet = str(p, "feet");
    const footH = feet === "legs" ? 120 : feet === "plinth" ? 60 : 0;
    const t = 20;
    const bodyH = h - footH;
    const innerW = w - t * 2;
    const innerH = bodyH - t * 2;
    const cellW = (innerW - t * (columns - 1)) / columns;
    const cellH = (innerH - t * (rows - 1)) / rows;
    const mid = footH + bodyH / 2;
    const panel = (size: Vec3, position: Vec3, slot = "carcass"): MeshSpec => ({ slot, geometry: { type: "box", size, radius: 1.5 }, position });
    const parts: PartSpec[] = [
      {
        key: "carcass",
        name: "Carcass",
        meshes: [
          panel([w, t, d], [0, footH + t / 2, 0]),
          panel([w, t, d], [0, h - t / 2, 0]),
          panel([t, innerH, d], [-w / 2 + t / 2, mid, 0]),
          panel([t, innerH, d], [w / 2 - t / 2, mid, 0]),
        ],
      },
    ];
    const cellX = (c: number) => -innerW / 2 + cellW / 2 + c * (cellW + t);
    const cellY = (r: number) => footH + t + cellH / 2 + r * (cellH + t);

    const shelves: MeshSpec[] = [];
    for (let r = 1; r < rows; r++) shelves.push(panel([innerW, t, d - 14], [0, footH + t + r * (cellH + t) - t / 2, -4]));
    for (let c = 1; c < columns; c++) {
      for (let r = 0; r < rows; r++) {
        shelves.push(panel([t, cellH, d - 14], [-innerW / 2 + c * (cellW + t) - t / 2, cellY(r), -4]));
      }
    }
    if (shelves.length) parts.push({ key: "shelves", name: "Shelves", meshes: shelves });
    if (bool(p, "backPanel")) {
      parts.push({ key: "back", name: "Back panel", meshes: [panel([w - 8, bodyH - 8, 6], [0, mid, -d / 2 + 4])] });
    }

    if (doorRows) {
      const doors: MeshSpec[] = [];
      const handles: MeshSpec[] = [];
      for (let r = 0; r < doorRows; r++) {
        for (let c = 0; c < columns; c++) {
          doors.push(panel([cellW - 4, cellH - 4, 18], [cellX(c), cellY(r), d / 2 - 12], "doors"));
          handles.push({
            slot: "hardware",
            geometry: { type: "cylinder", top: 5, bottom: 5, height: Math.min(140, cellH * 0.4), segments: 16, bevel: 1 },
            position: [cellX(c) + cellW / 2 - 34, cellY(r) + cellH * 0.16, d / 2 + 14],
          });
        }
      }
      parts.push({ key: "doors", name: "Doors", meshes: doors }, { key: "handles", name: "Handles", meshes: handles });
    }

    if (feet === "legs") {
      parts.push({
        key: "feet",
        name: "Feet",
        meshes: corners(w / 2 - 50, d / 2 - 45).map(([x, z]) => ({
          slot: "hardware",
          geometry: { type: "cylinder", top: 14, bottom: 9, height: footH, segments: 24, bevel: 1 },
          position: [x, footH / 2, z],
        })),
      });
    } else if (feet === "plinth") {
      parts.push({ key: "feet", name: "Plinth", meshes: [panel([w - 60, footH, d - 60], [0, footH / 2, -10], "hardware")] });
    }
    return parts;
  },
};

export const lamp: TemplateDef = {
  id: "lamp",
  name: "Floor lamp",
  noun: "lamp",
  kind: "product",
  industry: "Furniture",
  description: "Arched reading lamp with a weighted base and three shade profiles.",
  params: [
    ...footprint([320, 1000, 660], [420, 1900, 1420], [240, 560, 420]),
    {
      type: "choice",
      key: "shade",
      label: "Shade",
      default: "dome",
      options: [
        { value: "dome", label: "Dome" },
        { value: "cone", label: "Cone" },
        { value: "cylinder", label: "Cylinder" },
      ],
    },
    {
      type: "choice",
      key: "stem",
      label: "Stem",
      default: "arc",
      options: [
        { value: "arc", label: "Arc" },
        { value: "straight", label: "Straight" },
      ],
    },
  ],
  slots: [
    { key: "shade", label: "Shade", categories: [{ category: "metal" }, { category: "plastic" }, { category: "fabric" }], default: material("metal", "powder", "Black") },
    { key: "stem", label: "Stem", categories: [{ category: "metal" }], default: material("metal", "brass", "Polished") },
    { key: "base", label: "Base", categories: [{ category: "stone" }, { category: "metal" }], default: material("stone", "marble", "White") },
    { key: "bulb", label: "Bulb", categories: [{ category: "glass" }], default: material("glass", "frosted", "Frosted") },
  ],
  build(p) {
    const [w, h, d] = [num(p, "width"), num(p, "height"), num(p, "depth")];
    const baseR = d * 0.36;
    const arc = str(p, "stem") === "arc";
    const shadeR = Math.min(d / 2, w * 0.36, h * 0.2);
    const shadeH = shadeR * 1.05;
    const xBase = arc ? -w / 2 + baseR : 0;
    const xShade = arc ? w / 2 - shadeR : 0;
    const neck = arc ? h - shadeH - 80 : h - shadeH;
    const wall = 4;
    const style = str(p, "shade");
    const outer: [number, number][] =
      style === "dome"
        ? Array.from({ length: 13 }, (_, i) => {
            const a = (i / 12) * (Math.PI / 2);
            return [Math.max(12, shadeR * Math.cos(a)), shadeH * Math.sin(a)];
          })
        : style === "cone"
          ? [[shadeR, 0], [shadeR * 0.99, 6], [shadeR * 0.3, shadeH * 0.96], [shadeR * 0.24, shadeH], [12, shadeH]]
          : [[shadeR * 0.8, 0], [shadeR * 0.8, shadeH - 6], [shadeR * 0.77, shadeH], [12, shadeH]];
    const inner = outer.map<[number, number]>(([r, y]) => [Math.max(10, r - wall), Math.max(0, y - wall)]).reverse();

    return [
      {
        key: "base",
        name: "Base",
        meshes: [{ slot: "base", geometry: { type: "cylinder", top: baseR, bottom: baseR, height: 32, segments: 72, bevel: 4 }, position: [xBase, 16, 0] }],
      },
      {
        key: "stem",
        name: "Stem",
        meshes: [
          {
            slot: "stem",
            geometry: arc
              ? {
                  type: "tube",
                  radius: 7.5,
                  corner: Math.min(260, (xShade - xBase) * 0.48),
                  points: [
                    [xBase, 28, 0],
                    [xBase, h - 8, 0],
                    [xShade, h - 8, 0],
                    [xShade, neck + shadeH - 4, 0],
                  ],
                }
              : { type: "tube", radius: 7.5, points: [[0, 28, 0], [0, neck + shadeH - 6, 0]] },
          },
        ],
      },
      {
        key: "shade",
        name: "Shade",
        meshes: [{ slot: "shade", geometry: { type: "lathe", profile: [...outer, ...inner, outer[0]!] }, position: [xShade, neck, 0] }],
      },
      {
        key: "bulb",
        name: "Bulb",
        meshes: [{ slot: "bulb", geometry: { type: "sphere", radius: shadeR * 0.3 }, position: [xShade, neck + shadeH * 0.3, 0] }],
      },
    ];
  },
};
