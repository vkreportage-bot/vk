import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { DATABASE_MISSING, UNAUTHORIZED, databaseErrorResponse } from "@/lib/api-errors";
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
  try {
    await prisma.article.delete({ where: { id } });
  } catch (error) {
    return databaseErrorResponse(error);
  }

  return NextResponse.redirect(new URL("/admin/blog", request.url), 303);
}
