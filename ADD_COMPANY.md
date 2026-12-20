# Adding a new company

Every company is one entry in the `companies` array on line 1 of `app.js`. Go through the 7 steps below, then add the entry.

## The entry

```json
{
  "name": "SIB Capital (Alistithmar Capital)",
  "category": "Banking & finance",
  "domain": "sibcapital.com.sa",
  "city": "Riyadh",
  "careers": "https://sibcapital.com.sa/careers",
  "gdp": "https://sibcapital.com.sa/careers",
  "gdpName": "Fresh Graduates (internships & entry-level)",
  "linkedin": "https://www.linkedin.com/company/alistithmar-capital"
}
```

| Field | Required | Notes |
|---|---|---|
| `name` | yes | Name as the company uses it. Put a former or local name in brackets so search still finds it: `SIB Capital (Alistithmar Capital)`. Bracketed text is left out of the initials. |
| `category` | yes | Reuse an existing one (`Banking & finance`, `PIF & technology`, `STC Group`, …) so the filter stays clean. |
| `domain` | yes | Bare domain, no `https://` and no `www.`. It is also the key for the logo. |
| `city` | yes | City of the Saudi office (Riyadh first if there are several). |
| `careers` | if found | Leave it out if there's no real careers page. The app then shows a Google `site:` search instead. |
| `gdp` + `gdpName` | if found | Both or neither. Leave them out if there's no graduate program. |
| `site` | rarely | Only if the homepage isn't `https://<domain>`. |
| `linkedin` | if found | The company's LinkedIn page. Without it the LinkedIn button runs a search. |

---

## 1. Check it has something in Saudi Arabia

The company needs a real presence in KSA. Any one of these counts:

- [ ] A Saudi address or office on its contact or about page, or a `.sa` / `.com.sa` domain
- [ ] A Commercial Registration (CR) or a license from a Saudi regulator (SAMA, CMA, CST, …), usually in the website footer
- [ ] Jobs posted in Saudi Arabia on LinkedIn (step 7)

Write down the city for `city`.

> Example: SIB Capital's footer says it is licensed by the Capital Market Authority (No. 37-11156), with an address at P.O. Box 6888, Riyadh.

## 2. Website

- [ ] Find the official homepage. Use the real domain, not a directory site such as Zoominfo or Crunchbase.
- [ ] Open it and see where it **ends up**. Companies rebrand, and the old domain then redirects. Use the final domain.
- [ ] Check this domain isn't already in `app.js` (search the file for it).

> Example: `icap.com.sa` redirects to `sibcapital.com.sa` because Alistithmar Capital is now SIB Capital, so the domain is `sibcapital.com.sa`.

## 3. Careers page

- [ ] Look for "Careers", "Join us" or "Jobs" in the header or footer.
- [ ] Open it and make sure it loads. Many careers pages live on another host (Oracle, SuccessFactors, Workday, `careers.<domain>`), and that's fine.
- [ ] Prefer the English URL.
- [ ] If there isn't one, leave out `careers`.

## 4. GDP (graduate program)

- [ ] Look on the careers page for: Graduate Development Program, GDP, Fresh Graduates, internship, Co-op, Tamheer, or a named program (e.g. "Fursan", "Rowad").
- [ ] `gdp` = the page about the program. `gdpName` = its official name.
- [ ] If there's only a line like "we hire fresh graduates" and no named program, describe it honestly, e.g. `Fresh Graduates (internships & entry-level)`. If there's nothing at all, leave both out.

## 5. Google search

Use it to check what you found and fill any gaps:

- `"<company>" Saudi Arabia official website`
- `site:<domain> careers OR jobs OR "join us"`
- `"<company>" ("graduate development program" OR GDP OR "fresh graduates") Saudi Arabia`
- `"<company>" rebrand OR "formerly"` to catch name changes

Trust the company's own site over third-party pages. The app already shows these searches as buttons on each card, so you can use them there too.

## 6. Logo

1. Open the homepage and find the header logo:
   - **An `<img>`**: download the file it points to (`.svg` or `.png`).
   - **An inline `<svg>`** (the logo is written into the page's HTML, not linked as a file): copy everything from `<svg …>` to `</svg>` into its own file. Copy only that. Any extra HTML after `</svg>` stops the image from loading.
2. Save it as `logos/<domain with dots as dashes>.svg` (or `.png`), e.g. `logos/sibcapital-com-sa.svg`.
3. Map it in the `LOGOS` object on line 3 of `app.js`:
   ```js
   "sibcapital.com.sa": "logos/sibcapital-com-sa.svg"
   ```
4. **White or light logo?** Also add the domain to `DARK_LOGOS` (line 4) so it shows on a dark tile. A coloured logo stays on white, so don't add it.
5. If an inline SVG shows up tiny or blank, add `width` and `height` to the `<svg>` tag that match its `viewBox` (e.g. `width="320" height="152"` for `viewBox="0 0 80 38"`).
6. If there's no usable logo, skip this step. The app falls back to the Google favicon, then to initials.

> Examples: iot squared's logo is an inline purple and pink SVG, so it goes on white. SIB Capital's logo has a white wordmark, so its domain is in `DARK_LOGOS`.

## 7. LinkedIn

- [ ] Find the company page at `https://www.linkedin.com/company/<slug>`. The company's website footer is the most reliable place to find it.
- [ ] Make sure it's the official page (follower count, website link, Saudi locations) and not a former employee's page.
- [ ] Put it in `linkedin`. While you're there, check the jobs tab for Saudi roles to confirm step 1.

---

## Final check

- [ ] If you edited `app.js` by hand, run `python3 make_companies_json.py`. It refreshes the two copies of the list that AI agents, search engines and other programs read without running the page's script: `companies.json` and the plain list inside `index.html`. The admin console does this for you when it publishes.
- [ ] `app.js` still loads: open the page, nothing in the console is red, and the count went up by one.
- [ ] Search the company name: the card appears with the right logo, category and city.
- [ ] The website, careers, GDP and LinkedIn buttons open the right pages.
