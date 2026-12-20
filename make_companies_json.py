#!/usr/bin/env python3
"""Write companies.json, the public machine-readable copy of the company list.

The list itself lives on line 1 of app.js. The admin console writes both files
when it publishes, so this is only needed after editing app.js by hand.

Run in the project folder:
    python3 make_companies_json.py           rewrite companies.json if the list changed
    python3 make_companies_json.py --check   only say whether it is up to date

The layout written here must stay identical to buildCompaniesJson() in admin.js.
"""
import datetime, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.join(HERE, "app.js")
TARGET = os.path.join(HERE, "companies.json")
PREFIX = "const companies = "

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


def main():
    companies = read_companies()
    try:
        with open(TARGET, encoding="utf-8") as f:
            old_text = f.read()
        old = json.loads(old_text)
    except (OSError, ValueError):
        old_text, old = None, {}
    # Keep the existing date when nothing changed, so a re-run leaves the file alone.
    current = old_text is not None and old_text == build(companies, old.get("updated", ""))
    if "--check" in sys.argv[1:]:
        print("companies.json is up to date." if current else
              "companies.json is OUT OF DATE. Run: python3 make_companies_json.py")
        sys.exit(0 if current else 1)
    if current:
        print("companies.json is already up to date (%d companies)." % len(companies))
        return
    with open(TARGET, "w", encoding="utf-8", newline="\n") as f:
        f.write(build(companies, datetime.date.today().isoformat()))
    print("Wrote companies.json (%d companies)." % len(companies))


if __name__ == "__main__":
    main()
