/** Kept apart from the reader, which loads the 3D library. */
export const MODEL_EXTENSIONS = [".glb", ".gltf", ".obj", ".fbx"];
export const ACCEPT_MODELS = `${MODEL_EXTENSIONS.join(",")},.bin,.mtl,.png,.jpg,.jpeg,.webp`;
