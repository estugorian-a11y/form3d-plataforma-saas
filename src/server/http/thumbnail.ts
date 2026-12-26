import "server-only";
import { AppError } from "@/lib/result";
import { assertSameOrigin } from "./route";

const MAX_THUMBNAIL = 600 * 1024;

export async function readThumbnail(request: Request): Promise<Uint8Array> {
  assertSameOrigin(request);
  const tooLarge = new AppError("VALIDATION", "This image is too large for a thumbnail.");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_THUMBNAIL) throw tooLarge;
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > MAX_THUMBNAIL) throw tooLarge;
  return bytes;
}
