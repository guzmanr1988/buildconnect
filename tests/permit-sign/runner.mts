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
import { makeBuildGate as t391Gate, runBuild as t391Run, stopBuild as t391Stop } from '../../src/lib/sign-build.ts'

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
  const nRole = (r: string) => f.boxes.filter((x) => x.role === r).length
  // task_747: both signed -> every 'either' box takes the contractor ink
  const want = { contractor: nRole('contractor') + nRole('either'), owner: nRole('owner') }
  const got = { contractor: out?.stamps.filter((x) => x.ink === 'contractor').length, owner: out?.stamps.filter((x) => x.ink === 'owner').length }
  t(`${name}: stamped boxes per signer = listed spots (contractor ${want.contractor}, owner ${want.owner}); got ${JSON.stringify(got)}`, !!out && got.contractor === want.contractor && got.owner === want.owner)
  t(`${name}: notary / other boxes get 0 stamps`, !!out && out.stamps.every((x) => x.box.role === 'contractor' || x.box.role === 'owner' || x.box.role === 'either'))
  t(`t747 ${name}: ink follows the box (contractor box = contractor ink, owner box = owner ink, either = contractor ink when both signed)`, !!out && out.stamps.every((x) => x.ink === (x.box.role === 'owner' ? 'owner' : 'contractor')))
  t(`${name} NEG: no stamp lands in a box of the other signer`, !!out && out.stamps.every((x) => !f.boxes.some((o) => o.role !== x.box.role && o.page === x.box.page && inside(x, o))))
  if (out) {
    const d = await PDFDocument.load(out.bytes, { updateMetadata: false })
    const draws = d.getPages().map((_, i) => drawn(d, i)); placements += draws.flat().length
    t(`${name}: every image DRAWN in the PDF sits inside a stamped box of that page, one per stamp; page count unchanged`,
      d.getPageCount() === orig.getPageCount() && draws.every((ds, i) => ds.length === out.stamps.filter((x) => x.box.page === i + 1).length && ds.every((r) => out.stamps.some((x) => x.box.page === i + 1 && inside(r, x.box)))))
  }
  const onlyC = await signPdf(src, f.path, { contractor: png })
  t(`${name} NEG: owner pad left empty -> owner boxes stay blank`, !!onlyC && onlyC.stamps.every((x) => x.ink === 'contractor' && x.box.role !== 'owner') && onlyC.stamps.length === want.contractor)
  // task_747 (Sir 12-15 22:38Z): owner signs alone -> owner boxes AND every 'either' box take the owner ink; contractor-only boxes stay blank
  const onlyO = await signPdf(src, f.path, { owner: png })
  t(`t747 ${name}: owner pad alone fills owner + either boxes (${nRole('owner') + nRole('either')}) with owner ink`, !!onlyO && onlyO.stamps.every((x) => x.ink === 'owner') && onlyO.stamps.length === nRole('owner') + nRole('either'))
  t(`t747 ${name} NEG: owner pad alone never stamps a contractor-only box`, !!onlyO && onlyO.stamps.every((x) => x.box.role !== 'contractor'))
}
t('real placements checked across all mapped forms (not vacuous)', placements === 58)
t('NEG: a path not in the table signs nothing (null, no free stamp)', (await signPdf(readFileSync(new URL('notice-of-commencement/miami-dade.pdf', pub)), '/permits/notice-of-commencement/not-listed.pdf', { contractor: png })) === null)
t('NEG: bytes that differ from the table sign nothing', (await signPdf(Buffer.concat([readFileSync(new URL('city-permit/miami.pdf', pub)), Buffer.from('\n')]), '/permits/city-permit/miami.pdf', { contractor: png, owner: png })) === null)
t('fitInBox keeps aspect, pads 1pt, stays inside', (() => { const r = fitInBox({ x: 10, y: 20, w: 102, h: 22 }, 100, 40); return r.x === 11 && r.y === 21 && Math.abs(r.h - 20) < 1e-9 && Math.abs(r.w - 50) < 1e-9 })())
const SIR_LABEL = /agent|contractor|applicant|qualifier|permit holder/i
t('roles (Sir 22:01Z + task_747): agent/contractor/applicant/qualifier/permit-holder labels = contractor, or either when they also name the owner; owner only on owner-alone labels; notary labels = notary',
  FORM_BOXES.every((f) => f.boxes.every((x) => (x.role === 'notary' || x.role === 'other') ? !/notary/i.test(x.label) || x.role === 'notary' : SIR_LABEL.test(x.label) ? x.role === (/owner/i.test(x.label) ? 'either' : 'contractor') : x.role === 'owner')))
{
  const EITHER = ['city-permit/miami-dade p1 31,161', 'city-permit/doral p1 32,164', 'city-permit/fort-lauderdale p2 37,509', 'city-permit/west-palm-beach p1 18,273', 'city-permit/cutler-bay p3 59,673', 'city-permit/lee-county p1 138,67', 'city-permit/cape-coral p4 465,446', 'city-permit/fort-myers p1 221,174', 'city-permit/marathon p1 373,123']
  const got = FORM_BOXES.flatMap((f) => f.boxes.filter((x) => x.role === 'either').map((x) => `${f.path.replace('/permits/', '').replace('.pdf', '')} p${x.page} ${x.x},${x.y}`))
  t('t747: either = exactly the 9 owner-or-agent boxes (Doral, Miami-Dade, Ft Lauderdale, WPB, Cutler Bay, Lee, Cape Coral p4, Ft Myers, Marathon p1)', got.length === 9 && EITHER.every((k) => got.includes(k)))
  t('t747 NEG: no contractor-only box names the owner', FORM_BOXES.every((f) => f.boxes.every((x) => x.role !== 'contractor' || !/owner/i.test(x.label))))
  /* kratos 032it 12-16: Cutler Bay p3 left ink sat on the 'Applicant Signatures' heading. pdf.js on cutler-bay.pdf af765244: heading
     baseline 687.6 size 12 (letters reach ~684.6), signature underscore baseline 674.8. The box must sit on the line, top under the heading.
     (textRects above mis-reads this file's Td operands, so the measured numbers are pinned here instead.) */
  const cbL = FORM_BOXES.find((f) => f.path === '/permits/city-permit/cutler-bay.pdf')?.boxes.find((x) => x.page === 3 && x.role === 'either')
  const underHead = (b: { y: number; h: number }) => b.y + b.h <= 684.6 && b.y <= 674.8 && b.y + b.h > 674.8
  t('t747 Cutler Bay p3: left box sits on its line (674.8) with its top under the Applicant Signatures heading (684.6)', !!cbL && underHead(cbL))
  t('t747 Cutler Bay p3 NEG: the old left box 675..693 is caught (it reached into the heading)', !underHead({ y: 675, h: 18 }))
  const cbP3 = FORM_BOXES.find((f) => f.path === '/permits/city-permit/cutler-bay.pdf')?.boxes.filter((x) => x.page === 3 && (x.role === 'either' || x.role === 'contractor')) ?? []
  t('t747 Cutler Bay p3: both signature boxes (Applicant/Owner + Qualifier) share y and h, so the two signatures come out the same size', cbP3.length === 2 && cbP3[0].y === cbP3[1].y && cbP3[0].h === cbP3[1].h && underHead(cbP3[1]))
}
t('roleCounts (task_747: either counted for both): Miami 1+1, West Palm Beach 2+1, Cape Coral 5+12, Miami-Dade + Doral 2+7, NOC Miami-Dade 2+6, unlisted null',
  JSON.stringify(roleCounts('/permits/city-permit/miami.pdf')) === '{"contractor":1,"owner":1}' && JSON.stringify(roleCounts('/permits/city-permit/west-palm-beach.pdf')) === '{"contractor":2,"owner":1}'
  && JSON.stringify(roleCounts('/permits/city-permit/cape-coral.pdf')) === '{"contractor":5,"owner":12}'
  && ['/permits/city-permit/miami-dade.pdf', '/permits/city-permit/doral.pdf'].every((x) => JSON.stringify(roleCounts(x)) === '{"contractor":2,"owner":7}')
  && JSON.stringify(roleCounts('/permits/notice-of-commencement/miami-dade.pdf')) === '{"contractor":2,"owner":6}'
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
t('page: NOT the old single stamp on page 1 (no fixed x=width-w-50, y=90 draw)', !scr.includes('width - dims.width - 50') && !scr.includes('getPages()[0]') && scr.includes('signPdf(s.slice(0), t.pdfPath, sigs)') && scr.includes('const t = target, s = src'))  // task_391: build reads target/src through the const t/s
t('page: two pads (contractor always, owner only when the form has owner boxes), finger drawing never scrolls', scr.includes("data-test={`permit-canvas-${role}`}") && scr.includes("(n?.owner ?? 0) > 0") && scr.includes("touchAction: 'none'"))
// Dark mode: the pen is dark ink (same ink the PDF gets), so the pad itself must be white in BOTH themes, or the
// signer cannot see what they draw on a dark card (live 12-15 v4b dark shots). Pin the wrapper class around the canvas.
const padClass = (src: string) => (src.match(/<div className="([^"]*)"[^>]*>\s*<canvas[\s\S]*?data-test=\{`permit-canvas-\$\{role\}`\}/) || [])[1] ?? ''
const padWhite = (c: string) => /(^| )bg-white( |$)/.test(c) && !/(^| )(dark:)?bg-(?!white( |$))/.test(c.replace(/(^| )bg-white( |$)/, ' ')) && c.includes('border-dashed')
t('page: sign pad wrapper is white in both themes (bg-white, no other/dark: bg), dashed border kept', padWhite(padClass(scr)))
t('page: pen stays dark ink #111827 (screen ink = PDF ink)', /penColor: '#111827'/.test(scr))
t('page NEG: the old see-through pad (bg-muted/20) is caught', !padWhite(padClass(scr.replace('bg-white overflow-hidden', 'bg-muted/20 overflow-hidden'))) && padClass(scr.replace('bg-white overflow-hidden', 'bg-muted/20 overflow-hidden')).includes('bg-muted/20'))
t('page NEG: a dark: override on the pad is caught', !padWhite(padClass(scr.replace('bg-white overflow-hidden', 'bg-white dark:bg-slate-900 overflow-hidden'))))
// task_391 (same tests as build-leads web/tests/run.mts): a build still running when the dialog closes (a) or the pads are cleared (b) must not land late
{
  type Log = string[]
  const ui = (log: Log) => ({ busy: (on: boolean) => log.push(on ? 'busy' : 'idle'), done: (r: string) => log.push('done:' + r), fail: () => log.push('fail'), none: () => log.push('none') })
  const later = () => { let go!: (v: string) => void, no!: (e: Error) => void; const p = new Promise<string>((a, b) => { go = a; no = b }); return { p, go, no } }
  {
    const g = t391Gate(), log: Log = [], d = later(), run = t391Run(g, () => d.p, ui(log)); d.go('A'); await run
    t('t391: a lone build lands its file and goes idle', log.join() === 'busy,done:A,idle')
  }
  {
    const g = t391Gate(), log: Log = [], a = later(), b = later(), ra = t391Run(g, () => a.p, ui(log)), rb = t391Run(g, () => b.p, ui(log))
    b.go('B'); await rb; a.go('A'); await ra
    t('t391: newer build wins, older lands nothing (no done:A, no extra idle)', log.join() === 'busy,busy,done:B,idle')
  }
  {
    const g = t391Gate(), log: Log = [], a = later(), ra = t391Run(g, () => a.p, ui(log))
    t391Stop(g, { busy: (on) => log.push(on ? 'busy' : 'idle') }); a.go('PREV-FORM'); await ra
    t('t391 (a): close drops the running build: no done with the previous form, idle once', log.join() === 'busy,idle')
    const b = later(), rb = t391Run(g, () => b.p, ui(log)); b.go('NEXT-FORM'); await rb
    t('t391 (a): the next open still builds normally after a close', log.slice(2).join() === 'busy,done:NEXT-FORM,idle')
  }
  {
    const g = t391Gate(), log: Log = [], a = later(), ra = t391Run(g, () => a.p, ui(log))
    t391Stop(g, { busy: (on) => log.push(on ? 'busy' : 'idle') }); a.no(new Error('x')); await ra
    t('t391 (a): a failed build after close shows nothing', log.join() === 'busy,idle')
  }
  {
    const g = t391Gate(), log: Log = [], a = later(), ra = t391Run(g, () => a.p, ui(log))
    await t391Run(g, null, ui(log)); a.go('OLD-INK'); await ra
    t('t391 (b): empty pads drop the running build: idle + no file, the old ink never lands', log.join() === 'busy,idle,none')
  }
  const src391 = readFileSync(new URL('../../src/features/vendor/pages/permits.tsx', import.meta.url), 'utf8')
  t('t391: the dialog uses the gate on close and builds through runBuild (no bare seq counter left)',
    src391.includes('useEffect(() => { if (!open) { stopBuild(seq.current, { busy: setProcessing });') && src391.includes('return runBuild(seq.current, work, {') && !/seq\.current\s*(\+\+|===|!==)|\+\+seq\.current/.test(src391))
}
console.log(`permit-sign: ${pass} pass, ${fail} fail`)
if (fail) process.exit(1)
