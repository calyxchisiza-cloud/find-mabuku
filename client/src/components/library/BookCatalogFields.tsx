import { programmes, programmeLabel, type ProgrammeId } from "./programmes";

export const secondaryForms = ["Form 1", "Form 2", "Form 3", "Form 4"] as const;
export const universityYears = ["Year 1", "Year 2", "Year 3", "Year 4", "Year 5", "Year 6"] as const;
export const primaryStandards = ["Standard 1", "Standard 2", "Standard 3", "Standard 4", "Standard 5", "Standard 6", "Standard 7", "Standard 8"] as const;
export const universityProgrammes = programmes.filter((programme) => programme.faculty !== "school" && programme.faculty !== "general");

export type CatalogLevel = "primary" | "secondary" | "university";

export type CatalogFieldsValue = {
  level: CatalogLevel;
  form: string;
  programme: ProgrammeId;
  subject: string;
  year: string;
};

export function catalogPlacement(value: CatalogFieldsValue) {
  if (value.level === "primary") {
    return {
      qualification: "Primary school",
      form: primaryStandards.includes(value.form as (typeof primaryStandards)[number]) ? value.form : "Standard 1",
      subject: value.subject.trim(),
      year: Number(value.year),
    };
  }
  if (value.level === "secondary") {
    return {
      qualification: "Secondary school",
      form: secondaryForms.includes(value.form as (typeof secondaryForms)[number]) ? value.form : "Form 1",
      subject: value.subject.trim(),
      year: Number(value.year),
    };
  }
  return {
    qualification: programmeLabel(value.programme),
    form: universityYears.includes(value.form as (typeof universityYears)[number]) ? value.form : "Year 1",
    subject: value.subject.trim(),
    year: Number(value.year),
  };
}

export function BookCatalogFields({
  value,
  onChange,
  subjectLabel,
  yearMin = 1900,
}: {
  value: CatalogFieldsValue;
  onChange: (next: CatalogFieldsValue) => void;
  subjectLabel?: string;
  yearMin?: number;
}) {
  const setLevel = (level: CatalogLevel) => {
    onChange({
      ...value,
      level,
      form: level === "primary" ? "Standard 1" : level === "secondary" ? "Form 1" : "Year 1",
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="field-label">Who is this book for?</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <button type="button" onClick={() => setLevel("primary")} className={`rounded-xl border px-4 py-3 text-left text-sm font-semibold ${value.level === "primary" ? "border-green bg-green/10 text-green" : "border-border bg-white text-ink"}`}>
            Primary school
            <span className="mt-1 block text-xs font-normal text-muted">Standard 1 to Standard 8, with the subject and year.</span>
          </button>
          <button type="button" onClick={() => setLevel("secondary")} className={`rounded-xl border px-4 py-3 text-left text-sm font-semibold ${value.level === "secondary" ? "border-green bg-green/10 text-green" : "border-border bg-white text-ink"}`}>
            Secondary school
            <span className="mt-1 block text-xs font-normal text-muted">Form 1 to Form 4, with the subject and year.</span>
          </button>
          <button type="button" onClick={() => setLevel("university")} className={`rounded-xl border px-4 py-3 text-left text-sm font-semibold ${value.level === "university" ? "border-green bg-green/10 text-green" : "border-border bg-white text-ink"}`}>
            University / college
            <span className="mt-1 block text-xs font-normal text-muted">Programme, course, year of study and publication year.</span>
          </button>
        </div>
      </div>

      {value.level !== "university" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field-label">Class
            <select required value={value.form} onChange={(event) => onChange({ ...value, form: event.target.value })}>
              {(value.level === "primary" ? primaryStandards : secondaryForms).map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label className="field-label">{subjectLabel ?? "Subject"}
            <input required value={value.subject} onChange={(event) => onChange({ ...value, subject: event.target.value })} placeholder="e.g. Mathematics" />
          </label>
          <label className="field-label">Year of the book
            <input required type="number" min={yearMin} max="2100" value={value.year} onChange={(event) => onChange({ ...value, year: event.target.value })} placeholder="2024" />
          </label>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field-label">Programme
            <select required value={value.programme} onChange={(event) => onChange({ ...value, programme: event.target.value as ProgrammeId })}>
              {universityProgrammes.map((programme) => <option key={programme.id} value={programme.id}>{programme.label}</option>)}
            </select>
          </label>
          <label className="field-label">{subjectLabel ?? "Course"}
            <input required value={value.subject} onChange={(event) => onChange({ ...value, subject: event.target.value })} placeholder="e.g. Crop Production" />
          </label>
          <label className="field-label">Year of study
            <select required value={value.form} onChange={(event) => onChange({ ...value, form: event.target.value })}>
              {universityYears.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label className="field-label">Year of the book
            <input required type="number" min={yearMin} max="2100" value={value.year} onChange={(event) => onChange({ ...value, year: event.target.value })} placeholder="2024" />
          </label>
        </div>
      )}
    </div>
  );
}
