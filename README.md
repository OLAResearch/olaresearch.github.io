# OLAResearch Website Maintenance Guide

This guide explains how the Omni Language AI Research website ([olaresearch.org](https://www.olaresearch.org/)) is built and how to add papers, publications and pages while keeping its "Nature Distilled" look.

## How Changes Go Live

1.  Work on a branch and open a pull request. Don't push to `main` directly.
2.  When the pull request is merged, GitHub Actions (`.github/workflows/static.yml`) deploys the site to GitHub Pages. On the way it rebuilds the generated parts: the author/affiliation/venue header of each paper page and the publications page.
3.  To preview locally, run `python3 scripts/update_site.py`, then open the pages in a browser.

See [`scripts/README.md`](scripts/README.md) for the generator scripts and the deploy workflow, and [`publications/README.md`](publications/README.md) for the BibTeX files.

## Repository Layout

| Path | Contents |
|---|---|
| `index.html`, `about.html`, `join.html` | Main pages |
| `<PaperName>/` (e.g. `MaLA/`, `STAGER/`) | One folder per paper page: `index.html` plus figures and PDFs |
| `paper-template/` | Starting point for a new paper page |
| `publications/` | BibTeX files (`2025.bib`, …, `preprints.bib`) and the generated publications page |
| `data/` | `paper_headers.json` (paper-page authors, affiliations, venue) and `authors.json` (author homepages) |
| `scripts/` | Python generators; see `scripts/README.md` |
| `jis/`, `news/`, `seminar/`, `pages/` | Personal pages, news posts, seminar pages, other pages |
| `static/`, `images/` | Styles, scripts, logos and photos |
| `sitemap.xml`, `robots.txt`, `llms.txt` | Search engine and crawler files |

---

## Adding a New Paper

### 1. Create the Paper Page

1.  Create a folder in the root directory named after the paper (e.g., `MyPaper/`). Its name becomes the URL (`olaresearch.org/MyPaper/`).
2.  Copy `paper-template/index.html` into it.
3.  Put figures, the PDF and other materials in the same folder.

### 2. Fill in the Placeholders
Replace these placeholders in the new `index.html`:
*   `{{PAPER_TITLE}}`: The full title (used in the heading, the browser tab and the page description).
*   `{{PDF_URL}}`: Link to the paper's PDF, e.g. `./MyPaper.pdf` for a PDF in the folder.
*   `{{EXTERNAL_URL}}`: Link to the official publication (e.g., ACL Anthology, arXiv).
*   `{{ABSTRACT}}`: The paper's summary.
*   `{{BIBTEX}}`: The BibTeX citation for the paper.

**Institutional logos**: the row of logos below the buttons is in `<div class="hero-affiliations">`; add or remove logos there. They use the `.hero-affiliation-logo` class (greyscale, coloured on hover).

### 3. Add Authors, Affiliations and Venue
The block between `<!-- paper-header:start ... -->` and `<!-- paper-header:end -->` is generated. Do not edit it by hand.

1.  Add the paper to `data/paper_headers.json`, keyed by its folder name:
    *   List the `affiliations` in order, and give each author the 1-based positions of their affiliations.
    *   Set `"corresponding": true` on the corresponding author and add a `note` (e.g. `Corresponding to name@example.org`).
    *   Set `venue` to the venue and year (e.g. `ICLR 2027`), or `arXiv 2026` for a preprint. No date is shown.
2.  Add any new author to `data/authors.json` with their `homepage` (or `null` if none is known). Prefer a personal homepage, then an institutional profile.

On the page, affiliations render as symbols (†, ‡, §, ¶, ‖, ♠, ♣, …) in list order, and `*` marks the corresponding author. An author's homepage is kept only in `data/authors.json`, and both the paper pages and the publications page use it.

### 4. Add the Paper to the Publications List
Add its BibTeX entry to the right file in `publications/` (`<year>.bib`, or `preprints.bib`). See [`publications/README.md`](publications/README.md) for how fields are shown.

### 5. Add the Page to the Sitemap
Add a line under `<!-- Paper Pages -->` in `sitemap.xml`:
```xml
<url><loc>https://www.olaresearch.org/MyPaper/</loc><priority>0.9</priority></url>
```

### 6. Feature It on the Homepage (optional)
1.  Open `index.html` and find the `<section id="papers">` section ("Selected Publications").
2.  Add a card to its `<div class="research-grid paper-grid">`, before the "More Featured Research" and "More Publications" cards:
    ```html
    <article class="research-card paper-card">
      <p class="card-kicker"><a href="AI4Health/">AI for Health</a><span aria-hidden="true"> · </span><span>ICLR 2027</span></p>
      <h3><a href="MyPaper/">Full Paper Title</a></h3>
      <p>A short one or two-sentence description of the research impact.</p>
      <a class="card-arrow" href="MyPaper/">Check Details <i class="fas fa-arrow-right"></i></a>
    </article>
    ```
    The link in the kicker points to the paper's research direction (e.g. `AI4Health/`, `MultilingualNLP/`).

### 7. Open a Pull Request
The header and the publications page are generated when it is merged. To check them first, run `python3 scripts/update_site.py`. To check the paper headers alone, run `python3 scripts/update_paper_headers.py --check`, which lists out-of-date pages without changing them.

---

## Updating the Publications Page

The page lives at `publications/index.html` (served at `/publications/`), next to the BibTeX files it is built from. It is generated on every deploy and isn't committed (it's listed in `.gitignore`).

1.  Add or edit entries in the `.bib` files under `publications/`. Each entry needs a `year`, which decides where it appears.
2.  Open a pull request. The page is rebuilt when it is merged. To preview, run `python3 scripts/update_site.py` and open `publications/index.html`.

Group members listed in `GROUP_MEMBERS` at the top of `scripts/update_publications.py` are shown in bold. Authors with a `homepage` in `data/authors.json` are linked. Full details are in [`publications/README.md`](publications/README.md).

---

## Adding a Personal Page

To add a personal bio page for a team member:

### 1. Create the Personal Directory and File
1. Create a new subdirectory in the root directory named after the member's username or identifier (e.g., `sji/`).
2. Create an `index.html` file inside this new subdirectory.
3. You can copy the layout from `jis/index.html` to use as a starting template for personal bio pages or make your own.

### 2. Configure Relative Paths
Since the page is nested inside a subdirectory, make sure all relative asset paths in your HTML file point back to the root correctly:
*   Main stylesheet: `<link rel="stylesheet" href="../static/css/index.css">`
*   Brand logo: `<img src="../images/logos/olaresearch.svg" ...>`
*   Main JavaScript file: `<script src="../static/js/main.js"></script>`

### 3. Add to the Homepage Team Grid
To link the personal page from the team section of the homepage:
1. Open the root `index.html`.
2. Locate the `<div class="team-grid">` section under `<section id="people">`.
3. Locate the member's card and update the anchor links (`href`) on the profile photo and name to point to your directory (e.g., `href="sji/"` or `href="sji/index.html"`).

### 4. Add to the Sitemap
Add the page under `<!-- Bio Pages -->` in `sitemap.xml` (e.g. `<url><loc>https://www.olaresearch.org/sji/</loc><priority>0.8</priority></url>`), then open a pull request.

---

## Adding Customized Styles

To add new custom CSS styling to pages while keeping the design cohesive:

### 1. Page-Scoped Custom Styling (Recommended)
If your styling is specific to a single page (such as a paper or a personal bio page), add it directly inside a `<style>` block within the `<head>` of that page's HTML file. This keeps the global styles clean and avoids stylesheet bloat.

### 2. Design System Variables
When writing custom CSS rules, always reference the design system's CSS variables to ensure consistency with the overall visual identity (such as colors and typography).

Key variables defined in `static/css/index.css`:
*   `var(--bg-color)`: Primary page background color (`#fdfcf9`)
*   `var(--text-primary)`: Primary text color (`#292826`)
*   `var(--text-secondary)`: Secondary text color (`#6e6b66`)
*   `var(--border-color)`: Neutral border color (`#ebe7df`)
*   `var(--surface-color)`: Background for cards and containers (`#ffffff`)
*   `var(--accent-earth)`: Primary earth tone accent color (`#b39371`)
*   `var(--accent-sage)`: Secondary sage green accent color (`#758273`)
*   `var(--font-serif)`: Serif font stack (`'Castoro', 'Georgia', serif`)
*   `var(--font-sans)`: Sans-serif font stack (`'Inter', 'Noto Sans', -apple-system, …, sans-serif`)
*   `var(--transition-smooth)`: Default smooth CSS transition curve

---

## Dependencies
*   **Styles**: `static/css/index.css` (bespoke styles, including light and dark themes). `static/css/bulma.min.css` is in the repository but no page currently loads it.
*   **Icons**: Loaded via FontAwesome 5 CDN in the `<head>`.
*   **Interactivity**: `static/js/theme.js` (light/dark theme, loaded in the `<head>`) and `static/js/main.js`.
*   **Generators**: Python 3, standard library only, no install needed. `scripts/update_site.py` runs both generators: `update_paper_headers.py` (paper-page headers) and `update_publications.py` (publications page). See [`scripts/README.md`](scripts/README.md).
*   **Hosting**: GitHub Pages, deployed by `.github/workflows/static.yml` when `main` changes.
