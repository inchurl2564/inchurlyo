# Inchurl Yo — portfolio

Static portfolio site, rebuilt from the Adobe Portfolio site at icyo.myportfolio.com.
There's no framework and no build step on the host: the generated HTML is committed.

## Editing
- Projects (title, category, description, images, links): `data/projects.json`. Order in the file = order on the home page.
- Name, About page, social links and contact email: `data/site.json` (set `"email"` to show it on the Contact page).
  It also holds the home-page copy: `kicker`, `hero_verb`, `rotate` (the rotating words), `hero_suffix` and `hero_suffix_2` (its second line), `disciplines` (scrolling ticker),
  `stats` (animated numbers) and `contact_lede`.
- The auto-scrolling "Selected work" strip above the name shows the projects listed (by slug) in `featured` in `data/site.json`.
- Books page (/books/): `data/books.json` — the opening lines (`philosophy`) and each book (cover, genre, hook,
  short blurb, praise, buy links). Covers live in `images/books/`. Books appear in the order listed.
- Contact and mailing-list forms send to the Google Form set in `form` in `data/site.json` (field ids come from the
  live form). Mailing-list sign-ups arrive with "[Mailing list]" at the start of the comment.
- Layout: `build.py`, `css/style.css`, `js/site.js`.
- Images live in `images/<project-slug>/` (up to 1920px wide) and `images/covers/` (home page thumbnails).

Then rebuild and commit everything:

```bash
python3 build.py
```

Needs Python 3 with Pillow (`pip install pillow`).

## Preview locally

```bash
python3 -m http.server 8000
```

## Hosting
Works on any static host. On Cloudflare Pages: connect this repo, leave the build command empty and set
the output directory to `/`. Project URLs match the old Adobe Portfolio paths (e.g. `/sarasota-magazine`).
