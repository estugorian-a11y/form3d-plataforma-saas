"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Grid, Html, Line, TransformControls } from "@react-three/drei";
import { Box3, BufferAttribute, BufferGeometry, Color, Group, LineBasicMaterial, LineSegments, Matrix4, Object3D, Vector3 } from "three";
import { bakeScale, getDimensions } from "../scene/document/dimensions";
import { findObject, isLocked, topLevelIds, updatePart } from "../scene/document/operations";
import type { SceneDocument } from "../scene/document/schema";
import { fromMatrix } from "../scene/document/transform";
import { measure } from "../scene/render/bounds";
import type { PartUserData } from "../scene/render/objects";
import type { Vec3 } from "../scene/templates/types";
import { formatLength, type LengthUnit } from "../scene/units";
import { useEditor, useEditorContext } from "./context";

const MARK = "#0e8595";
const helper = { helper: true };

function findPart(node: Object3D | undefined, key: string): Object3D | undefined {
  let found: Object3D | undefined;
  node?.traverse((child) => {
    if (!found && (child.userData as Partial<PartUserData>).partKey === key) found = child;
  });
  return found;
}

/** The scene nodes behind the current selection. Looked up on use, because React may replace them. */
function useSelectedNodes(): () => Object3D[] {
  const { store, viewport } = useEditorContext();
  return () => {
    const { selection, document } = store.getState();
    if (selection.part) {
      const part = findPart(viewport.current?.getNode(selection.part.objectId), selection.part.key);
      return part ? [part] : [];
    }
    return topLevelIds(document, selection.objectIds).flatMap((id) => viewport.current?.getNode(id) ?? []);
  };
}

// ───────────── Selection ─────────────

/** Corner brackets around the selection, like the crop marks on a drawing. */
export function SelectionOutline() {
  const nodes = useSelectedNodes();
  const invalidate = useThree((state) => state.invalidate);
  const selection = useEditor((state) => state.selection);
  const document = useEditor((state) => state.document);
  const lines = useMemo(() => {
    const geometry = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(8 * 3 * 2 * 3), 3));
    const material = new LineBasicMaterial({ color: MARK, depthTest: false, transparent: true, toneMapped: false });
    const result = new LineSegments(geometry, material);
    result.renderOrder = 998;
    result.frustumCulled = false;
    result.matrixAutoUpdate = false;
    result.raycast = () => undefined;
    result.userData = helper;
    return result;
  }, []);
  useEffect(() => () => void (lines.geometry.dispose(), (lines.material as LineBasicMaterial).dispose()), [lines]);
  useEffect(() => invalidate(), [selection, document, invalidate]);

  useFrame(() => {
    const selected = nodes();
    lines.visible = selected.length > 0;
    if (!selected.length) return;
    const single = selected.length === 1 ? selected[0]! : null;
    // A single object gets an oriented box; several share one aligned with the world.
    const box = single ? measure(single, single) : selected.reduce((total, node) => total.union(measure(node)), new Box3());
    if (box.isEmpty()) {
      lines.visible = false;
      return;
    }
    const size = box.getSize(new Vector3());
    box.expandByScalar(Math.max(size.x, size.y, size.z) * 0.008);
    const position = lines.geometry.getAttribute("position") as BufferAttribute;
    const arm = Math.min(...size.toArray().filter((s) => s > 0), Math.max(size.x, size.y, size.z) * 0.35) * 0.22;
    let i = 0;
    for (let corner = 0; corner < 8; corner++) {
      const p = [0, 1, 2].map((axis) => ((corner >> axis) & 1 ? box.max : box.min).getComponent(axis)) as Vec3;
      for (let axis = 0; axis < 3; axis++) {
        const q = [...p] as Vec3;
        q[axis]! += (corner >> axis) & 1 ? -arm : arm;
        position.setXYZ(i++, ...p);
        position.setXYZ(i++, ...q);
      }
    }
    position.needsUpdate = true;
    lines.matrix.copy(single ? single.matrixWorld : new Matrix4());
    lines.matrixWorldNeedsUpdate = true;
  });
  return <primitive object={lines} />;
}

const Label = ({ position, children, tone = "accent" }: { position: Vec3; children: React.ReactNode; tone?: "accent" | "ink" }) => (
  <Html position={position} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
    <span className={`block rounded px-1.5 py-0.5 text-2xs font-semibold whitespace-nowrap ${tone === "accent" ? "bg-[#0d5661] text-white" : "bg-[#13191a] text-white"}`}>{children}</span>
  </Html>
);

/** Dimension lines along the edges of the selected object that face the camera. */
export function DimensionLines({ unit }: { unit: LengthUnit }) {
  const { viewport } = useEditorContext();
  const selection = useEditor((state) => state.selection);
  const document = useEditor((state) => state.document);
  const objectId = selection.objectIds.length === 1 && !selection.part ? selection.objectIds[0]! : null;
  const object = objectId ? findObject(document, objectId) : undefined;
  const [layout, setLayout] = useState<{ min: Vec3; max: Vec3; side: [1 | -1, 1 | -1] } | null>(null);
  const holder = useRef<Group>(null);
  const eye = useMemo(() => new Vector3(), []);

  useFrame(({ camera }) => {
    const node = objectId ? viewport.current?.getNode(objectId) : undefined;
    if (!node || !holder.current) return;
    const box = measure(node, node);
    if (box.isEmpty()) return;
    holder.current.matrix.copy(node.matrixWorld);
    holder.current.matrixWorldNeedsUpdate = true;
    node.worldToLocal(eye.copy(camera.position));
    const next = { min: box.min.toArray() as Vec3, max: box.max.toArray() as Vec3, side: [eye.x >= (box.min.x + box.max.x) / 2 ? 1 : -1, eye.z >= (box.min.z + box.max.z) / 2 ? 1 : -1] as [1 | -1, 1 | -1] };
    const signature = (value: typeof next) => `${value.side.join()}|${[...value.min, ...value.max].map((n) => n.toFixed(4)).join()}`;
    if (!layout || signature(layout) !== signature(next)) setLayout(next);
  });

  if (!object) return null;
  const declared = getDimensions(object);
  const scale = object.transform.scale;
  const lines = layout && object.source.type !== "group" ? dimensionSegments(layout) : [];
  return (
    <group ref={holder} matrixAutoUpdate={false} userData={helper}>
      {lines.map(({ axis, from, to, ticks, label }) => {
        const mm = declared.find((d) => d.axis === axis)?.mm ?? Math.abs(layout!.max[axis] - layout!.min[axis]) * Math.abs(scale[axis]) * 1000;
        return (
          <Fragment key={axis}>
            <Line points={[from, to]} color={MARK} lineWidth={1.25} raycast={() => null} userData={helper} toneMapped={false} />
            {ticks.map((tick, i) => (
              <Line key={i} points={tick} color={MARK} lineWidth={1.25} raycast={() => null} userData={helper} toneMapped={false} />
            ))}
            <Label position={label}>{formatLength(mm, unit)}</Label>
          </Fragment>
        );
      })}
    </group>
  );
}

function dimensionSegments({ min, max, side: [sx, sz] }: { min: Vec3; max: Vec3; side: [1 | -1, 1 | -1] }) {
  const longest = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  const gap = longest * 0.07;
  const tick = longest * 0.018;
  const x = sx > 0 ? max[0] : min[0];
  const z = sz > 0 ? max[2] : min[2];
  const floor = min[1];
  const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const make = (axis: 0 | 1 | 2, from: Vec3, to: Vec3, across: Vec3) => ({
    axis,
    from,
    to,
    label: mid(from, to),
    ticks: [from, to].map((p) => [p.map((v, i) => v - across[i]! * tick), p.map((v, i) => v + across[i]! * tick)] as [Vec3, Vec3]),
  });
  return [
    make(0, [min[0], floor, z + sz * gap], [max[0], floor, z + sz * gap], [0, 0, 1]),
    // On the far side, so it does not cross the depth line.
    make(1, [(sx > 0 ? min[0] : max[0]) - sx * gap, min[1], z], [(sx > 0 ? min[0] : max[0]) - sx * gap, max[1], z], [1, 0, 0]),
    make(2, [x + sx * gap, floor, min[2]], [x + sx * gap, floor, max[2]], [1, 0, 0]),
  ];
}

// ───────────── Transform gizmo ─────────────

const SNAP_MM = 10;
/** Quieter than the usual pure red, green and blue, and still told apart by position. */
const AXIS_COLORS: Record<number, string> = { 0xff0000: "#c4483c", 0x00ff00: "#4b8f52", 0x0000ff: "#3c6fb4", 0x00ffff: "#7d8a8c", 0xff00ff: "#7d8a8c", 0xffff00: "#7d8a8c" };

/** The gizmo has no colour options, so its materials are changed when it mounts. */
function recolor(controls: unknown): void {
  if (!(controls instanceof Object3D)) return;
  controls.traverse((node) => {
    const { material } = node as { material?: { color?: Color; tempColor?: Color } };
    const color = material?.color && AXIS_COLORS[(material.tempColor ?? material.color).getHex()];
    if (!material?.color || !color) return;
    material.color.set(color);
    material.tempColor?.set(color);
  });
}

export function Gizmo() {
  const { store } = useEditorContext();
  const nodes = useSelectedNodes();
  const tool = useEditor((state) => state.tool);
  const selection = useEditor((state) => state.selection);
  const document = useEditor((state) => state.document);
  const snap = useEditor((state) => state.view.snap);
  const previewing = useEditor((state) => state.preview !== null);
  const invalidate = useThree((state) => state.invalidate);
  const proxy = useMemo(() => new Object3D(), []);
  const drag = useRef<{ start: Matrix4; targets: { node: Object3D; world: Matrix4; parentInverse: Matrix4; local: Matrix4 }[] } | null>(null);

  const movable = selection.part ? !isLocked(document, selection.part.objectId) : selection.objectIds.some((id) => !isLocked(document, id));
  const active = tool !== "select" && tool !== "measure" && movable && !previewing && selection.objectIds.length > 0;

  // Runs after the scene has applied the document, so the gizmo sits where the selection now is.
  useFrame(() => {
    if (!active || drag.current) return;
    const selected = nodes();
    if (!selected.length) return;
    if (selected.length === 1) {
      selected[0]!.updateWorldMatrix(true, false);
      selected[0]!.matrixWorld.decompose(proxy.position, proxy.quaternion, new Vector3());
    } else {
      const box = selected.reduce((total, node) => total.union(measure(node)), new Box3());
      box.getCenter(proxy.position);
      proxy.position.y = box.min.y;
      proxy.quaternion.identity();
    }
    proxy.scale.set(1, 1, 1);
    proxy.updateMatrixWorld(true);
  });
  useEffect(() => invalidate(), [active, tool, selection, document, invalidate]);

  if (!active) return null;

  const begin = () => {
    const locked = (node: Object3D) => isLocked(store.getState().document, (node.userData as PartUserData).objectId);
    proxy.updateMatrixWorld(true);
    drag.current = {
      start: proxy.matrixWorld.clone(),
      targets: nodes()
        .filter((node) => !locked(node))
        .map((node) => {
          node.updateWorldMatrix(true, false);
          return { node, world: node.matrixWorld.clone(), parentInverse: node.parent!.matrixWorld.clone().invert(), local: node.matrix.clone() };
        }),
    };
  };
  const move = () => {
    if (!drag.current) return;
    proxy.updateMatrixWorld(true);
    const delta = proxy.matrixWorld.clone().multiply(drag.current.start.clone().invert());
    for (const { node, world, parentInverse } of drag.current.targets) {
      parentInverse.clone().multiply(delta).multiply(world).decompose(node.position, node.quaternion, node.scale);
    }
    invalidate();
  };
  const end = () => {
    const current = drag.current;
    drag.current = null;
    if (!current) return;
    const results = current.targets.map(({ node, local }) => {
      node.updateMatrix();
      const { objectId, partKey, pivot } = node.userData as PartUserData;
      const matrix = node.matrix.clone();
      if (pivot) matrix.premultiply(new Matrix4().makeTranslation(-pivot[0], -pivot[1], -pivot[2]));
      // Return to the start: the document change below is what moves it, so undo and redo stay exact.
      local.decompose(node.position, node.quaternion, node.scale);
      const position = new Vector3().setFromMatrixPosition(matrix).multiplyScalar(1000);
      matrix.setPosition(position);
      return { objectId, partKey, transform: fromMatrix(matrix) };
    });
    const label = { move: "Move", rotate: "Rotate", scale: "Resize" }[tool as "move" | "rotate" | "scale"];
    store.getState().edit(label, (doc: SceneDocument) => {
      for (const { objectId, partKey, transform } of results) {
        const object = findObject(doc, objectId);
        if (!object) continue;
        if (partKey !== undefined) updatePart(object, partKey, { transform });
        else {
          object.transform = transform;
          if (tool === "scale") bakeScale(object);
        }
      }
    });
    invalidate();
  };

  return (
    <>
      <primitive object={proxy} />
      <TransformControls
        ref={recolor}
        object={proxy}
        mode={tool === "move" ? "translate" : tool === "rotate" ? "rotate" : "scale"}
        space={tool === "move" ? "world" : "local"}
        size={0.85}
        translationSnap={snap ? SNAP_MM / 1000 : null}
        rotationSnap={snap ? Math.PI / 12 : null}
        scaleSnap={snap ? 0.05 : null}
        onMouseDown={begin}
        onObjectChange={move}
        onMouseUp={end}
        userData={helper}
      />
    </>
  );
}

// ───────────── Measuring ─────────────

export function Measurements({ unit }: { unit: LengthUnit }) {
  const measurements = useEditor((state) => state.measurements);
  const pending = useEditor((state) => state.pendingPoint);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => invalidate(), [measurements, pending, invalidate]);
  const metres = (v: Vec3): Vec3 => [v[0] / 1000, v[1] / 1000, v[2] / 1000];
  return (
    <group userData={helper}>
      {measurements.map(({ id, from, to }) => {
        const [a, b] = [metres(from), metres(to)];
        return (
          <Fragment key={id}>
            <Line points={[a, b]} color="#13191a" lineWidth={1.5} depthTest={false} renderOrder={997} raycast={() => null} userData={helper} toneMapped={false} />
            <Dot position={a} />
            <Dot position={b} />
            <Label tone="ink" position={[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]}>
              {formatLength(new Vector3(...from).distanceTo(new Vector3(...to)), unit)}
            </Label>
          </Fragment>
        );
      })}
      {pending && <Dot position={metres(pending)} />}
    </group>
  );
}

const Dot = ({ position }: { position: Vec3 }) => (
  <Html position={position} center zIndexRange={[19, 0]} style={{ pointerEvents: "none" }}>
    <span className="block size-2 rounded-full border-2 border-white bg-[#13191a]" />
  </Html>
);

// ───────────── Floor grid ─────────────

export function FloorGrid() {
  const { viewport } = useEditorContext();
  const document = useEditor((state) => state.document);
  const [extent, setExtent] = useState(1);
  const last = useRef<SceneDocument | null>(null);
  useFrame(() => {
    const root = viewport.current?.getScene();
    if (!root || last.current === document) return;
    const box = measure(root);
    if (box.isEmpty()) return;
    last.current = document;
    const size = box.getSize(new Vector3());
    // Steps of ten, so a cell is always a round length: 1 cm, 10 cm or 1 m.
    const next = 10 ** Math.round(Math.log10(Math.max(size.x, size.y, size.z, 0.01)));
    if (next !== extent) setExtent(next);
  });
  return (
    <Grid
      position={[0, -extent * 0.0006, 0]}
      cellSize={extent / 10}
      sectionSize={extent}
      cellColor="#cdd3d4"
      sectionColor="#b4bdbf"
      cellThickness={0.7}
      sectionThickness={1}
      fadeDistance={extent * 14}
      fadeStrength={1.6}
      infiniteGrid
      userData={{ helper: true }}
      raycast={() => null}
    />
  );
}

/** Reports how much geometry is on stage, for the status bar. */
export function TriangleCount({ onChange }: { onChange: (triangles: number) => void }) {
  const { viewport } = useEditorContext();
  const last = useRef(-1);
  useFrame(() => {
    let triangles = 0;
    viewport.current?.getScene()?.traverseVisible((node) => {
      const geometry = (node as { geometry?: BufferGeometry }).geometry;
      if (geometry && !node.userData.helper) triangles += (geometry.index?.count ?? geometry.getAttribute("position")?.count ?? 0) / 3;
    });
    if (triangles !== last.current) {
      last.current = triangles;
      onChange(Math.round(triangles));
    }
  });
  return null;
}

