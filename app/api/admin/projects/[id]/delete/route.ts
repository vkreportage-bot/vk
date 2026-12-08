import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { DATABASE_MISSING, UNAUTHORIZED, databaseErrorResponse } from "@/lib/api-errors";
import { deleteStoredMedia } from "@/lib/media-storage";
import { prisma } from "@/lib/prisma";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdmin())) {
    return NextResponse.json(UNAUTHORIZED, { status: 401 });
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(DATABASE_MISSING, { status: 503 });
  }

  const { id } = await params;

  let candidates: string[];
  try {
    // Media rows are removed with the project (onDelete: Cascade).
    const project = await prisma.project.delete({
      where: { id },
      select: { coverUrl: true, media: { select: { url: true, posterUrl: true } } }
    });
    candidates = [
      project.coverUrl,
      ...project.media.flatMap((item) => [item.url, item.posterUrl])
    ].filter((url): url is string => Boolean(url));
  } catch (error) {
    return databaseErrorResponse(error);
  }

  // Keep any file still used by another project, an article or the hero.
  // If that check fails, keep every file rather than risk deleting one in use.
  let fileUrls: string[] = [];
  try {
    const [projects, media, articles, hero] = await Promise.all([
      prisma.project.findMany({ where: { coverUrl: { in: candidates } }, select: { coverUrl: true } }),
      prisma.media.findMany({
        where: { OR: [{ url: { in: candidates } }, { posterUrl: { in: candidates } }] },
        select: { url: true, posterUrl: true }
      }),
      prisma.article.findMany({ where: { coverUrl: { in: candidates } }, select: { coverUrl: true } }),
      prisma.heroSettings.findMany({ where: { mediaUrl: { in: candidates } }, select: { mediaUrl: true } })
    ]);
    const stillUsed = new Set<string | null>([
      ...projects.map((item) => item.coverUrl),
      ...media.flatMap((item) => [item.url, item.posterUrl]),
      ...articles.map((item) => item.coverUrl),
      ...hero.map((item) => item.mediaUrl)
    ]);
    fileUrls = candidates.filter((url) => !stillUsed.has(url));
  } catch (error) {
    console.error("[projects] could not check file usage, keeping files", error);
  }

  // The project is gone at this point; file cleanup is best effort.
  await deleteStoredMedia(fileUrls);
  revalidatePath("/", "layout");

  return NextResponse.redirect(new URL("/admin/projects", request.url), 303);
}
