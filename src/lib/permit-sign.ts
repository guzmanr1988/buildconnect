/* task_188 part 2 (Sir 2026-12-14 21:50Z "apply signature to the boxes that require signature on all the spots, not in the middle of the
   page"; 22:01Z owner pad only on boxes for the owner alone). Same signing as Build Leads task_144 (build-leads#792, f99a563b): each
   signature goes into EVERY box of its role on EVERY page (permit-boxes.ts), fitted inside the box. Notary and other boxes are never
   stamped. A file whose SHA-256 is not in the table signs nothing (returns null). */
import { PDFDocument, PDFName, PDFTextField, type PDFImage } from 'pdf-lib'
import { boxesFor, FORM_BOXES, stampable, type SigBox } from './permit-boxes'

export type Signatures = Partial<Record<'contractor' | 'owner', ArrayBuffer | Uint8Array>>
/* ink = whose signature went in (an 'either' box takes the contractor's when drawn, else the owner's: task_747) */
export interface Stamp { box: SigBox; ink: 'contractor' | 'owner'; x: number; y: number; w: number; h: number }
export const STAMP_PAD = 1

export async function sha256Hex(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  // an ArrayBuffer copy: newer TS rejects a Uint8Array<ArrayBufferLike> as BufferSource
  const buf: ArrayBuffer = bytes instanceof Uint8Array ? bytes.slice().buffer as ArrayBuffer : bytes
  const d = await globalThis.crypto.subtle.digest('SHA-256', buf)
  return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, '0')).join('')
}

/* where a signature image of iw x ih lands inside a box: largest fit, aspect kept, pad on every side, left + bottom aligned */
export function fitInBox(box: Pick<SigBox, 'x' | 'y' | 'w' | 'h'>, iw: number, ih: number): { x: number; y: number; w: number; h: number } {
  const aw = Math.max(box.w - 2 * STAMP_PAD, 0), ah = Math.max(box.h - 2 * STAMP_PAD, 0)
  const k = Math.min(aw / iw, ah / ih)
  return { x: box.x + STAMP_PAD, y: box.y + STAMP_PAD, w: iw * k, h: ih * k }
}

export async function signPdf(pdfBytes: ArrayBuffer | Uint8Array, path: string, sigs: Signatures): Promise<{ bytes: Uint8Array; stamps: Stamp[] } | null> {
  const boxes = boxesFor(path, await sha256Hex(pdfBytes))
  if (!boxes) return null
  const pdfDoc = await PDFDocument.load(pdfBytes)
  const pages = pdfDoc.getPages()
  const imgs: Partial<Record<'contractor' | 'owner', PDFImage>> = {}
  for (const role of ['contractor', 'owner'] as const) { const png = sigs[role]; if (png) imgs[role] = await pdfDoc.embedPng(png) }
  const stamps: Stamp[] = []
  const drop: { field: string; widget?: number }[] = []
  for (const box of boxes) {
    if (!stampable(box.role)) continue
    const ink = box.role === 'either' ? (imgs.contractor ? 'contractor' : 'owner') : box.role
    const img = imgs[ink]
    const page = pages[box.page - 1]
    if (!img || !page) continue
    const r = fitInBox(box, img.width, img.height)
    // pdf-lib reads width/height (w/h are ignored and the image is drawn at its full pixel size: render 22:23Z, 300x90 pt on 27 pt boxes)
    page.drawImage(img, { x: r.x, y: r.y, width: r.w, height: r.h })
    stamps.push({ box, ink, ...r })
    if (box.field) drop.push({ field: box.field, widget: box.widget })
  }
  if (drop.length) {
    const form = pdfDoc.getForm()
    for (const d of drop) {
      const f = form.getFieldMaybe(d.field)
      if (!f) continue
      if (f instanceof PDFTextField && f.acroField.dict.get(PDFName.of('V'))) continue // filled text stays as it is
      const widgets = f.acroField.getWidgets()
      const idx = widgets.length <= 1 ? [0] : [d.widget ?? 0]
      for (const i of idx) {
        const w = widgets[i]
        const ref = w && pdfDoc.context.getObjectRef(w.dict)
        if (ref) for (const p of pages) p.node.removeAnnot(ref) // the widget leaves the page; the field itself stays (harmless, no paint)
      }
    }
  }
  // updateFieldAppearances off: we change no field value, and pdf-lib cannot redraw rich-text fields (Doral / Miami-Dade have them)
  return { bytes: await pdfDoc.save({ updateFieldAppearances: false }), stamps }
}

/* how many boxes each signer can fill on a form (null = form not mapped, signs nothing); an 'either' box counts for both (task_747) */
export function roleCounts(path: string): { contractor: number; owner: number } | null {
  const f = FORM_BOXES.find((x) => x.path === path)
  if (!f) return null
  const n = (r: 'contractor' | 'owner') => f.boxes.filter((x) => x.role === r || x.role === 'either').length
  return { contractor: n('contractor'), owner: n('owner') }
}
