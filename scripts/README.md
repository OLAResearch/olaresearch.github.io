# Site scripts

Generators for the parts of the OLAResearch website that are built from data rather than edited by hand. They need only Python 3 (standard library) and can be run from any directory: paths are resolved from the repository root.

| Script | Reads | Writes |
|---|---|---|
| `update_site.py` | everything below | everything below |
| `update_paper_headers.py` | `data/paper_headers.json`, `data/authors.json` | the header block of each paper page (`<paper>/index.html`) |
| `update_publications.py` | `publications/*.bib`, `data/authors.json` | `publications/index.html` (served at `/publications/`; not committed, see `.gitignore`) |

## Quick start

```bash
python3 scripts/update_site.py                 # regenerate everything
python3 scripts/update_site.py path/to/bibs    # read BibTeX from another folder
```

You don't have to run this before opening a pull request: GitHub Actions runs it on every deploy (see [Running on GitHub](#running-on-github)). Run it locally to preview changes, or to bring the paper-page headers in the repository up to date.

## `update_paper_headers.py`

Renders the authors, affiliations and venue line at the top of each paper page.

```bash
python3 scripts/update_paper_headers.py          # rewrite pages that are out of date
python3 scripts/update_paper_headers.py --check  # list out-of-date pages; exit 1 if any
```

- **Input:** `data/paper_headers.json` holds one entry per paper, keyed by its folder name:

  ```json
  "MyPaper": {
    "affiliations": ["ELLIS Institute Finland", "University of Turku"],
    "authors": [
      {"name": "Jane Doe", "affiliations": [2]},
      {"name": "Shaoxiong Ji", "affiliations": [1, 2], "corresponding": true}
    ],
    "note": "Corresponding to shaoxiong.ji@utu.fi",
    "venue": "ACL 2027"
  }
  ```

  Affiliation numbers are 1-based positions in `affiliations`. On the page they render as symbols in list order (†, ‡, §, ¶, ‖, ♠, ♣, ♦, ♥); `*` marks the corresponding author, and `note` is shown under the affiliations. `venue` is shown as written, with no separate date: give the venue and year (`ICLR 2027`, `EMNLP 2026 Findings`), or `arXiv` and the year for a preprint (`arXiv 2026`).
- **Output:** only the block between `<!-- paper-header:start … -->` and `<!-- paper-header:end -->` is replaced; the rest of the page is left alone. A new page copied from `paper-template/` already has the markers.
- **Warnings:** it warns about authors missing from `data/authors.json` and affiliations that no author uses, and stops with an error on an affiliation number that doesn't exist.

## `update_publications.py`

Builds the whole publications page, `publications/index.html`, from BibTeX.

```bash
python3 scripts/update_publications.py               # read publications/*.bib
python3 scripts/update_publications.py path/to/bibs  # read another folder (output still goes to publications/index.html)
```

- **Input:** the `.bib` files in `publications/` (e.g. `2027.bib`, `preprints.bib`); every `.bib` file in the folder is read. Each entry needs a `year`. The venue comes from `booktitle`, `journal`, `school` or `note`, and the Paper button links to `url` (and to `doi` when `url` is a PDF).
- **Settings** at the top of the script:
  - `GROUP_MEMBERS`: names shown in bold.
  - `MAX_VISIBLE_AUTHORS`: longer author lists collapse behind a "+N more" button.
- **Author links:** come from `data/authors.json`. Names are matched ignoring accents, case and spacing, so `J{\"o}rg Tiedemann` in BibTeX matches `Jörg Tiedemann`.

## `update_site.py`

Runs `update_paper_headers.py` and then `update_publications.py`. Its optional argument is the BibTeX folder, passed on to `update_publications.py`.

## Author database: `data/authors.json`

One entry per author, shared by both generators:

```json
"Jane Doe": {"homepage": "https://janedoe.example.org/", "source": "personal"}
```

- `homepage` is the link used on the author's name; use `null` to leave the name unlinked. Prefer a personal homepage, then an institutional profile, then a publication list or Google Scholar.
- `source` records which kind of link it is (`personal`, `institutional`, `scholar`, `publications`) and isn't shown on the site.
- Links to `olaresearch.org` open in the same tab; all others open in a new tab.

Change a homepage here once, then run `update_site.py` to update every page that names the author.

## Running on GitHub

The deploy workflow (`.github/workflows/static.yml`) runs `update_site.py` before publishing. It runs whenever `main` changes, which normally means when a pull request is merged (changes go through pull requests, not direct pushes to `main`), and from the Actions tab (**Run workflow**). So the live site is always built from the current `data/*.json` and `publications/*.bib`, even if someone forgot to run the script locally. Generated files are not committed back to the repository: `publications/index.html` exists only in the deployed site (and locally once you run the script), while the paper-page headers are committed and can lag behind until someone regenerates them. No secrets or extra setup are needed.

The `.bib` files, `data/` and `scripts/` are published with the site, like every other file in the repository.
