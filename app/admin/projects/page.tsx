import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { isAdmin } from "@/lib/auth";
import { getProjects } from "@/lib/repository";
import { ProjectsSortableList } from "@/components/admin/projects-sortable-list";

export default async function AdminProjectsPage() {
  if (!(await isAdmin())) redirect("/admin/login");
  const projects = await getProjects({ includeDrafts: true });

  return (
    <div className="mx-auto max-w-6xl">
      <header className="flex flex-col gap-5 border-b border-black/10 pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-black/35">Portfolio</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-[-0.055em] sm:text-5xl">Projets</h1>
          <p className="mt-3 text-sm text-black/45">{projects.length} projet{projects.length > 1 ? "s" : ""}</p>
        </div>
        <Link href="/admin/projects/new" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-black px-5 text-sm font-medium text-white transition hover:bg-black/80"><Plus size={16} /> Nouveau projet</Link>
      </header>

      {projects.length === 0 ? <div className="py-16 text-sm text-black/40">Aucun projet pour le moment.</div> : (
        <ProjectsSortableList
          initialProjects={projects.map((project) => ({
            id: project.id,
            slug: project.slug,
            title: project.title,
            coverUrl: project.coverUrl,
            year: project.year ?? null,
            published: project.published,
            categoryNames: project.categories.map((category) => category.name),
            mediaCount: project.media.length
          }))}
        />
      )}
    </div>
  );
}
