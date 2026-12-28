#!/usr/bin/env python3
"""
Publications Page Generator for OLAResearch website.
Parses the BibTeX files in `publications/` and generates `publications/index.html`.
"""

import html
import json
import re
import os
import sys
import unicodedata

# Author database shared with update_paper_headers.py: names map to
# {"homepage": url-or-null, ...}. Authors with a homepage are linked.
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # repository root
AUTHORS_FILE = os.path.join(ROOT, "data", "authors.json")
OUTPUT_FILE = os.path.join(ROOT, "publications", "index.html")  # served at /publications/

# Links into this site open in the same tab.
SITE_PREFIXES = ("https://olaresearch.org/", "https://www.olaresearch.org/", "/", "./")

# Define members of the research group to highlight in the author list
GROUP_MEMBERS = {
    "Shaoxiong Ji", "Zihao Li", "Renhao Pei", "Mingyuan Li",
    "Mohsinul Kabir", "Yicong Wu", "Naveen Vakada", "Zhibo Man",
    "Chenxin Chen", "Haonan Zhang",
    "Matti Hölttä", "Miikael Mändmets", "Verneri Sirva", "Faizan Ahmad"
}

# How many authors are shown by default. Lists of at most this many render in
# full; longer ones fill these slots and hide the rest behind a "+N more"
# toggle.
MAX_VISIBLE_AUTHORS = 12

# Sentinel used for BibTeX's "and others".
ET_AL = "\x00et al.\x00"

def clean_name_for_compare(name):
    """Normalize names for comparison, ignoring accents, spacing, and capitalization."""
    # Convert characters like 'ö' to 'o', 'á' to 'a'
    normalized = ''.join(
        c for c in unicodedata.normalize('NFD', name)
        if unicodedata.category(c) != 'Mn'
    )
    # Strip non-alphabetic chars and lowercase
    return re.sub(r'[^a-zA-Z]', '', normalized).lower()

def clean_latex(text):
    """Clean LaTeX accent commands and capitalization-protection brackets."""
    if not text:
        return ""
    
    # Standard substitutions for LaTeX accents
    accents = {
        r'\"a': 'ä', r'\"e': 'ë', r'\"i': 'ï', r'\"o': 'ö', r'\"u': 'ü',
        r'\"A': 'Ä', r'\"E': 'Ë', r'\"I': 'Ï', r'\"O': 'Ö', r'\"U': 'Ü',
        r'\'a': 'á', r'\'e': 'é', r'\'i': 'í', r'\'o': 'ó', r'\'u': 'ú',
        r'\'A': 'Á', r'\'E': 'É', r'\'I': 'Í', r'\'O': 'Ó', r'\'U': 'Ú',
        r'\`a': 'à', r'\`e': 'è', r'\`i': 'ì', r'\`o': 'ò', r'\`u': 'ù',
        r'\`A': 'À', r'\`E': 'È', r'\`I': 'Ì', r'\`O': 'Ò', r'\`U': 'Ù',
        r'\^a': 'â', r'\^e': 'ê', r'\^i': 'î', r'\^o': 'ô', r'\^u': 'û',
        r'\^A': 'Â', r'\^E': 'Ê', r'\^I': 'Î', r'\^O': 'Ô', r'\^U': 'Û',
        r'\~a': 'ã', r'\~n': 'ñ', r'\~o': 'õ', r'\~A': 'Ã', r'\~N': 'Ñ',
        r'\~O': 'Õ',
    }
    
    # Simplify curly-brace accents e.g., {\"o} or {\'a} -> \"o or \'a
    text = re.sub(r'\{\\([\"\'`\^~])([a-zA-Z])\}', r'\\\1\2', text)
    text = re.sub(r'\\([\"\'`\^~])\{([a-zA-Z])\}', r'\\\1\2', text)
    
    for latex, unicode_char in accents.items():
        text = text.replace(latex, unicode_char)
        
    # Remove remaining curly braces protecting capitals e.g., {LLMs} -> LLMs
    text = re.sub(r'\{([^{}]+)\}', r'\1', text)
    
    # Clean double dashes (standard latex en-dash)
    text = text.replace('--', '–')
    return text.strip()

def parse_authors(author_str):
    """Parse author string into a list of cleaned names in 'First Last' format."""
    if not author_str:
        return []
    parts = re.split(r'\s+and\s+', author_str, flags=re.IGNORECASE)
    authors = []
    for part in parts:
        part = part.strip()
        part = clean_latex(part)
        if not part:
            continue
        # BibTeX's "and others" means "et al."
        if part.lower() in ('others', 'et al.', 'et al'):
            authors.append(ET_AL)
            continue
        if ',' in part:
            last, first = part.split(',', 1)
            authors.append(f"{first.strip()} {last.strip()}")
        else:
            authors.append(part)
    return authors

def parse_fields(fields_text):
    """Parse key-value pairs of BibTeX fields, respecting brace count."""
    fields = {}
    pos = 0
    length = len(fields_text)
    
    while pos < length:
        # Match next field name and '='
        match = re.match(r'\s*,\s*(\w+)\s*=\s*', fields_text[pos:])
        if not match:
            match = re.match(r'\s*(\w+)\s*=\s*', fields_text[pos:])
            if not match:
                break
        
        field_name = match.group(1).lower()
        pos += len(match.group(0))
        
        val_chars = []
        brace_count = 0
        in_quote = False
        
        while pos < length:
            char = fields_text[pos]
            if char == '{':
                brace_count += 1
                val_chars.append(char)
                pos += 1
            elif char == '}':
                brace_count -= 1
                val_chars.append(char)
                pos += 1
            elif char == '"' and pos > 0 and fields_text[pos-1] != '\\':
                in_quote = not in_quote
                val_chars.append(char)
                pos += 1
            elif brace_count == 0 and not in_quote and char == ',':
                pos += 1  # Skip the separating comma
                break
            else:
                val_chars.append(char)
                pos += 1
                
        val_str = "".join(val_chars).strip()
        if (val_str.startswith('{') and val_str.endswith('}')) or (val_str.startswith('"') and val_str.endswith('"')):
            val_str = val_str[1:-1].strip()
            
        fields[field_name] = val_str
        
    return fields

def parse_bib_file(file_path):
    """Parse all BibTeX entries in a file."""
    with open(file_path, 'r', encoding='utf-8') as f:
        content = f.read()
    
    entries = []
    pos = 0
    length = len(content)
    while pos < length:
        match = re.search(r'@(\w+)\s*\{', content[pos:])
        if not match:
            break
        entry_start = pos + match.start()
        entry_type = match.group(1).lower()
        
        brace_count = 0
        in_string = False
        entry_end = -1
        for i in range(entry_start + len(match.group(0)) - 1, length):
            char = content[i]
            if char == '"' and i > 0 and content[i-1] != '\\':
                in_string = not in_string
            elif not in_string:
                if char == '{':
                    brace_count += 1
                elif char == '}':
                    brace_count -= 1
                    if brace_count == 0:
                        entry_end = i + 1
                        break
        if entry_end == -1:
            break
        
        entry_text = content[entry_start:entry_end]
        pos = entry_end
        
        header_match = re.match(r'@\w+\s*\{\s*([^,]+),', entry_text)
        if not header_match:
            continue
        key = header_match.group(1).strip()
        
        fields_text = entry_text[header_match.end():-1].strip()
        fields = parse_fields(fields_text)
            
        entries.append({
            'type': entry_type,
            'key': key,
            'fields': fields,
            'raw': entry_text
        })
        
    return entries

def is_group_member(name):
    """Return True if the author is a member of the research group."""
    target = clean_name_for_compare(name)
    return any(target == clean_name_for_compare(member) for member in GROUP_MEMBERS)

def load_author_links(path=AUTHORS_FILE):
    """Map normalized author names to homepage URLs from data/authors.json."""
    if not os.path.exists(path):
        print(f"Warning: {path} not found; authors will not be linked.", file=sys.stderr)
        return {}
    with open(path, 'r', encoding='utf-8') as f:
        authors = json.load(f).get('authors', {})
    return {
        clean_name_for_compare(name): info['homepage']
        for name, info in authors.items()
        if info and info.get('homepage')
    }

AUTHOR_LINKS = load_author_links()

def link_author(name):
    """Wrap an author's name in a link to their homepage, if one is known."""
    url = AUTHOR_LINKS.get(clean_name_for_compare(name))
    if not url:
        return name
    attrs = f'href="{html.escape(url)}"'
    if not url.startswith(SITE_PREFIXES):
        attrs += ' target="_blank" rel="noopener"'
    return f'<a class="author-link" {attrs}>{name}</a>'

def render_author(name):
    """Render a single author, bolding group members and linking known homepages."""
    if name == ET_AL:
        return '<em>et al.</em>'
    rendered = link_author(name)
    if is_group_member(name):
        return f"<strong>{rendered}</strong>"
    return rendered

def join_authors(parts):
    """Join rendered author names with natural-language punctuation."""
    if not parts:
        return ""
    if len(parts) == 1:
        return parts[0]
    if parts[-1] == '<em>et al.</em>':
        # "A, B, et al." reads better than "A, and et al."
        return ", ".join(parts)
    if len(parts) == 2:
        return f"{parts[0]} and {parts[1]}"
    return ", ".join(parts[:-1]) + ", and " + parts[-1]

def visible_author_indices(authors):
    """Pick which authors stay visible when a long list is collapsed.

    Always keeps the first author, the last (usually senior) author, every
    group member and any "et al." marker; the remaining slots up to
    MAX_VISIBLE_AUTHORS are filled with the leading authors.
    """
    n = len(authors)
    keep = {0, n - 1}
    for i, author in enumerate(authors):
        if author == ET_AL or is_group_member(author):
            keep.add(i)
            # Keep the author preceding a trailing "et al." meaningful.
            if author == ET_AL and i > 0:
                keep.add(i - 1)
    # Fill the remaining slots from the front of the list.
    for i in range(n):
        if len(keep) >= MAX_VISIBLE_AUTHORS:
            break
        keep.add(i)
    return keep

def format_author_list(authors, key=None):
    """Format an author list, collapsing long ones behind a toggle.

    Returns the HTML for the ``publication-authors`` element. Short lists are
    rendered inline; long lists render a shortened version plus a hidden full
    version that a "+N more" button swaps in.
    """
    if not authors:
        return ""

    full_html = join_authors([render_author(a) for a in authors])
    keep = visible_author_indices(authors)
    hidden_count = len(authors) - len(keep)

    # Collapsing is only worth it for long lists that actually hide something.
    if len(authors) <= MAX_VISIBLE_AUTHORS or hidden_count < 2 or key is None:
        return full_html

    # Build the shortened list, replacing each run of hidden authors with an ellipsis.
    pieces = []
    gap = False
    for i, author in enumerate(authors):
        if i in keep:
            pieces.append(render_author(author))
            gap = False
        elif not gap:
            pieces.append('<span class="authors-ellipsis">&hellip;</span>')
            gap = True
    short_html = ", ".join(pieces)

    return (
        f'<span id="authors-short-{key}" class="authors-short">{short_html}</span>'
        f'<span id="authors-full-{key}" class="authors-full" hidden>{full_html}</span>'
        f' <button type="button" id="authors-btn-{key}" class="authors-toggle"'
        f' onclick="toggleAuthors(\'{key}\')"'
        f' aria-expanded="false" aria-controls="authors-full-{key}">'
        f'+{hidden_count} more</button>'
    )

def build_publications_page(publications_dir, output_path):
    """Scan publications_dir for .bib files, parse them, and write the publications page."""
    print(f"Scanning for .bib files in: {publications_dir}")
    
    if not os.path.isdir(publications_dir):
        print(f"Error: Publications directory '{publications_dir}' does not exist.", file=sys.stderr)
        print("Please clone or put your publications repo path as an argument.", file=sys.stderr)
        sys.exit(1)
        
    bib_files = [f for f in os.listdir(publications_dir) if f.endswith('.bib')]
    if not bib_files:
        print("No .bib files found in publications directory.", file=sys.stderr)
        sys.exit(1)
        
    print(f"Found bib files: {', '.join(bib_files)}")
    
    all_entries = []
    for bf in bib_files:
        path = os.path.join(publications_dir, bf)
        all_entries.extend(parse_bib_file(path))
        
    # Filter entries containing a year
    valid_entries = []
    for entry in all_entries:
        year = entry['fields'].get('year')
        if year:
            # clean braces if any
            year = year.strip('{}')
            entry['year_clean'] = year
            valid_entries.append(entry)
        else:
            print(f"Warning: Entry '{entry['key']}' lacks a year field. Skipping.")
            
    # Sort entries: year (descending), then author, then title
    valid_entries.sort(key=lambda x: (x['year_clean'], x['fields'].get('author', ''), x['fields'].get('title', '')), reverse=False)
    
    # Extract unique sorted years
    years = sorted(list(set(entry['year_clean'] for entry in valid_entries)), reverse=True)
    
    # Generate Year Pills HTML
    year_pills_html = []
    for y in years:
        year_pills_html.append(f'<button class="filter-pill" data-filter="{y}">{y}</button>')
    year_pills_val = "\n      ".join(year_pills_html)
    
    # Generate Year Groups HTML
    year_groups_html = []
    for y in years:
        group_entries = [e for e in valid_entries if e['year_clean'] == y]
        
        cards_html = []
        for entry in group_entries:
            key = entry['key']
            title = clean_latex(entry['fields'].get('title', 'Untitled'))
            authors_raw = parse_authors(entry['fields'].get('author', ''))
            authors_formatted = format_author_list(authors_raw, key)
            # Search should still match authors hidden inside a collapsed list.
            authors_search = ", ".join(
                'et al.' if a == ET_AL else a for a in authors_raw
            )
            
            # Venue detection
            venue = ""
            if 'booktitle' in entry['fields']:
                venue = clean_latex(entry['fields']['booktitle'])
            elif 'journal' in entry['fields']:
                venue = clean_latex(entry['fields']['journal'])
            elif 'school' in entry['fields']:
                venue = f"PhD Thesis, {clean_latex(entry['fields']['school'])}"
            elif 'note' in entry['fields']:
                venue = clean_latex(entry['fields']['note'])
            else:
                venue = entry['type'].replace('_', ' ').title()
                
            venue_search = venue
            pages = entry['fields'].get('pages')
            if pages:
                pages = clean_latex(pages)
                venue += f", pp. {pages}"
                
            year = y
            
            # URLs and Action Buttons
            pdf_url = ""
            official_url = entry['fields'].get('url') or ""
            doi = entry['fields'].get('doi') or ""
            
            # Check if main URL is a PDF
            if official_url.lower().endswith('.pdf') or 'openreview.net/pdf' in official_url.lower():
                pdf_url = official_url
                # Try to use DOI or other details as official if available, else clear duplicate
            
            buttons = []
            if pdf_url:
                buttons.append(f'<a href="{pdf_url}" target="_blank" class="action-btn"><i class="fas fa-file-pdf"></i> Paper</a>')
            if official_url and not pdf_url:
                buttons.append(f'<a href="{official_url}" target="_blank" class="action-btn"><i class="fas fa-external-link-alt"></i> Paper</a>')
            elif official_url and pdf_url and doi:
                buttons.append(f'<a href="https://doi.org/{doi}" target="_blank" class="action-btn"><i class="fas fa-external-link-alt"></i> Paper</a>')
                
            # Add BibTeX toggle button
            buttons.append(f'<button id="btn-{key}" onclick="toggleBibtex(\'{key}\')" class="action-btn bibtex-toggle-btn"><i class="fas fa-quote-right"></i> BibTeX</button>')
            
            buttons_html = "\n          ".join(buttons)
            
            # Clean BibTeX raw for displaying
            raw_bibtex_escaped = entry['raw'].replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
            
            # Item HTML
            item = f"""      <div class="publication-item" data-title="{title.replace('"', '&quot;')}" data-authors="{authors_search.replace('"', '&quot;')}" data-venue="{venue_search.replace('"', '&quot;')}" data-year="{year}">
        <div class="publication-content">
          <div class="publication-title">{title}</div>
          <div class="publication-authors">{authors_formatted}</div>
          <div class="publication-venue">{venue}, {year}</div>
        </div>
        <div class="publication-actions">
          {buttons_html}
        </div>
        <div id="bib-{key}" class="bibtex-box">
          <pre id="code-{key}" class="bibtex-pre">{raw_bibtex_escaped}</pre>
        </div>
      </div>"""
            cards_html.append(item)
            
        group_cards_val = "\n\n".join(cards_html)
        
        group_html = f"""    <div class="year-group" data-year="{y}">
      <h3 class="year-title">{y}</h3>
      <div class="publication-list">
{group_cards_val}
      </div>
    </div>"""
        year_groups_html.append(group_html)
        
    year_groups_val = "\n\n".join(year_groups_html)
    
    page_html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="description" content="Explore research articles, conference proceedings, and preprints by Omni Language AI Research (OLAResearch).">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Publications | Omni Language AI Research</title>

  <!-- OpenGraph Metadata for AI Search & Social Previews -->
  <meta property="og:title" content="Publications | Omni Language AI Research">
  <meta property="og:description" content="Explore research articles, conference proceedings, and preprints by Omni Language AI Research (OLAResearch).">
  <meta property="og:image" content="https://www.olaresearch.org/images/logos/olaresearch.svg">
  <meta property="og:url" content="https://www.olaresearch.org/publications/">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="OLAResearch">

  <!-- Twitter Card Metadata -->
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="Publications | Omni Language AI Research">
  <meta name="twitter:description" content="Research publications, preprints, and proceedings from OLAResearch.">
  <meta name="twitter:image" content="https://www.olaresearch.org/images/logos/olaresearch.svg">

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Castoro:ital@0;1&family=Inter:wght@300;400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/5.15.3/css/all.min.css">
  <script src="../static/js/theme.js"></script>
  <link rel="stylesheet" href="../static/css/index.css">
  <link rel="icon" href="../images/logos/olaresearch.svg">

  <style>
    /* Page-Scoped Premium Styles for Publications List */
    .search-container {{
      max-width: 600px;
      margin: 2rem auto;
      position: relative;
    }}
    .search-input {{
      width: 100%;
      padding: 0.8rem 1.2rem;
      padding-left: 2.8rem;
      border: 1px solid var(--border-color);
      border-radius: 30px;
      background-color: var(--surface-color);
      color: var(--text-primary);
      font-family: var(--font-sans);
      font-size: 1rem;
      outline: none;
      transition: var(--transition-smooth);
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.01);
    }}
    .search-input:focus {{
      border-color: var(--accent-earth);
      box-shadow: 0 10px 20px color-mix(in srgb, var(--accent-earth) 5%, transparent);
    }}
    .search-icon {{
      position: absolute;
      left: 1.1rem;
      top: 50%;
      transform: translateY(-50%);
      color: var(--text-secondary);
      font-size: 1rem;
      pointer-events: none;
    }}
    .filters-container {{
      display: flex;
      justify-content: center;
      gap: 0.75rem;
      margin-bottom: 3.5rem;
      flex-wrap: wrap;
    }}
    .filter-pill {{
      padding: 0.5rem 1.25rem;
      border: 1px solid var(--border-color);
      background: var(--surface-color);
      color: var(--text-secondary);
      border-radius: 20px;
      cursor: pointer;
      font-family: var(--font-sans);
      font-size: 0.85rem;
      font-weight: 500;
      transition: var(--transition-smooth);
      outline: none;
    }}
    .filter-pill:hover {{
      border-color: var(--accent-earth);
      color: var(--accent-earth);
    }}
    .filter-pill.active {{
      background-color: var(--accent-earth);
      border-color: var(--accent-earth);
      color: var(--on-accent);
    }}
    .year-group {{
      margin-bottom: 4rem;
    }}
    .year-title {{
      font-family: var(--font-serif);
      font-size: 2rem;
      border-bottom: 1px solid var(--border-color);
      padding-bottom: 0.5rem;
      margin-bottom: 2rem;
      color: var(--text-primary);
    }}
    .publication-list {{
      display: flex;
      flex-direction: column;
    }}
    .publication-item {{
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      padding: 1.5rem 0;
      border-bottom: 1px solid var(--border-color);
      gap: 1.5rem;
      transition: var(--transition-smooth);
    }}
    .publication-item:last-child {{
      border-bottom: none;
    }}
    .publication-content {{
      flex: 1 1 500px;
    }}
    .publication-title {{
      font-family: var(--font-sans);
      font-size: 1.15rem;
      font-weight: 600;
      line-height: 1.4;
      color: var(--text-primary);
      margin-bottom: 0.5rem;
    }}
    .publication-authors {{
      color: var(--text-secondary);
      font-size: 0.9rem;
      margin-bottom: 0.4rem;
      line-height: 1.4;
    }}
    .publication-authors strong {{
      color: var(--text-primary);
      font-weight: 600;
    }}
    .publication-authors .author-link {{
      color: inherit;
      text-decoration: none;
      transition: var(--transition-smooth);
    }}
    .publication-authors .author-link:hover {{
      color: var(--accent-sage);
    }}
    .publication-authors .authors-ellipsis {{
      color: var(--text-secondary);
      opacity: 0.7;
      letter-spacing: 0.05em;
    }}
    .authors-toggle {{
      display: inline-block;
      margin-left: 0.2rem;
      padding: 0.05rem 0.45rem;
      border: 1px solid var(--border-color);
      border-radius: 10px;
      background: transparent;
      color: var(--text-secondary);
      font-family: var(--font-sans);
      font-size: 0.72rem;
      font-weight: 500;
      line-height: 1.5;
      white-space: nowrap;
      cursor: pointer;
      vertical-align: baseline;
      transition: var(--transition-smooth);
    }}
    .authors-toggle:hover {{
      border-color: var(--accent-earth);
      color: var(--accent-earth);
      background-color: color-mix(in srgb, var(--accent-earth) 3%, transparent);
    }}
    .publication-venue {{
      font-size: 0.9rem;
      color: var(--accent-sage);
      font-style: italic;
    }}
    .publication-actions {{
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
      flex-shrink: 0;
      width: 120px;
      margin-top: 0.25rem;
    }}
    .action-btn {{
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.35rem;
      padding: 0.35rem 0.85rem;
      border: 1px solid var(--border-color);
      background: transparent;
      color: var(--text-secondary);
      border-radius: 4px;
      font-size: 0.75rem;
      font-weight: 500;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      cursor: pointer;
      text-decoration: none;
      transition: var(--transition-smooth);
      width: 100%;
      box-sizing: border-box;
    }}
    .action-btn:hover {{
      border-color: var(--accent-earth);
      color: var(--accent-earth);
      background-color: color-mix(in srgb, var(--accent-earth) 3%, transparent);
    }}
    .bibtex-toggle-btn.active {{
      background-color: var(--accent-earth);
      color: var(--on-accent);
      border-color: var(--accent-earth);
    }}
    .bibtex-box {{
      flex: 1 1 100%;
      margin-top: 1rem;
      background-color: var(--table-head-bg);
      border: 1px solid var(--border-color);
      border-radius: 4px;
      padding: 1.25rem;
      position: relative;
      display: none;
      animation: fadeIn 0.4s ease;
    }}
    .bibtex-box.show {{
      display: block;
    }}
    .bibtex-pre {{
      margin: 0;
      font-family: 'Courier New', Courier, monospace;
      font-size: 0.8rem;
      line-height: 1.4;
      color: var(--text-primary);
      white-space: pre-wrap;
      word-break: break-all;
      overflow-x: auto;
    }}

    @keyframes fadeIn {{
      from {{ opacity: 0; transform: translateY(-5px); }}
      to {{ opacity: 1; transform: translateY(0); }}
    }}

    @media (max-width: 768px) {{
      /* Phones: logo + theme toggle on the first row, the six links on a
         full-width second row (they don't fit beside the logo) */
      .navbar {{ flex-wrap: wrap; row-gap: 0.75rem; }}
      .navbar-menu {{
        display: flex !important;
        order: 3;
        width: 100%;
        flex-wrap: wrap;
        justify-content: center;
        gap: 0.5rem 1.1rem;
      }}
      .navbar-menu .navbar-item {{ font-size: 0.7rem; letter-spacing: 0.06em; white-space: nowrap; }}
    }}

    @media (max-width: 600px) {{
      .publication-item {{
        flex-direction: column;
        align-items: stretch;
        gap: 0.75rem;
      }}
      .publication-actions {{
        width: 100%;
        max-width: 150px;
      }}
    }}
  </style>

  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-5LHSMW4F3Y"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){{dataLayer.push(arguments);}}
    gtag('js', new Date());
    gtag('config', 'G-5LHSMW4F3Y');
  </script>
</head>
<body>

  <nav class="navbar" role="navigation">
    <div class="navbar-brand">
      <a class="navbar-item" href="../index.html">
        <img src="../images/logos/olaresearch.svg" alt="OLAR Home" style="height: 2rem;">
      </a>
    </div>
    <div class="navbar-menu">
      <a class="navbar-item" href="../about.html">About</a>
      <a class="navbar-item" href="../index.html#research">Research</a>
      <a class="navbar-item" href="index.html" style="color: var(--accent-earth);">Publications</a>
      <a class="navbar-item" href="../index.html#people">People</a>
      <a class="navbar-item" href="../seminar/index.html">Seminars</a>
      <a class="navbar-item" href="../news/index.html">News</a>
    </div>
  </nav>

  <header class="project-hero" style="text-align: center; margin: 0 auto; padding: 6vw 4vw 2vw;">
    <h1 class="title is-1">Publications</h1>
    <p class="subtitle">Research articles, conference proceedings, and preprints by Omni Language AI Research.</p>
  </header>

  <main class="container" style="padding: 2vw 4vw 8vw;">
    
    <div class="search-container">
      <i class="fas fa-search search-icon"></i>
      <input type="text" id="pub-search" class="search-input" placeholder="Search by title, author, venue, or year...">
    </div>

    <div class="filters-container">
      <button class="filter-pill active" data-filter="all">All Years</button>
      {year_pills_val}
    </div>

    <div id="publications-list">
{year_groups_val}
    </div>

  </main>

  <footer class="footer">
    <div>&copy; 2026 Omni Language AI Research.</div>
    <div class="footer-logo-container">
      <a href="https://turkunlp.org" target="_blank"><img src="../images/logos/turkunlp.png" alt="TurkuNLP" class="footer-logo" title="TurkuNLP"></a>
      <a href="https://www.ellisinstitute.fi" target="_blank"><img src="../images/logos/ellis-logo_horizontal_black_2023-FINLAND.png" alt="ELLIS Institute Finland" class="footer-logo" title="ELLIS Institute Finland"></a>
      <a href="https://www.utu.fi/en" target="_blank"><img src="../images/logos/UTU_logo_EN_RGB.png" alt="University of Turku" class="footer-logo" title="University of Turku"></a>
    </div>
    <a href="https://github.com/OLAResearch" style="color: inherit; font-size: 1.5rem; transition: var(--transition-smooth);"><i class="fab fa-github"></i></a>
  </footer>

  <script src="../static/js/main.js"></script>
</body>
</html>"""
    
    with open(output_path, 'w', encoding='utf-8') as f:
        f.write(page_html)
        
    print(f"Successfully generated: {output_path}")

if __name__ == '__main__':
    # BibTeX files are read from <repo>/publications unless a folder is given.
    # The page is always written to <repo>/publications/index.html.
    pub_dir = os.path.join(ROOT, 'publications')
    if len(sys.argv) > 1:
        pub_dir = os.path.abspath(sys.argv[1])

    out_path = OUTPUT_FILE
    build_publications_page(pub_dir, out_path)
