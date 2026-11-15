import { Alert } from "./ui";

// Confirmation messages after an action redirects back with ?done=<code>
// (post-redirect-get: the page reloads cleanly with the new status).
const MESSAGES: Record<string, string> = {
  quote_sent: "Marked as sent.",
  quote_signed: "Recorded as signed. You can now create the project.",
  mr_submit: "Submitted for approval.",
  mr_approve: "Approved. Purchase can now order it.",
  mr_reject: "Rejected.",
  mr_cancel: "Cancelled.",
  po_confirm: "Order confirmed. Send it to the vendor.",
  po_cancel: "Order cancelled.",
  received: "Goods received. The cost is now on the project.",
  inv_post: "Posted. The invoice number is final and the journal entry is in the ledger.",
};

export function Flash({ code }: { code?: string }) {
  const msg = code ? MESSAGES[code] : undefined;
  if (!msg) return null;
  return <div className="mb-4"><Alert tone="success">{msg}</Alert></div>;
}
