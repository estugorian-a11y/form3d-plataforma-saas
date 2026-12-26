import { material } from "../materials/library";
import { bool, corners, footprint, length, num, spread, str, type MeshSpec, type PartSpec, type TemplateDef } from "./types";

export const speaker: TemplateDef = {
  id: "speaker",
  name: "Wireless speaker",
  noun: "speaker",
  kind: "product",
  industry: "Electronics",
  description: "Tabletop speaker with a removable grille and a machined volume dial.",
  params: [
    ...footprint([120, 520, 300], [90, 420, 170], [80, 300, 140]),
    { type: "toggle", key: "grille", label: "Grille", default: true },
    { type: "count", key: "drivers", label: "Drivers", min: 1, max: 3, default: 2, when: { param: { key: "grille", in: [false] } } },
    { type: "toggle", key: "handle", label: "Carry handle", default: true },
  ],
  slots: [
    { key: "body", label: "Enclosure", categories: [{ category: "wood" }, { category: "plastic" }, { category: "leather" }], default: material("wood", "walnut", "Natural") },
    { key: "grille", label: "Grille", categories: [{ category: "fabric" }, { category: "metal" }], default: material("fabric", "wool", "Stone"), when: { param: { key: "grille", in: [true] } } },
    { key: "trim", label: "Trim", categories: [{ category: "metal" }], default: material("metal", "aluminium", "Champagne") },
    { key: "driver", label: "Driver cones", categories: [{ category: "rubber" }], default: material("rubber", "rubber", "Black"), when: { param: { key: "grille", in: [false] } } },
  ],
  build(p) {
    const [w, h, d] = [num(p, "width"), num(p, "height"), num(p, "depth")];
    const feet = 6;
    const handle = bool(p, "handle") ? 34 : 0;
    const bodyH = h - feet - handle;
    const mid = feet + bodyH / 2;
    const r = Math.min(26, bodyH * 0.16);
    const parts: PartSpec[] = [
      { key: "enclosure", name: "Enclosure", meshes: [{ slot: "body", geometry: { type: "box", size: [w, bodyH, d - 8], radius: r }, position: [0, mid, -4] }] },
    ];
    if (bool(p, "grille")) {
      parts.push({
        key: "grille",
        name: "Grille",
        meshes: [
          { slot: "grille", geometry: { type: "cushion", size: [w - 26, bodyH - 26, 18], radius: 8, crown: 3 }, position: [0, mid, d / 2 - 9] },
        ],
      });
    } else {
      const count = num(p, "drivers");
      const radius = Math.min((w - 40) / count / 2 - 6, bodyH / 2 - 16);
      parts.push({
        key: "drivers",
        name: "Drivers",
        meshes: spread(count, w - 30).flatMap<MeshSpec>((x) => [
          { slot: "trim", geometry: { type: "torus", radius, tube: 2.6 }, position: [x, mid, d / 2 - 8] },
          {
            slot: "driver",
            geometry: { type: "lathe", profile: [[radius, 0], [radius * 0.97, 6], [radius * 0.88, 9], [radius * 0.78, 6], [radius * 0.3, 1], [radius * 0.26, 5], [radius * 0.12, 7.5], [0, 8]] },
            position: [x, mid, d / 2 - 8.5],
            rotation: [90, 0, 0],
          },
        ]),
      });
    }
    parts.push({
      key: "dial",
      name: "Volume dial",
      meshes: [
        { slot: "trim", geometry: { type: "cylinder", top: 15, bottom: 15.5, height: 11, segments: 64, bevel: 1.2 }, position: [w / 2 - 46, feet + bodyH + 5, -4] },
        { slot: "trim", geometry: { type: "cylinder", top: 5, bottom: 5, height: 5, segments: 32, bevel: 1 }, position: [w / 2 - 84, feet + bodyH + 2, -4] },
      ],
    });
    if (handle) {
      parts.push({
        key: "handle",
        name: "Handle",
        meshes: [
          {
            slot: "trim",
            geometry: { type: "tube", radius: 4, corner: 22, points: [[-w * 0.36, mid + bodyH * 0.3, -d / 2 - 1], [-w * 0.36, h - 4, -d / 2 + 6], [w * 0.36, h - 4, -d / 2 + 6], [w * 0.36, mid + bodyH * 0.3, -d / 2 - 1]] },
          },
        ],
      });
    }
    parts.push({
      key: "feet",
      name: "Feet",
      meshes: corners(w / 2 - 34, d / 2 - 30).map(([x, z]) => ({
        slot: "trim",
        geometry: { type: "cylinder", top: 9, bottom: 8, height: feet + 2, segments: 24 },
        position: [x, (feet + 2) / 2, z - 4],
      })),
    });
    return parts;
  },
};

export const bottle: TemplateDef = {
  id: "bottle",
  name: "Cosmetics bottle",
  noun: "bottle",
  kind: "product",
  industry: "Consumer products",
  description: "Refillable bottle with a choice of closures and a wraparound label.",
  params: [
    length("width", "Diameter", 28, 110, 62, 0),
    length("height", "Height", 70, 280, 168, 1),
    {
      type: "choice",
      key: "closure",
      label: "Closure",
      default: "pump",
      options: [
        { value: "cap", label: "Cap" },
        { value: "dropper", label: "Dropper" },
        { value: "pump", label: "Pump" },
      ],
    },
    { type: "choice", key: "shoulder", label: "Shoulder", default: "round", options: [{ value: "round", label: "Round" }, { value: "square", label: "Square" }] },
    { type: "toggle", key: "label", label: "Label", default: true },
  ],
  slots: [
    { key: "body", label: "Bottle", categories: [{ category: "glass" }, { category: "plastic" }], default: material("glass", "tinted", "Amber") },
    { key: "closure", label: "Closure", categories: [{ category: "plastic" }, { category: "metal" }, { category: "wood", when: { param: { key: "closure", in: ["cap"] } } }], default: material("plastic", "matte", "Black") },
    { key: "label", label: "Label", categories: [{ category: "plastic" }], default: material("plastic", "matte", "White"), when: { param: { key: "label", in: [true] } } },
  ],
  build(p) {
    const r = num(p, "width") / 2;
    const h = num(p, "height");
    const closure = str(p, "closure");
    const topH = closure === "cap" ? h * 0.18 : h * 0.3;
    const bodyH = h - topH;
    const neckR = Math.max(9, r * 0.4);
    const sh = Math.min(str(p, "shoulder") === "round" ? r * 0.8 : r * 0.28, bodyH * 0.35);
    const shoulder = Array.from({ length: 9 }, (_, i): [number, number] => {
      const a = (i / 8) * (Math.PI / 2);
      return [neckR + (r - neckR) * Math.cos(a), bodyH - 8 - sh + sh * Math.sin(a)];
    });
    const parts: PartSpec[] = [
      {
        key: "body",
        name: "Bottle",
        meshes: [
          { slot: "body", geometry: { type: "lathe", profile: [[0, 2], [r * 0.7, 2], [r * 0.82, 0], [r * 0.95, 1.4], [r, 5], ...shoulder, [neckR, bodyH], [0, bodyH]] } },
        ],
      },
    ];
    if (bool(p, "label")) {
      const usable = bodyH - sh - 16;
      const lh = usable * 0.66;
      parts.push({
        key: "label",
        name: "Label",
        meshes: [{ slot: "label", geometry: { type: "lathe", profile: [[r + 0.05, 0], [r + 0.35, 0.2], [r + 0.35, lh - 0.2], [r + 0.05, lh]] }, position: [0, 8 + (usable - lh) / 2, 0] }],
      });
    }
    const collarR = neckR * 1.28;
    const collar: MeshSpec = { slot: "closure", geometry: { type: "cylinder", top: collarR, bottom: collarR, height: topH * 0.36, segments: 64, bevel: 0.8 }, position: [0, bodyH + topH * 0.18 - 2, 0] };
    let meshes: MeshSpec[];
    if (closure === "cap") {
      meshes = [{ slot: "closure", geometry: { type: "cylinder", top: collarR * 1.05, bottom: collarR * 1.05, height: topH, segments: 72, bevel: 1.6 }, position: [0, bodyH + topH / 2, 0] }];
    } else if (closure === "dropper") {
      const bulb = topH * 0.66;
      meshes = [
        collar,
        { slot: "closure", geometry: { type: "lathe", profile: [[collarR * 0.72, 0], [collarR * 0.7, bulb * 0.12], [collarR * 0.58, bulb * 0.25], [collarR * 0.64, bulb * 0.55], [collarR * 0.56, bulb * 0.82], [collarR * 0.34, bulb * 0.96], [0, bulb]] }, position: [0, bodyH + topH * 0.34, 0] },
      ];
    } else {
      const head = h - topH * 0.17;
      meshes = [
        collar,
        { slot: "closure", geometry: { type: "cylinder", top: neckR * 0.3, bottom: neckR * 0.3, height: topH * 0.5, segments: 32 }, position: [0, bodyH + topH * 0.55, 0] },
        { slot: "closure", geometry: { type: "cylinder", top: neckR * 0.86, bottom: neckR * 0.92, height: topH * 0.3, segments: 48, bevel: 1 }, position: [0, head - topH * 0.0, 0] },
        { slot: "closure", geometry: { type: "tube", radius: neckR * 0.27, corner: 5, points: [[0, head + topH * 0.03, 0], [0, head + topH * 0.03, r * 1.05], [0, head - topH * 0.12, r * 1.16]] } },
      ];
    }
    parts.push({ key: "closure", name: "Closure", meshes });
    return parts;
  },
};

export const wheel: TemplateDef = {
  id: "wheel",
  name: "Alloy wheel",
  noun: "wheel",
  kind: "product",
  industry: "Automotive",
  description: "Forged wheel with adjustable spoke count, width and tyre profile.",
  params: [
    length("width", "Overall diameter", 480, 860, 660, 0),
    length("depth", "Wheel width", 140, 340, 225, 2),
    length("profile", "Tyre sidewall", 50, 160, 92),
    { type: "count", key: "spokes", label: "Spokes", min: 5, max: 14, default: 7 },
    { type: "choice", key: "style", label: "Spoke style", default: "split", options: [{ value: "blade", label: "Blade" }, { value: "split", label: "Split" }] },
    { type: "toggle", key: "tyre", label: "Tyre", default: true },
  ],
  slots: [
    { key: "face", label: "Spokes", categories: [{ category: "metal" }], default: material("metal", "aluminium", "Silver") },
    { key: "barrel", label: "Barrel", categories: [{ category: "metal" }], default: material("metal", "steel", "Gunmetal") },
    { key: "tyre", label: "Tyre", categories: [{ category: "rubber" }], default: material("rubber", "rubber", "Black"), when: { param: { key: "tyre", in: [true] } } },
    { key: "cap", label: "Centre cap", categories: [{ category: "metal" }, { category: "plastic" }], default: material("plastic", "gloss", "Black") },
  ],
  build(p) {
    const R = num(p, "width") / 2;
    const w = num(p, "depth");
    const sidewall = Math.min(num(p, "profile"), R * 0.42);
    const rim = R - sidewall;
    const half = w / 2;
    const spokes = num(p, "spokes");
    const split = str(p, "style") === "split";
    // Built facing +Z, then lifted so the tyre rests on the ground.
    const lay = { position: [0, R, 0] as [number, number, number], rotation: [90, 0, 0] as [number, number, number] };
    const parts: PartSpec[] = [];
    if (bool(p, "tyre")) {
      const bulge = half + 7;
      parts.push({
        key: "tyre",
        name: "Tyre",
        meshes: [
          {
            slot: "tyre",
            geometry: {
              type: "lathe",
              profile: [
                [rim - 4, -half + 8], [rim + 8, -bulge + 6], [rim + sidewall * 0.45, -bulge], [R - 14, -half + 2], [R - 3, -half + 18],
                [R, -half * 0.55], [R - 5, -half * 0.52], [R - 5, -half * 0.46], [R, -half * 0.43],
                [R, -5], [R - 5, -4], [R - 5, 4], [R, 5],
                [R, half * 0.43], [R - 5, half * 0.46], [R - 5, half * 0.52], [R, half * 0.55],
                [R - 3, half - 18], [R - 14, half - 2], [rim + sidewall * 0.45, bulge], [rim + 8, bulge - 6], [rim - 4, half - 8],
              ],
            },
            ...lay,
          },
        ],
      });
    }
    parts.push({
      key: "barrel",
      name: "Barrel",
      meshes: [
        {
          slot: "barrel",
          geometry: {
            type: "lathe",
            profile: [
              [rim + 6, half], [rim - 2, half + 1], [rim - 9, half - 8], [rim - 15, half - 30], [rim * 0.86, half * 0.2], [rim * 0.86, -half * 0.4], [rim - 14, -half + 24], [rim + 4, -half],
              [rim + 4, -half + 5], [rim - 6, -half + 27], [rim * 0.89, -half * 0.4], [rim * 0.89, half * 0.2], [rim - 6, half - 26], [rim + 6, half - 6], [rim + 6, half],
            ],
          },
          ...lay,
        },
      ],
    });
    const face = half - 34;
    const inner = rim * 0.2;
    const outer = rim - 16;
    const blades: MeshSpec[] = [];
    for (let i = 0; i < spokes; i++) {
      const angle = (i / spokes) * 360 + 90;
      const offsets = split ? [-1, 1] : [0];
      for (const side of offsets) {
        const wide = rim * (split ? 0.042 : 0.08);
        blades.push({
          slot: "face",
          geometry: { type: "extrude", points: [[inner * 0.6, -wide * 1.35], [outer, -wide], [outer, wide], [inner * 0.6, wide * 1.35]], depth: 26, bevel: 5 },
          position: [0, R, face - 14],
          rotation: [0, 0, angle + (side * 360) / spokes / (split ? 6.4 : 1)],
        });
      }
    }
    parts.push({ key: "spokes", name: "Spokes", meshes: blades });
    parts.push({
      key: "ring",
      name: "Outer ring",
      meshes: [
        {
          slot: "face",
          geometry: { type: "lathe", profile: [[rim - 30, -8], [rim - 32, 0], [rim - 28, 9], [rim - 16, 13], [rim - 10, 13], [rim - 10, -8], [rim - 30, -8]] },
          position: [0, R, face + 2],
          rotation: [90, 0, 0],
        },
      ],
    });
    const nuts = 5;
    parts.push({
      key: "hub",
      name: "Hub",
      meshes: [
        { slot: "face", geometry: { type: "cylinder", top: inner, bottom: inner * 1.15, height: 40, segments: 72, bevel: 4 }, position: [0, R, face], rotation: [90, 0, 0] },
        ...Array.from({ length: nuts }, (_, i): MeshSpec => {
          const a = (i / nuts) * Math.PI * 2;
          return { slot: "barrel", geometry: { type: "cylinder", top: 7.5, bottom: 7.5, height: 8, segments: 6, bevel: 1 }, position: [Math.cos(a) * inner * 0.72, R + Math.sin(a) * inner * 0.72, face + 21], rotation: [90, 0, 0] };
        }),
      ],
    });
    parts.push({
      key: "cap",
      name: "Centre cap",
      meshes: [{ slot: "cap", geometry: { type: "cylinder", top: inner * 0.44, bottom: inner * 0.48, height: 14, segments: 48, bevel: 2.5 }, position: [0, R, face + 23], rotation: [90, 0, 0] }],
    });
    return parts;
  },
};

export const windowUnit: TemplateDef = {
  id: "window",
  name: "Casement window",
  noun: "window",
  kind: "product",
  industry: "Architecture",
  description: "Made-to-measure window with configurable panes, glazing bars and sill.",
  params: [
    length("width", "Width", 400, 3200, 1400, 0),
    length("height", "Height", 400, 2600, 1300, 1),
    length("depth", "Frame depth", 60, 180, 92),
    { type: "count", key: "panes", label: "Panes", min: 1, max: 4, default: 2 },
    { type: "count", key: "bars", label: "Glazing bars per pane", min: 0, max: 4, default: 1 },
    length("profile", "Frame profile", 38, 110, 62),
    { type: "toggle", key: "sill", label: "Sill", default: true },
  ],
  slots: [
    { key: "frame", label: "Frame", categories: [{ category: "wood" }, { category: "metal" }, { category: "plastic" }], default: material("wood", "oak", "Natural") },
    { key: "glazing", label: "Glazing", categories: [{ category: "glass" }], default: material("glass", "clear", "Clear") },
    { key: "hardware", label: "Hardware", categories: [{ category: "metal" }], default: material("metal", "powder", "Black") },
  ],
  build(p) {
    const [w, h, d] = [num(p, "width"), num(p, "height"), num(p, "depth")];
    const f = Math.min(num(p, "profile"), w / 8);
    const panes = num(p, "panes");
    const bars = num(p, "bars");
    const sillH = bool(p, "sill") ? 30 : 0;
    const H = h - sillH;
    const mid = sillH + H / 2;
    const bar = (size: [number, number, number], position: [number, number, number], radius = 3): MeshSpec => ({ slot: "frame", geometry: { type: "box", size, radius }, position });
    const innerW = w - f * 2;
    const innerH = H - f * 2;
    const sashW = innerW / panes;
    const s = f * 0.72;
    const sashes: MeshSpec[] = [];
    const glazing: MeshSpec[] = [];
    const glazingBars: MeshSpec[] = [];
    const handles: MeshSpec[] = [];
    spread(panes, innerW).forEach((x, i) => {
      const sw = sashW - 5;
      const sh = innerH - 5;
      sashes.push(
        bar([sw, s, d * 0.62], [x, mid + sh / 2 - s / 2, d * 0.08]),
        bar([sw, s, d * 0.62], [x, mid - sh / 2 + s / 2, d * 0.08]),
        bar([s, sh - s * 2, d * 0.62], [x - sw / 2 + s / 2, mid, d * 0.08]),
        bar([s, sh - s * 2, d * 0.62], [x + sw / 2 - s / 2, mid, d * 0.08]),
      );
      const [gw, gh] = [sw - s * 2, sh - s * 2];
      glazing.push({ slot: "glazing", geometry: { type: "box", size: [gw + 8, gh + 8, 20] }, position: [x, mid, d * 0.08] });
      for (let b = 1; b <= bars; b++) glazingBars.push(bar([gw, 20, 34], [x, mid - gh / 2 + (gh / (bars + 1)) * b, d * 0.08], 4));
      const hx = x + (i % 2 === 0 ? 1 : -1) * (sw / 2 - s / 2);
      handles.push(
        { slot: "hardware", geometry: { type: "box", size: [22, 62, 8], radius: 3 }, position: [hx, mid - 40, d * 0.4 + 3] },
        { slot: "hardware", geometry: { type: "tube", radius: 6, corner: 9, points: [[hx, mid - 34, d * 0.4 + 5], [hx, mid - 34, d * 0.4 + 34], [hx, mid - 134, d * 0.4 + 34]] } },
      );
    });
    const parts: PartSpec[] = [
      {
        key: "frame",
        name: "Outer frame",
        meshes: [
          bar([w, f, d], [0, sillH + H - f / 2, 0]),
          bar([w, f, d], [0, sillH + f / 2, 0]),
          bar([f, innerH, d], [-w / 2 + f / 2, mid, 0]),
          bar([f, innerH, d], [w / 2 - f / 2, mid, 0]),
        ],
      },
      { key: "sashes", name: "Sashes", meshes: sashes },
      { key: "glazing", name: "Glazing", meshes: glazing },
    ];
    if (glazingBars.length) parts.push({ key: "bars", name: "Glazing bars", meshes: glazingBars });
    parts.push({ key: "handles", name: "Handles", meshes: handles });
    if (sillH) parts.push({ key: "sill", name: "Sill", meshes: [bar([w + 80, sillH, d + 70], [0, sillH / 2, 24], 6)] });
    return parts;
  },
};

export const watch: TemplateDef = {
  id: "watch",
  name: "Wristwatch",
  noun: "watch",
  kind: "product",
  industry: "Fashion",
  description: "Three-hand watch with interchangeable straps, dials and case finishes.",
  params: [
    length("width", "Case diameter", 30, 46, 39, 0),
    length("thickness", "Case thickness", 6, 13, 8.6),
    length("strapWidth", "Strap width", 14, 24, 20),
    { type: "choice", key: "markers", label: "Hour markers", default: "baton", options: [{ value: "baton", label: "Baton" }, { value: "dot", label: "Dot" }] },
    { type: "toggle", key: "seconds", label: "Seconds hand", default: true },
  ],
  slots: [
    { key: "case", label: "Case", categories: [{ category: "metal" }], default: material("metal", "steel", "Steel") },
    { key: "dial", label: "Dial", categories: [{ category: "plastic" }, { category: "stone" }], default: material("plastic", "gloss", "Petrol") },
    { key: "strap", label: "Strap", categories: [{ category: "leather" }, { category: "rubber" }, { category: "fabric" }], default: { ...material("leather", "aniline", "Cognac"), textureScale: 0.35 } },
    { key: "crystal", label: "Crystal", categories: [{ category: "glass" }], default: material("glass", "clear", "Clear") },
  ],
  build(p) {
    const r = num(p, "width") / 2;
    const t = num(p, "thickness");
    const sw = Math.min(num(p, "strapWidth"), r * 1.3);
    // Displayed upright on its closed strap, tilted back as on a stand.
    const drop = r * 2.35;
    const tilt: [number, number, number] = [90 - 24, 0, 0];
    const cy = drop + r * 0.7;
    const cz = r * 0.62;
    const rad = ((90 - 24) * Math.PI) / 180;
    /** Case-local coordinates (x right, u up the dial, n out of the dial) to model space. */
    const at = (x: number, u: number, n: number): [number, number, number] => [x, cy + u * Math.sin(rad) + n * Math.cos(rad), cz - u * Math.cos(rad) + n * Math.sin(rad)];
    const hand = (lengthMm: number, widthMm: number, angle: number, n: number): MeshSpec => {
      const a = (angle * Math.PI) / 180;
      return {
        slot: "case",
        geometry: { type: "extrude", points: [[-widthMm / 2, -lengthMm * 0.14], [widthMm / 2, -lengthMm * 0.14], [widthMm * 0.32, lengthMm], [-widthMm * 0.32, lengthMm]], depth: 0.25, bevel: 0.06 },
        position: at(0, 0, n),
        rotation: [90 - 24 - 90, 0, (-a * 180) / Math.PI],
      };
    };
    const markers: MeshSpec[] = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      const rr = r * 0.74;
      const major = i % 3 === 0;
      return {
        slot: "case",
        geometry:
          str(p, "markers") === "dot"
            ? { type: "cylinder", top: major ? 0.95 : 0.6, bottom: major ? 0.95 : 0.6, height: 0.4, segments: 24 }
            : { type: "extrude", points: [[-(major ? 0.65 : 0.38), -r * 0.075], [major ? 0.65 : 0.38, -r * 0.075], [major ? 0.65 : 0.38, r * 0.075], [-(major ? 0.65 : 0.38), r * 0.075]], depth: 0.3, bevel: 0.08 },
        position: at(Math.sin(a) * rr, Math.cos(a) * rr, t / 2 - 1.1),
        rotation: str(p, "markers") === "dot" ? tilt : [-24, 0, (-a * 180) / Math.PI],
      };
    });

    // Side profile of the closed strap as [z, y], from each lug round to the buckle.
    const strapPath = (dir: 1 | -1): [number, number][] => {
      const [, y0, z0] = at(0, dir * (r + 0.6), -1.2);
      const [, y1, z1] = at(0, dir * (r * 1.28), -1.8);
      return dir === 1
        ? [[z0, y0], [z1, y1], [z1 - r * 0.62, y1 - r * 0.08], [-r * 1.32, r * 3.2], [-r * 1.5, r * 2], [-r * 1.14, r * 0.78], [-r * 0.36, 3.9]]
        : [[z0, y0], [z1, y1], [z1 - r * 0.02, r * 1.2], [z1 - r * 0.32, r * 0.5], [r * 0.2, 1.5], [-r * 0.55, 1.4]];
    };

    const parts: PartSpec[] = [
      {
        key: "case",
        name: "Case",
        meshes: [
          {
            slot: "case",
            geometry: { type: "lathe", profile: [[0, -t / 2], [r * 0.86, -t / 2], [r * 0.95, -t / 2 + 0.9], [r, -t / 2 + 2], [r, t / 2 - 2.2], [r * 0.985, t / 2 - 1.6], [r * 0.95, t / 2 - 0.2], [r * 0.9, t / 2], [r * 0.87, t / 2 - 0.3], [r * 0.86, t / 2 - 1.5], [0, t / 2 - 1.5]] },
            position: at(0, 0, 0),
            rotation: tilt,
          },
          ...[-1, 1].flatMap((dir) =>
            [-1, 1].map<MeshSpec>((side) => ({
              slot: "case",
              geometry: { type: "box", size: [2.6, 7.5, t * 0.46], radius: 0.9 },
              position: at(side * (sw / 2 + 1.7), dir * (r * 0.92 + 1), -1.1),
              rotation: [-24, 0, 0],
            })),
          ),
        ],
      },
      { key: "crown", name: "Crown", meshes: [{ slot: "case", geometry: { type: "cylinder", top: 2.6, bottom: 2.6, height: 3.4, segments: 28, bevel: 0.4 }, position: at(r + 1.6, 0, 0), rotation: [0, 0, 90] }] },
      {
        key: "dial",
        name: "Dial",
        meshes: [{ slot: "dial", geometry: { type: "cylinder", top: r * 0.86, bottom: r * 0.86, height: 0.5, segments: 96 }, position: at(0, 0, t / 2 - 1.4), rotation: tilt }],
      },
      { key: "markers", name: "Hour markers", meshes: markers },
      {
        key: "hands",
        name: "Hands",
        meshes: [
          hand(r * 0.46, 1.9, 304, t / 2 - 0.95),
          hand(r * 0.68, 1.4, 48, t / 2 - 0.6),
          ...(bool(p, "seconds") ? [hand(r * 0.74, 0.5, 170, t / 2 - 0.3)] : []),
          { slot: "case", geometry: { type: "cylinder", top: 1.2, bottom: 1.2, height: 1.3, segments: 28, bevel: 0.2 }, position: at(0, 0, t / 2 - 0.5), rotation: tilt } as MeshSpec,
        ],
      },
      { key: "crystal", name: "Crystal", meshes: [{ slot: "crystal", geometry: { type: "lathe", profile: [[r * 0.87, -0.3], [r * 0.8, 0.2], [r * 0.5, 0.65], [0, 0.85]] }, position: at(0, 0, t / 2 + 0.1), rotation: tilt }] },
      {
        key: "strap",
        name: "Strap",
        meshes: ([1, -1] as const).map<MeshSpec>((dir) => ({ slot: "strap", geometry: { type: "strap", path: strapPath(dir), widths: [sw, sw * 0.82], thickness: 2.4 } })),
      },
    ];
    return parts;
  },
};
