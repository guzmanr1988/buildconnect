/* task_391: the signed-PDF build behind the permit sign dialog. Every stroke starts a new build; only the NEWEST one may touch the dialog.
   A build that is still running when the dialog closes, or when the pads go empty (Clear), is dropped: it must not land late and hand the
   previous form's file (or the cleared ink) to the next open. Same file in Build Leads (web/src/lib/sign-build.ts). */

export interface BuildGate {
  /** a new build starts: it is now the only one allowed to land */
  begin(): number
  /** no build may land any more (dialog closed, nothing to build) */
  drop(): void
  live(my: number): boolean
}

export function makeBuildGate(): BuildGate {
  let n = 0
  return { begin: () => ++n, drop: () => { n++ }, live: (my) => my === n }
}

export interface BuildUi<R> {
  busy(on: boolean): void
  done(r: R): void
  fail(): void
  /** nothing to build (no form, no stored PDF yet, or no ink) */
  none(): void
}

/* work = null means nothing to build: any running build is dropped and the dialog goes idle */
export async function runBuild<R>(gate: BuildGate, work: (() => Promise<R>) | null, ui: BuildUi<R>): Promise<void> {
  if (!work) { gate.drop(); ui.busy(false); ui.none(); return }
  const my = gate.begin()
  ui.busy(true)
  try {
    const r = await work()
    if (gate.live(my)) ui.done(r)
  } catch {
    if (gate.live(my)) ui.fail()
  } finally {
    if (gate.live(my)) ui.busy(false)
  }
}

/* the dialog closed: a running build must not land, and the buttons must not stay on 'Processing' for the next open */
export function stopBuild(gate: BuildGate, ui: Pick<BuildUi<unknown>, 'busy'>): void {
  gate.drop()
  ui.busy(false)
}
