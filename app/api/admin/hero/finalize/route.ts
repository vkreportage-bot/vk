import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { finalizeMediaUpload } from "@/lib/media-storage";

// Downloading and re-encoding a large photo can take a few seconds.
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Session expirée. Reconnectez-vous." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { objectPath?: unknown };
    const objectPath = typeof body.objectPath === "string" ? body.objectPath : "";
    const url = await finalizeMediaUpload(objectPath, {
      destinationPrefix: "hero/",
      stillImagesOnly: true
    });
    return NextResponse.json({ url });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Conversion de l’image impossible."
      },
      { status: 400 }
    );
  }
}
