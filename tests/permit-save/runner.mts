#!/usr/bin/env node
/**
 * task_188 — permit PDF save on the iPhone home-screen app (Sir 2026-12-14 22:05Z: "not allowing me download the permit").
 * Pins (kratos yw5b3): share sheet called inside the tap with a ready File; cancel = no error; share missing / refused -> our own
 * viewer (Close + Save), never window.open; iOS standalone never takes the a.download path; FTL + Marathon repaired files open.
 */
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { PDFDocument } from 'pdf-lib'
import { saveRoute, saveNow, isIosStandalone, pdfFile } from '../../src/lib/save-pdf.ts'

let pass = 0, fail = 0
const t = (name: string, ok: boolean) => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`) }

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131 Safari/537.36'
const win = (q: Record<string, boolean>) => ({ matchMedia: (m: string) => ({ matches: !!q[m] }) }) as unknown as Window
const file = pdfFile(new Uint8Array([37, 80, 68, 70]), 'x.pdf')

// routes
t('route: iPhone home-screen app that can share files -> share sheet', saveRoute({ canShareFile: true, coarse: true, iosStandalone: true }) === 'share')
t('route NEG: iPhone home-screen app that cannot share -> our viewer, never a download', saveRoute({ canShareFile: false, coarse: true, iosStandalone: true }) === 'viewer')
t('route: Android / iPhone Safari (touch, can share) -> share sheet', saveRoute({ canShareFile: true, coarse: true, iosStandalone: false }) === 'share')
t('route: desktop (mouse) keeps the normal download even if it could share', saveRoute({ canShareFile: true, coarse: false, iosStandalone: false }) === 'download')
t('isIosStandalone: iPhone + navigator.standalone', isIosStandalone({ userAgent: IOS, platform: 'iPhone', standalone: true } as unknown as Navigator, win({})))
t('isIosStandalone: iPhone + display-mode standalone', isIosStandalone({ userAgent: IOS, platform: 'iPhone' } as unknown as Navigator, win({ '(display-mode: standalone)': true })))
t('isIosStandalone NEG: Mac desktop is not', !isIosStandalone({ userAgent: MAC, platform: 'MacIntel', maxTouchPoints: 0 } as unknown as Navigator, win({ '(display-mode: standalone)': true })))

// saveNow behaviour
const tick = () => new Promise((r) => setTimeout(r, 0))
const fakeNav = (share: (() => Promise<void>) | null, canShare = true) => ({
  userAgent: IOS, platform: 'iPhone', standalone: true, calls: 0,
  canShare: share ? () => canShare : undefined,
  share: share ? function (this: { calls: number }) { this.calls++; return share() } : undefined,
}) as unknown as Navigator & { calls: number }
{
  const nav = fakeNav(() => Promise.resolve())
  let viewer = 0, done = ''
  const r = saveNow(file, () => { viewer++ }, (x) => { done = x }, nav, win({ '(pointer: coarse)': true }))
  const calledInTap = (nav as unknown as { calls: number }).calls === 1 // share was called before saveNow returned = inside the tap
  await tick()
  t('saveNow: share called synchronously inside the tap with the ready file; done=shared', r === 'share' && calledInTap && done === 'shared' && viewer === 0)
}
{
  const nav = fakeNav(() => Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' })))
  let viewer = 0, done = ''
  saveNow(file, () => { viewer++ }, (x) => { done = x }, nav, win({ '(pointer: coarse)': true }))
  await tick()
  t('saveNow: user cancels the share sheet -> no error, no viewer (cancelled)', done === 'cancelled' && viewer === 0)
}
{
  const nav = fakeNav(() => Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' })))
  let viewer = 0, done = ''
  saveNow(file, () => { viewer++ }, (x) => { done = x }, nav, win({ '(pointer: coarse)': true }))
  await tick()
  t('saveNow: share refused (any error but cancel) -> our own viewer', viewer === 1 && done === '')
}
{
  const nav = fakeNav(null)
  let viewer = 0, done = ''
  const g = globalThis as unknown as { document?: unknown }
  const had = 'document' in g
  g.document = new Proxy({}, { get: () => { throw new Error('a.download path touched') } })
  let threw = false
  try { saveNow(file, () => { viewer++ }, (x) => { done = x }, nav, win({ '(pointer: coarse)': true })) } catch { threw = true }
  if (!had) delete g.document
  t('saveNow NEG: iPhone home-screen app without share -> viewer, the a.download path is never touched', !threw && viewer === 1 && done === '')
}

// source pins
const src = readFileSync(new URL('../../src/features/vendor/pages/permits.tsx', import.meta.url), 'utf8')
t('permits page: no window.open of a PDF (only the official-portal link stays)', !/window\.open\([^)]*pdfPath/.test(src) && (src.match(/window\.open\(/g) ?? []).length === 1 && src.includes("window.open(signTarget.portalUrl, '_blank')"))
t('permits page: no a.download on the page itself (it lives in save-pdf for desktop only)', !/\.download\s*=/.test(src))
t('permits page: signed PDF built on every stroke (endStroke), not after the tap', src.includes("padRef.current.addEventListener('endStroke', () => endRef.current())") && !/handleDownloadSigned = async/.test(src))
t('permits page: Download Blank waits for the ready file', src.includes('disabled={!blank}') && src.includes("onClick={() => blank && save(blank, 'Blank form saved.')}"))
t('permits page: our viewer has a visible Close and a Save', src.includes('data-test="pdf-viewer-close"') && src.includes('data-test="pdf-viewer-save"') && src.includes('<iframe src={url}'))
// task_649 (Sir 12-15 14:30Z): View Signed Form next to Download Signed Form, same signed file, our own viewer, no save
const actions = src.slice(src.indexOf('data-test="permit-signed-actions"'), src.indexOf('data-test="permit-download-signed"') + 200)
t('permits page: View Signed Form sits next to Download Signed Form (same 2-column row)', src.includes('data-test="permit-signed-actions"') && actions.includes('data-test="permit-view-signed"') && actions.includes('View Signed Form') && actions.includes('Download Signed Form') && actions.indexOf('permit-view-signed') < actions.indexOf('permit-download-signed'))
const viewFn = src.slice(src.indexOf('const handleViewSigned'), src.indexOf('const handleDownloadSigned')).replace(/\/\*[\s\S]*?\*\//g, '')  // code only, comments dropped
t('permits page: View opens the SAME signed file as Download in our viewer', viewFn.includes('readySigned()') && viewFn.includes('setViewing(s.file)') && src.includes("onSave(s.file, `Signed form saved.") && /const handleDownloadSigned = \(\) => \{\s*const s = readySigned\(\)/.test(src))
t('permits page NEG: View never saves, shares, downloads or opens a window', viewFn.length > 0 && !/onSave|saveNow|share|download|window\.open|\.click\(/i.test(viewFn.replace('handleViewSigned', '')))
t('permits page: signed viewer is a nested dialog with our PdfViewer (Close back to the sign dialog)', src.includes('<DialogPrimitive.Root open={!!viewing}') && src.includes('<PdfViewer file={viewing} onClose={() => setViewing(null)}') && src.includes('data-test="permit-signed-viewer"'))
t('permits page: closing the sign dialog also clears the signed viewer', src.includes('setSigned(null); setError(null); setViewing(null)'))
const lib = readFileSync(new URL('../../src/lib/save-pdf.ts', import.meta.url), 'utf8')
t('save-pdf: no window.open anywhere', !/window\.open\(/.test(lib))

// repaired files
for (const [f, m] of [['fort-lauderdale', 'daf429c454fa9bc58901a8c5cfd83035'], ['marathon', '09e5f0f90fee0f4acfa54a50a60bb6e4']] as const) {
  const b = readFileSync(new URL(`../../public/permits/city-permit/${f}.pdf`, import.meta.url))
  let pages = 0
  try { pages = (await PDFDocument.load(b)).getPageCount() } catch { pages = 0 }
  t(`${f}: repaired file (md5 ${m.slice(0, 8)}) opens in pdf-lib, 2 pages`, createHash('md5').update(b).digest('hex') === m && pages === 2)
}

console.log(`permit-save: ${pass} pass, ${fail} fail`)
if (fail) process.exit(1)
