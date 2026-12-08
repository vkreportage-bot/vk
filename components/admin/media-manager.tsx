"use client";

import { useState } from "react";
import { GripVertical, Trash2, Upload } from "lucide-react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { MediaItem } from "@/types";
import { uploadMedia } from "@/lib/upload-media-client";
import { readApiError } from "@/lib/api-error-client";
import { useAdminError } from "@/components/admin/error-dialog";
import { MediaThumbnail } from "@/components/admin/media-thumbnail";

export function MediaManager({
  projectId,
  initialMedia
}: {
  projectId: string;
  initialMedia: MediaItem[];
}) {
  const [media, setMedia] = useState(initialMedia);
  const [videoUrl, setVideoUrl] = useState("");
  const [message, setMessage] = useState("");
  const showError = useAdminError();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  async function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;

    const previous = media;
    const next = arrayMove(
      media,
      media.findIndex((item) => item.id === active.id),
      media.findIndex((item) => item.id === over.id)
    );
    setMedia(next);
    setMessage("Enregistrement de l’ordre…");

    try {
      const response = await fetch(`/api/admin/projects/${projectId}/media`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order: next.map((item) => item.id) })
      });
      if (!response.ok) throw await readApiError(response, "Impossible d’enregistrer l’ordre.");
      setMessage("Ordre enregistré.");
    } catch (error) {
      setMedia(previous);
      setMessage("");
      showError(error, "Réorganisation impossible");
    }
  }

  async function refresh() {
    const response = await fetch(`/api/admin/projects/${projectId}/media`);
    if (response.ok) setMedia(await response.json());
  }

  async function addUrl(type: "IMAGE" | "VIDEO", url: string) {
    const response = await fetch(`/api/admin/projects/${projectId}/media`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, url })
    });

    if (!response.ok) {
      throw await readApiError(response, "Impossible d’ajouter le média.");
    }

    await refresh();
  }

  async function upload(file?: File) {
    if (!file) return;
    setMessage("Upload…");

    let url: string;
    try {
      url = await uploadMedia(file);
    } catch (error) {
      setMessage("");
      showError(error, "Upload impossible");
      return;
    }

    try {
      await addUrl(file.type.startsWith("video/") ? "VIDEO" : "IMAGE", url);
      setMessage("Média ajouté.");
    } catch (error) {
      setMessage("");
      showError(error, "Ajout impossible");
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Supprimer ce média du projet ?")) return;

    const previous = media;
    setMedia(media.filter((item) => item.id !== id));
    setMessage("Suppression…");

    try {
      const response = await fetch(`/api/admin/projects/${projectId}/media?id=${encodeURIComponent(id)}`, {
        method: "DELETE"
      });
      if (!response.ok) throw await readApiError(response, "Impossible de supprimer le média.");
      setMessage("Média supprimé.");
      await refresh();
    } catch (error) {
      setMedia(previous);
      setMessage("");
      showError(error, "Suppression impossible");
    }
  }

  return (
    <div className="mt-6 rounded-2xl border border-black/10 bg-white p-6">
      <h2 className="text-lg font-semibold">Médias du projet</h2>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-black/20 p-5 text-sm">
          <Upload size={16} />
          Upload photo / vidéo
          <input
            type="file"
            accept="image/*,.heic,.heif,video/mp4,video/webm,video/quicktime"
            className="hidden"
            onChange={(event) => upload(event.target.files?.[0])}
          />
        </label>

        <form
          className="flex gap-2"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!videoUrl) return;
            try {
              await addUrl("VIDEO", videoUrl);
              setVideoUrl("");
            } catch (error) {
              setMessage("");
              showError(error, "Ajout impossible");
            }
          }}
        >
          <input
            value={videoUrl}
            onChange={(event) => setVideoUrl(event.target.value)}
            placeholder="URL YouTube"
            className="min-w-0 flex-1 rounded-xl border border-black/15 px-3 text-sm"
          />
          <button className="rounded-xl bg-black px-4 text-sm text-white">Ajouter</button>
        </form>
      </div>

      {message ? <p className="mt-3 text-xs text-black/50">{message}</p> : null}

      {media.length ? (
        <>
          {media.length > 1 ? (
            <p className="mt-6 text-xs text-black/45">
              Glissez une miniature par sa poignée <GripVertical size={12} className="inline align-[-2px]" /> pour
              changer l’ordre d’affichage sur le site.
            </p>
          ) : null}
          <DndContext id={`media-${projectId}`} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={media.map((item) => item.id)} strategy={rectSortingStrategy}>
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {media.map((item, index) => (
                  <SortableMedia
                    key={item.id}
                    item={item}
                    index={index}
                    canSort={media.length > 1}
                    onRemove={() => remove(item.id)}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        </>
      ) : (
        <p className="mt-6 rounded-xl bg-black/[0.035] p-5 text-center text-sm text-black/45">
          Aucun média pour l’instant. Ajoutez des photos, des vidéos ou un lien YouTube.
        </p>
      )}
    </div>
  );
}

function SortableMedia({
  item,
  index,
  canSort,
  onRemove
}: {
  item: MediaItem;
  index: number;
  canSort: boolean;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`group relative ${isDragging ? "z-10 scale-[1.03] opacity-90 shadow-xl" : ""} rounded-xl transition-shadow`}
    >
      <a href={item.url} target="_blank" rel="noreferrer" title={item.url} className="block">
        <MediaThumbnail item={item} />
      </a>
      <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-black/70">
        {String(index + 1).padStart(2, "0")}
      </span>
      <button
        type="button"
        onClick={onRemove}
        className="absolute right-2 top-2 rounded-full bg-white/90 p-2 text-black/70 shadow-sm transition hover:bg-red-50 hover:text-red-700"
        aria-label={`Supprimer le média ${index + 1}`}
      >
        <Trash2 size={14} />
      </button>
      {canSort ? (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Déplacer le média ${index + 1}`}
          className={`absolute bottom-2 right-2 touch-none rounded-full bg-white/90 p-2 text-black/70 shadow-sm transition hover:bg-white hover:text-black ${
            isDragging ? "cursor-grabbing" : "cursor-grab"
          }`}
        >
          <GripVertical size={14} />
        </button>
      ) : null}
    </li>
  );
}
