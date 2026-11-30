#!/usr/bin/env python3
"""Build the static site from data/*.json.

    python3 build.py

Writes index.html, about/, contact/, 404.html and one folder per project (same URLs as
the old Adobe Portfolio site, e.g. /sarasota-magazine/). Edit the JSON, not the HTML.
"""
import html
import json
import os

from PIL import Image

ROOT = os.path.dirname(os.path.abspath(__file__))
SITE = json.load(open(os.path.join(ROOT, 'data/site.json'), encoding='utf-8'))
PROJECTS = json.load(open(os.path.join(ROOT, 'data/projects.json'), encoding='utf-8'))
FEATURED = 8  # first N projects appear in the swipeable reel on the home page
e = html.escape


def ver(rel):
    return str(int(os.path.getmtime(os.path.join(ROOT, rel))))


def size(rel):
    with Image.open(os.path.join(ROOT, rel)) as im:
        return im.size


for p in PROJECTS:
    w, h = size(p['cover'])
    p['cover_img'] = {'src': p['cover'], 'w': w, 'h': h}


def img(i, alt='', lazy=True, cls='', vt=''):
    extra = f' class="{cls}"' if cls else ''
    extra += f' style="view-transition-name:{vt}"' if vt else ''
    return (f'<img src="/{e(i["src"])}" width="{i["w"]}" height="{i["h"]}" alt="{e(alt)}"'
            f'{" loading=\"lazy\"" if lazy else " fetchpriority=\"high\""} decoding="async"{extra}>')


def split(text):
    """Wrap each word/letter so CSS can animate them in."""
    out, n = [], 0
    for word in text.split(' '):
        letters = ''
        for ch in word:
            letters += f'<span class="ch" style="--i:{n}">{e(ch)}</span>'
            n += 1
        out.append(f'<span class="w">{letters}</span>')
    return f'<span class="split" aria-hidden="true">{" ".join(out)}</span><span class="sr">{e(text)}</span>'


def marquee(items, cls=''):
    row = ''.join(f'<span>{e(t)}</span><i aria-hidden="true">✳</i>' for t in items)
    return (f'<div class="marquee {cls}" aria-label="{e(", ".join(items))}"><div class="marquee-track" aria-hidden="true">'
            f'<div>{row}</div><div>{row}</div></div></div>')


def page(title, body, active='', description='', cls=''):
    full = SITE['title'] if not title else f"{title} — {SITE['title']}"
    desc = (description or SITE['intro'])[:300]
    nav = ''.join(
        f'<a href="{href}" data-cursor="hover"{" aria-current=\"page\"" if active == key else ""}><span>{label}</span></a>'
        for key, href, label in [('work', '/#work', 'Work'), ('about', '/about/', 'About'), ('contact', '/contact/', 'Contact')])
    social = ''.join(f'<a href="{e(s["url"])}" rel="me noopener" target="_blank" data-cursor="hover">{e(s["label"])}</a>'
                     for s in SITE['social'])
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(full)}</title>
<meta name="description" content="{e(desc)}">
<meta property="og:title" content="{e(full)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:image" content="/{e(PROJECTS[0]['cover'])}">
<meta name="theme-color" content="#0e0d0c">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter+Tight:wght@300..800&display=swap">
<link rel="stylesheet" href="/css/style.css?v={ver('css/style.css')}">
<script>document.documentElement.classList.add('js')</script>
</head>
<body class="{cls}">
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <a class="brand" href="/" data-cursor="hover">{e(SITE['name'])}<sup>©</sup></a>
  <nav class="nav" aria-label="Main">{nav}</nav>
</header>
<main id="main">
{body}
</main>
<footer class="site-footer">
  <a class="footer-cta" href="/contact/" data-cursor="view" data-cursor-label="Say hi">
    <span class="eyebrow">Have a project in mind?</span>
    <span class="footer-big">Let’s make <em>something</em> <span class="arrow">→</span></span>
  </a>
  <div class="footer-row">
    <div class="social">{social}</div>
    <p>© {e(SITE['title'])}</p>
    <a href="#main" class="to-top" data-cursor="hover">Back to top ↑</a>
  </div>
</footer>
<div class="cursor" aria-hidden="true"><span class="cursor-label"></span></div>
<script src="/js/site.js?v={ver('js/site.js')}" defer></script>
</body>
</html>
'''


def write(rel, content):
    path = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(path) or ROOT, exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)


def build_home():
    # Floating images around the hero name (cover slug, position class, parallax depth)
    floats = [('book-covers', 'f1', 0.6), ('amigos', 'f2', 1.2), ('illustration', 'f3', 0.9),
              ('blog', 'f4', 1.5), ('wildflower-magazine', 'f5', 0.7), ('harris-indie', 'f6', 1.1)]
    by = {p['slug']: p for p in PROJECTS}
    float_html = ''.join(
        f'<a class="float {c}" href="/{s}/" data-depth="{d}" data-cursor="view" tabindex="-1" aria-hidden="true">'
        f'{img(by[s]["cover_img"], lazy=False)}</a>' for s, c, d in floats if s in by)
    rotate = ''.join(f'<span>{e(w)}</span>' for w in SITE['rotate'])

    reel = []
    for n, p in enumerate(PROJECTS[:FEATURED], 1):
        reel.append(f'''<a class="reel-card" href="/{p["slug"]}/" data-cursor="view" data-reveal>
  <span class="reel-media">{img(p["cover_img"], p["title"], lazy=n > 3, vt="cover-" + p["slug"])}</span>
  <span class="reel-meta"><span class="num">{n:02d}</span><span class="reel-title">{e(p["title"])}</span><span class="reel-cat">{e(p["category"])}</span></span>
</a>''')

    cats = []
    for p in PROJECTS:
        if p['category'] not in cats:
            cats.append(p['category'])
    counts = {c: sum(1 for p in PROJECTS if p['category'] == c) for c in cats}
    chips = (f'<button type="button" class="chip" aria-pressed="true" data-filter="*" data-cursor="hover">All<sup>{len(PROJECTS)}</sup></button>' +
             ''.join(f'<button type="button" class="chip" aria-pressed="false" data-filter="{e(c)}" data-cursor="hover">{e(c)}<sup>{counts[c]}</sup></button>'
                     for c in cats))
    rows = ''.join(f'''<li class="index-row" data-category="{e(p["category"])}">
  <a href="/{p["slug"]}/" data-preview="/{e(p["cover"])}" data-cursor="view">
    <span class="num">{n:02d}</span>
    <span class="thumb">{img(p["cover_img"], "")}</span>
    <span class="index-title">{e(p["title"])}</span>
    <span class="index-cat">{e(p["category"])}</span>
    <span class="arrow" aria-hidden="true">↗</span>
  </a>
</li>''' for n, p in enumerate(PROJECTS, 1))

    stats = ''.join(f'''<div class="stat" data-reveal>
  <span class="stat-num">{e(s.get("prefix", ""))}<span data-count="{s["value"]}">{s["value"]}</span>{e(s.get("suffix", ""))}</span>
  <span class="stat-label">{e(s["label"])}</span>
</div>''' for s in SITE['stats'])

    body = f'''<section class="hero">
  <div class="floats">{float_html}</div>
  <p class="hero-kicker" data-reveal><span class="dot"></span>{e(SITE["kicker"])}</p>
  <h1 class="hero-name" data-split-in>{split(SITE['name'])}</h1>
  <p class="hero-line" data-reveal>Designing <span class="rotator" aria-live="off">{rotate}</span><br>{e(SITE["hero_suffix"])}</p>
  <a class="scroll-cue" href="#work" data-cursor="hover"><span>Scroll</span></a>
</section>
{marquee(SITE['disciplines'])}
<section class="reel-section" id="work" aria-labelledby="reel-h">
  <div class="section-head">
    <h2 id="reel-h" data-reveal><em>Selected</em> work</h2>
    <div class="reel-ctrl">
      <span class="reel-count"><b class="reel-cur">01</b> / {FEATURED:02d}</span>
      <button type="button" class="reel-btn" data-dir="-1" aria-label="Previous projects" data-cursor="hover">←</button>
      <button type="button" class="reel-btn" data-dir="1" aria-label="Next projects" data-cursor="hover">→</button>
    </div>
  </div>
  <div class="reel" data-cursor="drag" tabindex="0" aria-label="Selected projects, scroll sideways">
{chr(10).join(reel)}
  </div>
  <div class="reel-progress" aria-hidden="true"><span></span></div>
</section>
<section class="index-section" aria-labelledby="index-h">
  <div class="section-head">
    <h2 id="index-h" data-reveal>Index <em>of everything</em></h2>
  </div>
  <div class="filters" role="group" aria-label="Filter by category">{chips}</div>
  <ol class="index">{rows}</ol>
  <div class="preview" aria-hidden="true"><img alt=""></div>
</section>
<section class="about-band" aria-labelledby="about-h">
  <p class="eyebrow" data-reveal>About</p>
  <h2 id="about-h" class="about-quote" data-reveal>{e(SITE['intro'])}</h2>
  <div class="stats">{stats}</div>
  <a class="pill" href="/about/" data-cursor="hover">Full story <span class="arrow">→</span></a>
</section>'''
    write('index.html', page('', body, 'work', cls='home'))


def build_projects():
    total = len(PROJECTS)
    for i, p in enumerate(PROJECTS):
        nxt = PROJECTS[(i + 1) % total]
        blocks, n = [], 0
        for item in p['images']:
            if 'grid' in item:
                figs = []
                for g in item['grid']:
                    n += 1
                    figs.append(f'<figure style="flex:{g["w"] / g["h"]:.4f}" data-reveal><button type="button" class="zoom" '
                                f'aria-label="Enlarge image {n}" data-cursor="zoom">{img(g, p["title"], lazy=n > 2)}</button></figure>')
                nrows = -(-len(figs) // 4)
                base, extra = divmod(len(figs), nrows)
                rows, k = '', 0
                for r in range(nrows):
                    s = base + (1 if r < extra else 0)
                    rows += '<div class="gallery-row">' + ''.join(figs[k:k + s]) + '</div>'
                    k += s
                blocks.append(f'<div class="gallery">{rows}</div>')
            else:
                n += 1
                blocks.append(f'<figure class="shot" data-reveal><button type="button" class="zoom" aria-label="Enlarge image {n}" '
                              f'data-cursor="zoom">{img(item, p["title"], lazy=n > 1)}</button></figure>')
        desc = ''.join(f'<p>{e(d)}</p>' for d in p['description'])
        links = ''.join(f'<a class="pill" href="{e(u)}" target="_blank" rel="noopener" data-cursor="hover">'
                        f'Visit {e(u.split("//")[1].strip("/").removeprefix("www."))} <span class="arrow">↗</span></a>'
                        for u in p['links'])
        body = f'''<article class="project">
  <header class="project-head">
    <div class="project-meta" data-reveal>
      <span class="num">{i + 1:02d} / {total:02d}</span>
      <span>{e(p["category"])}</span>
      <span>{n} image{"s" if n != 1 else ""}</span>
    </div>
    <h1 class="project-title" data-split-in>{split(p["title"])}</h1>
  </header>
  <div class="project-hero">{img(p["cover_img"], p["title"], lazy=False, vt="cover-" + p["slug"])}</div>
  {f'<div class="project-intro"><div class="project-desc" data-reveal>{desc}</div>{f"<div class=project-links>{links}</div>" if links else ""}</div>' if desc or links else ''}
  <div class="project-media">
{chr(10).join(blocks)}
  </div>
  <a class="next" href="/{nxt["slug"]}/" data-cursor="view" data-cursor-label="Next">
    <span class="next-img">{img(nxt["cover_img"], "")}</span>
    <span class="next-text"><span class="eyebrow">Next project</span><span class="next-title">{e(nxt["title"])}</span>
    <span class="next-cat">{e(nxt["category"])}</span></span>
  </a>
</article>'''
        write(f'{p["slug"]}/index.html',
              page(p['title'], body, 'work', p['description'][0] if p['description'] else f'{p["category"]} by {SITE["title"]}',
                   cls='project-page'))


def build_about():
    jobs, extras = [], []
    for s in SITE['about']:
        tags = ''.join(f'<li>{e(t)}</li>' for t in s['tags'])
        pts = ''.join(f'<li>{e(x)}</li>' for x in s['points'])
        if s.get('org'):
            jobs.append(f'''<details class="job" data-reveal{" open" if not jobs else ""}>
  <summary data-cursor="hover">
    <span class="job-org">{e(s["org"])}</span>
    <span class="job-role">{e(s["role"].title().replace("&", "&amp;"))}</span>
    <span class="job-place">{e(s["place"])}</span>
    <span class="plus" aria-hidden="true"></span>
  </summary>
  <div class="job-body">
    {f'<ul class="tags">{tags}</ul>' if tags else ''}
    <ul class="points">{pts}</ul>
  </div>
</details>''')
        elif s['heading'] == 'AWARDS':
            awards = s['points']
        else:
            extras.append(f'''<section class="extra" data-reveal>
  <h3>{e(s["heading"].title())}</h3>
  {f'<ul class="tags">{tags}</ul>' if tags else ''}
  <ul class="{'points' if s['tags'] else 'plain'}">{pts}</ul>
</section>''')
    stats = ''.join(f'''<div class="stat" data-reveal>
  <span class="stat-num">{e(s.get("prefix", ""))}<span data-count="{s["value"]}">{s["value"]}</span>{e(s.get("suffix", ""))}</span>
  <span class="stat-label">{e(s["label"])}</span>
</div>''' for s in SITE['stats'])
    body = f'''<section class="page-hero">
  <p class="eyebrow" data-reveal>About</p>
  <h1 class="page-title" data-split-in>{split("Hello.")}</h1>
  <p class="lede" data-reveal>{e(SITE['intro'].removeprefix('Hello. '))}</p>
</section>
<section class="stats stats-about">{stats}</section>
<section class="experience" aria-labelledby="exp-h">
  <h2 id="exp-h" class="sticky-label">Experience</h2>
  <div class="jobs">{''.join(jobs)}</div>
</section>
<section class="extras">{''.join(extras)}</section>
<section class="awards" aria-labelledby="aw-h">
  <h2 id="aw-h" class="eyebrow">Awards &amp; recognition</h2>
  {marquee(awards, 'marquee-big')}
</section>'''
    write('about/index.html', page('About', body, 'about', cls='about-page'))


def build_contact():
    links = ''.join(f'<li><a href="{e(s["url"])}" target="_blank" rel="me noopener" data-cursor="hover">'
                    f'<span>{e(s["label"])}</span><span class="arrow">↗</span></a></li>' for s in SITE['social'])
    email = ''
    if SITE.get('email'):
        email = (f'<p class="contact-email"><a href="mailto:{e(SITE["email"])}" data-cursor="hover">{e(SITE["email"])}</a>'
                 f'<button type="button" class="copy" data-copy="{e(SITE["email"])}" data-cursor="hover">Copy</button></p>')
    body = f'''<section class="page-hero contact-hero">
  <p class="eyebrow" data-reveal>Contact</p>
  <h1 class="page-title" data-split-in>{split("Let’s talk.")}</h1>
  <p class="lede" data-reveal>{e(SITE["contact_lede"])}</p>
  {email}
  <ul class="contact-links">{links}</ul>
</section>'''
    write('contact/index.html', page('Contact', body, 'contact', cls='contact-page'))


def build_extras():
    write('_redirects', '/portfolio / 301\n')
    write('404.html', page('Not found', '<section class="page-hero"><p class="eyebrow">404</p>'
                                       f'<h1 class="page-title" data-split-in>{split("Lost?")}</h1>'
                                       '<p class="lede">That page isn’t here.</p>'
                                       '<a class="pill" href="/" data-cursor="hover">See all work <span class="arrow">→</span></a></section>',
                           cls='contact-page'))


if __name__ == '__main__':
    build_home()
    build_projects()
    build_about()
    build_contact()
    build_extras()
    print(f'Built {len(PROJECTS)} projects.')
