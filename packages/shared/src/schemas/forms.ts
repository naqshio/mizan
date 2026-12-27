import { z } from "zod";
import { School } from "./primitives";

/** Honeypot: real users never see or fill this field. */
const Honeypot = z.string().max(0, "Invalid submission").optional();

export const ProvisionScholarInput = z.object({
  fullName: z.string().trim().min(2).max(120),
  title: z.string().trim().min(2).max(80),
  specialization: z.string().trim().min(2).max(160),
  school: School,
  institution: z.string().trim().min(2).max(160),
  email: z.string().trim().toLowerCase().email().max(254),
  temporaryPassword: z
    .string()
    .min(14, "At least 14 characters")
    .max(128)
    .regex(/[a-z]/, "Include a lowercase letter")
    .regex(/[A-Z]/, "Include an uppercase letter")
    .regex(/[0-9]/, "Include a digit"),
});
export type ProvisionScholarInput = z.infer<typeof ProvisionScholarInput>;

export const BUDGET_BANDS = ["under_5k", "5k_25k", "25k_100k", "over_100k", "not_sure"] as const;
export const InquiryInput = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  organization: z.string().trim().max(160).optional(),
  budgetBand: z.enum(BUDGET_BANDS),
  message: z.string().trim().min(20).max(4000),
  website: Honeypot,
});
export type InquiryInput = z.infer<typeof InquiryInput>;

export const REPORT_CATEGORIES = ["misinformation", "islamophobia", "fake_quote", "other"] as const;
export const ReportInput = z.object({
  url: z.string().trim().url().max(2048).optional(),
  description: z.string().trim().min(10).max(2000),
  category: z.enum(REPORT_CATEGORIES),
  website: Honeypot,
});
export type ReportInput = z.infer<typeof ReportInput>;

export const PasswordChangeInput = z
  .object({
    password: ProvisionScholarInput.shape.temporaryPassword,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match" });
