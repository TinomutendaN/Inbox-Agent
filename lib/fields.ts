// Shared between server and browser. No secrets or server imports here.

export const CONTACT_FIELDS = [
  { property: "firstname", label: "First name" },
  { property: "lastname", label: "Last name" },
  { property: "company", label: "Company" },
  { property: "jobtitle", label: "Job title" },
  { property: "phone", label: "Phone" },
  { property: "website", label: "Website" },
  { property: "lifecyclestage", label: "Lifecycle stage" },
  { property: "hs_lead_status", label: "Lead status" },
] as const;

export type ContactProperty = (typeof CONTACT_FIELDS)[number]["property"];
export type ContactProps = Partial<Record<ContactProperty, string>>;

export const LIFECYCLE_OPTIONS = [
  { value: "subscriber", label: "Subscriber" },
  { value: "lead", label: "Lead" },
  { value: "marketingqualifiedlead", label: "Marketing qualified lead" },
  { value: "salesqualifiedlead", label: "Sales qualified lead" },
  { value: "opportunity", label: "Opportunity" },
  { value: "customer", label: "Customer" },
  { value: "evangelist", label: "Evangelist" },
  { value: "other", label: "Other" },
];

export const LIFECYCLE_ORDER = LIFECYCLE_OPTIONS.filter((o) => o.value !== "other").map((o) => o.value);

export const LEAD_STATUS_OPTIONS = [
  { value: "NEW", label: "New" },
  { value: "OPEN", label: "Open" },
  { value: "IN_PROGRESS", label: "In progress" },
  { value: "OPEN_DEAL", label: "Open deal" },
  { value: "UNQUALIFIED", label: "Unqualified" },
  { value: "ATTEMPTED_TO_CONTACT", label: "Attempted to contact" },
  { value: "CONNECTED", label: "Connected" },
  { value: "BAD_TIMING", label: "Bad timing" },
];

export const CATEGORY_LABELS: Record<string, string> = {
  sales_lead: "Sales lead",
  support: "Support",
  partnership: "Partnership",
  billing: "Billing",
  job_application: "Job application",
  spam: "Spam",
  other: "Other",
};

export const STATUS_LABELS: Record<string, string> = {
  NEW: "Sorting",
  AWAITING_APPROVAL: "Needs approval",
  SENT: "Reply sent",
  LOGGED: "Saved to CRM",
  CRM_UPDATED: "Saved to CRM",
  DISMISSED: "Dismissed",
  FAILED: "Needs retry",
};

export function optionLabel(property: string, value: string | undefined) {
  if (!value) return "";
  if (property === "lifecyclestage") return LIFECYCLE_OPTIONS.find((o) => o.value === value)?.label ?? value;
  if (property === "hs_lead_status") return LEAD_STATUS_OPTIONS.find((o) => o.value === value)?.label ?? value;
  return value;
}
