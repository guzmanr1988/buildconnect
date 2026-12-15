/* task_020 (kratos z8f2z / 049fh): Notice of Commencement rows, one per jurisdiction, each tied to the county it records in.
   An NOC is recorded with the clerk of the county where the property is (FS 713.13), and the form prints that county
   ("COUNTY OF MIAMI-DADE" is printed twice on miami-dade.pdf). So a row may only use a county's form if it is in that county.
   Rows in a county whose form is not stored yet point at /permits/notice-of-commencement/<county>.pdf with manifest.json
   false: the UI then shows "Portal-only" and opens that county's clerk, never another county's form.
   Clerk URLs checked 2026-12-15 (plan ~/bc-data/t020/plan-t020-noc-jurisdictions.md section 5). Palm Beach + Lee: not
   verified by script (Akamai 403), search-index only.
   BuildConnect src/lib/noc-jurisdictions.ts and build-leads web/src/lib/noc-jurisdictions.ts are the SAME file; a test in
   each repo pins the same hash of NOC_JURISDICTIONS, so the two lists cannot drift. */

export type NocCounty = 'miami-dade' | 'broward' | 'palm-beach' | 'orange' | 'hillsborough' | 'collier' | 'lee' | 'monroe'

export const NOC_COUNTY_CLERK: Record<NocCounty, { label: string; clerkUrl: string; pdfPath: string }> = {
  'miami-dade':   { label: 'Miami-Dade County',   clerkUrl: 'https://www.miamidadeclerk.gov/clerk/official-records.page',                   pdfPath: '/permits/notice-of-commencement/miami-dade.pdf' },
  'broward':      { label: 'Broward County',      clerkUrl: 'https://www.broward.org/recordstaxestreasury/NoticeofCommencement',             pdfPath: '/permits/notice-of-commencement/broward.pdf' },
  'palm-beach':   { label: 'Palm Beach County',   clerkUrl: 'https://www.mypalmbeachclerk.com/departments/recording/notice-of-commencement', pdfPath: '/permits/notice-of-commencement/palm-beach.pdf' },
  'orange':       { label: 'Orange County',       clerkUrl: 'https://www.occompt.com/415/E-File-NOC',                                        pdfPath: '/permits/notice-of-commencement/orange.pdf' },
  'hillsborough': { label: 'Hillsborough County', clerkUrl: 'https://hillsclerk.com/propertyrecords-and-recording',                           pdfPath: '/permits/notice-of-commencement/hillsborough.pdf' },
  'collier':      { label: 'Collier County',      clerkUrl: 'https://www.collierclerk.com/recording-information/recording-forms/',           pdfPath: '/permits/notice-of-commencement/collier.pdf' },
  'lee':          { label: 'Lee County',          clerkUrl: 'https://www.leeclerk.org/services/record-a-document',                           pdfPath: '/permits/notice-of-commencement/lee.pdf' },
  'monroe':       { label: 'Monroe County',       clerkUrl: 'https://monroe-clerk.com/basic-recording',                                      pdfPath: '/permits/notice-of-commencement/monroe-county.pdf' },
}

export interface NocJurisdiction { key: string; label: string; county: NocCounty; pdfPath: string; clerkUrl: string; downloadName: string }

const row = (key: string, label: string, county: NocCounty): NocJurisdiction =>
  ({ key, label, county, pdfPath: NOC_COUNTY_CLERK[county].pdfPath, clerkUrl: NOC_COUNTY_CLERK[county].clerkUrl, downloadName: `noc-${key}-signed.pdf` })

export const NOC_JURISDICTIONS: NocJurisdiction[] = [
  row('miami',           'City of Miami',     'miami-dade'),
  row('miami-dade',      'Miami-Dade County', 'miami-dade'),
  row('fort-lauderdale', 'Fort Lauderdale',   'broward'),
  row('west-palm-beach', 'West Palm Beach',   'palm-beach'),
  row('doral',           'Doral',             'miami-dade'),
  row('cutler-bay',      'Cutler Bay',        'miami-dade'),
  row('homestead',       'Homestead',         'miami-dade'),
  row('opa-locka',       'Opa-locka',         'miami-dade'),
  row('miami-gardens',   'Miami Gardens',     'miami-dade'),
  row('orlando',         'Orlando',           'orange'),
  row('tampa',           'Tampa',             'hillsborough'),
  row('naples',          'Naples',            'collier'),
  row('lee-county',      'Lee County',        'lee'),
  row('cape-coral',      'Cape Coral',        'lee'),
  row('fort-myers',      'Fort Myers',        'lee'),
  row('monroe-county',   'Monroe County',     'monroe'),
  row('key-west',        'Key West',          'monroe'),
  row('marathon',        'Marathon',          'monroe'),
  row('islamorada',      'Islamorada',        'monroe'),
]
