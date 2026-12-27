import type { ReactNode } from "react";

/** Honest empty state: explains what will appear here and why it is empty. */
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line p-8 text-center">
      <p className="font-medium text-ivory">{title}</p>
      {children ? <div className="mt-2 text-sm text-mist">{children}</div> : null}
    </div>
  );
}

export function NotConfigured({ feature }: { feature: string }) {
  return (
    <EmptyState title={`${feature} is not available yet`}>
      The database connection is not configured for this deployment, so no data can be shown.
    </EmptyState>
  );
}

export function ErrorNotice({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded-md border border-crimson/60 bg-ink p-4 text-sm text-crimson">
      {message}
    </p>
  );
}
