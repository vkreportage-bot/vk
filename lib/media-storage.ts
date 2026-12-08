import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const allowedTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
  "video/mp4",
  "video/webm",
  "video/quicktime"
]);

const extensionByMime: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
  "image/gif": ".gif",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov"
};

/** Longest edge of stored images, in pixels. Larger images are scaled down. */
export const IMAGE_MAX_EDGE = 2560;
/**
 * Longest edge of animated images (GIF, animated WebP). Kept lower because
 * next/image serves animated files as-is, without responsive resizing.
 */
export const ANIMATED_IMAGE_MAX_EDGE = 1280;
/** WebP quality used for stored images (0–100). */
export const IMAGE_WEBP_QUALITY = 78;

/** Raw images uploaded straight from the browser wait here until converted. */
const INCOMING_PREFIX = "incoming/";
const INCOMING_PATH_PATTERN =
  /^incoming\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|avif|gif)$/;

type PreparedMedia = {
  buffer: Buffer;
  contentType: string;
  extension: string;
};

export type MediaUploadTarget =
  | { mode: "local" }
  | {
      mode: "supabase";
      signedUrl: string;
      objectPath: string;
      /** Images need a call to finalizeMediaUpload; videos are already final. */
      needsFinalize: boolean;
      publicUrl?: string;
    };

function getMaxUploadBytes() {
  const maxMb = Number(process.env.MAX_UPLOAD_MB || 100);
  if (!Number.isFinite(maxMb) || maxMb <= 0) {
    throw new Error("Invalid MAX_UPLOAD_MB configuration.");
  }
  return { maxMb, maxBytes: maxMb * 1024 * 1024 };
}

function validateMediaMeta(file: { type: string; size: number }) {
  if (!allowedTypes.has(file.type)) {
    throw new Error("Unsupported media type.");
  }

  const { maxMb, maxBytes } = getMaxUploadBytes();
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > maxBytes) {
    throw new Error(`File exceeds ${maxMb} MB or is empty.`);
  }
}

function getStorageMode() {
  const storageMode = (process.env.MEDIA_STORAGE || "local").trim();
  if (storageMode !== "local" && storageMode !== "supabase") {
    throw new Error(`Unsupported MEDIA_STORAGE value: ${storageMode}`);
  }
  return storageMode;
}

async function convertImageToWebp(input: Buffer) {
  try {
    const { pages = 1 } = await sharp(input).metadata();

    if (pages > 1) {
      // Animated GIF/WebP: keep every frame, delays and loop count.
      return await sharp(input, { animated: true, failOn: "error" })
        .resize({
          width: ANIMATED_IMAGE_MAX_EDGE,
          height: ANIMATED_IMAGE_MAX_EDGE,
          fit: "inside",
          withoutEnlargement: true
        })
        .webp({ quality: IMAGE_WEBP_QUALITY, effort: 4 })
        .toBuffer();
    }

    return await sharp(input, { failOn: "error" })
      .rotate()
      .resize({
        width: IMAGE_MAX_EDGE,
        height: IMAGE_MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true
      })
      .webp({ quality: IMAGE_WEBP_QUALITY, effort: 5 })
      .toBuffer();
  } catch {
    throw new Error("Image could not be processed. Is the file corrupted?");
  }
}

/**
 * Images are re-encoded to WebP (EXIF orientation applied, metadata stripped,
 * longest edge capped). Videos are stored untouched.
 */
export async function prepareMedia(file: File): Promise<PreparedMedia> {
  const input = Buffer.from(await file.arrayBuffer());

  if (!file.type.startsWith("image/")) {
    return {
      buffer: input,
      contentType: file.type,
      extension:
        extensionByMime[file.type] || path.extname(file.name).toLowerCase() || ".bin"
    };
  }

  return {
    buffer: await convertImageToWebp(input),
    contentType: "image/webp",
    extension: ".webp"
  };
}

/* ------------------------------------------------------------------ */
/* Supabase Storage                                                    */
/* ------------------------------------------------------------------ */

function encodeStoragePath(value: string) {
  return value
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
}

function getSupabaseConfig() {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  const key = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();
  const bucket = (process.env.SUPABASE_MEDIA_BUCKET || "media").trim();

  if (!rawUrl || !key) {
    throw new Error(
      "Supabase Storage is not configured. Add SUPABASE_URL and SUPABASE_SECRET_KEY."
    );
  }
  if (!bucket || bucket.includes("/") || bucket.includes("\\")) {
    throw new Error("SUPABASE_MEDIA_BUCKET is not a valid bucket name.");
  }

  const storageBase = `${new URL(rawUrl).origin}/storage/v1`;
  const encodedBucket = encodeURIComponent(bucket);

  return {
    key,
    storageBase,
    objectUrl: (objectPath: string) =>
      `${storageBase}/object/${encodedBucket}/${encodeStoragePath(objectPath)}`,
    publicUrl: (objectPath: string) =>
      `${storageBase}/object/public/${encodedBucket}/${encodeStoragePath(objectPath)}`,
    signUploadUrl: (objectPath: string) =>
      `${storageBase}/object/upload/sign/${encodedBucket}/${encodeStoragePath(objectPath)}`
  };
}

function supabaseHeaders(key: string, extra: Record<string, string> = {}) {
  const headers: Record<string, string> = { apikey: key, ...extra };
  // Legacy service_role keys are JWTs and can be sent as Bearer tokens.
  // New sb_secret_* keys are opaque API keys and must use the apikey header only.
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

async function readSupabaseError(response: Response, fallback: string) {
  try {
    const payload = (await response.json()) as { message?: string; error?: string };
    return payload.message || payload.error || fallback;
  } catch {
    return fallback;
  }
}

async function uploadBufferToSupabase(media: PreparedMedia, objectPath: string) {
  const supabase = getSupabaseConfig();

  const body = new FormData();
  body.append("cacheControl", "31536000");
  body.append(
    "",
    new Blob([new Uint8Array(media.buffer)], { type: media.contentType }),
    path.basename(objectPath)
  );

  const response = await fetch(supabase.objectUrl(objectPath), {
    method: "POST",
    headers: supabaseHeaders(supabase.key, { "x-upsert": "false" }),
    body,
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error(await readSupabaseError(response, "Supabase media upload failed."));
  }

  return supabase.publicUrl(objectPath);
}

async function createSignedUploadUrl(objectPath: string) {
  const supabase = getSupabaseConfig();
  const signPath = supabase.signUploadUrl(objectPath);

  const response = await fetch(signPath, {
    method: "POST",
    headers: supabaseHeaders(supabase.key, { "Content-Type": "application/json" }),
    body: "{}",
    cache: "no-store"
  });

  let data: { url?: string; message?: string; error?: string } = {};
  try {
    data = (await response.json()) as typeof data;
  } catch {}

  if (!response.ok || !data.url) {
    throw new Error(
      data.message ||
        data.error ||
        `Could not create Supabase upload URL (${response.status}).`
    );
  }

  // Only reuse the short-lived token; rebuild the URL from our own validated path.
  const returned = new URL(data.url, `${supabase.storageBase}/`);
  const token = returned.searchParams.get("token");
  if (!token) {
    throw new Error("Supabase did not return a signed upload token.");
  }

  return `${signPath}?token=${encodeURIComponent(token)}`;
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

/**
 * Step 1 of a direct upload: the browser sends the original file straight to
 * Supabase (bypassing the ~4.5 MB Vercel request limit). Images land in
 * `incoming/` and must be finalized; videos land in `uploads/` as-is.
 */
export async function createMediaUploadTarget(file: {
  type: string;
  size: number;
}): Promise<MediaUploadTarget> {
  validateMediaMeta(file);

  if (getStorageMode() === "local") {
    if (process.env.VERCEL) {
      throw new Error(
        "Local media storage is not persistent on Vercel. Configure MEDIA_STORAGE=supabase."
      );
    }
    return { mode: "local" };
  }

  const isImage = file.type.startsWith("image/");
  const objectPath = `${isImage ? INCOMING_PREFIX : "uploads/"}${randomUUID()}${
    extensionByMime[file.type]
  }`;
  const signedUrl = await createSignedUploadUrl(objectPath);

  return isImage
    ? { mode: "supabase", signedUrl, objectPath, needsFinalize: true }
    : {
        mode: "supabase",
        signedUrl,
        objectPath,
        needsFinalize: false,
        publicUrl: getSupabaseConfig().publicUrl(objectPath)
      };
}

/**
 * Step 2 for images: download the raw upload, convert it to WebP, store the
 * result in `uploads/` and delete the original. Returns the public URL.
 */
export async function finalizeMediaUpload(objectPath: string) {
  if (getStorageMode() !== "supabase") {
    throw new Error("Finalize is only available with MEDIA_STORAGE=supabase.");
  }
  if (!INCOMING_PATH_PATTERN.test(objectPath)) {
    throw new Error("Invalid upload path.");
  }

  const supabase = getSupabaseConfig();
  const { maxMb, maxBytes } = getMaxUploadBytes();

  const download = await fetch(supabase.objectUrl(objectPath), {
    headers: supabaseHeaders(supabase.key),
    cache: "no-store"
  });
  if (!download.ok) {
    throw new Error(await readSupabaseError(download, "Uploaded file not found."));
  }

  const declaredSize = Number(download.headers.get("content-length") || 0);
  if (declaredSize > maxBytes) {
    throw new Error(`File exceeds ${maxMb} MB.`);
  }
  const input = Buffer.from(await download.arrayBuffer());
  if (input.length === 0 || input.length > maxBytes) {
    throw new Error(`File exceeds ${maxMb} MB or is empty.`);
  }

  try {
    const media: PreparedMedia = {
      buffer: await convertImageToWebp(input),
      contentType: "image/webp",
      extension: ".webp"
    };
    return await uploadBufferToSupabase(media, `uploads/${randomUUID()}.webp`);
  } finally {
    // The raw original is never kept, whether conversion succeeded or not.
    await fetch(supabase.objectUrl(objectPath), {
      method: "DELETE",
      headers: supabaseHeaders(supabase.key),
      cache: "no-store"
    }).catch(() => undefined);
  }
}

async function saveLocally(media: PreparedMedia) {
  if (process.env.VERCEL) {
    throw new Error(
      "Local media storage is not persistent on Vercel. Configure MEDIA_STORAGE=supabase."
    );
  }

  const filename = `${randomUUID()}${media.extension}`;
  const uploadDir = path.join(process.cwd(), "public", "uploads");

  await mkdir(uploadDir, { recursive: true });
  await writeFile(path.join(uploadDir, filename), media.buffer);

  return `/uploads/${filename}`;
}

/**
 * Upload through the server (multipart body). Fine in local development; on
 * Vercel prefer createMediaUploadTarget, as request bodies are capped ~4.5 MB.
 */
export async function saveMediaLocally(file: File) {
  validateMediaMeta(file);

  const storageMode = getStorageMode();
  const media = await prepareMedia(file);

  return storageMode === "local"
    ? saveLocally(media)
    : uploadBufferToSupabase(media, `uploads/${randomUUID()}${media.extension}`);
}
