import type { Failure } from "@/lib/result";

export class UploadError extends Error {}

async function expectOk(response: Response): Promise<Response> {
  if (response.ok) return response;
  const body = (await response.json().catch(() => null)) as { error?: Failure } | null;
  throw new UploadError(body?.error?.message ?? "The upload did not finish. Try again.");
}

async function request(input: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw new UploadError("The connection was lost during the upload. Check it and try again.");
  }
}

/** Sends bytes with progress, which fetch does not report. */
function put(url: string, headers: Record<string, string>, body: Blob, onProgress?: (fraction: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => event.lengthComputable && onProgress?.(event.loaded / event.total);
    xhr.onerror = () => reject(new UploadError("The connection was lost during the upload. Check it and try again."));
    xhr.onload = () => {
      if (xhr.status < 300) return resolve();
      let message = "The upload did not finish. Try again.";
      try {
        message = (JSON.parse(xhr.responseText) as { error: Failure }).error.message;
      } catch {
        // Storage services answer in XML; the generic message is clearer than theirs.
      }
      reject(new UploadError(message));
    };
    xhr.send(body);
  });
}

export async function uploadAsset(
  workspaceId: string,
  file: { kind: "MODEL" | "TEXTURE"; name: string; mimeType: string; blob: Blob },
  onProgress?: (fraction: number) => void,
): Promise<string> {
  const { blob, ...meta } = file;
  const begun = await expectOk(
    await request("/api/uploads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ workspaceId, file: { ...meta, size: blob.size } }),
    }),
  );
  const { assetId, upload } = (await begun.json()) as { assetId: string; upload: { url: string; headers: Record<string, string> } };
  await put(upload.url, upload.headers, blob, onProgress);
  await expectOk(await request(`/api/uploads/${assetId}/complete`, { method: "POST" }));
  return assetId;
}

export async function uploadTexture(workspaceId: string, file: File): Promise<string> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new UploadError("Use a PNG, JPEG or WebP image.");
  return uploadAsset(workspaceId, { kind: "TEXTURE", name: file.name, mimeType: file.type, blob: file });
}

export async function putThumbnail(path: string, blob: Blob): Promise<string | null> {
  const response = await fetch(path, { method: "PUT", body: blob, headers: { "content-type": blob.type } }).catch(() => null);
  return response?.ok ? ((await response.json()) as { assetId: string }).assetId : null;
}
