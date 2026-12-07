import { useMemo } from "react";
import { ArrowRight, BookOpen } from "lucide-react";
import { Link } from "wouter";
import { useLibraryCatalog } from "@/components/library/catalog";
import { faculties, programmesForFaculty, type Faculty } from "@/components/library/programmes";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { useSeo } from "@/lib/seo";

export default function ProgrammesPage() {
  useSeo({
    title: "Programmes & Courses in Malawi — Books by Course | Find Mabuku",
    description:
      "Browse free textbooks by university and college programme in Malawi: Education, Computing, Engineering, Health, Law, Business, Agriculture, Sciences and more. Pick your course and read the books set for it.",
    canonicalPath: "/programmes",
  });

  const { items } = useLibraryCatalog();

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) map.set(item.programme, (map.get(item.programme) ?? 0) + 1);
    return map;
  }, [items]);

  const groups = useMemo(() => {
    return faculties
      .filter((faculty) => faculty.id !== "general")
      .map((faculty) => {
        const list = programmesForFaculty(faculty.id);
        const total = list.reduce((sum, programme) => sum + (counts.get(programme.id) ?? 0), 0);
        return { faculty, list, total };
      })
      .filter((group) => group.faculty.id !== "general");
  }, [counts]);

  const academic = groups.filter((group) => group.faculty.id !== "school");
  const academicProgrammes = academic.reduce((sum, group) => sum + group.list.length, 0);
  const academicBooks = academic.reduce((sum, group) => sum + group.total, 0);
  const schoolCount = counts.get("school") ?? 0;

  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main>
        <section className="page-hero">
          <div className="container">
            <p className="eyebrow">Programmes</p>
            <h1 className="mt-3 max-w-3xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">Books for the course you actually study.</h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">Every university, college and secondary programme we collect books for — from Education (Sciences) and Computer Science to Civil Engineering, Midwifery and Accountancy. Pick your programme to see the books under it.</p>
            <div className="mt-6 flex flex-wrap items-center gap-8 border-t border-ink/10 pt-5">
              <div><p className="font-display text-2xl font-semibold text-ink">{academicProgrammes}</p><p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted">college &amp; university programmes</p></div>
              <div><p className="font-display text-2xl font-semibold text-ink">{academicBooks}</p><p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted">tertiary books &amp; papers</p></div>
              <div><p className="font-display text-2xl font-semibold text-ink">{schoolCount}</p><p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted">secondary school items</p></div>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {groups.filter((group) => group.faculty.id !== "school").map((group) => (
                <a key={group.faculty.id} href={`#faculty-${group.faculty.id}`} className="count-chip">{group.faculty.label} <span className="text-green">{group.total}</span></a>
              ))}
            </div>
          </div>
        </section>

        <section className="container space-y-14 pb-16 pt-10">
          {academic.map((group) => (
            <FacultySection key={group.faculty.id} faculty={group.faculty} total={group.total} programmes={group.list} counts={counts} />
          ))}

          <section id="faculty-school" className="scroll-mt-28">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
              <div>
                <p className="eyebrow">Secondary school</p>
                <h2 className="section-title mt-2">Form 1–4</h2>
              </div>
              <p className="text-sm text-muted">{schoolCount} items</p>
            </div>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">MSCE and JCE textbooks, revision guides, syllabi and past papers.</p>
            <Link href="/library?programme=school" className="mt-4 inline-flex items-center gap-2 rounded-xl border border-border bg-white px-5 py-4 text-sm font-semibold text-ink transition hover:border-green/40 hover:text-green">
              <BookOpen size={16} /> Open the secondary shelf <ArrowRight size={14} />
            </Link>
          </section>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function FacultySection({ faculty, total, programmes, counts }: { faculty: Faculty; total: number; programmes: ReturnType<typeof programmesForFaculty>; counts: Map<string, number> }) {
  return (
    <section id={`faculty-${faculty.id}`} className="scroll-mt-28">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="eyebrow">Faculty</p>
          <h2 className="section-title mt-2">{faculty.label}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{faculty.blurb}</p>
        </div>
        <p className="text-sm text-muted">{total} {total === 1 ? "item" : "items"}</p>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {programmes.map((programme) => {
          const count = counts.get(programme.id) ?? 0;
          return (
            <Link
              key={programme.id}
              href={`/library?programme=${programme.id}`}
              className={`group rounded-xl border bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-sm ${count > 0 ? "border-border hover:border-green/40" : "border-dashed border-border/80"}`}
            >
              <div className="flex items-start justify-between gap-3">
                <p className="font-display text-base font-semibold leading-snug text-ink group-hover:text-green">{programme.label}</p>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${count > 0 ? "bg-green/10 text-green" : "bg-cream text-muted"}`}>{count}</span>
              </div>
              <p className="mt-1.5 text-xs leading-5 text-muted">{programme.blurb}</p>
              <p className="mt-3 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[.12em] text-green">
                {count > 0 ? <>Open programme <ArrowRight size={11} /></> : "Books being added"}
              </p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
