"use client";

import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Box3, NeutralToneMapping, PCFShadowMap, Vector3, type Object3D, type WebGLRenderer } from "three";
import type { SceneDocument } from "../document/schema";
import { measure } from "./bounds";
import { CameraRig, DEFAULT_FOV, DEFAULT_VIEW, fitDistance, type CameraApi } from "./camera-rig";
import { SceneContext, type SceneContextValue } from "./context";
import { ObjectChildren } from "./objects";
import { Stage, type StageBounds } from "./stage";

const AmbientOcclusion = lazy(() => import("./ambient-occlusion"));

export interface ViewportApi extends CameraApi {
  /** Frames the whole scene, or the given objects. */
  frame: (objectIds?: string[], options?: Parameters<CameraApi["fit"]>[1]) => void;
  /** Renders the current view, without helpers, as an image. With `fit`, the product fills the picture. */
  capture: (options?: { width?: number; height?: number; type?: string; quality?: number; fit?: boolean }) => Promise<Blob | null>;
  getNode: (objectId: string) => Object3D | undefined;
  getScene: () => Object3D | null;
}

export interface ViewportProps {
  document: SceneDocument;
  ref?: Ref<ViewportApi>;
  context?: Partial<SceneContextValue>;
  className?: string;
  label: string;
  autoRotate?: boolean;
  sway?: boolean;
  enableZoom?: boolean;
  enablePan?: boolean;
  controlsEnabled?: boolean;
  /** "always" is only for scenes that move by themselves. */
  frameloop?: "always" | "demand" | "never";
  view?: [number, number];
  margin?: number;
  maxDpr?: number;
  onReady?: () => void;
  onPointerMissed?: (event: MouseEvent) => void;
  onInteract?: () => void;
  onSettled?: () => void;
  children?: ReactNode;
}

interface SceneProps extends ViewportProps {
  root: React.RefObject<Object3D | null>;
  nodes: React.RefObject<Map<string, Object3D>>;
  camera: React.RefObject<CameraApi | null>;
  apiRef: React.RefObject<ViewportApi | null>;
}

/** Keeps light and shadow sized to the product, whether it is a watch or a window. */
function useStageBounds(root: React.RefObject<Object3D | null>, doc: SceneDocument, onChange: (box: Box3) => void): StageBounds {
  const [bounds, setBounds] = useState<StageBounds>({ radius: 1, height: 1 });
  const dirty = useRef(true);
  useEffect(() => {
    dirty.current = true;
  }, [doc.objects]);
  const last = useRef("");
  useFrame(() => {
    if (!root.current) return;
    if (!dirty.current && !root.current.userData.pending) return;
    const box = measure(root.current);
    // Imported models arrive after their file loads, so an empty result keeps the check open.
    if (box.isEmpty()) return;
    dirty.current = false;
    root.current.userData.pending = false;
    const size = box.getSize(new Vector3());
    const extent = Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z), size.y / 2);
    const signature = `${extent.toFixed(2)}|${size.y.toFixed(2)}`;
    onChange(box);
    if (signature === last.current) return;
    last.current = signature;
    // Quantised so that small edits do not rebuild the shadow setup.
    const radius = Math.max(0.01, Number(extent.toPrecision(2)));
    setBounds((previous) => (Math.abs(previous.radius - radius) / radius < 0.08 ? previous : { radius, height: size.y }));
  });
  return bounds;
}

function Scene({ document: doc, root, nodes, camera, apiRef, view = DEFAULT_VIEW, margin, onReady, onInteract, onSettled, children, ...props }: SceneProps) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const threeCamera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const framed = useRef(false);
  const latest = useRef({ doc, view, margin, onReady });
  useEffect(() => {
    latest.current = { doc, view, margin, onReady };
  });

  const settle = useCallback(
    (box: Box3) => {
      if (framed.current || !camera.current) return;
      framed.current = true;
      const { doc: current, view: initial, margin: space, onReady: ready } = latest.current;
      if (current.camera) camera.current.apply(current.camera, true);
      else camera.current.fit(box, { view: initial, instant: true, margin: space });
      ready?.();
    },
    [camera],
  );
  const bounds = useStageBounds(root, doc, settle);

  // An empty project is ready as soon as the canvas is.
  useEffect(() => {
    if (doc.objects.length === 0 && !framed.current) latest.current.onReady?.();
  }, [doc.objects.length]);

  useEffect(() => {
    apiRef.current = {
      fit: (...args) => camera.current?.fit(...args),
      apply: (...args) => camera.current?.apply(...args),
      read: () => camera.current!.read(),
      zoom: (factor) => camera.current?.zoom(factor),
      getNode: (id) => nodes.current.get(id),
      getScene: () => root.current,
      frame(ids, options) {
        const targets = (ids?.length ? ids.map((id) => nodes.current.get(id)) : [root.current]).filter((node) => node != null);
        const box = targets.reduce((total, node) => total.union(measure(node)), new Box3());
        camera.current?.fit(box, options);
      },
      async capture({ width = 960, height = 720, type = "image/webp", quality = 0.86, fit = false } = {}) {
        if (!("isPerspectiveCamera" in threeCamera)) return null;
        const hidden: Object3D[] = [];
        scene.traverse((node) => {
          if (node.userData.helper && node.visible) hidden.push(node);
        });
        hidden.forEach((node) => (node.visible = false));
        const shot = threeCamera.clone();
        shot.aspect = width / height;
        const box = fit && root.current ? measure(root.current) : null;
        if (box && !box.isEmpty() && camera.current) {
          const { target } = camera.current.read();
          const facing = shot.position.clone().sub(new Vector3(...target).multiplyScalar(0.001)).normalize();
          const centre = box.getCenter(new Vector3());
          shot.position.copy(centre).addScaledVector(facing, fitDistance(box, facing, shot.fov, shot.aspect, 1.14));
          shot.lookAt(centre);
        }
        shot.updateProjectionMatrix();
        const ratio = gl.getPixelRatio();
        gl.setPixelRatio(1);
        gl.setSize(width, height, false);
        gl.render(scene, shot);
        const canvas = window.document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d")?.drawImage(gl.domElement, 0, 0, width, height);
        gl.setPixelRatio(ratio);
        gl.setSize(size.width, size.height, false);
        hidden.forEach((node) => (node.visible = true));
        invalidate();
        return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
      },
    };
  }, [apiRef, camera, gl, invalidate, nodes, root, scene, size, threeCamera]);

  return (
    <>
      <Stage lighting={doc.lighting} bounds={bounds} root={root} />
      <group ref={root}>
        <ObjectChildren doc={doc} parentId={null} />
      </group>
      <CameraRig
        ref={camera}
        fov={doc.camera?.fov ?? DEFAULT_FOV}
        enabled={props.controlsEnabled}
        enableZoom={props.enableZoom}
        enablePan={props.enablePan}
        autoRotate={props.autoRotate}
        sway={props.sway}
        onStart={onInteract}
        onSettled={onSettled}
      />
      {doc.rendering.ambientOcclusion && (
        <Suspense fallback={null}>
          <AmbientOcclusion radius={bounds.radius} samples={doc.rendering.antialias ? 4 : 0} />
        </Suspense>
      )}
      {children}
    </>
  );
}

/** WebGL can be missing or lost; the rest of the page must keep working. */
class CanvasBoundary extends Component<{ children: ReactNode; fallback: (retry: () => void) => ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback(() => this.setState({ failed: false })) : this.props.children;
  }
}

export function Viewport(props: ViewportProps) {
  const { document: doc, ref, context, className, label, frameloop = "demand", maxDpr = 2 } = props;
  const root = useRef<Object3D>(null);
  const nodes = useRef(new Map<string, Object3D>());
  const camera = useRef<CameraApi>(null);
  const apiRef = useRef<ViewportApi>(null);
  const [lost, setLost] = useState(false);
  const [generation, setGeneration] = useState(0);

  // Forwards to whichever canvas is mounted, so callers can hold one stable reference.
  const api = useMemo<ViewportApi>(
    () => ({
      fit: (...args) => apiRef.current?.fit(...args),
      apply: (...args) => apiRef.current?.apply(...args),
      read: () => apiRef.current?.read() ?? { position: [0, 0, 0], target: [0, 0, 0], fov: DEFAULT_FOV },
      zoom: (factor) => apiRef.current?.zoom(factor),
      frame: (...args) => apiRef.current?.frame(...args),
      capture: async (options) => (await apiRef.current?.capture(options)) ?? null,
      getNode: (id) => apiRef.current?.getNode(id),
      getScene: () => apiRef.current?.getScene() ?? null,
    }),
    [],
  );
  useEffect(() => {
    if (!ref) return;
    if (typeof ref === "function") {
      ref(api);
      return () => void ref(null);
    }
    ref.current = api;
    return () => {
      ref.current = null;
    };
  }, [ref, api]);

  const registerObject = useCallback((id: string, node: Object3D | null) => {
    if (node) nodes.current.set(id, node);
    else nodes.current.delete(id);
  }, []);
  const onGeometry = useCallback(() => {
    if (root.current) root.current.userData.pending = true;
  }, []);
  const value = useMemo<SceneContextValue>(
    () => ({
      resolveAsset: (id) => `/api/files/${id}`,
      wireframe: false,
      ...context,
      maxTextureSize: doc.rendering.maxTextureSize,
      lod: doc.rendering.lod,
      registerObject,
      onGeometry,
    }),
    [context, doc.rendering.maxTextureSize, doc.rendering.lod, registerObject, onGeometry],
  );

  const onCreated = ({ gl }: { gl: WebGLRenderer }) => {
    gl.domElement.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      setLost(true);
    });
  };
  const failure = (retry: () => void) => (
    <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="heading text-base text-ink">Unable to display 3D graphics.</p>
      <p className="max-w-sm text-ink-2">Your browser stopped or blocked WebGL. Closing other tabs that use 3D usually resolves this.</p>
      <button type="button" onClick={retry} className="rounded-md border border-line-strong bg-surface px-3 py-1.5 font-medium">
        Retry
      </button>
    </div>
  );
  const restart = () => {
    setLost(false);
    setGeneration((n) => n + 1);
  };

  return (
    // Its own stacking context, so labels drawn over the canvas stay below the panels around it.
    <div className={className} style={{ isolation: "isolate" }} role="application" aria-label={label}>
      {lost ? (
        failure(restart)
      ) : (
        <CanvasBoundary fallback={failure}>
          <Canvas
            // Antialiasing is fixed when a context is created, so changing it needs a new canvas.
            key={`${generation}-${doc.rendering.antialias}`}
            frameloop={frameloop}
            dpr={[1, Math.min(maxDpr, doc.rendering.resolution)]}
            shadows={{ type: PCFShadowMap }}
            gl={{ antialias: doc.rendering.antialias, toneMapping: NeutralToneMapping, powerPreference: "high-performance", preserveDrawingBuffer: false }}
            camera={{ fov: DEFAULT_FOV, position: [2, 1.2, 4], near: 0.01, far: 200 }}
            onCreated={onCreated}
            onPointerMissed={props.onPointerMissed}
          >
            <SceneContext value={value}>
              <Scene {...props} root={root} nodes={nodes} camera={camera} apiRef={apiRef} />
            </SceneContext>
          </Canvas>
        </CanvasBoundary>
      )}
    </div>
  );
}
