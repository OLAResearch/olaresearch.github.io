# Publications

The BibTeX source of the website's publications page, and the page itself.

| File | What it is |
|---|---|
| `2025.bib`, `2026.bib`, `2027.bib` | Published and accepted papers, one file per year |
| `preprints.bib` | Preprints not yet accepted anywhere |
| `index.html` | The generated page, served at [olaresearch.org/publications/](https://www.olaresearch.org/publications/). Not committed (it's in `.gitignore`): it's built on every deploy, and locally by the command below. |

## Adding or changing a paper

Add or edit the entry in the right `.bib` file on a branch and open a pull request; don't push to `main` directly. When the pull request is merged, the deploy workflow regenerates `index.html` and publishes it; nothing else is needed.

To preview the page before opening the pull request, regenerate it locally from the repository root and open `publications/index.html`:

```bash
python3 scripts/update_site.py
```

`index.html` isn't committed, so this local copy is only for previewing. The live site is always built fresh from the `.bib` files.

Every `.bib` file in this folder is read, so the file names only keep things organized. They don't decide where a paper appears: the `year` field does. When a preprint is accepted, move its entry to the year file and update its venue fields.

## How an entry is shown

```bibtex
@inproceedings{pei2026reasoning,
  title     = {Reasoning over Grammar: Can Synthetic Linguistic Reasoning Traces Enhance Low-Resource Machine Translation?},
  author    = {Pei, Renhao and Liu, Yihong and Pyysalo, Sampo and Sch{\"u}tze, Hinrich and Ji, Shaoxiong},
  booktitle = {Findings of the Association for Computational Linguistics: EMNLP 2026},
  year      = {2026},
  url       = {https://aclanthology.org/2026.findings-emnlp.281/}
}
```

| Field | Use on the page |
|---|---|
| key (`pei2026reasoning`) | Used in the page's HTML ids, so it must be unique across all files. Use only letters, digits, `-` and `_`. |
| `year` | **Required.** Picks the year group and the year filter. Entries without it are skipped with a warning. |
| `title` | The title. Braces that protect capitals (`{LLMs}`) are removed. |
| `author` | The author list. `Last, First` and `First Last` both work. LaTeX accents (`{\"u}`) and plain Unicode (`ü`) both work. `and others` becomes *et al.* |
| `booktitle`, `journal`, `school`, `note` | The venue line uses the first one present, in this order. With `school` it reads "PhD Thesis, …". If none is present, the entry type is shown instead (e.g. "Misc"). |
| `pages` | Added after the venue as "pp. …". |
| `url` | The **Paper** button. A link ending in `.pdf` (or an OpenReview PDF link) gets a PDF button. If such an entry also has a `doi`, it gets a second Paper button linking to the DOI. |
| `doi` | Used only as above. |

The **BibTeX** button shows the entry exactly as written in the file, including any extra fields such as `abstract` or `keywords`. Keep entries tidy, because visitors copy them.

Within a year, entries are ordered by the `author` field as written, then by title.

## Author names

- **Bold:** group members, listed in `GROUP_MEMBERS` at the top of `scripts/update_publications.py`.
- **Links:** authors with a `homepage` in `data/authors.json`, the same author list the paper pages use.
- **Matching:** names are compared ignoring accents, case and spacing, so `J{\"o}rg Tiedemann`, `Tiedemann, Jörg` and `Jorg Tiedemann` all match. A misspelled or differently ordered name won't match, so write names the way they appear in those two places.
- **Long author lists:** lists longer than 12 authors (`MAX_VISIBLE_AUTHORS`) collapse behind a "+N more" button. The first author, the last author and every group member stay visible.

## More

See [`scripts/README.md`](../scripts/README.md) for the generator scripts, the author list and the deploy workflow.
