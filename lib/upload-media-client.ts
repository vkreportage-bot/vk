/**
 * Browser-side media upload. On Supabase the file goes straight to Storage
 * (no Vercel request-size limit), then images are converted to WebP on the
 * server. In local development it falls back to a multipart POST.
 */
async function readJson(response: Response) {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function errorFrom(data: Record<string, unknown>, fallback: string) {
  return new Error(typeof data.error === "string" ? data.error : fallback);
}

export async function uploadMedia(file: File): Promise<string> {
  const prepareResponse = await fetch("/api/admin/media/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileType: file.type, fileSize: file.size })
  });
  const target = await readJson(prepareResponse);
  if (!prepareResponse.ok) throw errorFrom(target, "Impossible de préparer l’upload.");

  if (target.mode === "local") {
    const body = new FormData();
    body.append("file", file);
    const response = await fetch("/api/admin/media", { method: "POST", body });
    const data = await readJson(response);
    if (!response.ok) throw errorFrom(data, "Upload impossible.");
    return data.url as string;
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
    const data = await readJson(uploadResponse);
    const message =
      (typeof data.message === "string" && data.message) ||
      (typeof data.error === "string" && data.error) ||
      "L’envoi vers le stockage a échoué.";
    throw new Error(message);
  }

  if (!target.needsFinalize) return target.publicUrl as string;

  const finalizeResponse = await fetch("/api/admin/media/finalize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ objectPath: target.objectPath })
  });
  const finalized = await readJson(finalizeResponse);
  if (!finalizeResponse.ok) throw errorFrom(finalized, "Conversion de l’image impossible.");
  return finalized.url as string;
}
