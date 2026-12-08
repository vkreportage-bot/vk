import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/auth";
import { DATABASE_MISSING, UNAUTHORIZED, databaseErrorResponse, validationErrorResponse } from "@/lib/api-errors";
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

  const count = await prisma.media.count({ where: { projectId: id } });

  let media;
  try {
    media = await prisma.media.create({
      data: {
        projectId: id,
        type: result.data.type,
        url: result.data.url,
        sortOrder: count
      }
    });
  } catch (error) {
    return databaseErrorResponse(error);
  }

  return NextResponse.json(media, { status: 201 });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdmin())) {
    return NextResponse.json(UNAUTHORIZED, { status: 401 });
  }

  const { id: projectId } = await params;
  const mediaId = new URL(request.url).searchParams.get("id");

  if (!mediaId) {
    return NextResponse.json({ error: "Média introuvable." }, { status: 400 });
  }

  await prisma.media.deleteMany({
    where: { id: mediaId, projectId }
  });

  return NextResponse.json({ ok: true });
}
