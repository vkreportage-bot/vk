"use client";

import { Film, ImageIcon, Play } from "lucide-react";
import type { MediaItem } from "@/types";
import { extractYouTubeId } from "@/lib/youtube";

/** Square preview of a project media item (photo, uploaded video, YouTube). */
export function MediaThumbnail({ item }: { item: Pick<MediaItem, "type" | "url" | "alt" | "posterUrl"> }) {
  const youtubeId = item.type === "VIDEO" ? extractYouTubeId(item.url) : null;
  const label = item.type === "IMAGE" ? "Photo" : youtubeId ? "YouTube" : "Vidéo";

  let preview: React.ReactNode;
  if (item.type === "IMAGE") {
    preview = (
      // eslint-disable-next-line @next/next/no-img-element -- admin preview, any host
      <img src={item.url} alt={item.alt ?? ""} loading="lazy" decoding="async" className="h-full w-full object-cover" />
    );
  } else if (youtubeId || item.posterUrl) {
    preview = (
      // eslint-disable-next-line @next/next/no-img-element -- admin preview, any host
      <img
        src={item.posterUrl || `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`}
        alt=""
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover"
      />
    );
  } else {
    // First frame of an uploaded video (#t= forces the browser to seek).
    preview = (
      <video
        src={`${item.url}#t=0.1`}
        preload="metadata"
        muted
        playsInline
        className="h-full w-full object-cover"
      />
    );
  }

  return (
    <div className="relative aspect-square overflow-hidden rounded-xl bg-black/5">
      {preview}
      {item.type === "VIDEO" ? (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex size-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
            <Play size={15} className="translate-x-px" fill="currentColor" />
          </span>
        </span>
      ) : null}
      <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
        {item.type === "IMAGE" ? <ImageIcon size={11} /> : <Film size={11} />}
        {label}
      </span>
    </div>
  );
}
