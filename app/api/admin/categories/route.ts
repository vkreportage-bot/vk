import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { DATABASE_MISSING, UNAUTHORIZED, databaseErrorResponse, validationErrorResponse } from "@/lib/api-errors";
import { prisma } from "@/lib/prisma";
import { categorySchema } from "@/lib/schemas";

export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json(UNAUTHORIZED, { status: 401 });
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(DATABASE_MISSING, { status: 503 });
  }

  const form = await request.formData();
  const result = categorySchema.safeParse({
    name: form.get("name"),
    slug: form.get("slug")
  });

  if (!result.success) {
    return validationErrorResponse(result.error);
  }

  try {
    await prisma.category.create({ data: result.data });
  } catch (error) {
    return databaseErrorResponse(error);
  }
  return NextResponse.redirect(new URL("/admin/categories", request.url), 303);
}
