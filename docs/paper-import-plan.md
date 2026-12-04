# Malawi education library: hosted-file and rights plan

The library is broader than JCE and MSCE. It supports primary, secondary, tertiary, TVET, teacher education, Cambridge and other curricula, with Forms 1–4 represented where relevant. The same rights process applies to past papers, books, guides, syllabi and other learning materials.

## Public-catalog rule

The public catalog contains only records that are published, have a file hosted in project storage and have a cleared rights status. A publicly viewable URL is not by itself permission to copy or rehost a PDF. Source-only records may be retained for internal provenance and future permission work, but they are hidden from public listings until an approved file exists.

The supported cleared statuses are `permission_cleared`, `user_owned`, public-domain status or a verified open licence. `link_only` is the safe default for third-party material. Anonymous uploads remain private and quarantined until an administrator reviews the file, provenance, malware scan, metadata and rights declaration.

## Import roadmap

The first phase should prioritize small, clearly licensed or permission-cleared files across several sectors: open school and teacher-education materials, public standards and policy documents, openly licensed tertiary texts, TVET guides and user-owned revision papers. Later phases can add rights-cleared primary and secondary past papers, including JCE/MSCE Forms 1–4, without making those qualifications the whole product.

Protected examination papers, commercial textbooks and Cambridge materials must not be mirrored merely because they are searchable or downloadable. Cambridge and other publisher resources can be cataloged as source records, while hosted copies require permission or an explicit reusable licence. Current or unreleased examination materials must never be published.

## Current hosted files

Six real PDFs are currently stored and published through the in-site reader: Malawi National Education Standards, the OpenStax Student Getting Started Guide, Siyavula Mathematics Grade 7A and 7B, and Siyavula Natural Sciences Grade 7A and 7B. The Siyavula books are regional supplementary resources and are published under the source's stated Creative Commons Attribution licence. The importer records source and rights metadata alongside each file.

## Provenance sources

Useful discovery and official sources include the Malawi National Examinations Board website and downloads pages, the University of Malawi College of Medicine open-educational-resources page, OpenStax, the National Planning Commission education standards PDF, Kizito Chikuni, TutorConnect Malawi, EasyLinks, FiloKin and Cambridge Education. Discovery sources do not automatically grant redistribution rights and should be kept as provenance until a licence or permission is verified.

## Platform implementation

The database stores sector or qualification text rather than a JCE/MSCE-only enum. Public paper and resource procedures filter for published, rights-cleared hosted files. Private object storage holds quarantined submissions, while approved files are copied to public storage. The embedded reader handles approved PDFs and images. AI-generated questions, summaries and pattern guidance are original study aids, not leaked content, official marking schemes or guaranteed predictions.

## References

- MANEB official website: https://www.maneb.edu.mw/
- MANEB downloads: https://www.maneb.edu.mw/downloads.html
- KUHES open educational resources: https://library.kuhes.ac.mw/open-educational-resources/
- OpenStax Algebra 1 and licence information: https://openstax.org/details/books/algebra-1
- OpenStax Prealgebra API metadata: https://openstax.org/apps/cms/api/books/prealgebra-2e/
- Malawi National Education Standards: https://npc.mw/wp-content/uploads/2020/07/NATIONAL-EDUCATION-STANDARS.pdf
- Kizito Chikuni resource index: https://kizitochikuni.com/pdfs
- TutorConnect past-papers library: https://www.tutorconnectmw.com/resources/past-papers
- EasyLinks: https://easylinksmw.com/
- FiloKin: https://filokin.com/pdfs
- Cambridge Education: https://www.cambridge.org/education/
