import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import type { SceneDocument, SceneObject, Transform } from "./schema";

const round = (value: number, digits: number) => {
  const factor = 10 ** digits;
  const result = Math.round(value * factor) / factor;
  return result === 0 ? 0 : result;
};

/** Local matrix with translation in millimetres. */
export function toMatrix({ position, rotation, scale }: Transform): Matrix4 {
  const [x, y, z] = rotation.map(MathUtils.degToRad) as [number, number, number];
  return new Matrix4().compose(new Vector3(...position), new Quaternion().setFromEuler(new Euler(x, y, z)), new Vector3(...scale));
}

export function fromMatrix(matrix: Matrix4): Transform {
  const position = new Vector3();
  const quaternion = new Quaternion();
  const scale = new Vector3();
  matrix.decompose(position, quaternion, scale);
  const euler = new Euler().setFromQuaternion(quaternion);
  return {
    position: [round(position.x, 3), round(position.y, 3), round(position.z, 3)],
    rotation: [euler.x, euler.y, euler.z].map((v) => round(MathUtils.radToDeg(v), 3)) as Transform["rotation"],
    scale: [round(scale.x, 5), round(scale.y, 5), round(scale.z, 5)],
  };
}

export function worldMatrix(doc: SceneDocument, objectId: string | null): Matrix4 {
  const result = new Matrix4();
  let object = doc.objects.find((o) => o.id === objectId);
  while (object) {
    result.premultiply(toMatrix(object.transform));
    const parentId: string | null = object.parentId;
    object = doc.objects.find((o) => o.id === parentId);
  }
  return result;
}

/** Moves an object under a new parent without changing where it appears. */
export function reparent(doc: SceneDocument, object: SceneObject, parentId: string | null): void {
  const world = worldMatrix(doc, object.id);
  object.parentId = parentId;
  object.transform = fromMatrix(worldMatrix(doc, parentId).invert().multiply(world));
}
