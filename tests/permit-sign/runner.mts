#!/usr/bin/env node
/**
 * task_188 part 2 — permit signatures go into the real signature boxes (Sir 2026-12-14 21:50Z "apply signature to the boxes that require
 * signature on all the spots, not in the middle of the page"; 22:01Z owner pad only on owner-alone boxes). Same box map + legs as
 * Build Leads task_144 (build-leads#792): per form, per signer, notary never, the REAL image placements read back from the page content.
 */
import { readFileSync, existsSync } from 'node:fs'
import { PDFDocument, PDFArray, PDFRawStream, decodePDFRawStream } from 'pdf-lib'
import { signPdf, fitInBox, roleCounts, sha256Hex } from '../../src/lib/permit-sign.ts'
import { FORM_BOXES } from '../../src/lib/permit-boxes.ts'

let pass = 0, fail = 0
const t = (name: string, ok: boolean) => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`) }
const pub = new URL('../../public/permits/', import.meta.url)
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAGQAAAAoCAYAAAAIeF9DAAAAdklEQVR4nO3RoRHAQBDEsOu/6YR+B2sgIO4Z3919pMwDMCRtHoAhafMADEmbB2BI2jwAQ9LmARiSNg/AkLR5AIakzQMwJG0egCFp8wAMSZsHYEjaPABD0uYBGJI2D8CQtHkAhqTNAzAkbR6AIWnzAAxJmwfw+AF3vJFCl2hJoQAAAABJRU5ErkJggg==', 'base64')
type R = { x: number; y: number; w: number; h: number }
const inside = (r: R, b: R) => r.x >= b.x - 0.01 && r.y >= b.y - 0.01 && r.x + r.w <= b.x + b.w + 0.01 && r.y + r.h <= b.y + b.h + 0.01
/* what is REALLY drawn: every image placement in the page content (pdf-lib writes translate cm, then width 0 0 height cm, then Do) */
const drawn = (d: PDFDocument, i: number): R[] => {
  const c = d.getPages()[i].node.Contents(), refs = c instanceof PDFArray ? c.asArray() : c ? [c] : []
  let txt = ''
  for (const r of refs) { const st = d.context.lookup(r); if (st instanceof PDFRawStream) txt += new TextDecoder('latin1').decode(decodePDFRawStream(st).decode()) + '\n' }
  const re = /1 0 0 1 (-?[\d.]+) (-?[\d.]+) cm\s+1 0 0 1 0 0 cm\s+(-?[\d.]+) 0 0 (-?[\d.]+) 0 0 cm\s+1 0 0 1 0 0 cm\s+\/Image-\d+ Do/g
  return [...txt.matchAll(re)].map((m) => ({ x: +m[1], y: +m[2], w: +m[3], h: +m[4] }))
}

const man = JSON.parse(readFileSync(new URL('manifest.json', pub), 'utf8')) as { available: Record<string, boolean> }
const stored = Object.entries(man.available).filter(([, v]) => v).map(([k]) => `/permits/${k}.pdf`)
t('every stored form is mapped (task_435: NOC Miami-Dade now too)', stored.length === FORM_BOXES.length && stored.every((p) => FORM_BOXES.some((f) => f.path === p)))
let placements = 0
for (const f of FORM_BOXES) {
  const rel = f.path.replace('/permits/', ''), name = rel.replace('.pdf', '')
  if (!existsSync(new URL(rel, pub))) { t(`${name}: stored`, false); continue }
  const src = readFileSync(new URL(rel, pub))
  t(`${name}: table SHA-256 = the stored BuildConnect file`, (await sha256Hex(src)) === f.sha256)
  const orig = await PDFDocument.load(src, { updateMetadata: false })
  t(`${name}: every field-backed box still equals its field widget rect`, f.boxes.filter((x) => x.field).every((x) => { const w = orig.getForm().getFieldMaybe(x.field as string)?.acroField.getWidgets()[x.widget ?? 0]?.getRectangle(); return !!w && Math.round(w.x) === x.x && Math.round(w.y) === x.y && Math.round(w.width) === x.w && Math.round(w.height) === x.h }))
  t(`${name}: every box inside a real page`, f.boxes.every((x) => { const pg = orig.getPages()[x.page - 1]; if (!pg) return false; const { width, height } = pg.getSize(); return x.x >= 0 && x.y >= 0 && x.x + x.w <= width && x.y + x.h <= height }))
  const out = await signPdf(src, f.path, { contractor: png, owner: png })
  const want = { contractor: f.boxes.filter((x) => x.role === 'contractor').length, owner: f.boxes.filter((x) => x.role === 'owner').length }
  const got = { contractor: out?.stamps.filter((x) => x.box.role === 'contractor').length, owner: out?.stamps.filter((x) => x.box.role === 'owner').length }
  t(`${name}: stamped boxes per signer = listed spots (contractor ${want.contractor}, owner ${want.owner}); got ${JSON.stringify(got)}`, !!out && got.contractor === want.contractor && got.owner === want.owner)
  t(`${name}: notary / other boxes get 0 stamps`, !!out && out.stamps.every((x) => x.box.role === 'contractor' || x.box.role === 'owner'))
  t(`${name} NEG: no stamp lands in a box of the other signer`, !!out && out.stamps.every((x) => !f.boxes.some((o) => o.role !== x.box.role && o.page === x.box.page && inside(x, o))))
  if (out) {
    const d = await PDFDocument.load(out.bytes, { updateMetadata: false })
    const draws = d.getPages().map((_, i) => drawn(d, i)); placements += draws.flat().length
    t(`${name}: every image DRAWN in the PDF sits inside a stamped box of that page, one per stamp; page count unchanged`,
      d.getPageCount() === orig.getPageCount() && draws.every((ds, i) => ds.length === out.stamps.filter((x) => x.box.page === i + 1).length && ds.every((r) => out.stamps.some((x) => x.box.page === i + 1 && inside(r, x.box)))))
  }
  const onlyC = await signPdf(src, f.path, { contractor: png })
  t(`${name} NEG: owner pad left empty -> owner boxes stay blank`, !!onlyC && onlyC.stamps.every((x) => x.box.role === 'contractor') && onlyC.stamps.length === want.contractor)
}
t('real placements checked across all mapped forms (not vacuous)', placements === 58)
t('NEG: a path not in the table signs nothing (null, no free stamp)', (await signPdf(readFileSync(new URL('notice-of-commencement/miami-dade.pdf', pub)), '/permits/notice-of-commencement/not-listed.pdf', { contractor: png })) === null)
t('NEG: bytes that differ from the table sign nothing', (await signPdf(Buffer.concat([readFileSync(new URL('city-permit/miami.pdf', pub)), Buffer.from('\n')]), '/permits/city-permit/miami.pdf', { contractor: png, owner: png })) === null)
t('fitInBox keeps aspect, pads 1pt, stays inside', (() => { const r = fitInBox({ x: 10, y: 20, w: 102, h: 22 }, 100, 40); return r.x === 11 && r.y === 21 && Math.abs(r.h - 20) < 1e-9 && Math.abs(r.w - 50) < 1e-9 })())
const SIR_LABEL = /agent|contractor|applicant|qualifier|permit holder/i
t('roles (Sir 22:01Z): agent/contractor/applicant/qualifier/permit-holder labels = contractor; owner only on owner-alone labels; notary labels = notary',
  FORM_BOXES.every((f) => f.boxes.every((x) => (x.role === 'notary' || x.role === 'other') ? !/notary/i.test(x.label) || x.role === 'notary' : SIR_LABEL.test(x.label) ? x.role === 'contractor' : x.role === 'owner')))
t('roleCounts: Miami 1+1, West Palm Beach 2+0, Cape Coral 5+11, Miami-Dade + Doral 2+6, NOC Miami-Dade 2+6, unlisted null',
  JSON.stringify(roleCounts('/permits/city-permit/miami.pdf')) === '{"contractor":1,"owner":1}' && JSON.stringify(roleCounts('/permits/city-permit/west-palm-beach.pdf')) === '{"contractor":2,"owner":0}'
  && JSON.stringify(roleCounts('/permits/city-permit/cape-coral.pdf')) === '{"contractor":5,"owner":11}'
  && ['/permits/city-permit/miami-dade.pdf', '/permits/city-permit/doral.pdf', '/permits/notice-of-commencement/miami-dade.pdf'].every((x) => JSON.stringify(roleCounts(x)) === '{"contractor":2,"owner":6}')
  && roleCounts('/permits/notice-of-commencement/not-listed.pdf') === null)
/* task_435 (kratos u7p74): no stamp box may sit on printed words. Printed words come from the page's own content stream: each BT..ET run
   that holds a letter or digit -> a generous rect (baseline - 0.25 size .. + 0.75 size high, 0.5 size wide per char). Underscore-only
   runs are the signature lines themselves and are skipped. Checked on the Notice of Commencement page of the Miami-Dade + Doral city
   forms (page 3: the old boxes struck the heading); NEG: those old boxes are caught. The NOC Miami-Dade file is a scan (no text), so
   its spots are checked by the render pass instead. */
const textRects = (d: PDFDocument, i: number): R[] => {
  const c = d.getPages()[i].node.Contents(), refs = c instanceof PDFArray ? c.asArray() : c ? [c] : []
  let s = ''
  for (const r of refs) { const st = d.context.lookup(r); if (st instanceof PDFRawStream) s += new TextDecoder('latin1').decode(decodePDFRawStream(st).decode()) + '\n' }
  const out: R[] = []
  for (const bt of s.match(/\bBT\b[\s\S]*?\bET\b/g) ?? []) {
    let size = 1, tx = 0, ty = 0, lx = 0, ly = 0, tl = 0
    const tok = /(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+Tm|(-?[\d.]+)\s+(-?[\d.]+)\s+T[dD]|(-?[\d.]+)\s+TL|\bT\*|\/\S+\s+(-?[\d.]+)\s+Tf|(\[(?:[^\]\\]|\\.)*\]\s*TJ|\((?:[^)\\]|\\.)*\)\s*(?:Tj|'|")|<[0-9A-Fa-f\s]*>\s*Tj)/g
    for (const m of bt.matchAll(tok)) {
      if (m[1] !== undefined) { size = Math.abs(+m[4]); tx = lx = +m[5]; ty = ly = +m[6] }
      else if (m[7] !== undefined) { lx += +m[7] * size; ly += +m[8] * size; tx = lx; ty = ly }
      else if (m[9] !== undefined) tl = +m[9]
      else if (m[0] === 'T*') { ly -= tl * size; tx = lx; ty = ly }
      else if (m[10] !== undefined) { if (+m[10] !== 1) size = +m[10] }
      else if (m[11] !== undefined) {
        const str = m[11].startsWith('<') ? 'X' : [...m[11].matchAll(/\(((?:[^)\\]|\\.)*)\)/g)].map((x) => x[1]).join('')
        if (/[A-Za-z0-9]/.test(str)) out.push({ x: tx, y: ty - 0.25 * size, w: Math.max(1, str.length) * 0.5 * size, h: size })
      }
    }
  }
  return out
}
const hit = (a: R, b: R) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
for (const rel of ['city-permit/miami-dade.pdf', 'city-permit/doral.pdf']) {
  const d = await PDFDocument.load(readFileSync(new URL(rel, pub)), { ignoreEncryption: true }), words = textRects(d, 2)
  const boxes = FORM_BOXES.find((f) => f.path === '/permits/' + rel)!.boxes.filter((x) => x.page === 3 && (x.role === 'contractor' || x.role === 'owner'))
  t(`${rel} p3: ${boxes.length} stamp boxes, none on printed words (${words.length} word runs read)`, words.length > 40 && boxes.length === 4 && boxes.every((b) => !words.some((w) => hit(w, b))))
  t(`${rel} p3 NEG: the old boxes (over the heading) are caught`, [{ x: 38, y: 254, w: 330, h: 13 }, { x: 38, y: 62, w: 330, h: 14 }].every((b) => words.some((w) => hit(w, b))))
}

const scr = readFileSync(new URL('../../src/features/vendor/pages/permits.tsx', import.meta.url), 'utf8')
t('page: NOT the old single stamp on page 1 (no fixed x=width-w-50, y=90 draw)', !scr.includes('width - dims.width - 50') && !scr.includes('getPages()[0]') && scr.includes('signPdf(src.slice(0), target.pdfPath, sigs)'))
t('page: two pads (contractor always, owner only when the form has owner boxes), finger drawing never scrolls', scr.includes("data-test={`permit-canvas-${role}`}") && scr.includes("(n?.owner ?? 0) > 0") && scr.includes("touchAction: 'none'"))
// Dark mode: the pen is dark ink (same ink the PDF gets), so the pad itself must be white in BOTH themes, or the
// signer cannot see what they draw on a dark card (live 12-15 v4b dark shots). Pin the wrapper class around the canvas.
const padClass = (src: string) => (src.match(/<div className="([^"]*)"[^>]*>\s*<canvas[\s\S]*?data-test=\{`permit-canvas-\$\{role\}`\}/) || [])[1] ?? ''
const padWhite = (c: string) => /(^| )bg-white( |$)/.test(c) && !/(^| )(dark:)?bg-(?!white( |$))/.test(c.replace(/(^| )bg-white( |$)/, ' ')) && c.includes('border-dashed')
t('page: sign pad wrapper is white in both themes (bg-white, no other/dark: bg), dashed border kept', padWhite(padClass(scr)))
t('page: pen stays dark ink #111827 (screen ink = PDF ink)', /penColor: '#111827'/.test(scr))
t('page NEG: the old see-through pad (bg-muted/20) is caught', !padWhite(padClass(scr.replace('bg-white overflow-hidden', 'bg-muted/20 overflow-hidden'))) && padClass(scr.replace('bg-white overflow-hidden', 'bg-muted/20 overflow-hidden')).includes('bg-muted/20'))
t('page NEG: a dark: override on the pad is caught', !padWhite(padClass(scr.replace('bg-white overflow-hidden', 'bg-white dark:bg-slate-900 overflow-hidden'))))
console.log(`permit-sign: ${pass} pass, ${fail} fail`)
if (fail) process.exit(1)
