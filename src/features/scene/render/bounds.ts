import { Box3, Matrix4, Mesh, type Object3D } from "three";

/** Bounding box of everything visible below a node, in the space of `relativeTo` (world space by default). */
export function measure(node: Object3D, relativeTo?: Object3D): Box3 {
  node.updateWorldMatrix(true, true);
  const inverse = relativeTo ? relativeTo.matrixWorld.clone().invert() : new Matrix4();
  const result = new Box3();
  const box = new Box3();
  const matrix = new Matrix4();
  const visit = (current: Object3D) => {
    if (!current.visible) return;
    if (current instanceof Mesh && !current.userData.helper) {
      const geometry = current.geometry as Mesh["geometry"];
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      if (geometry.boundingBox && !geometry.boundingBox.isEmpty()) {
        result.union(box.copy(geometry.boundingBox).applyMatrix4(matrix.multiplyMatrices(inverse, current.matrixWorld)));
      }
    }
    current.children.forEach(visit);
  };
  visit(node);
  return result;
}
