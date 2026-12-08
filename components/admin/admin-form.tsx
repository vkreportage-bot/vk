"use client";

import { useState } from "react";
import { readApiError } from "@/lib/api-error-client";
import { useAdminError } from "@/components/admin/error-dialog";

type AdminFormProps = Omit<React.FormHTMLAttributes<HTMLFormElement>, "action" | "method" | "onSubmit"> & {
  action: string;
  /** Return false to cancel the submission (e.g. a confirm prompt). */
  beforeSubmit?: () => boolean;
  errorTitle?: string;
};

/**
 * Posts like a native form but in the background: on success it follows the
 * server redirect, on failure it shows a readable error in the admin modal
 * instead of a raw JSON page.
 */
export function AdminForm({ action, beforeSubmit, errorTitle, children, ...props }: AdminFormProps) {
  const showError = useAdminError();
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || (beforeSubmit && !beforeSubmit())) return;

    setPending(true);
    try {
      const response = await fetch(action, {
        method: "POST",
        body: new FormData(event.currentTarget)
      });

      if (!response.ok) {
        showError(await readApiError(response), errorTitle);
        return;
      }

      window.location.assign(response.redirected ? response.url : window.location.href);
    } catch {
      showError("Connexion impossible. Vérifiez votre réseau et réessayez.", errorTitle);
    } finally {
      setPending(false);
    }
  }

  return (
    <form action={action} method="post" onSubmit={onSubmit} aria-busy={pending} {...props}>
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
    </form>
  );
}
