#!/usr/bin/env python3
"""Refresh the two public copies of the company list that need no JavaScript.

The list itself lives on line 1 of app.js. Programs that read the site without
running its script (AI agents, search engines, scrapers) get it from:

  companies.json   the list as JSON
  index.html       a plain HTML copy inside <div id="rows">, between the
                   static-list markers, plus the two totals in the stats row.
                   The page's script replaces that copy with the real cards.

The admin console writes both when it publishes, so this is only needed after
editing app.js by hand.

Run in the project folder:
    python3 make_companies_json.py           rewrite whatever is out of date
    python3 make_companies_json.py --check   only say whether they are up to date

The output must stay identical to buildCompaniesJson() and applyStatic() in admin.js.
"""
import datetime, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.join(HERE, "app.js")
TARGET = os.path.join(HERE, "companies.json")
PAGE = os.path.join(HERE, "index.html")
PREFIX = "const companies = "
STATIC_A, STATIC_B = "<!--static-list:start-->", "<!--static-list:end-->"

ABOUT = {
    "name": "Bawabtek — Saudi Company Career Tracker",
    "url": "https://bawabtek.doaa.engineer/",
    "about": "Saudi companies with links to their careers pages and graduate programs. "
             "Public and read-only; no sign-in is needed. This is the same list the website shows.",
}
FIELDS = {
    "name": "Company name. A former or local name may follow in brackets.",
    "category": "Sector or parent group.",
    "domain": "Main website domain. The website is https://<domain> unless \"site\" is given.",
    "city": "City of the Saudi office. Left out when not known.",
    "site": "Website address, given only when it is not https://<domain>.",
    "careers": "Careers page. Left out when no real careers page was found.",
    "gdp": "Graduate program page. Left out when no graduate program was found.",
    "gdpName": "Name of that graduate program. Present whenever \"gdp\" is.",
    "linkedin": "Company page on LinkedIn. Left out when not recorded.",
}


def read_companies():
    with open(SOURCE, encoding="utf-8") as f:
        line = f.readline().strip()
    if not line.startswith(PREFIX):
        sys.exit("Unexpected app.js layout: line 1 should start with '%s'" % PREFIX)
    return json.loads(line[len(PREFIX):].rstrip(";"))


def build(companies, updated):
    head = dict(ABOUT, updated=updated, count=len(companies), fields=FIELDS)
    top = json.dumps(head, ensure_ascii=False, indent=1)[:-2]          # drop the closing "\n}"
    rows = ",\n".join("  " + json.dumps(c, ensure_ascii=False) for c in companies)
    return top + ',\n "companies": [\n' + rows + "\n ]\n}\n"


ESC = {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}


def esc(s):
    return re.sub(r"[&<>\"']", lambda m: ESC[m.group(0)], str(s or ""))


def link(href, label):
    return '<a href="%s">%s</a>' % (esc(href), esc(label))


def static_list(companies):
    rows = []
    for c in companies:
        web = c.get("site") or ("https://" + c["domain"] if c.get("domain") else "")
        gdp_name = c.get("gdpName")
        parts = [
            "<b>%s</b>" % esc(c.get("name")),
            esc(c.get("category")),
            esc(c.get("city")),
            web and link(web, "Website"),
            c.get("careers") and link(c["careers"], "Careers"),
            c.get("gdp") and link(c["gdp"], "Graduate program: " + gdp_name if gdp_name else "Graduate program"),
            c.get("linkedin") and link(c["linkedin"], "LinkedIn"),
        ]
        rows.append("<li>" + " · ".join(p for p in parts if p) + "</li>")
    intro = ("All %d companies in this tracker, each with its website and, where one exists, its careers page "
             "and graduate program. No sign-in is needed to read this list. The same list as JSON: "
             '<a href="companies.json">https://bawabtek.doaa.engineer/companies.json</a>. '
             "Search, filters and personal notes need JavaScript." % len(companies))
    return '\n<div class="static-list"><p>' + intro + "</p>\n<ul>\n" + "\n".join(rows) + "\n</ul></div>\n"


def apply_static(html, companies):
    """index.html with the plain list and the two totals refreshed, or None if it has no markers."""
    a, b = html.find(STATIC_A), html.find(STATIC_B)
    if a < 0 or b < a:
        return None
    html = html[:a + len(STATIC_A)] + static_list(companies) + html[b:]
    for key, value in (("sTotal", len(companies)), ("sGdp", sum(1 for c in companies if c.get("gdp")))):
        html = re.sub(r'(<b id="%s">)\d+(</b>)' % key, lambda m, v=value: m.group(1) + str(v) + m.group(2), html, count=1)
    return html


def read(path):
    try:
        with open(path, encoding="utf-8", newline="") as f:
            return f.read()
    except OSError:
        return None


def write(path, text):
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)


def main():
    companies = read_companies()
    check = "--check" in sys.argv[1:]
    stale = []

    # companies.json: keep its date when nothing else changed, so a re-run leaves the file alone.
    old_json = read(TARGET)
    try:
        old_date = json.loads(old_json).get("updated", "")
    except (TypeError, ValueError, AttributeError):
        old_date = ""
    if old_json is None or old_json != build(companies, old_date):
        stale.append("companies.json")
        if not check:
            write(TARGET, build(companies, datetime.date.today().isoformat()))

    old_page = read(PAGE)
    new_page = apply_static(old_page, companies) if old_page is not None else None
    if new_page is None:
        print("index.html has no static-list markers, so its plain list was left alone.")
    elif new_page != old_page:
        stale.append("index.html")
        if not check:
            write(PAGE, new_page)

    if check:
        print("OUT OF DATE: %s. Run: python3 make_companies_json.py" % ", ".join(stale) if stale
              else "companies.json and index.html are up to date.")
        sys.exit(1 if stale else 0)
    print("Updated %s (%d companies)." % (" and ".join(stale), len(companies)) if stale
          else "Already up to date (%d companies)." % len(companies))


if __name__ == "__main__":
    main()
