import { useMemo, useState } from "react";
import { HandHeart, Upload } from "lucide-react";
import { SubmitPaperModal } from "./SubmitPaperModal";
import type { LibraryItem } from "./catalog";

// JCE and MSCE subjects offered in Malawi secondary schools. A subject with
// few past papers in the library is shown as "wanted" so students and
// teachers know which uploads help most.
const SECONDARY_SUBJECTS = [
  "Agriculture", "Biology", "Bible Knowledge", "Business Studies", "Chemistry", "Chichewa", "Clothing and Textiles",
  "Computer Studies", "English", "French", "Geography", "History", "Home Economics", "Mathematics", "Additional Mathematics",
  "Metalwork", "Physics", "Social and Life Skills", "Technical Drawing", "Woodwork",
];
const WANTED_BELOW = 10;

type Wanted = { exam: "JCE" | "MSCE"; subject: string; count: number };

export function WantedPapers({ items }: { items: LibraryItem[] }) {
  const [upload, setUpload] = useState<Wanted | null>(null);

  const wanted = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      if (item.category !== "papers") continue;
      const exam = /msce/i.test(item.qualification ?? "") ? "MSCE" : /jce/i.test(item.qualification ?? "") ? "JCE" : null;
      if (!exam) continue;
      const key = `${exam}|${item.subject.trim().toLowerCase()}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const rows: Wanted[] = [];
    for (const exam of ["JCE", "MSCE"] as const) {
      for (const subject of SECONDARY_SUBJECTS) {
        const count = counts.get(`${exam}|${subject.toLowerCase()}`) ?? 0;
        if (count < WANTED_BELOW) rows.push({ exam, subject, count });
      }
    }
    return rows.sort((a, b) => a.count - b.count).slice(0, 10);
  }, [items]);

  if (wanted.length === 0) return null;

  return (
    <section className="mt-6 rounded-2xl border border-border bg-cream/60 p-4">
      <div className="flex items-start gap-3">
        <HandHeart size={20} className="mt-0.5 shrink-0 text-green" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">Papers we need most</p>
          <p className="mt-1 text-sm leading-6 text-muted">These subjects have the fewest past papers. If you are a teacher or student with a copy, upload it so every learner can revise with it.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {wanted.map((row) => (
              <button
                key={`${row.exam}-${row.subject}`}
                type="button"
                onClick={() => setUpload(row)}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-green/40 hover:text-green"
              >
                <Upload size={12} /> {row.exam} {row.subject} <span className="font-normal text-muted">· {row.count === 0 ? "none yet" : `${row.count} so far`}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      {upload && (
        <SubmitPaperModal
          onClose={() => setUpload(null)}
          prefill={{ title: `${upload.exam} ${upload.subject} paper`, subject: upload.subject, form: upload.exam === "JCE" ? "Form 2" : "Form 4", level: "secondary" }}
        />
      )}
    </section>
  );
}
