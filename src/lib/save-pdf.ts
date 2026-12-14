// task_188 (Sir 2026-12-14 22:05Z on the iPhone home-screen app: "not allowing me download the permit" / "open it, opens, it stays
// open, doesn't let me download it or close it"). BuildConnect runs as a standalone home-screen app; there iPhone ignores a.download on
// a blob link and opening the PDF in a new window, and shows the PDF full-screen with no save step and no way back into the app.
// Rules (kratos yw5b3):
//  1. The PDF File is built BEFORE the button can be tapped; the click handler calls navigator.share() at once with that ready File
//     (iPhone only opens the share sheet inside the tap itself).
//  2. Share missing, or any share error except the user cancelling (AbortError) -> OUR OWN in-app viewer with a visible Close and a
//     Save button. Never window.open.
//  3. Running as the iOS home-screen app: never a.download (it is what traps him today). Desktop keeps the normal download.

export type SaveRoute = 'share' | 'viewer' | 'download'
export interface SaveEnv { canShareFile: boolean; coarse: boolean; iosStandalone: boolean }

type ShareNav = Navigator & { canShare?: (d: { files: File[] }) => boolean; share?: (d: { files: File[]; title?: string }) => Promise<void>; standalone?: boolean }

export function pdfFile(bytes: ArrayBuffer | Uint8Array, filename: string): File {
  return new File([bytes as unknown as BlobPart], filename, { type: 'application/pdf' })
}

/* pure: which way a ready PDF leaves the app */
export function saveRoute(env: SaveEnv): SaveRoute {
  if (env.canShareFile && (env.coarse || env.iosStandalone)) return 'share'
  if (env.iosStandalone) return 'viewer'
  return 'download'
}

export function isIosStandalone(nav: ShareNav = navigator, w: Window = window): boolean {
  const ios = /iPad|iPhone|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1)
  return ios && (nav.standalone === true || !!w.matchMedia?.('(display-mode: standalone)').matches)
}

export function saveEnv(file: File, nav: ShareNav = navigator, w: Window = window): SaveEnv {
  let canShareFile = false
  try { canShareFile = typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] }) } catch { canShareFile = false }
  return { canShareFile, coarse: !!w.matchMedia?.('(pointer: coarse)').matches, iosStandalone: isIosStandalone(nav, w) }
}

export function downloadFile(file: File, doc: Document = document): void {
  const url = URL.createObjectURL(file)
  const a = doc.createElement('a')
  a.href = url
  a.download = file.name
  doc.body.appendChild(a)
  a.click()
  doc.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/* Call ONLY from the click handler, with a File that is already built. Returns at once; the share runs in the tap.
   onViewer = open our own viewer for this file (fallback); onDone(cancelled) is told how it ended. */
export function saveNow(file: File, onViewer: (f: File) => void, onDone?: (r: 'shared' | 'cancelled' | 'downloaded') => void, nav: ShareNav = navigator, w: Window = window): SaveRoute {
  const route = saveRoute(saveEnv(file, nav, w))
  if (route === 'share') {
    ;(nav.share as NonNullable<ShareNav['share']>)({ files: [file], title: file.name })
      .then(() => onDone?.('shared'))
      .catch((e: unknown) => { if ((e as { name?: string })?.name === 'AbortError') onDone?.('cancelled'); else onViewer(file) })
    return route
  }
  if (route === 'viewer') { onViewer(file); return route }
  downloadFile(file)
  onDone?.('downloaded')
  return route
}
