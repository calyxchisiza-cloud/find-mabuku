# Malawi education library — delivery checklist

## Catalog and discovery

- [x] Public catalog supports broad sectors and levels, including primary, secondary, tertiary, TVET, teacher education, Cambridge and other curricula.
- [x] Secondary filters include Forms 1–4 where applicable, while the data model accepts other levels and qualification names.
- [x] Catalog supports past papers, textbooks, workbooks, revision guides, teacher guides, dictionaries, syllabi, course materials and other learning resources.
- [x] Search and filters cover subject, year, paper type, sector/curriculum and resource category.
- [x] Public listings show only published records with a hosted file and cleared rights status. Source-only records remain internal provenance and are hidden from the public catalog.
- [x] Six real rights-cleared PDFs are hosted: Malawi National Education Standards, the OpenStax Student Getting Started Guide, two Siyavula Mathematics Grade 7 books and two Siyavula Natural Sciences Grade 7 books.

## Reader and sharing

- [x] Learners can view approved PDF or image files inside the site and download hosted PDFs when available.
- [x] Paper and resource metadata includes provenance, source label, rights status, publication status and optional page count.
- [x] Learners can submit files or source information anonymously; submissions stay private and quarantined until moderation.
- [x] The interface is responsive on phones, tablets and computers.

## Administration

- [x] Administrators can review anonymous submissions, inspect provenance and rights declarations, and approve or reject queue items.
- [x] Administrators can directly upload PDF, JPG or PNG papers with metadata and rights status.
- [x] Approved community files are copied from private quarantine storage to public storage.
- [x] Administrators can catalog books and other resources with sector, curriculum, publisher, level, subject, source and rights metadata.
- [x] Add a dedicated admin resource-file upload form for books and guides, reusing the approved hosted-file workflow.

## AI study features

- [x] Learners can generate original question-and-answer practice packs with explanations and difficulty labels.
- [x] Learners can provide topic evidence for a non-guaranteed exam-pattern practice guide.
- [x] Learners can scan a paper image for legible text, topic detection, summaries and original study questions.
- [x] AI outputs are labeled as study aids and do not claim leaked exam content, official marking schemes or guaranteed predictions.
- [x] AI runs record feature kind, subject, sector/level, input summary, result and completion status.

## Rights, data and validation

- [x] Third-party PDFs are not mirrored unless permission, uploader ownership, public-domain status or an explicit reusable licence is recorded.
- [x] Copyrighted textbooks, Cambridge materials and unclear-rights examination papers remain source-linked or private until rights are cleared.
- [x] Database migrations cover papers, anonymous submissions, educational resources, AI runs and user/admin roles.
- [x] Public and private storage helpers separate published resources from quarantined uploads.
- [x] Route manifest declares `/`, `/admin` and `/404`.
- [x] `pnpm check` and the production build pass; the remaining Vite config.js message is a non-fatal existing warning.
