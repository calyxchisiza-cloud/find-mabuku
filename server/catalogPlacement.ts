import { TRPCError } from "@trpc/server";

const SECONDARY_FORMS = new Set(["Form 1", "Form 2", "Form 3", "Form 4"]);
const UNIVERSITY_YEARS = new Set(["Year 1", "Year 2", "Year 3", "Year 4", "Year 5", "Year 6"]);
const PRIMARY_STANDARDS = new Set(["Standard 1", "Standard 2", "Standard 3", "Standard 4", "Standard 5", "Standard 6", "Standard 7", "Standard 8"]);

export function assertBookPlacement(input: {
  qualification?: string | null;
  form: string;
  subject: string;
  year?: number | null;
}) {
  const qualification = input.qualification?.trim() ?? "";
  const form = input.form.trim();
  if (!qualification) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Choose secondary school or university / college." });
  }
  if (!input.subject.trim()) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Add the subject or course." });
  }
  if (!input.year || input.year < 1900) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Add the year this book or paper is for." });
  }

  if (/primary|pslce/i.test(qualification) || PRIMARY_STANDARDS.has(form)) {
    if (!PRIMARY_STANDARDS.has(form) && !/^Standards?\s*[1-8]/i.test(form)) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Choose the primary school class: Standard 1 to Standard 8." });
    }
    return;
  }

  const secondary = /secondary|jce|msce/i.test(qualification) || SECONDARY_FORMS.has(form);
  const university = /tertiary|universit|college|diploma|degree/i.test(qualification) || UNIVERSITY_YEARS.has(form) || (!secondary && Boolean(qualification));

  if (secondary && !university) {
    if (!SECONDARY_FORMS.has(form) && !/^Forms?\s*[1-4]/i.test(form)) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Choose the secondary school class: Form 1, Form 2, Form 3 or Form 4." });
    }
    return;
  }

  if (!UNIVERSITY_YEARS.has(form) && !/^Years?\s*[1-6]/i.test(form)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Choose the university year of study, such as Year 1." });
  }
}
