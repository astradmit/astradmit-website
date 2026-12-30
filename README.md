# Astradmit website

Static website for Astradmit (independent MBA and Master's admissions advisory), hosted on Firebase Hosting.

- `site/` holds the website files that are published.
- `firebase.json` and `.firebaserc` configure Firebase Hosting.
- `content/posts/` holds one Markdown file per article or video shown on the Resources page.
- `scripts/build-resources.mjs` turns those files into web pages every time the site is published.
- `.github/workflows/` builds the Resources pages, then deploys a preview for every pull request and the live site when a pull request is merged into `main`.

## How to change the website

1. Make your edit on a new branch and open a pull request.
2. Open the preview link that appears on the pull request and check your change.
3. Merge the pull request. The live site updates in about two minutes.

Never edit `main` directly. See the Astradmit Deploy and Update Guide for step-by-step instructions.

## Adding an article or video

1. In `content/posts/`, copy `_TEMPLATE-article.md` or `_TEMPLATE-video.md` and rename the copy, for example `2026-11-14-gmat-or-gre.md`.
2. Fill in the details at the top and write the post below them.
3. Open a pull request, check the preview link, and merge.

Files starting with `_` are templates and are never published. Add `draft: true` to hide a post until it is ready.

## Knowledge Hub classification

Add these front-matter fields to each new article or video:

```yaml
Education: mba-masters
Cluster: planning-career-strategy
```

Use one primary cluster from this list:

- `planning-career-strategy`
- `profile-evaluation-development`
- `test-preparation`
- `school-selection-roi-scholarships`
- `essays-application-materials`
- `interviews-admission-outcomes`

The existing `Tags` field remains available for search. Missing cluster metadata triggers a build warning; the post still appears in All articles. Unknown cluster or pathway values stop the build to prevent accidental misclassification. New pathways can be registered in `PATHWAYS` in `scripts/build-resources.mjs` when launched. Run `node scripts/build-resources.mjs` locally to generate the hub, category pages, search page and sitemap. Do not commit generated pages or build-time sitemap/llms.txt changes. The existing CI builds them automatically. Existing article slugs remain unchanged.

## Short videos carousel

The YouTube Shorts carousel on Home is built from the channel's public feed. A scheduled run checks the channel every 6 hours and only rebuilds and publishes the site when there is a new Short that the live site does not show yet. If nothing is new, the run ends without changing anything.

To refresh the carousel straight away, open **Actions**, choose **Deploy to Firebase Hosting on merge**, and press **Run workflow**. Manual runs and merges to `main` always publish.

### Master's programme guides

The existing `node scripts/build-resources.mjs` command also builds the Master's Programme Explorer and all guide pages under `site/resources/masters/`. No additional package or deployment workflow is needed. Guide source files live in `content/posts/` with `layout: masters-guide` in the front matter; their HTML body retains the approved guide layout, comparison tables, source links and descriptive anchors. These guide posts are listed separately from the six existing admissions categories, but are included in the sitemap, RSS feed and `llms.txt`.

The Master's catalogue is generated automatically at every resource build. `content/masters/catalogue.json` is the single academic-domain / guide mapping, and the published guide bodies are the degree and university source:

- **Add a university to an existing degree:** add its table row inside the corresponding `<details class="award-card" id="...">` in the guide. University counts and Explorer search terms regenerate automatically.
- **Add a degree title to an existing guide:** add another award-card, with a unique, stable ID beginning with the guide slug plus `-degree-`, a summary title, and at least one university row in its table body. Copy the existing award-card structure. The homepage, Explorer and domain totals update automatically; do not repeat the degree in a separate index.
- **Add a programme guide:** publish another `layout: masters-guide` post, include the degree catalogue and detailed `data-nav="university-comparison"` table, and add its slug and display label to the appropriate domain in `catalogue.json`. To launch an entirely new domain, add a domain object with a unique ID, label, SVG icon path and guide mapping. Every published guide must be mapped exactly once.
- Drafts, templates, ordinary admissions articles and domain entries with no published guides do not contribute to published catalogue counts. Adding a university row to an existing degree title changes the university count, not the number of degree options. A degree title added to a guide increases the degree-option total.

`scripts/masters-catalogue.mjs` builds the Explorer links, all-guides directory, Resources domain cards and homepage counters from that published catalogue, and validates the degree anchors and guide mappings. Keep the template placeholders and homepage `data-master-count` attributes intact. Run `node --test scripts/masters-catalogue.test.mjs` for the count / mapping regression checks and `node scripts/build-resources.mjs` to reproduce the deployment build.

The HTML shells / jump navigation remain in `content/masters/`. Do not edit or commit generated `site/resources/` pages, RSS, sitemap or llms.txt. The homepage contains readable fallback counts, refreshed to the actual values during every build. `site/assets/css/masters.css` and `site/assets/js/masters.js` are used for the Master's pages only. Existing admissions lists and search use six cards per page.

For an admissions article with a long editorial headline, optional `seo_title` front matter sets a shorter HTML title/social title while leaving the original article heading, canonical URL and structured-data headline intact.

The homepage and Master’s directory count distinct catalogue degree titles across all published guides (case/whitespace-normalised), not the number of university offerings. A title can appear in multiple pathways without increasing the total twice; the individual guide links are retained. Named fields, concentrations and specialisations displayed in an approved guide remain labelled as such. Online-only and private qualifications excluded by the article should remain in prose, not award cards.
