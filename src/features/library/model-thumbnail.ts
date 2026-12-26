import {
  Box3,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  NeutralToneMapping,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { LoadedModel } from "../scene/render/load-model";

/** Renders an imported model once, off screen, for its card in the library. */
export async function renderModelThumbnail(model: LoadedModel, width = 720, height = 540): Promise<Blob | null> {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  } catch {
    return null;
  }
  try {
    renderer.setSize(width, height, false);
    renderer.toneMapping = NeutralToneMapping;
    const scene = new Scene();
    scene.background = new Color("#e4e7e8");
    const pmrem = new PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.7;
    const key = new DirectionalLight("#ffffff", 1.4);
    key.position.set(2, 4, 3);
    scene.add(key);
    const group = new Group();
    for (const part of model.parts) {
      const mesh = new Mesh(part.geometry, part.material);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(part.matrix);
      group.add(mesh);
    }
    scene.add(group);
    group.updateMatrixWorld(true);
    const bounds = new Box3().setFromObject(group);
    const centre = bounds.getCenter(new Vector3());
    const radius = bounds.getSize(new Vector3()).length() / 2;
    const camera = new PerspectiveCamera(26, width / height, radius / 50, radius * 30);
    camera.position.copy(centre).addScaledVector(new Vector3(0.5, 0.28, 0.85).normalize(), (radius / Math.sin((13 * Math.PI) / 180)) * 0.92);
    camera.lookAt(centre);
    renderer.render(scene, camera);
    pmrem.dispose();
    return await new Promise((resolve) => renderer.domElement.toBlob(resolve, "image/webp", 0.86));
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
