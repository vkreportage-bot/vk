/**
 * Browser-side media upload. On Supabase the file goes straight to Storage
 * (no Vercel request-size limit), then images are converted to WebP on the
 * server. In local development it falls back to a multipart POST.
 */
import { readApiError } from "@/lib/api-error-client";

async function readJson(response: Response) {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

const MIME_BY_EXTENSION: Record<string, string> = {
  heic: "image/heic",
  heif: "image/heif",
  mov: "video/quicktime"
};

/** Some browsers (e.g. Chrome on Windows) leave the type empty for HEIC/MOV. */
function withMimeType(file: File) {
  if (file.type) return file;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const type = MIME_BY_EXTENSION[extension];
  return type ? new File([file], file.name, { type, lastModified: file.lastModified }) : file;
}

export async function uploadMedia(original: File): Promise<string> {
  const file = withMimeType(original);
  const prepareResponse = await fetch("/api/admin/media/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileType: file.type, fileSize: file.size })
  });
  if (!prepareResponse.ok) {
    throw await readApiError(prepareResponse, "Impossible de préparer l’upload.");
  }
  const target = await readJson(prepareResponse);

  if (target.mode === "local") {
    const body = new FormData();
    body.append("file", file);
    const response = await fetch("/api/admin/media", { method: "POST", body });
    if (!response.ok) throw await readApiError(response, "Upload impossible.");
    return (await readJson(response)).url as string;
  }

  const body = new FormData();
  body.append("cacheControl", "31536000");
  body.append("", file, file.name);
  const uploadResponse = await fetch(target.signedUrl as string, {
    method: "PUT",
    headers: { "x-upsert": "false" },
    body
  });
  if (!uploadResponse.ok) {
    throw await readApiError(uploadResponse, "L’envoi vers le stockage a échoué.");
  }

  if (!target.needsFinalize) return target.publicUrl as string;

  const finalizeResponse = await fetch("/api/admin/media/finalize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ objectPath: target.objectPath })
  });
  if (!finalizeResponse.ok) {
    throw await readApiError(finalizeResponse, "Conversion de l’image impossible.");
  }
  return (await readJson(finalizeResponse)).url as string;
}
