// Injected into the current tab only when the user opens the popup. Reads what is already on screen:
// no clicking, scrolling, paging or requests to LinkedIn.
function scrapeProfiles() {
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim()
  const pub = (h) => { const m = (h || '').match(/linkedin\.com\/in\/([^/?#]+)/i); return m ? `https://www.linkedin.com/in/${m[1]}` : '' }
  const rec = (h) => { const m = (h || '').match(/linkedin\.com\/talent\/(?:[^?#]*?\/)?profile\/([^/?#]+)/i); return m ? `https://www.linkedin.com/talent/profile/${m[1]}` : '' }
  const nameOf = (s) => clean((s || '').split('\n')[0]).replace(/\s*[•·].*$/, '').replace(/\s+(1st|2nd|3rd\+?)$/i, '').replace(/[’']s (profile|picture).*$/i, '').trim()
  const isName = (n) => n.length > 1 && n.length <= 70 && /\p{L}/u.test(n) && n.split(' ').length <= 8 &&
    !/^(view|see|open|message|connect|follow|more|save|profile|linkedin|public profile|show|add|edit|home|me)\b/i.test(n)
  const noise = (l) => /^(1st|2nd|3rd\+?|· |• |connect|message|save|hide|more|view|open to work|\d+ (mutual|connection|project|message|note))/i.test(l) || l.length < 3
  const details = (el, name) => {
    const box = el && el.closest('li, tr, article, [data-test-paginated-list-item], .artdeco-card')
    const lines = box ? box.innerText.split('\n').map(clean).filter((l) => l && !l.startsWith(name) && !noise(l)) : []
    const location = lines.slice(1, 5).find((l) => l.length < 80 && /(, \p{L}|\bArea\b|United States|India)/u.test(l)) || ''
    return { current_title: lines[0] && lines[0] !== location ? lines[0].slice(0, 200) : '', location: location.split(' · ')[0] }
  }

  // The page has other headings (in Recruiter, the project name comes first), so check a heading against
  // the person's public link before trusting it. If nothing is certain, leave it blank for the user to type.
  const profileName = (linkedin, inRecruiter) => {
    const flat = (s) => s.normalize('NFKD').toLowerCase().replace(/[^a-z]/g, '')
    const slug = flat(decodeURIComponent(linkedin.split('/in/')[1] || ''))
    const title = nameOf(document.title.replace(/^\(\d+\)\s*/, '').split(' | ')[0])
    const specific = ['.profile__topcard-wrapper [data-test-row-lockup-full-name]', '.profile__topcard-wrapper .artdeco-entity-lockup__title', '[data-test-profile-container] .artdeco-entity-lockup__title']
      .map((q) => nameOf(document.querySelector(q)?.innerText)).filter(isName)
    const all = [...specific, ...(inRecruiter ? [] : [title]),
      ...[...document.querySelectorAll('[data-test-row-lockup-full-name], .artdeco-entity-lockup__title, h1, h2, h3')].map((e) => nameOf(e.innerText)),
      ...[...document.querySelectorAll('img[alt]')].map((e) => nameOf(e.alt))].filter(isName)
    const matches = (n) => slug && n.split(/[\s.,()-]+/).map(flat).some((w) => w.length >= 4 && slug.includes(w))
    return all.find(matches) || specific[0] || (inRecruiter ? '' : [title, nameOf(document.querySelector('main h1, h1')?.innerText)].find(isName) || '')
  }

  const here = location.href
  // a single open profile
  if (pub(here) || rec(here)) {
    let linkedin = pub(here)
    if (!linkedin) {
      const a = document.querySelector('a[data-test-public-profile-link], a[href*="linkedin.com/in/"]')
      const t = document.querySelector('[data-test-personal-info-profile-link-text]')
      linkedin = pub(a && a.href) || pub(t && t.textContent)
    }
    const name = profileName(linkedin, !pub(here))
    const title = document.querySelector('[data-test-row-lockup-headline], .profile__topcard-wrapper .artdeco-entity-lockup__subtitle, main .text-body-medium')
    const loc = document.querySelector('[data-test-row-lockup-location], main span.text-body-small.inline.break-words')
    return name || linkedin || rec(here) ? [{ full_name: name, linkedin_url: linkedin, recruiter_profile_url: rec(here), current_title: clean(title && title.innerText).slice(0, 200), location: clean(loc && loc.innerText).slice(0, 100) }] : []
  }

  // a list: recruiter activity, project pipeline, search results, connections
  const found = new Map()
  for (const a of document.querySelectorAll('main a[href], [role="main"] a[href], .artdeco-modal a[href], body a[href]')) {
    const linkedin = pub(a.href); const recruiter = rec(a.href); const key = recruiter || linkedin
    if (!key || a.closest('nav, header, footer')) continue
    const name = nameOf(a.innerText)
    if (!isName(name) || found.has(key)) continue
    found.set(key, { full_name: name, linkedin_url: linkedin, recruiter_profile_url: recruiter, ...details(a, name) })
  }
  return [...found.values()]
}
