import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { createMediaUploadTarget } from "@/lib/media-storage";

export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { fileType?: unknown; fileSize?: unknown };
    const target = await createMediaUploadTarget({
      type: typeof body.fileType === "string" ? body.fileType : "",
      size: Number(body.fileSize || 0)
    });
    return NextResponse.json(target);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not prepare upload." },
      { status: 400 }
    );
  }
}
