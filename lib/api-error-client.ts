/**
 * Browser-side helper: turns any API error response (JSON, legacy Zod
 * flatten, HTML error page…) into a message the admin can read.
 */
export class ApiError extends Error {
  details: string[];

  constructor(message: string, details: string[] = []) {
    super(message);
    this.name = "ApiError";
    this.details = details;
  }
}

function legacyFieldErrors(value: unknown): string[] {
  if (!value || typeof value !== "object") return [];
  const { formErrors = [], fieldErrors = {} } = value as {
    formErrors?: string[];
    fieldErrors?: Record<string, string[] | undefined>;
  };
  return [
    ...formErrors,
    ...Object.entries(fieldErrors).flatMap(([field, messages]) =>
      (messages ?? []).map((message) => `${field} : ${message}`)
    )
  ];
}

export async function readApiError(response: Response, fallback = "Une erreur est survenue.") {
  let data: unknown = null;
  try {
    data = await response.clone().json();
  } catch {
    if (response.status === 401) return new ApiError("Session expirée. Reconnectez-vous.");
    if (response.status === 413) {
      return new ApiError("Le fichier est trop volumineux pour être envoyé.");
    }
    if (response.status >= 500) {
      return new ApiError(`Erreur serveur (${response.status}). Réessayez dans un instant.`);
    }
    return new ApiError(fallback);
  }

  const payload = (data ?? {}) as { error?: unknown; message?: unknown; details?: unknown };
  const details = Array.isArray(payload.details)
    ? payload.details.map(String)
    : legacyFieldErrors(payload.error);

  if (typeof payload.error === "string") return new ApiError(payload.error, details);
  if (typeof payload.message === "string") return new ApiError(payload.message, details);
  if (details.length) return new ApiError("Le formulaire contient des erreurs.", details);
  return new ApiError(fallback);
}
