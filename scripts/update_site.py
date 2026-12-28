#!/usr/bin/env python3
"""
Regenerate all generated parts of the OLAResearch website in one run:

  1. Paper-page headers (authors, affiliations, venue)  -> update_paper_headers.py
  2. The publications page (publications/index.html)   -> update_publications.py

Usage:
  python3 scripts/update_site.py                  # BibTeX files read from <repo>/publications
  python3 scripts/update_site.py path/to/bibs     # BibTeX files read from another folder
"""

import os
import sys

sys.dont_write_bytecode = True  # keep __pycache__ out of the site folder
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import update_paper_headers
import update_publications


def main():
    root = update_publications.ROOT
    pub_dir = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(root, "publications")

    print("== Paper headers")
    sys.argv = [sys.argv[0]]  # update_paper_headers reads flags from sys.argv
    update_paper_headers.main()

    print("\n== Publications page")
    update_publications.build_publications_page(pub_dir, update_publications.OUTPUT_FILE)


if __name__ == "__main__":
    main()
