"""Check same-page HTML links in Hugo's rendered article tree."""

import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote


class AnchorParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.targets = set()
        self.links = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.targets.add(attrs["id"])
        if tag != "a":
            return
        if attrs.get("name"):
            self.targets.add(attrs["name"])
        href = (attrs.get("href") or "").strip()
        if href.startswith("#"):
            # Text fragments may stand alone or follow an element ID.
            anchor = unquote(href[1:].split(":~:", 1)[0])
            if anchor:
                self.links.add(anchor)


def check(root):
    files = sorted(root.rglob("*.html"))
    if not files:
        sys.exit(f"No rendered HTML found under {root}")
    errors = []
    links = 0
    for file in files:
        page = AnchorParser()
        page.feed(file.read_text(encoding="utf-8-sig"))
        page.close()
        links += len(page.links)
        for anchor in sorted(page.links - page.targets):
            # HTML reserves the case-insensitive #top as a top-of-page target.
            if anchor.lower() != "top":
                errors.append(f"{file.relative_to(root)}: missing #{anchor}")
    if errors:
        sys.exit("\n".join(errors))
    print(f"Checked {links} distinct in-page destinations across {len(files)} HTML files.")


if __name__ == "__main__":
    check(Path(sys.argv[1]))
