// Boolean search:  python AND (verilog OR "system verilog") NOT matlab   ·   a, b  (comma = AND)
// Compiled to postfix so a query of any length stays the same size: '=term' | '&' | '|' | '!'
type Node = { t: 'term'; v: string } | { t: 'and' | 'or'; a: Node; b: Node } | { t: 'not'; a: Node }
type Tok = { k: 'term' | 'AND' | 'OR' | 'NOT' | '(' | ')'; v?: string }

function tokenize(src: string): Tok[] {
  const out: Tok[] = []; let word: string[] = []
  const flush = () => { if (word.length) { out.push({ k: 'term', v: word.join(' ') }); word = [] } }
  // phones, Word and Docs turn " into curly quotes
  const text = src.replace(/[“”„″]/g, '"')
  const re = /"([^"]*)"|\(|\)|,|&&|\|\||\||[^\s(),"|]+/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const s = m[0]
    if (m[1] !== undefined) { flush(); if (m[1].trim()) out.push({ k: 'term', v: m[1].trim() }) }
    else if (s === '(' || s === ')') { flush(); out.push({ k: s }) }
    else if (s === ',' || s === '&&' || s === '&' || /^and$/i.test(s)) { flush(); out.push({ k: 'AND' }) }
    else if (s === '||' || s === '|' || /^or$/i.test(s)) { flush(); out.push({ k: 'OR' }) }
    else if (/^not$/i.test(s)) { flush(); out.push({ k: 'NOT' }) }
    else word.push(s) // unquoted neighbouring words form one phrase: static timing analysis
  }
  flush(); return out
}

function parse(toks: Tok[]): Node | null {
  let i = 0
  const peek = () => toks[i]
  const atom = (): Node | null => {
    const t = peek(); if (!t) return null
    if (t.k === 'term') { i++; return { t: 'term', v: t.v! } }
    if (t.k === '(') { i++; const n = or(); if (peek()?.k === ')') i++; return n }
    return null
  }
  const not = (): Node | null => { if (peek()?.k === 'NOT') { i++; const a = not(); return a ? { t: 'not', a } : null } return atom() }
  const and = (): Node | null => {
    let l = not()
    while (l) {
      const k = peek()?.k
      if (k === 'AND') i++
      else if (!(k === 'term' || k === '(' || k === 'NOT')) break // implicit AND between groups
      const r = not(); if (!r) break
      l = { t: 'and', a: l, b: r }
    }
    return l
  }
  const or = (): Node | null => {
    let l = and()
    while (peek()?.k === 'OR') { i++; const r = and(); if (r) l = l ? { t: 'or', a: l, b: r } : r }
    return l
  }
  // a stray ")" or leading operator must not throw away the rest of the query
  let tree: Node | null = null
  while (i < toks.length) {
    const n = or()
    if (n) tree = tree ? { t: 'and', a: tree, b: n } : n
    else i++
  }
  return tree
}

const esc = (s: string) => s.toLowerCase().replace(/[\\%_]/g, '\\$&')
const postfix = (n: Node, out: string[] = []): string[] => {
  if (n.t === 'term') out.push(`=${esc(n.v)}`)
  else if (n.t === 'not') { postfix(n.a, out); out.push('!') }
  else { postfix(n.a, out); postfix(n.b, out); out.push(n.t === 'and' ? '&' : '|') }
  return out
}

/** null = nothing to filter on. */
export function compileBool(src?: string | null): string[] | null {
  const text = (src ?? '').trim(); if (!text) return null
  const tree = parse(tokenize(text))
  return tree ? postfix(tree) : null
}

/** For the general search box: only treat the text as Boolean when it clearly is (brackets alone may be a phone number). */
export const isBooleanQuery = (s: string) => /["“”]|\b(and|or|not)\b|&&|\|/i.test(s)
