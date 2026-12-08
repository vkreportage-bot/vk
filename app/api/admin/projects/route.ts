import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { DATABASE_MISSING, UNAUTHORIZED, databaseErrorResponse, validationErrorResponse } from "@/lib/api-errors";
import { prisma } from "@/lib/prisma";
import { projectSchema } from "@/lib/schemas";

function parseProjectForm(form: FormData) {
  return {
    title: form.get("title"),
    slug: form.get("slug"),
    excerpt: form.get("excerpt"),
    description: form.get("description"),
    client: form.get("client") || null,
    location: form.get("location") || null,
    year: form.get("year") ? Number(form.get("year")) : null,
    coverUrl: form.get("coverUrl"),
    featured: form.get("featured") === "true",
    published: form.get("published") === "true",
    categoryIds: form.getAll("categoryIds").map(String)
  };
}

export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json(UNAUTHORIZED, { status: 401 });
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(DATABASE_MISSING, { status: 503 });
  }

  const form = await request.formData();
  const result = projectSchema.safeParse(parseProjectForm(form));

  if (!result.success) {
    return validationErrorResponse(result.error);
  }

  const { categoryIds, ...data } = result.data;

  let project;
  try {
    // New projects appear first in the portfolio.
    const first = await prisma.project.findFirst({
      orderBy: { sortOrder: "asc" },
      select: { sortOrder: true }
    });
    project = await prisma.project.create({
      data: {
        ...data,
        sortOrder: (first?.sortOrder ?? 1) - 1,
        categories: {
          connect: categoryIds.map((id) => ({ id }))
        }
      }
    });
  } catch (error) {
    return databaseErrorResponse(error);
  }

  return NextResponse.redirect(
    new URL(`/admin/projects/${project.slug}`, request.url),
    303
  );
}
