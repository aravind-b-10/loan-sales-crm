export const humanize = (s: string | null | undefined) =>
  s ? s.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "—";

export const LEAD_STATUS_LABEL: Record<string, string> = {
  NEW: "New", ASSIGNED: "Assigned", CONTACTED: "Contacted", INTERESTED: "Interested",
  NOT_INTERESTED: "Not interested", FOLLOW_UP: "Follow-up", CONVERTED: "Converted", CLOSED: "Closed",
};
export const OUTCOME_LABEL: Record<string, string> = {
  CONNECTED: "Connected", NO_ANSWER: "No answer", BUSY: "Busy", SWITCHED_OFF: "Switched off",
  WRONG_NUMBER: "Wrong number", CALLBACK: "Callback",
};
export const DOC_STATUS_LABEL: Record<string, string> = {
  PENDING: "Pending", UPLOADED: "Awaiting review", VERIFIED: "Verified", REJECTED: "Rejected",
};
export const APP_STATUS_LABEL: Record<string, string> = {
  DOCUMENTS_PENDING: "Documents pending", SUBMITTED_TO_BANK: "Submitted to bank", UNDER_REVIEW: "Under review",
  APPROVED: "Approved", REJECTED: "Rejected", DISBURSED: "Disbursed", CLOSED: "Closed",
};
export const DOC_TYPE_LABEL: Record<string, string> = {
  PAN_CARD: "PAN card", AADHAAR_CARD: "Aadhaar card", PHOTO: "Photograph", ADDRESS_PROOF: "Address proof",
  BANK_STATEMENT: "Bank statement (6 mo)", SALARY_SLIP: "Salary slips (3 mo)", FORM_16: "Form 16", ITR: "ITR (2 yrs)",
  BUSINESS_PROOF: "Business proof", PROPERTY_PAPERS: "Property papers", VEHICLE_QUOTATION: "Vehicle quotation",
};
export const LOAN_TYPE_LABEL: Record<string, string> = {
  PERSONAL: "Personal", HOME: "Home", BUSINESS: "Business", VEHICLE: "Vehicle", LAP: "Loan against property",
  GOLD: "Gold", EDUCATION: "Education",
};
export const EMPLOYMENT_LABEL: Record<string, string> = {
  SALARIED: "Salaried", SELF_EMPLOYED: "Self-employed", BUSINESS_OWNER: "Business owner", PROFESSIONAL: "Professional", OTHER: "Other",
};

export const DOCUMENT_TYPES = Object.keys(DOC_TYPE_LABEL);
export const LOAN_TYPES = Object.keys(LOAN_TYPE_LABEL);
export const EMPLOYMENT_TYPES = Object.keys(EMPLOYMENT_LABEL);
export const LEAD_STATUSES = Object.keys(LEAD_STATUS_LABEL);
export const APP_STATUSES = Object.keys(APP_STATUS_LABEL);
export const OUTCOMES = Object.keys(OUTCOME_LABEL);
