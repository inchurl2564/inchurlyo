#!/usr/bin/env python3
"""Build the static site from data/*.json.

    python3 build.py

Writes index.html, about/, contact/ and one folder per project (same URLs as the
old Adobe Portfolio site, e.g. /sarasota-magazine). Edit the JSON, not the HTML.
"""
import html
import json
import os
import shutil

ROOT = os.path.dirname(os.path.abspath(__file__))
SITE = json.load(open(os.path.join(ROOT, 'data/site.json'), encoding='utf-8'))
PROJECTS = json.load(open(os.path.join(ROOT, 'data/projects.json'), encoding='utf-8'))
CSS_VER = str(int(os.path.getmtime(os.path.join(ROOT, 'css/style.css'))))
JS_VER = str(int(os.path.getmtime(os.path.join(ROOT, 'js/site.js'))))
e = html.escape


def page(title, body, active='', description=''):
    full = SITE['title'] if not title else f"{title} — {SITE['title']}"
    desc = description or SITE['intro']
    nav = ''.join(
        f'<a href="{href}"{" aria-current=\"page\"" if active == key else ""}>{label}</a>'
        for key, href, label in [('work', '/', 'Work'), ('about', '/about/', 'About'), ('contact', '/contact/', 'Contact')])
    social = ''.join(f'<a href="{e(s["url"])}" rel="me noopener" target="_blank">{e(s["label"])}</a>' for s in SITE['social'])
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(full)}</title>
<meta name="description" content="{e(desc[:300])}">
<meta property="og:title" content="{e(full)}">
<meta property="og:description" content="{e(desc[:300])}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,300;9..144,400;9..144,600&family=Inter:wght@400;500;600&display=swap">
<link rel="stylesheet" href="/css/style.css?v={CSS_VER}">
</head>
<body>
<header class="site-header">
  <a class="brand" href="/">{e(SITE['name'])}</a>
  <nav class="nav">{nav}</nav>
</header>
<main id="main">
{body}
</main>
<footer class="site-footer">
  <div class="social">{social}</div>
  <p>© {e(SITE['title'])}</p>
</footer>
<script src="/js/site.js?v={JS_VER}" defer></script>
</body>
</html>
'''


def img(i, alt, cls='', lazy=True):
    return (f'<img src="/{e(i["src"])}" width="{i["w"]}" height="{i["h"]}" alt="{e(alt)}"'
            f'{" loading=\"lazy\"" if lazy else ""} decoding="async"{f" class=\"{cls}\"" if cls else ""}>')


def write(rel, content):
    path = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)


def build_home():
    cats = []
    for p in PROJECTS:
        if p['category'] not in cats:
            cats.append(p['category'])
    chips = '<button type="button" class="chip" aria-pressed="true" data-filter="*">All</button>' + ''.join(
        f'<button type="button" class="chip" aria-pressed="false" data-filter="{e(c)}">{e(c)}</button>' for c in cats)
    cards = []
    for n, p in enumerate(PROJECTS):
        from PIL import Image  # only needed for cover sizes
        w, h = Image.open(os.path.join(ROOT, p['cover'])).size
        cover = {'src': p['cover'], 'w': w, 'h': h}
        cards.append(f'''<a class="card" href="/{p["slug"]}/" data-category="{e(p["category"])}">
  <span class="card-media">{img(cover, p["title"], lazy=n > 5)}</span>
  <span class="card-text"><span class="card-title">{e(p["title"])}</span><span class="card-cat">{e(p["category"])}</span></span>
</a>''')
    body = f'''<section class="intro">
  <h1>{e(SITE['intro'])}</h1>
</section>
<section class="work" aria-label="Selected work">
  <div class="filters" role="group" aria-label="Filter by category">{chips}</div>
  <div class="grid">
{chr(10).join(cards)}
  </div>
</section>'''
    write('index.html', page('', body, 'work'))


def build_projects():
    for i, p in enumerate(PROJECTS):
        prev_p = PROJECTS[i - 1]
        next_p = PROJECTS[(i + 1) % len(PROJECTS)]
        blocks = []
        n = 0
        for item in p['images']:
            if 'grid' in item:
                figs = []
                for g in item['grid']:
                    n += 1
                    # flex-grow = aspect ratio, so every tile in a row ends up the same height.
                    figs.append(f'<figure style="flex:{g["w"] / g["h"]:.4f}"><button type="button" class="zoom" '
                                f'aria-label="Enlarge image">{img(g, p["title"], lazy=n > 2)}</button></figure>')
                # Up to 4 per row, spread evenly so no row is left with a single giant tile.
                nrows = -(-len(figs) // 4)
                base, extra = divmod(len(figs), nrows)
                sizes = [base + (1 if r < extra else 0) for r in range(nrows)]
                rows, k = '', 0
                for s in sizes:
                    rows += '<div class="gallery-row">' + ''.join(figs[k:k + s]) + '</div>'
                    k += s
                blocks.append(f'<div class="gallery">{rows}</div>')
            else:
                n += 1
                blocks.append(f'<figure class="shot"><button type="button" class="zoom" aria-label="Enlarge image">'
                              f'{img(item, p["title"], lazy=n > 1)}</button></figure>')
        desc = ''.join(f'<p>{e(d)}</p>' for d in p['description'])
        links = ''.join(f'<a class="ext" href="{e(u)}" target="_blank" rel="noopener">Visit {e(u.split("//")[1].strip("/").removeprefix("www."))} ↗</a>'
                        for u in p['links'])
        body = f'''<article class="project">
  <header class="project-head">
    <p class="eyebrow">{e(p["category"])}</p>
    <h1>{e(p["title"])}</h1>
    {f'<div class="project-desc">{desc}</div>' if desc else ''}
    {f'<p class="project-links">{links}</p>' if links else ''}
  </header>
  <div class="project-media">
{chr(10).join(blocks)}
  </div>
  <nav class="pager" aria-label="More projects">
    <a href="/{prev_p["slug"]}/"><span>Previous</span>{e(prev_p["title"])}</a>
    <a href="/">All work</a>
    <a href="/{next_p["slug"]}/"><span>Next</span>{e(next_p["title"])}</a>
  </nav>
</article>'''
        write(f'{p["slug"]}/index.html',
              page(p['title'], body, 'work', p['description'][0] if p['description'] else f'{p["category"]} by {SITE["title"]}'))


def build_about():
    jobs, extras = [], []
    for s in SITE['about']:
        tags = ''.join(f'<li>{e(t)}</li>' for t in s['tags'])
        pts = ''.join(f'<li>{e(x)}</li>' for x in s['points'])
        if s.get('org'):
            jobs.append(f'''<article class="job">
  <div class="job-meta"><h3>{e(s["org"])}</h3><p>{e(s["place"])}</p></div>
  <div class="job-body">
    <p class="role">{e(s["role"])}</p>
    {f'<ul class="tags">{tags}</ul>' if tags else ''}
    <ul class="points">{pts}</ul>
  </div>
</article>''')
        else:
            extras.append(f'''<section class="extra">
  <h2>{e(s["heading"])}</h2>
  {f'<ul class="tags">{tags}</ul>' if tags else ''}
  <ul class="{'points' if s['tags'] else 'plain'}">{pts}</ul>
</section>''')
    body = f'''<section class="about">
  <p class="eyebrow">About</p>
  <h1>{e(SITE['intro'])}</h1>
  <h2 class="section-title">Experience</h2>
  {''.join(jobs)}
  <div class="extras">{''.join(extras)}</div>
</section>'''
    write('about/index.html', page('About', body, 'about'))


def build_contact():
    links = ''.join(f'<li><a href="{e(s["url"])}" target="_blank" rel="me noopener">{e(s["label"])} ↗</a></li>' for s in SITE['social'])
    email = (f'<p class="big-link"><a href="mailto:{e(SITE["email"])}">{e(SITE["email"])}</a></p>' if SITE.get('email') else '')
    body = f'''<section class="contact">
  <p class="eyebrow">Contact</p>
  <h1>Let’s work together.</h1>
  {email}
  <ul class="contact-links">{links}</ul>
</section>'''
    write('contact/index.html', page('Contact', body, 'contact'))


def build_extras():
    # Old Adobe Portfolio paths without a trailing slash, and its /portfolio page.
    lines = ['/portfolio / 301']
    write('_redirects', '\n'.join(lines) + '\n')
    write('404.html', page('Not found', '<section class="contact"><p class="eyebrow">404</p><h1>That page isn’t here.</h1>'
                                       '<p class="big-link"><a href="/">See all work</a></p></section>'))


if __name__ == '__main__':
    build_home()
    build_projects()
    build_about()
    build_contact()
    build_extras()
    print(f'Built {len(PROJECTS)} projects.')
