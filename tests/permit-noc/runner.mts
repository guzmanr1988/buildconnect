#!/usr/bin/env node
/**
 * task_020 (kratos z8f2z / 049fh / m6twh): every Notice of Commencement row uses ITS OWN county's form + clerk.
 * Before: 8 rows outside Miami-Dade (Fort Lauderdale, West Palm Beach, Orlando, Tampa, Naples, Lee County, Cape Coral,
 * Fort Myers) used miami-dade.pdf, which prints "COUNTY OF MIAMI-DADE", and all 19 rows opened the Miami-Dade clerk at a
 * URL that now returns 404. The same list + legs run in build-leads web/tests/run.mts (t020); the parity hash below is
 * the same constant there.
 */
import { readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { NOC_JURISDICTIONS as NOC, NOC_COUNTY_CLERK } from '../../src/lib/noc-jurisdictions.ts'

let pass = 0, fail = 0
const t = (name: string, ok: boolean) => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`) }
const pub = new URL('../../public/permits/', import.meta.url)
const man: { available: Record<string, boolean> } = JSON.parse(readFileSync(new URL('manifest.json', pub), 'utf8'))
const page = readFileSync(new URL('../../src/features/vendor/pages/permits.tsx', import.meta.url), 'utf8')

/* the county each jurisdiction records in (FS 713.13: clerk of the county where the property is) */
const COUNTY: Record<string, string> = {
  'miami': 'miami-dade', 'miami-dade': 'miami-dade', 'doral': 'miami-dade', 'cutler-bay': 'miami-dade', 'homestead': 'miami-dade',
  'opa-locka': 'miami-dade', 'miami-gardens': 'miami-dade',
  'fort-lauderdale': 'broward', 'west-palm-beach': 'palm-beach', 'orlando': 'orange', 'tampa': 'hillsborough', 'naples': 'collier',
  'lee-county': 'lee', 'cape-coral': 'lee', 'fort-myers': 'lee',
  'monroe-county': 'monroe', 'key-west': 'monroe', 'marathon': 'monroe', 'islamorada': 'monroe',
}
const FILE: Record<string, string> = { 'monroe': 'monroe-county' }
/* exact clerk URL per county (checked 2026-12-15; palm-beach + lee: search-index only, Akamai 403 to scripts) */
const CLERK: Record<string, string> = {
  'miami-dade': 'https://www.miamidadeclerk.gov/clerk/official-records.page',
  'broward': 'https://www.broward.org/recordstaxestreasury/NoticeofCommencement',
  'palm-beach': 'https://www.mypalmbeachclerk.com/departments/recording/notice-of-commencement',
  'orange': 'https://www.occompt.com/415/E-File-NOC',
  'hillsborough': 'https://hillsclerk.com/propertyrecords-and-recording',
  'collier': 'https://www.collierclerk.com/recording-information/recording-forms/',
  'lee': 'https://www.leeclerk.org/services/record-a-document',
  'monroe': 'https://monroe-clerk.com/basic-recording',
}
const DEAD_MD_CLERK = 'miami-dadeclerk.com/official-records'
const STORED = new Set(['miami-dade', 'monroe']) // counties whose NOC PDF is in public/permits today
const availKey = (p: string) => p.replace('/permits/', '').replace('.pdf', '')

t('t020: 19 NOC rows, keys unique, every key has a county in the table', NOC.length === 19 && new Set(NOC.map((j) => j.key)).size === 19
  && NOC.every((j) => COUNTY[j.key] !== undefined) && Object.keys(COUNTY).length === 19)
t('t020: every row records in its own county', NOC.every((j) => j.county === COUNTY[j.key]))
t('t020: every row uses its county file /permits/notice-of-commencement/<county>.pdf', NOC.every((j) => j.pdfPath === `/permits/notice-of-commencement/${FILE[j.county] ?? j.county}.pdf`))
t('t020 NEG: no row outside Miami-Dade uses miami-dade.pdf (it prints COUNTY OF MIAMI-DADE)', NOC.filter((j) => j.pdfPath.endsWith('/miami-dade.pdf')).every((j) => COUNTY[j.key] === 'miami-dade')
  && NOC.filter((j) => j.pdfPath.endsWith('/miami-dade.pdf')).length === 7)
t('t020 NEG: no row outside Monroe uses monroe-county.pdf', NOC.filter((j) => j.pdfPath.endsWith('/monroe-county.pdf')).map((j) => j.key).join() === 'monroe-county,key-west,marathon,islamorada')
t('t020 NEG: the 8 rows that used miami-dade.pdf before no longer do', ['fort-lauderdale', 'west-palm-beach', 'orlando', 'tampa', 'naples', 'lee-county', 'cape-coral', 'fort-myers']
  .every((k) => { const j = NOC.find((x) => x.key === k); return !!j && !j.pdfPath.endsWith('/miami-dade.pdf') }))
t('t020: clerk URL table is exact (8 counties)', JSON.stringify(Object.fromEntries(Object.entries(NOC_COUNTY_CLERK).map(([c, v]) => [c, v.clerkUrl]))) === JSON.stringify(CLERK))
t('t020: every row opens its own county clerk, https', NOC.every((j) => j.clerkUrl === CLERK[j.county] && /^https:\/\//.test(j.clerkUrl)))
t('t020 NEG: no row opens the dead Miami-Dade clerk URL (404 since 12-15)', NOC.every((j) => !j.clerkUrl.includes(DEAD_MD_CLERK)) && !page.includes(DEAD_MD_CLERK))
t('t020 NEG: no row outside Miami-Dade opens the Miami-Dade clerk', NOC.filter((j) => j.county !== 'miami-dade').every((j) => !/miami-?dade/i.test(j.clerkUrl)))
t('t020: manifest has a key for every row', NOC.every((j) => availKey(j.pdfPath) in man.available))
t('t020: manifest true <=> the NOC PDF is stored (every NOC key)', Object.entries(man.available).filter(([k]) => k.startsWith('notice-of-commencement/'))
  .every(([k, v]) => v === existsSync(new URL(k + '.pdf', pub))))
t('t020: Miami-Dade + Monroe forms still signable, the 6 other counties portal-only', NOC.every((j) => man.available[availKey(j.pdfPath)] === STORED.has(j.county)))
t('t020: download name noc-<key>-signed.pdf', NOC.every((j) => j.downloadName === `noc-${j.key}-signed.pdf`))
t('t020: page reads the module (no local NOC list) and the portal button uses the row clerk', !/const NOC_JURISDICTIONS\b/.test(page)
  && page.includes("from '@/lib/noc-jurisdictions'") && page.includes('portalUrl: nocJurisdiction.clerkUrl'))
/* BL<->BC parity: build-leads web/tests/run.mts pins the same constant for its copy */
const NOC_HASH = createHash('sha256').update(JSON.stringify({ NOC, NOC_COUNTY_CLERK })).digest('hex')
t(`t020: BL<->BC parity hash of the NOC list (${NOC_HASH.slice(0, 12)})`, NOC_HASH === '535d53e3f046f1788dd4288ea26a00dddf0adedbff5c696ea9fac401ee72b3d5')

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
