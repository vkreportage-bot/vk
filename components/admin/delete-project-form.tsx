"use client";

import { Trash2 } from "lucide-react";
import { AdminForm } from "@/components/admin/admin-form";

export function DeleteProjectForm({
  projectId,
  title,
  mediaCount
}: {
  projectId: string;
  title: string;
  mediaCount: number;
}) {
  const mediaText = mediaCount
    ? ` ses ${mediaCount} média${mediaCount > 1 ? "s" : ""} et`
    : "";

  return (
    <AdminForm
      action={`/api/admin/projects/${projectId}/delete`}
      beforeSubmit={() =>
        window.confirm(
          `Supprimer définitivement « ${title} » ?\n\nLe projet,${mediaText} les fichiers uploadés (couverture, photos, vidéos) seront effacés. Cette action est irréversible.`
        )
      }
      errorTitle="Suppression impossible"
      className="flex justify-end"
    >
      <button
        type="submit"
        className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm text-red-700 transition hover:bg-red-50"
      >
        <Trash2 size={15} /> Supprimer le projet
      </button>
    </AdminForm>
  );
}
