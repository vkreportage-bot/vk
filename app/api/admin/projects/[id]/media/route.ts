import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/auth";
import { DATABASE_MISSING, UNAUTHORIZED, databaseErrorResponse, validationErrorResponse } from "@/lib/api-errors";
import { deleteUnusedStoredMedia } from "@/lib/media-cleanup";
import { prisma } from "@/lib/prisma";
import { extractYouTubeId } from "@/lib/youtube";

const mediaSchema = z.object({
  type: z.enum(["IMAGE", "VIDEO"]),
  url: z.string().min(1)
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdmin())) {
    return NextResponse.json(UNAUTHORIZED, { status: 401 });
  }

  const { id } = await params;
  const media = await prisma.media.findMany({
    where: { projectId: id },
    orderBy: { sortOrder: "asc" }
  });
  return NextResponse.json(media);
}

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
  const result = mediaSchema.safeParse(await request.json());

  if (!result.success) {
    return validationErrorResponse(result.error);
  }

  if (
    result.data.type === "VIDEO" &&
    !result.data.url.startsWith("/") &&
    !extractYouTubeId(result.data.url)
  ) {
    return NextResponse.json(
      { error: "Utilisez une URL YouTube ou une vidéo uploadée." },
      { status: 400 }
    );
  }

  // Append after the current last item (count can collide after deletions).
  const last = await prisma.media.findFirst({
    where: { projectId: id },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true }
  });

  let media;
  try {
    media = await prisma.media.create({
      data: {
        projectId: id,
        type: result.data.type,
        url: result.data.url,
        sortOrder: (last?.sortOrder ?? -1) + 1
      }
    });
  } catch (error) {
    return databaseErrorResponse(error);
  }

  return NextResponse.json(media, { status: 201 });
}

const reorderSchema = z.object({
  order: z.array(z.string().min(1)).max(500)
});

/** Saves a new media order: `order` must list every media id of the project. */
export async function PUT(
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
  const result = reorderSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) {
    return validationErrorResponse(result.error);
  }

  const { order } = result.data;
  const existing = await prisma.media.findMany({
    where: { projectId: id },
    select: { id: true }
  });
  const existingIds = new Set(existing.map((item) => item.id));
  const sameSet =
    order.length === existingIds.size &&
    new Set(order).size === order.length &&
    order.every((mediaId) => existingIds.has(mediaId));

  if (!sameSet) {
    return NextResponse.json(
      { error: "La liste des médias a changé entre-temps. Rechargez la page puis réessayez." },
      { status: 409 }
    );
  }

  try {
    await prisma.$transaction(
      order.map((mediaId, index) =>
        prisma.media.update({ where: { id: mediaId }, data: { sortOrder: index } })
      )
    );
  } catch (error) {
    return databaseErrorResponse(error);
  }

  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdmin())) {
    return NextResponse.json(UNAUTHORIZED, { status: 401 });
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(DATABASE_MISSING, { status: 503 });
  }

  const { id: projectId } = await params;
  const mediaId = new URL(request.url).searchParams.get("id");

  if (!mediaId) {
    return NextResponse.json({ error: "Média introuvable." }, { status: 400 });
  }

  let removed;
  try {
    removed = await prisma.media.findFirst({
      where: { id: mediaId, projectId },
      select: { id: true, url: true, posterUrl: true }
    });
    if (!removed) {
      return NextResponse.json(
        { error: "Ce média n’existe plus. Rechargez la page." },
        { status: 404 }
      );
    }
    await prisma.media.delete({ where: { id: removed.id } });
  } catch (error) {
    return databaseErrorResponse(error);
  }

  await deleteUnusedStoredMedia([removed.url, removed.posterUrl]);
  revalidatePath("/", "layout");

  return NextResponse.json({ ok: true });
}
