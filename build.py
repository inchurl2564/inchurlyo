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
BOOKS = json.load(open(os.path.join(ROOT, 'data/books.json'), encoding='utf-8'))
e = html.escape


def ver(rel):
    return str(int(os.path.getmtime(os.path.join(ROOT, rel))))


def size(rel):
    with Image.open(os.path.join(ROOT, rel)) as im:
        return im.size


for p in PROJECTS:
    w, h = size(p['cover'])
    p['cover_img'] = {'src': p['cover'], 'w': w, 'h': h}  # small crop: thumbnails only


def img(i, alt='', lazy=True, cls='', vt='', fit=False):
    style = f'--w:{i["w"]}px;--h:{i["h"]}px;' if fit else ''
    style += f'view-transition-name:{vt}' if vt else ''
    extra = f' class="{cls or "fit"}"' if (cls or fit) else ''
    extra += f' style="{style}"' if style else ''
    return (f'<img src="/{e(i["src"])}" width="{i["w"]}" height="{i["h"]}" alt="{e(alt)}"'
            f'{" loading=\"lazy\"" if lazy else " fetchpriority=\"high\""} decoding="async"{extra}>')


def shown(i, alt='', lazy=True, vt=''):
    """Whole image, centred in its panel, never scaled above its real size."""
    return img(i, alt, lazy, vt=vt, fit=True)


SMALL_WORDS = {'a', 'an', 'and', 'at', 'for', 'in', 'of', 'on', 'or', 'the', 'to'}


def title_case(text):
    """'DIRECTOR OF PUBLISHING/EDITORIAL & CREATIVE DIRECTOR' -> 'Director of Publishing/Editorial & Creative Director'."""
    words = text.strip().lower().split()
    out = []
    for i, w in enumerate(words):
        if i and w in SMALL_WORDS:
            out.append(w)
        else:
            out.append('/'.join(part[:1].upper() + part[1:] for part in w.split('/')))
    return ' '.join(out)


def alpha_key(p):
    """Index order: alphabetical by title, ignoring a leading 'The'."""
    t = p['title'].lower()
    return t[4:] if t.startswith('the ') else t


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
    row = ''.join(f'<span>{e(t)}</span><i aria-hidden="true"></i>' for t in items)
    return (f'<div class="marquee {cls}" aria-label="{e(", ".join(items))}"><div class="marquee-track" aria-hidden="true">'
            f'<div>{row}</div><div>{row}</div></div></div>')


def tcase(s):
    """'DIRECTOR OF PRINT PRODUCTION' -> 'Director of Print Production'."""
    small = {'of', 'and', 'the', 'for', 'in', 'at', 'to', 'a', 'an', 'or'}
    out = [w if w.isupper() and len(w) <= 4 and w not in ('OF', 'AND', 'THE', 'FOR', 'IN', 'AT', 'TO', 'A', 'AN', 'OR') else
           (w.lower() if i and w.lower() in small else w.capitalize()) for i, w in enumerate(s.lower().split(' '))]
    return ' '.join('/'.join(x[:1].upper() + x[1:] for x in w.split('/')) if '/' in w else w for w in out)


def person():
    """Machine-readable profile (schema.org Person) for search engines and AI tools."""
    jobs = [a for a in SITE['about'] if a.get('role')]
    other = {a['heading'].strip(): a for a in SITE['about'] if not a.get('role')}
    cur = jobs[0]
    skills = []
    for x in SITE['disciplines'] + [t for a in SITE['about'] for t in a.get('tags', [])] + [t for v in SITE.get('skills', {}).values() for t in v]:
        if x not in skills:
            skills.append(x)
    loc = SITE.get('location', {})
    return {
        '@type': 'Person', '@id': SITE['url'] + '/#person', 'name': SITE['name'], 'url': SITE['url'] + '/',
        'image': f"{SITE['url']}/{SITE['headshot']['src']}", 'jobTitle': SITE['role'],
        'description': SITE.get('summary') or SITE['seo']['about'],
        'worksFor': {'@type': 'Organization', 'name': cur['org']},
        'address': {'@type': 'PostalAddress', 'addressLocality': loc.get('city'), 'addressRegion': loc.get('region'),
                    'addressCountry': loc.get('country')},
        'hasOccupation': [{'@type': 'Occupation', 'name': r['role'], 'description': f"{a['org']}, {a['place']}, {r['dates']}"}
                          for a in jobs for r in (a.get('roles') or [{'role': tcase(a['role']), 'dates': a.get('dates', '')}])],
        'alumniOf': {'@type': 'CollegeOrUniversity', 'name': 'The University of Texas at Austin'},
        'hasCredential': [{'@type': 'EducationalOccupationalCredential', 'name': tcase(h)}
                          for h in other if 'CERTIFICATE' in h],
        'award': other.get('AWARDS', {}).get('points', []),
        'knowsAbout': skills,
        'sameAs': [x['url'] for x in SITE['social']],
    }


def ld_script(*items):
    return ('<script type="application/ld+json">'
            + json.dumps({'@context': 'https://schema.org', '@graph': list(items)}, ensure_ascii=False).replace('</', '<\\/')
            + '</script>\n')


def page(title, body, active='', description='', cls='', path='/', image='', head=''):
    full = f"{SITE['title']} — {SITE['role']}" if not title else f"{title} — {SITE['title']}"
    desc = (description or SITE['intro'])[:300]
    nav = ''.join(
        f'<a href="{href}"{" aria-current=\"page\"" if active == key else ""}><span>{label}</span></a>'
        for key, href, label in [('work', '/#work', 'Work'), ('books', '/books/', 'Books'), ('about', '/about/', 'About'),
                                  ('contact', '/contact/', 'Contact')])
    social = ''.join(f'<a href="{e(s["url"])}" rel="me noopener" target="_blank">{e(s["label"])}</a>'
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
<meta property="og:image" content="{SITE['url']}/{e(image or PROJECTS[0]['feature']['src'])}">
<meta property="og:url" content="{SITE['url']}{path}">
<link rel="canonical" href="{SITE['url']}{path}">
<meta name="theme-color" content="#0e0d0c">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300..600;1,9..144,300..600&family=Inter+Tight:wght@300..800&display=swap">
<link rel="stylesheet" href="/css/style.css?v={ver('css/style.css')}">
<script>document.documentElement.classList.add('js')</script>
{head}</head>
<body class="{cls}">
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <a class="brand" href="/" aria-label="{e(SITE['name'])}, home"><span class="mono" aria-hidden="true">YO</span></a>
  <nav class="nav" aria-label="Main">{nav}</nav>
</header>
<main id="main">
{body}
</main>
<footer class="site-footer">
  <a class="footer-cta" href="/contact/">
    <span class="eyebrow">Have a project in mind?</span>
    <span class="footer-big" data-split-in>{split("Let’s make")} <span class="nowrap"><em>{split("something")}</em> <span class="arrow">→</span></span></span>
  </a>
  <div class="footer-row">
    <div class="social">{social}</div>
    <p>© {e(SITE['title'])}</p>
    <a href="#main" class="to-top">Back to top ↑</a>
  </div>
</footer>
<a class="top-float" href="#main" aria-label="Back to top"><span aria-hidden="true">↑</span></a>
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
    rotate = ''.join(f'<span>{e(w)}</span>' for w in SITE['rotate'])

    def card(p, clone=False):
        f = p['feature']
        vt = '' if clone else f'view-transition-name:work-{p["slug"]};'
        hidden = ' aria-hidden="true" tabindex="-1"' if clone else ''
        return (f'<a class="reel-card" href="/{p["slug"]}/"{hidden}>'
                f'<img src="/{e(f["src"])}" width="{f["w"]}" height="{f["h"]}" alt="{"" if clone else e(p["title"])}" '
                f'decoding="async" style="--h:{f["h"]}px;{vt}">'
                f'<span class="reel-meta"><span class="reel-title">{e(p["title"])}</span>'
                f'<span class="reel-cat">{e(p["category"])}</span></span></a>')
    by_slug = {p['slug']: p for p in PROJECTS}
    featured = [by_slug[s] for s in SITE['featured']]  # the Selected work strip, in this order
    # The set appears twice so the strip can loop seamlessly; the copy is hidden from screen readers.
    reel = [card(p) for p in featured] + [card(p, clone=True) for p in featured]

    cats = []
    for p in PROJECTS:
        if p['category'] not in cats:
            cats.append(p['category'])
    counts = {c: sum(1 for p in PROJECTS if p['category'] == c) for c in cats}
    chips = (f'<button type="button" class="chip" aria-pressed="true" data-filter="*">All<sup>{len(PROJECTS)}</sup></button>' +
             ''.join(f'<button type="button" class="chip" aria-pressed="false" data-filter="{e(c)}">{e(c)}<sup>{counts[c]}</sup></button>'
                     for c in cats))
    rows = ''.join(f'''<li class="index-row" data-category="{e(p["category"])}" data-reveal>
  <a href="/{p["slug"]}/">
    <span class="num">{n:02d}</span>
    <span class="thumb">{img(p["cover_img"], "")}</span>
    <span class="index-title">{e(p["title"])}</span>
    <span class="index-cat">{e(p["category"])}</span>
    <span class="arrow" aria-hidden="true">↗</span>
  </a>
</li>''' for n, p in enumerate(sorted(PROJECTS, key=alpha_key), 1))

    stats = ''.join(f'''<div class="stat" data-reveal>
  <span class="stat-num">{e(s.get("prefix", ""))}<span data-count="{s["value"]}">{s["value"]}</span>{e(s.get("suffix", ""))}</span>
  <span class="stat-label">{e(s["label"])}</span>
</div>''' for s in SITE['stats'])

    body = f'''<section class="page-hero home-hero">
  <a class="scroll-cue cue-home" href="#selected-work" aria-label="Scroll down"><span>Scroll</span></a>
  <p class="eyebrow" data-reveal>{e(SITE["kicker"])}</p>
  <h1 class="page-title" data-split-in>{split(SITE['name'])}</h1>
  <p class="lede" data-reveal>{e(SITE["hero_verb"])} <span class="rotator" aria-live="off">{rotate}</span><br class="m-br"> {e(SITE["hero_suffix"])}<br>{e(SITE["hero_suffix_2"].rsplit(" ", 1)[0])}<br class="m-br"> {e(SITE["hero_suffix_2"].rsplit(" ", 1)[1])}</p>
</section>
<section class="strip" id="selected-work" aria-label="Selected work" data-reveal>
  <p class="eyebrow strip-label">Selected work</p>
  <div class="reel" tabindex="0" role="region" aria-label="Selected work, scrolls sideways">
{chr(10).join(reel)}
  </div>
</section>
<section class="chapter index-section" id="work" aria-labelledby="index-h">
  <h2 id="index-h" class="sticky-label" data-split-in>{split("Work")}</h2>
  <div class="chapter-body">
    <div class="filters" role="group" aria-label="Filter by category">{chips}</div>
    <ol class="index">{rows}</ol>
  </div>
</section>
{books_band()}
<section class="chapter about-band" aria-labelledby="about-h" data-theme="cream">
  <h2 id="about-h" class="sticky-label" data-split-in>{split("About")}</h2>
  <div class="chapter-body">
    <p class="about-quote" data-reveal>{e(SITE['intro'])}</p>
    <div class="stats">{stats}</div>
    <a class="pill" href="/about/">Full story <span class="arrow">→</span></a>
  </div>
</section>'''
    site_ld = {'@type': 'WebSite', '@id': SITE['url'] + '/#site', 'name': SITE['name'], 'url': SITE['url'] + '/',
               'author': {'@id': SITE['url'] + '/#person'}}
    write('index.html', page('', body, 'work', description=SITE['seo']['home'], cls='home', path='/',
                             head=ld_script(person(), site_ld)))


def slideshow(p, items, n, grid=False, top=False):
    """Slideshow: one at a time with neighbours peeking in. Plain stacked images without JavaScript."""
    slides, thumbs = '', ''
    for k, it in enumerate(items):
        n += 1
        vt = f'work-{p["slug"]}' if it['src'] == p['feature']['src'] else ''
        slides += (f'<figure class="show-slide" style="--ar:{it["w"] / it["h"]:.4f};--w:{it["w"]}px"><button type="button" class="zoom" '
                   f'aria-label="Enlarge image {n}">{img(it, p["title"], lazy=k > 1, vt=vt)}</button></figure>')
        if grid:
            thumbs += (f'<button type="button" class="show-thumb" data-i="{k}" aria-label="Show image {k + 1}" '
                       f'style="--ar:{it["w"] / it["h"]:.4f}"><img src="/{e(it["src"])}" width="{it["w"]}" height="{it["h"]}" alt="" '
                       f'loading="lazy" decoding="async"></button>')
    grid_html = f'<div class="show-grid{" is-top" if top else ""}" role="group" aria-label="All images">{thumbs}</div>' if grid else ''
    stage = f'<div class="show-stage"><div class="show-track">{slides}</div></div>'
    return (f'<div class="show" data-reveal data-total="{len(items)}">'
            f'{grid_html if top else ""}{stage}{"" if top else grid_html}</div>'), n


def browser(p, it, n):
    """A website screenshot in a browser window that tilts as you scroll; long pages scroll inside it."""
    scroll = it.get('scroll')
    ar = 16 / 10 if scroll else it['w'] / it['h']
    body = (f'<div class="bw-view" style="--ar:{ar:.4f}"><button type="button" class="zoom" aria-label="Enlarge image {n}">'
            f'{img(it, p["title"], lazy=n > 1)}</button></div>')
    fig = (f'<figure class="browser{" is-scroll" if scroll else ""}" style="--ar:{ar:.4f};--iw:{it["w"]}px">'
           f'<div class="bw-bar" aria-hidden="true"><i></i><i></i><i></i><span class="bw-url">{e(it["browser"])}</span></div>{body}</figure>')
    return f'<div class="bw-pin">{fig}</div>' if scroll else fig


def build_projects():
    total = len(PROJECTS)
    for i, p in enumerate(PROJECTS):
        nxt = PROJECTS[(i + 1) % total]
        blocks, n = [], 0
        if p.get('flip'):
            # Magazine flip-books: one per labelled group. Spreads (landscape) and single pages (portrait)
            # are told apart by shape. The plain images stay inside as the no-JavaScript fallback.
            groups, cur = [], None
            for item in p['images']:
                if 'label' in item:
                    cur = {'label': item['label'], 'items': []}
                    groups.append(cur)
                    continue
                if cur is None:
                    cur = {'label': '', 'items': []}
                    groups.append(cur)
                cur['items'].extend(item['grid'] if 'grid' in item else [item])
            for g in groups:
                if g['label']:
                    blocks.append(f'<p class="eyebrow media-label" data-reveal>{e(g["label"])}</p>')
                if len(g['items']) > 1 and all(it['w'] / it['h'] <= 1.15 and not it.get('side') for it in g['items']):
                    html, n = slideshow(p, g['items'], n)
                    blocks.append(html)
                    continue
                # Only spreads (landscape) flip; single pages (portrait, e.g. covers) show as normal images.
                runs = []
                for it in g['items']:
                    # a single page marked "side": "left"/"right" belongs inside the flip-book on that side
                    kind = 'spread' if it['w'] / it['h'] > 1.15 or it.get('side') else 'page'
                    if runs and runs[-1][0] == kind and kind == 'spread':
                        runs[-1][1].append(it)
                    else:
                        runs.append((kind, [it]))
                for kind, its in runs:
                    if kind == 'page' or len(its) == 1:  # a lone spread has nothing to turn to
                        for it in its:
                            n += 1
                            vt = f'work-{p["slug"]}' if it['src'] == p['feature']['src'] else ''
                            blocks.append(f'<figure class="shot" data-wipe style="--w:{it["w"]}px"><button type="button" class="zoom" '
                                          f'aria-label="Enlarge image {n}">{img(it, p["title"], lazy=n > 1, vt=vt)}</button></figure>')
                        continue
                    pages = [{'src': '/' + it['src'], 'w': it['w'], 'h': it['h'],
                              'kind': 'spread' if it['w'] / it['h'] > 1.15 else 'page', 'side': it.get('side', '')} for it in its]
                    fallback = ''
                    for it in its:
                        n += 1
                        fallback += (f'<figure class="shot" style="--w:{it["w"]}px">'
                                     f'{img(it, p["title"], lazy=n > 1)}</figure>')
                    blocks.append(f"""<div class="flip" data-reveal data-title="{e(p['title'])}" data-pages='{e(json.dumps(pages))}'>{fallback}</div>""")
        if p.get('slideshow'):
            html, n = slideshow(p, [it for it in p['images'] if 'src' in it], n,
                                grid=p['slideshow'].startswith('grid'), top=p['slideshow'] == 'grid-top')
            blocks.append(html)
        seq = []
        for item in ([] if p.get('flip') or p.get('slideshow') else p['images']):
            if seq and seq[-1].get('_show') is not None and 'src' in item and not item.get('stages'):
                seq[-1]['_show'].append(item)
                continue
            seq.append(item)
            if item.get('show'):
                seq.append({'_show': []})
        for item in seq:
            if '_show' in item:
                if item['_show']:
                    html, n = slideshow(p, item['_show'], n)
                    blocks.append(html)
                continue
            if item.get('browser'):
                n += 1
                blocks.append(browser(p, item, n))
                continue
            if 'label' in item:
                blocks.append(f'<p class="eyebrow media-label" data-reveal>{e(item["label"])}</p>')
                continue
            if 'grid' in item:
                figs, ars, hs = [], [], []
                for g in item['grid']:
                    ars.append(g['w'] / g['h'])
                    hs.append(g['h'])
                    n += 1
                    vt = f'work-{p["slug"]}' if g['src'] == p['feature']['src'] else ''
                    figs.append(f'<figure style="flex:{g["w"] / g["h"]:.4f}" data-wipe><button type="button" class="zoom" '
                                f'aria-label="Enlarge image {n}">{img(g, p["title"], lazy=n > 2, vt=vt)}</button></figure>')
                nrows = -(-len(figs) // 4)
                base, extra = divmod(len(figs), nrows)
                rows, k = '', 0
                for r in range(nrows):
                    s = base + (1 if r < extra else 0)
                    rows += (f'<div class="gallery-row" style="--ar:{sum(ars[k:k + s]):.4f};--n:{s};--maxh:{min(hs[k:k + s])}px">'
                             + ''.join(figs[k:k + s]) + '</div>')
                    k += s
                blocks.append(f'<div class="gallery">{rows}</div>')
            elif item.get('stages'):
                # Before/after slider: drag to compare an earlier stage (artwork, source photo) with the final piece.
                n += 1
                stg = item['stages']
                first = stg[-1]  # start on the stage closest to the final
                tabs = ''
                if len(stg) > 1:
                    tabs = '<div class="ba-tabs" role="group" aria-label="Compare the final with">' + ''.join(
                        f'<button type="button" class="ba-tab" data-src="/{e(s["src"])}" data-label="{e(s["label"])}" '
                        f'aria-pressed="{"true" if s is first else "false"}">{e(s["label"])}</button>' for s in stg) + '</div>'
                ar = item['w'] / item['h']
                blocks.append(f'''<figure class="ba" data-reveal style="--w:{item["w"]}px;--ar:{ar:.4f}">{tabs}
  <div class="ba-stage">
    <img class="ba-final" src="/{e(item["src"])}" width="{item["w"]}" height="{item["h"]}" alt="{e(p["title"])}, final" loading="lazy" decoding="async" draggable="false">
    <div class="ba-before"><img src="/{e(first["src"])}" width="{item["w"]}" height="{item["h"]}" alt="{e(p["title"])}, {e(first["label"].lower())}" loading="lazy" decoding="async" draggable="false"></div>
    <span class="ba-label ba-label-l">{e(first["label"])}</span><span class="ba-label ba-label-r">Final</span>
    <div class="ba-handle" role="slider" tabindex="0" aria-label="Drag to compare {e(first["label"].lower())} and final" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><span aria-hidden="true">‹ ›</span></div>
  </div>
</figure>''')
            else:
                n += 1
                vt = f'work-{p["slug"]}' if item['src'] == p['feature']['src'] else ''
                full = ' shot-full' if item.get('full') else ''
                blocks.append(f'<figure class="shot{full}" data-wipe style="--w:{item["w"]}px"><button type="button" class="zoom" '
                              f'aria-label="Enlarge image {n}">{img(item, p["title"], lazy=n > 1, vt=vt)}</button></figure>')
        desc = ''.join(f'<p>{e(d)}</p>' for d in p['description'])
        links = ''.join(f'<a class="pill" href="{e(u)}" target="_blank" rel="noopener">'
                        f'Visit {e(u.split("//")[1].strip("/").removeprefix("www."))} <span class="arrow">↗</span></a>'
                        for u in p['links'])
        body = f'''<article class="project">
  <header class="project-head">
    <a class="back" href="/#work"><span class="arrow" aria-hidden="true">←</span> Back to Work</a>
    <div class="project-meta" data-reveal>
      <span class="num">{i + 1:02d} / {total:02d}</span>
      <span>{e(p["category"])}</span>
      <span>{n} image{"s" if n != 1 else ""}</span>
    </div>
    <h1 class="project-title" data-split-in>{split(p["title"])}</h1>
  </header>
  {f'<div class="project-intro"><div class="project-desc" data-reveal>{desc}</div>{f"<div class=project-links>{links}</div>" if links else ""}</div>' if desc or links else ''}
  <a class="scroll-cue" href="#work-start" aria-label="Scroll down to the work"><span>Scroll</span></a>
  <div class="project-media" id="work-start">
{chr(10).join(blocks)}
  </div>
  <a class="next" href="/{nxt["slug"]}/" data-theme="cream">
    <span class="next-text"><span class="eyebrow">Next project</span><span class="next-title">{e(nxt["title"])}</span>
    <span class="next-cat">{e(nxt["category"])} <span class="arrow">→</span></span></span>
    <span class="next-img">{shown(nxt["feature"], "")}</span>
  </a>
</article>'''
        write(f'{p["slug"]}/index.html',
              page(p['title'], body, 'work', p['description'][0] if p['description'] else f'{p["category"]} by {SITE["title"]}',
                   cls='project-page', path=f'/{p["slug"]}/'))


def build_about():
    jobs, extras = [], []
    for s in SITE['about']:
        tags = ''.join(f'<li>{e(t)}</li>' for t in s['tags'])
        pts = ''.join(f'<li>{e(x)}</li>' for x in s['points'])
        if s.get('org'):
            jobs.append(f'''<details class="job" data-reveal{" open" if not jobs else ""}>
  <summary>
    <span class="job-org">{e(s["org"])}</span>
    {('<span class="job-role job-roles">' + ''.join(f'<span class="r">{e(r["role"])}<span class="job-dates">{e(r["dates"])}</span></span>' for r in s["roles"]) + '</span>')
     if s.get("roles") else f'<span class="job-role">{e(title_case(s["role"]))}</span>'}
    <span class="job-place">{e(s["place"])}{f' · {e(s["dates"])}' if s.get("dates") and not s.get("roles") else ''}</span>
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
  <h3>{e(title_case(s["heading"]))}</h3>
  {f'<ul class="tags">{tags}</ul>' if tags else ''}
  <ul class="{'points' if s['tags'] else 'plain'}">{pts}</ul>
</section>''')
    stats = ''.join(f'''<div class="stat" data-reveal>
  <span class="stat-num">{e(s.get("prefix", ""))}<span data-count="{s["value"]}">{s["value"]}</span>{e(s.get("suffix", ""))}</span>
  <span class="stat-label">{e(s["label"])}</span>
</div>''' for s in SITE['stats'])
    body = f'''<section class="page-hero about-hero">
  <a class="scroll-cue" href="#about-more" aria-label="Scroll down"><span>Scroll</span></a>
  <p class="eyebrow" data-reveal>About</p>
  <h1 class="page-title" data-split-in>{split("Hello.")}</h1>
  <p class="lede" data-reveal>{e(SITE['intro'].removeprefix('Hello. '))}</p>
  <figure class="about-photo" data-reveal><img src="/{e(SITE['headshot']['src'])}" width="{SITE['headshot']['w']}" height="{SITE['headshot']['h']}" alt="{e(SITE['name'])}" fetchpriority="high" decoding="async"></figure>
</section>
<div class="cream-band" id="about-more" data-theme="cream">
<section class="stats stats-about" aria-label="By the numbers">{stats}</section>
<section class="experience" aria-labelledby="exp-h">
  <h2 id="exp-h" class="sticky-label" data-split-in>{split("Experience")}</h2>
  <div class="jobs">{''.join(jobs)}</div>
</section>
</div>
<section class="extras">{''.join(extras)}</section>
<section class="awards" aria-labelledby="aw-h">
  <h2 id="aw-h" class="eyebrow">Awards &amp; recognition</h2>
  {marquee(awards, 'marquee-big')}
</section>'''
    about_ld = {'@type': 'ProfilePage', 'url': SITE['url'] + '/about/', 'mainEntity': {'@id': SITE['url'] + '/#person'}}
    write('about/index.html', page('About', body, 'about', description=SITE['seo']['about'], cls='about-page',
                                   path='/about/', image=SITE['headshot']['src'], head=ld_script(person(), about_ld)))


def contact_form(kind):
    """Site-styled form that submits to the Google Form in site.json (kind: 'contact' or 'list')."""
    F = SITE['form']
    is_list = kind == 'list'
    msg_label = 'Questions or notes (optional)' if is_list else 'Message'
    button = 'Add me to the list' if is_list else 'Send message'
    thanks = 'You’re on the list. Thank you!' if is_list else 'Thanks! Your message is on its way.'
    tag = '[Mailing list]' if is_list else ''
    return f'''<form class="site-form" action="{e(F["action"])}" method="post" data-kind="{kind}" data-tag="{e(tag)}"
      data-comments="{e(F["comments"])}" data-fallback="{e(F["fallback"])}" novalidate>
  <div class="form-row">
    <label class="field"><span>Name</span><input type="text" name="{e(F["name"])}" autocomplete="name" required></label>
    <label class="field"><span>Email</span><input type="email" name="{e(F["email"])}" autocomplete="email" required></label>
  </div>
  <label class="field"><span>{msg_label}</span><textarea name="{"message" if is_list else e(F["comments"])}" rows="{3 if is_list else 5}"{"" if is_list else " required"}></textarea></label>
  <div class="form-actions">
    <button type="submit" class="pill pill-solid">{button} <span class="arrow">→</span></button>
    <p class="form-status" role="status" aria-live="polite" data-thanks="{e(thanks)}"></p>
  </div>
</form>'''


def build_contact():
    links = ''.join(f'<li><a href="{e(s["url"])}" target="_blank" rel="me noopener">'
                    f'<span>{e(s["label"])}</span><span class="arrow">↗</span></a></li>' for s in SITE['social'])
    email = ''
    if SITE.get('email'):
        email = (f'<p class="contact-email"><a href="mailto:{e(SITE["email"])}">{e(SITE["email"])}</a>'
                 f'<button type="button" class="copy" data-copy="{e(SITE["email"])}">Copy</button></p>')
    body = f'''<section class="page-hero contact-hero">
  <p class="eyebrow" data-reveal>Contact</p>
  <h1 class="page-title" data-split-in>{split("Let’s talk.")}</h1>
  <p class="lede" data-reveal>{e(SITE["contact_lede"])}</p>
  {email}
  <div class="form-wrap" data-reveal>{contact_form('contact')}</div>
  <ul class="contact-links">{links}</ul>
</section>'''
    write('contact/index.html', page('Contact', body, 'contact', description=SITE['seo']['contact'],
                                     cls='contact-page', path='/contact/'))


def book_cover(b, lazy=True):
    w, h = size(b['cover'])
    return img({'src': b['cover'], 'w': w, 'h': h}, f'{b["title"]} cover', lazy=lazy)


def book_covers(b, lazy=True):
    """One cover, or a fanned stack of three for a series."""
    if not b.get('covers'):
        return book_cover(b, lazy)
    out = []
    for k, c in enumerate(b['covers']):
        w, h = size(c)
        out.append(img({'src': c, 'w': w, 'h': h}, f'{b["title"]} cover {k + 1}', lazy=lazy, cls=f'fan-{k + 1}'))
    return f'<span class="fan">{"".join(out)}</span>'


def books_band():
    covers = ''.join(f'<a class="band-book" href="/books/#{b["slug"]}" style="--d:{i * 0.1}s" data-reveal>'
                     f'{book_cover(b)}<span>{e(b["title"])}</span></a>' for i, b in enumerate([x for x in BOOKS['books'] if not x.get('covers')]))
    return f'''<section class="chapter books-band" aria-labelledby="books-band-h">
  <h2 id="books-band-h" class="sticky-label" data-split-in>{split("Books")}</h2>
  <div class="chapter-body">
    <p class="books-band-line" data-reveal>{e(BOOKS['philosophy'][0])}</p>
    <div class="band-covers">{covers}</div>
    <a class="pill" href="/books/">See the books <span class="arrow">→</span></a>
  </div>
</section>'''


def build_books():
    blocks, ld = [], []
    for i, b in enumerate(BOOKS['books']):
        L = b['links']
        blurb = ''.join(f'<p>{e(x)}</p>' for x in b['blurb'])
        praise = ''
        if b.get('praise'):
            praise = (f'<blockquote class="book-praise"><p>“{e(b["praise"]["quote"])}”</p>'
                      f'<cite>— {e(b["praise"]["source"])}</cite></blockquote>')
        related = (f'<a class="book-related" href="{e(b["related"]["href"])}">{e(b["related"]["text"])} <span class="arrow">→</span></a>'
                   if b.get('related') else '')
        blocks.append(f'''<article class="book" id="{b["slug"]}" aria-labelledby="{b["slug"]}-h">
  <div class="book-cover{" is-series" if b.get("covers") else ""}" data-reveal>{book_covers(b, lazy=i > 0)}</div>
  <div class="book-text">
    <p class="eyebrow" data-reveal>{e(b["genre"])}</p>
    <h2 id="{b["slug"]}-h" class="book-title" data-split-in>{split(b["title"])}</h2>
    <p class="book-hook" data-reveal>{e(b["hook"])}</p>
    <div class="book-blurb" data-reveal>{blurb}</div>
    {praise}
    <div class="book-buy" data-reveal>
      <a class="pill pill-solid" href="{e(L["amazon"])}" target="_blank" rel="noopener">Buy on Amazon <span class="arrow">↗</span></a>
      <a class="pill" href="{e(L["bookshop"])}" target="_blank" rel="noopener">Bookshop.org <span class="arrow">↗</span></a>
    </div>
    <p class="book-more" data-reveal>
      {f'<a href="{e(L["sample"])}" target="_blank" rel="noopener">Read a sample ↗</a>' if L.get("sample") else ''}
      <a href="{e(L["more"])}" target="_blank" rel="noopener">More at Castle Bridge Media ↗</a>
    </p>
    {related}
  </div>
</article>''')
        ld.append({'@type': 'Book', 'name': b['title'], 'genre': b['genre'], 'author': {'@id': SITE['url'] + '/#person'},
                   'image': f"{SITE['url']}/{b['cover']}", 'url': f"{SITE['url']}/books/#{b['slug']}",
                   'publisher': {'@type': 'Organization', 'name': 'Castle Bridge Media'}, 'sameAs': [L['amazon'], L['more']]})
    philosophy = ''.join(f'<p>{e(x)}</p>' for x in BOOKS['philosophy'][1:])
    body = f'''<section class="page-hero books-hero">
  <a class="scroll-cue" href="#books-list" aria-label="Scroll down"><span>Scroll</span></a>
  <p class="eyebrow" data-reveal>Books</p>
  <h1 class="page-title" data-split-in>{split(BOOKS["philosophy"][0])}</h1>
  <div class="books-philosophy" data-reveal>{philosophy}</div>
</section>
<section class="books" id="books-list" aria-label="Novels by {e(SITE['name'])}">
{chr(10).join(blocks)}
</section>
<section class="chapter mailing-list" id="mailing-list" aria-labelledby="ml-h">
  <h2 id="ml-h" class="sticky-label" data-split-in>{split("Stay in touch")}</h2>
  <div class="chapter-body">
    <p class="eyebrow" data-reveal>{e(BOOKS['mailing_list']['heading'])}</p>
    <p class="ml-text" data-reveal>{e(BOOKS['mailing_list']['text'])}</p>
    <div data-reveal>{contact_form('list')}</div>
  </div>
</section>'''
    head = ld_script(person(), *ld)
    write('books/index.html', page('Books', body, 'books', description=' '.join(BOOKS['philosophy']),
                                   cls='books-page theme-cream', path='/books/', image=BOOKS['books'][0]['cover'], head=head))


def build_extras():
    urls = ['/', '/about/', '/books/', '/contact/'] + [f"/{p['slug']}/" for p in PROJECTS]
    write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
          + ''.join(f'  <url><loc>{SITE["url"]}{u}</loc></url>\n' for u in urls) + '</urlset>\n')
    write('robots.txt', f"User-agent: *\nAllow: /\n\nSitemap: {SITE['url']}/sitemap.xml\n")
    # llms.txt: a plain-text summary for AI tools (https://llmstxt.org)
    L = [f"# {SITE['name']}", '', f"> {SITE['role']}. {SITE['seo']['home']}", '', SITE['availability'], '', '## Summary', '', SITE.get('summary') or SITE['intro'], '', '## Experience', '']
    for a in SITE['about']:
        if a.get('role'):
            if a.get('roles'):
                L.append(f"### {a['org']} | {a['place']} | {a['dates']}")
                L += [f"- {r['role']}: {r['dates']}" for r in a['roles']] + ['']
            else:
                L.append(f"### {tcase(a['role'])}, {a['org']} | {a['place']}" + (f" | {a['dates']}" if a.get('dates') else ''))
            if a.get('company'):
                L += [a['company'], '']
        else:
            L.append(f"### {tcase(a['heading'].strip())}")
        L += [f"- {x}" for x in a['points']] + ['']
    L += ['## Highlights', ''] + [f"- {s.get('prefix', '')}{s['value']}{s.get('suffix', '')} {s['label']}" for s in SITE['stats']]
    L += ['', '## Skills', ''] + ([f"- {k}: {', '.join(v)}" for k, v in SITE['skills'].items()] if SITE.get('skills') else [', '.join(person()['knowsAbout'])])
    L += ['', '## Selected work', '']
    L += [f"- [{p['title']}]({SITE['url']}/{p['slug']}/): {p['category']}" + (f". {p['description'][0][:220]}" if p['description'] else '')
          for p in sorted(PROJECTS, key=alpha_key)]
    L += ['', '## Books', ''] + [f"- [{bk['title']}]({SITE['url']}/books/#{bk['slug']}): {bk['genre']}" for bk in BOOKS['books']]
    L += ['', '## Pages', '', f"- [About and experience]({SITE['url']}/about/)", f"- [Books]({SITE['url']}/books/)",
          f"- [Contact]({SITE['url']}/contact/)"] + [f"- [{x['label']}]({x['url']})" for x in SITE['social']]
    write('llms.txt', '\n'.join(L) + '\n')
    write('_redirects', '/portfolio / 301\n/blog / 301\n/blog/ / 301\n'
                       '/illustration-1 /illustration-2/ 301\n/illustration-1/ /illustration-2/ 301\n'
                       '/business-study-feature /ppb-covers/ 301\n/business-study-feature/ /ppb-covers/ 301\n'
                       '/technology-column /ppb-covers/ 301\n/technology-column/ /ppb-covers/ 301\n'
                       '/family-garden-feature /wildflower-magazine/ 301\n/family-garden-feature/ /wildflower-magazine/ 301\n'
                       '/invasives-feature /wildflower-magazine/ 301\n/invasives-feature/ /wildflower-magazine/ 301\n'
                       '/amigos /dmi-showcase/ 301\n/amigos/ /dmi-showcase/ 301\n'
                       '/harris-indie /dmi-showcase/ 301\n/harris-indie/ /dmi-showcase/ 301\n'
                       '/hear-there-everywhere /dmi-showcase/ 301\n/hear-there-everywhere/ /dmi-showcase/ 301\n')
    write('404.html', page('Not found', '<section class="page-hero"><p class="eyebrow">404</p>'
                                       f'<h1 class="page-title" data-split-in>{split("Lost?")}</h1>'
                                       '<p class="lede">That page isn’t here.</p>'
                                       '<a class="pill" href="/">See all work <span class="arrow">→</span></a></section>',
                           cls='contact-page'))


if __name__ == '__main__':
    build_home()
    build_projects()
    build_about()
    build_contact()
    build_books()
    build_extras()
    print(f'Built {len(PROJECTS)} projects.')
