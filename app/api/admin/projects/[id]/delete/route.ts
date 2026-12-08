import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { DATABASE_MISSING, UNAUTHORIZED, databaseErrorResponse } from "@/lib/api-errors";
import { deleteUnusedStoredMedia } from "@/lib/media-cleanup";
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

  // The project is gone at this point; file cleanup is best effort.
  await deleteUnusedStoredMedia(candidates);
  revalidatePath("/", "layout");

  return NextResponse.redirect(new URL("/admin/projects", request.url), 303);
}
