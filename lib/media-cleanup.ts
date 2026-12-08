import { deleteStoredMedia } from "@/lib/media-storage";
import { prisma } from "@/lib/prisma";

/**
 * Deletes stored files that no project, media item, article or hero still
 * references. Call it after the database rows were removed. If the usage
 * check fails, every file is kept rather than risk deleting one in use.
 */
export async function deleteUnusedStoredMedia(urls: Array<string | null | undefined>) {
  const candidates = [...new Set(urls.filter((url): url is string => Boolean(url)))];
  if (!candidates.length) return 0;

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
    return await deleteStoredMedia(candidates.filter((url) => !stillUsed.has(url)));
  } catch (error) {
    console.error("[media] could not check file usage, keeping files", error);
    return 0;
  }
}
