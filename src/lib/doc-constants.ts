/** Option lists shared by the sales-return form (client) and its PDF (server). */
export const RETURN_REASONS = [
  { key: "QUALITY", label: "Quality complaint" },
  { key: "DAMAGED", label: "Damaged in transit" },
  { key: "WRONG_PRODUCT", label: "Wrong product / batch" },
  { key: "SHORT_EXPIRY", label: "Short expiry" },
  { key: "EXCESS", label: "Excess / duplicate supply" },
  { key: "DOCUMENTATION", label: "Documentation error" },
  { key: "CANCELLED", label: "Order cancelled" },
  { key: "OTHER", label: "Other" },
];
export const QC_DISPOSITIONS = [
  { key: "ACCEPT_RESTOCK", label: "Accept & restock" },
  { key: "QUARANTINE", label: "Quarantine" },
  { key: "REJECT_DESTROY", label: "Reject / destroy" },
  { key: "RETURN_TO_SUPPLIER", label: "Return to supplier" },
];
export const RESOLUTIONS = [
  { key: "CREDIT_NOTE", label: "Credit note" },
  { key: "REPLACEMENT", label: "Replacement" },
  { key: "REFUND", label: "Refund" },
  { key: "ADJUST_NEXT_INVOICE", label: "Adjust against next invoice" },
];
