import { NextResponse } from "next/server";
import type { ZodError } from "zod";

/** Human labels for form fields, used in validation messages. */
export const FIELD_LABELS: Record<string, string> = {
  title: "Titre",
  slug: "Slug",
  excerpt: "Résumé",
  description: "Description",
  content: "Contenu",
  client: "Client",
  location: "Lieu",
  year: "Année",
  coverUrl: "Image de couverture",
  coverAlt: "Texte alternatif de la couverture",
  author: "Auteur",
  keywords: "Mots-clés",
  metaTitle: "Meta title",
  metaDescription: "Meta description",
  publishedAt: "Date de publication",
  categoryIds: "Catégories",
  name: "Nom",
  email: "E-mail",
  phone: "Téléphone",
  subject: "Sujet",
  message: "Message",
  type: "Type de média",
  url: "URL",
  alt: "Texte alternatif"
};

type Issue = ZodError["issues"][number] & {
  minimum?: number | bigint;
  maximum?: number | bigint;
  origin?: string;
  format?: string;
};

function describeIssue(issue: Issue) {
  const plural = (n: number | bigint, word: string) =>
    `${n} ${word}${Number(n) > 1 ? "s" : ""}`;

  switch (issue.code) {
    case "too_small":
      if (issue.origin === "string") {
        return Number(issue.minimum) <= 1
          ? "champ obligatoire."
          : `${plural(issue.minimum ?? 0, "caractère")} minimum.`;
      }
      if (issue.origin === "array") return `au moins ${issue.minimum} élément(s).`;
      return `doit être supérieur ou égal à ${issue.minimum}.`;
    case "too_big":
      if (issue.origin === "string") {
        return `${plural(issue.maximum ?? 0, "caractère")} maximum.`;
      }
      if (issue.origin === "array") return `${issue.maximum} élément(s) maximum.`;
      return `doit être inférieur ou égal à ${issue.maximum}.`;
    case "invalid_type":
      return "champ obligatoire ou invalide.";
    case "invalid_format":
      return issue.format === "email" ? "adresse e-mail invalide." : "format invalide.";
    case "invalid_value":
      return "valeur non autorisée.";
    default:
      return "valeur invalide.";
  }
}

/** Turns a Zod error into readable French lines, one per field problem. */
export function formatValidationError(error: ZodError) {
  const details = error.issues.map((issue) => {
    const field = String(issue.path[0] ?? "");
    const label = FIELD_LABELS[field] ?? field;
    const text = describeIssue(issue as Issue);
    return label ? `${label} : ${text}` : text.charAt(0).toUpperCase() + text.slice(1);
  });

  return {
    error:
      details.length > 1
        ? `Le formulaire contient ${details.length} erreurs.`
        : "Le formulaire contient une erreur.",
    details
  };
}

export function validationErrorResponse(error: ZodError) {
  return NextResponse.json(formatValidationError(error), { status: 400 });
}

/** Readable message for common Prisma failures, or null if unknown. */
export function databaseErrorMessage(error: unknown) {
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code: unknown }).code)
      : "";
  if (code === "P2002") return "Ce slug est déjà utilisé. Choisissez-en un autre.";
  if (code === "P2025") return "Cet élément n’existe plus. Rechargez la page.";
  if (code === "P2003") return "Une catégorie sélectionnée n’existe plus. Rechargez la page.";
  return null;
}

export function databaseErrorResponse(error: unknown) {
  const message = databaseErrorMessage(error);
  if (!message) throw error;
  return NextResponse.json({ error: message }, { status: 409 });
}

export const UNAUTHORIZED = { error: "Session expirée. Reconnectez-vous." };
export const DATABASE_MISSING = {
  error: "La base de données n’est pas configurée (DATABASE_URL manquante)."
};
