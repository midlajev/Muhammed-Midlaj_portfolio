import { requireUser } from "@/lib/auth";

// Bare layout for printable documents: no navigation, A4-ish width, prints cleanly.
export default async function PrintLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <div className="bg-surface-2 px-4 py-6 print:bg-transparent print:p-0">
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] justify-end">
        <p className="text-sm text-muted">Use your browser's Print (Ctrl/Cmd + P) and choose "Save as PDF".</p>
      </div>
      <article className="mx-auto max-w-[210mm] bg-surface p-8 text-sm text-ink shadow-sm print:max-w-none print:p-0 print:shadow-none">{children}</article>
    </div>
  );
}
