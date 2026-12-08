"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, GripVertical } from "lucide-react";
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
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { readApiError } from "@/lib/api-error-client";
import { useAdminError } from "@/components/admin/error-dialog";

export type ProjectRow = {
  id: string;
  slug: string;
  title: string;
  coverUrl: string;
  year: number | null;
  published: boolean;
  categoryNames: string[];
  mediaCount: number;
};

export function ProjectsSortableList({ initialProjects }: { initialProjects: ProjectRow[] }) {
  const [projects, setProjects] = useState(initialProjects);
  const [message, setMessage] = useState("");
  const showError = useAdminError();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  async function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;

    const previous = projects;
    const next = arrayMove(
      projects,
      projects.findIndex((project) => project.id === active.id),
      projects.findIndex((project) => project.id === over.id)
    );
    setProjects(next);
    setMessage("Enregistrement de l’ordre…");

    try {
      const response = await fetch("/api/admin/projects/order", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order: next.map((project) => project.id) })
      });
      if (!response.ok) throw await readApiError(response, "Impossible d’enregistrer l’ordre.");
      setMessage("Ordre enregistré.");
    } catch (error) {
      setProjects(previous);
      setMessage("");
      showError(error, "Réorganisation impossible");
    }
  }

  const canSort = projects.length > 1;

  return (
    <>
      {canSort ? (
        <p className="mt-6 text-xs text-black/45" aria-live="polite">
          {message || (
            <>
              Glissez un projet par sa poignée{" "}
              <GripVertical size={12} className="inline align-[-2px]" /> pour changer
              l’ordre du portfolio sur le site.
            </>
          )}
        </p>
      ) : null}
      <DndContext id="admin-projects" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={projects.map((project) => project.id)} strategy={verticalListSortingStrategy}>
          <ul className="divide-y divide-black/10">
            {projects.map((project, index) => (
              <SortableProjectRow key={project.id} project={project} index={index} canSort={canSort} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </>
  );
}

function SortableProjectRow({
  project,
  index,
  canSort
}: {
  project: ProjectRow;
  index: number;
  canSort: boolean;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: project.id });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`relative flex items-center gap-2 bg-[#f3f2ee] ${
        isDragging ? "z-10 rounded-xl shadow-xl ring-1 ring-black/10" : ""
      }`}
    >
      {canSort ? (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Déplacer le projet ${project.title}`}
          className={`-ml-2 shrink-0 touch-none rounded-lg p-2 text-black/30 transition hover:bg-black/5 hover:text-black ${
            isDragging ? "cursor-grabbing" : "cursor-grab"
          }`}
        >
          <GripVertical size={18} />
        </button>
      ) : null}
      <Link
        href={`/admin/projects/${project.slug}`}
        className="group grid min-w-0 flex-1 gap-5 py-6 transition sm:grid-cols-[92px_minmax(0,1fr)_150px_30px] sm:items-center"
      >
        <div className="relative aspect-square overflow-hidden bg-black/5">
          {project.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- admin preview, any host
            <img
              src={project.coverUrl}
              alt=""
              className="h-full w-full object-cover grayscale-[20%] transition duration-500 group-hover:scale-[1.04] group-hover:grayscale-0"
            />
          ) : null}
          <span className="absolute left-2 top-2 text-[9px] font-semibold tracking-[0.15em] text-white mix-blend-difference">
            {String(index + 1).padStart(2, "0")}
          </span>
        </div>
        <div className="min-w-0">
          <h2 className="truncate text-lg font-medium tracking-[-0.025em]">{project.title}</h2>
          <p className="mt-2 truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-black/35">
            {project.categoryNames.length ? project.categoryNames.join(" · ") : "Sans catégorie"}
            {project.year ? ` · ${project.year}` : ""}
          </p>
        </div>
        <div className="text-sm sm:text-right">
          <p className={project.published ? "text-black" : "text-black/35"}>
            {project.published ? "Publié" : "Brouillon"}
          </p>
          <p className="mt-1 text-xs text-black/35">
            {project.mediaCount} média{project.mediaCount > 1 ? "s" : ""}
          </p>
        </div>
        <ArrowUpRight
          size={17}
          className="hidden text-black/25 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-black sm:block"
        />
      </Link>
    </li>
  );
}
