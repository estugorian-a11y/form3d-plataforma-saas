import { Source, type Texture } from "three";

interface Sized {
  width: number;
  height: number;
}

const isDrawable = (image: unknown): image is CanvasImageSource & Sized =>
  typeof image === "object" && image !== null && "width" in image && "height" in image && !("data" in image);

/** Returns a downscaled copy of an image texture whose longest edge exceeds the limit. Compressed and data textures pass through. */
export function limitTexture(texture: Texture, limit: number): Texture {
  const image: unknown = texture.image;
  if (!isDrawable(image)) return texture;
  const longest = Math.max(image.width, image.height);
  if (longest <= limit) return texture;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round((image.width * limit) / longest));
  canvas.height = Math.max(1, Math.round((image.height * limit) / longest));
  const context = canvas.getContext("2d");
  if (!context) return texture;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  // Clones share their source, so give this one its own instead of overwriting the original image.
  const limited = texture.clone();
  limited.source = new Source(canvas);
  limited.needsUpdate = true;
  return limited;
}
