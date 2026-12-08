import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/auth";
import {
  DATABASE_MISSING,
  UNAUTHORIZED,
  databaseErrorResponse,
  validationErrorResponse
} from "@/lib/api-errors";
import { prisma } from "@/lib/prisma";

const orderSchema = z.object({
  order: z.array(z.string().min(1)).max(1000)
});

/** Saves the portfolio order: `order` must list every project id. */
export async function PUT(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json(UNAUTHORIZED, { status: 401 });
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(DATABASE_MISSING, { status: 503 });
  }

  const result = orderSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) {
    return validationErrorResponse(result.error);
  }

  const { order } = result.data;
  const existing = await prisma.project.findMany({ select: { id: true } });
  const existingIds = new Set(existing.map((project) => project.id));
  const sameSet =
    order.length === existingIds.size &&
    new Set(order).size === order.length &&
    order.every((id) => existingIds.has(id));

  if (!sameSet) {
    return NextResponse.json(
      { error: "La liste des projets a changé entre-temps. Rechargez la page puis réessayez." },
      { status: 409 }
    );
  }

  try {
    await prisma.$transaction(
      order.map((id, index) =>
        prisma.project.update({ where: { id }, data: { sortOrder: index } })
      )
    );
  } catch (error) {
    return databaseErrorResponse(error);
  }

  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true });
}
