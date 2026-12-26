/* eslint-disable @next/next/no-img-element -- thumbnails need the session cookie, which the image optimizer does not send */
import { Box } from "lucide-react";
import { cn } from "@/utils/cn";

/** Product renders share one backdrop colour, in both themes. */
export function Thumbnail({ assetId, src, className, eager }: { assetId?: string | null; src?: string; className?: string; eager?: boolean }) {
  const url = src ?? (assetId ? `/api/files/${assetId}` : null);
  return (
    <span className={cn("block overflow-hidden bg-[#e4e7e8]", className)}>
      {url ? (
        <img src={url} alt="" loading={eager ? "eager" : "lazy"} decoding="async" className="size-full object-cover" />
      ) : (
        <span className="grid size-full place-items-center text-[#8b9496]">
          <Box className="size-8 stroke-[1.2]" aria-hidden />
        </span>
      )}
    </span>
  );
}
