/* BuildConnect copy of build-leads web/src/lib/permit-boxes.ts (build-leads#792 f99a563b, task_188 part 2) - keep the two in step.
   task_144 (Sir 12-14 21:50Z "apply signature to the boxes that require signature on all the spots, not in the middle of the page";
   kratos aykqi): every signature spot of every stored form, by page, in PDF points (x, y = bottom-left, w, h), tagged by WHO signs.
   Sir's ruling 12-14 22:01Z ("Boxes that says homeowner", kratos sji61): owner = ONLY a box whose label is the owner alone (homeowner /
   owner / property owner / fee simple titleholder / lessee, incl. the owner's own Authorized Officer/Director/Partner/Manager when the
   owner is a company, and Owner-Builder). contractor = Sir: a box for an agent, contractor, applicant, qualifier or permit holder
   whose label does NOT name the owner.
   RULE CHANGED task_747 (Sir 12-15 22:38Z "one of the homeowners signatures is not signed", kratos 6dijr/9v3qa): a box whose label
   names the OWNER and also an agent / contractor / applicant ('Owner or Owner's Agent', 'Owner or Agent (including contractor)',
   'owner or licensed contractor', 'Applicant/Property Owner', 'Contractor / Owner-Builder', 'Owner/Contractor/Subcontractor') is
   either (9 boxes), no longer contractor: it takes the contractor's signature when he drew one (12-14 rule kept), else the owner's,
   so an owner-only sign never leaves it blank. Do not move these back to contractor.
   notary = the notary's box (NEVER stamped), other = someone else (town staff, private provider; never stamped).
   Spots come from the PDF's own signature fields where it has them (field = the field name; a test checks the rect still equals the
   field's widget), else from the drawn signature line / underscores under the printed label (scan: pdf.js text + path ops).
   Keyed by the file's SHA-256: a file whose bytes are not listed here signs NOTHING (no free stamp). */

export type SignRole = 'contractor' | 'owner' | 'either' | 'notary' | 'other'
export interface SigBox { page: number; x: number; y: number; w: number; h: number; role: SignRole; label: string; field?: string; widget?: number }
export interface FormBoxes { path: string; sha256: string; boxes: SigBox[] }

const b = (page: number, x: number, y: number, w: number, h: number, role: SignRole, label: string, field?: string, widget?: number): SigBox =>
  ({ page, x, y, w, h, role, label, ...(field ? { field } : {}), ...(widget !== undefined ? { widget } : {}) })

/* Owner Signature on the Miami-Dade style page 4 + the page 1 grid, shared by Doral and Miami-Dade (same county form family). */
const DADE_P4: SigBox[] = [
  b(4, 109, 335, 174, 12, 'owner', 'Owner Signature (left)', 'Owner Signature_1_Pg4'),
  b(4, 372, 335, 174, 12, 'owner', 'Owner Signature (right)', 'Owner Signature_2_Pg4', 0),
  b(4, 110, 236, 205, 22, 'notary', 'Notary Signature', 'Signature26'),
]

export const FORM_BOXES: FormBoxes[] = [
  { path: '/permits/city-permit/miami.pdf', sha256: 'dd65b9582d1388b0bc1ed92c6dcf3077acd82b8b50015922b39f737ae83b93ec', boxes: [
    b(1, 75, 291, 144, 20, 'owner', 'Signature of Owner/Lessee'),
    b(1, 343, 291, 139, 20, 'contractor', 'Signature of Qualifier'),
  ] },
  { path: '/permits/city-permit/miami-dade.pdf', sha256: 'b11592a4525a0986f90def29329f79c6a98c7998a030ec9cc95805cb9146b0b9', boxes: [
    b(1, 31, 161, 264, 11, 'either', "Signature of Owner or Owner's Agent", 'Signature22'),
    b(1, 322, 161, 264, 15, 'contractor', 'Signature of Qualifier', 'Signature23'),
    b(1, 128, 73, 168, 11, 'notary', 'Signature of Notary Public (owner)', 'Page 1 Signature of Notary Public Column 1'),
    b(1, 419, 70, 164, 11, 'notary', 'Signature of Notary Public (qualifier)', 'Page 1 Signature of Notary Public_2 Column 2'),
    b(3, 92, 240, 189, 9, 'owner', "NOC owner signature line, left (under 'Signature(s) of Owner(s) or Owner(s)' Authorized Officer', printed 'Prepared By')"),
    b(3, 349, 240, 224, 9, 'owner', "NOC owner signature line, right (under 'Signature(s) of Owner(s) or Owner(s)' Authorized Officer', printed 'Prepared By')"),
    b(3, 298, 132, 276, 14, 'notary', 'Signature of Notary Public (NOC)', 'page 3 Signature24'),
    b(3, 52, 42, 229, 16, 'owner', 'NOC verification By, left (Owner(s) who signed above)'),
    b(3, 313, 42, 260, 16, 'owner', 'NOC verification By, right (Owner(s) who signed above)'),
    ...DADE_P4,
  ] },
  { path: '/permits/city-permit/doral.pdf', sha256: '9548a251247b5a92963727f507d052bb1d4d5b2afa6112fa7233fbad8bad58af', boxes: [
    b(1, 32, 164, 264, 12, 'either', "Signature of Owner or Owner's Agent", 'Signature of Owner or Owners Agent'),
    b(1, 323, 163, 264, 12, 'contractor', 'Signature of Qualifier', 'Signature of Qualifier'),
    b(1, 128, 79, 168, 10, 'notary', 'Signature of Notary Public (owner)', 'Signature of Notary Public for Owner'),
    b(1, 419, 71, 168, 11, 'notary', 'Signature of Notary Public (qualifier)', 'Signature of Qualifier Notary'),
    b(3, 92, 240, 189, 9, 'owner', "NOC owner signature line, left (under 'Signature(s) of Owner(s) or Owner(s)' Authorized Officer', printed 'Prepared By')"),
    b(3, 349, 240, 224, 9, 'owner', "NOC owner signature line, right (under 'Signature(s) of Owner(s) or Owner(s)' Authorized Officer', printed 'Prepared By')"),
    b(3, 298, 132, 276, 14, 'notary', 'Signature of Notary Public', 'page 3 Signature24'),
    b(3, 52, 42, 229, 16, 'owner', 'NOC verification By, left (Owner(s) who signed above)'),
    b(3, 313, 42, 260, 16, 'owner', 'NOC verification By, right (Owner(s) who signed above)'),
    ...DADE_P4,
  ] },
  { path: '/permits/city-permit/fort-lauderdale.pdf', sha256: 'de149a7b9150427ac7b726322f4b44ba2d7b63c37f42fdbe32352dfa49b41687', boxes: [
    b(2, 37, 509, 264, 20, 'either', 'Signature of Property Owner or Agent (Including Contractor)'),
    b(2, 328, 509, 264, 20, 'contractor', 'Signature of Contractor'),
    b(2, 50, 316, 250, 21, 'notary', "NOTARY'S SIGNATURE as to Owner or Agent", 'NOTARYS SIGNATURE as to Owner or Agents Signature'),
    b(2, 341, 316, 250, 21, 'notary', "NOTARY'S SIGNATURE as to Qualifier", 'NOTARYS SIGNATURE as to Qualifiers Signature'),
  ] },
  { path: '/permits/city-permit/west-palm-beach.pdf', sha256: '4771d7ac130b2760db3ae1625f58ed97ef9e6c9a4384af9ad5413aaf3e69c390', boxes: [
    b(1, 18, 273, 259, 17, 'either', 'Signature of Owner or Agent (including contractor)', 'owner-signature'),
    b(1, 296, 273, 259, 17, 'contractor', 'Signature of Contractor', 'contractor-signature'),
    b(1, 18, 136, 243, 18, 'notary', 'Signature of Notary Public (owner)', 'Notary-public-signature-1'),
    b(1, 296, 136, 244, 18, 'notary', 'Signature of Notary Public (contractor)', 'Notary-public-signature-2'),
  ] },
  { path: '/permits/city-permit/cutler-bay.pdf', sha256: 'af765244e8699f120741d0aa3961d31f7c767afd7c500aec8c8e2034775dba78', boxes: [
    /* task_747 (kratos 032it, Sir pics 12-16 03:25Z): the left box was 675..693 and its ink rode up into the 'Applicant Signatures'
       heading (pdf.js: heading baseline 687.6, size 12, so its letters reach ~684.6; the underscore line baseline is 674.8). It now
       sits ON the line and stays under the heading: 673..684. The right (Qualifier) box takes the same y and h (kratos uoliq) so the two
       signatures side by side come out the same size; its underscore line is also at 674.8. */
    b(3, 59, 673, 236, 11, 'either', 'Applicant/Property Owner Signature'),
    b(3, 311, 673, 235, 11, 'contractor', 'Qualifier Signature'),
    b(3, 112, 66, 240, 18, 'other', 'Permit Issuance Signature (town staff)'),
  ] },
  { path: '/permits/city-permit/homestead.pdf', sha256: 'a9bbebd423d2a5109ce9be2a9f06c0187f82677420003bf91ece39fbd4ab5d78', boxes: [
    b(2, 29, 204, 252, 20, 'owner', 'Signature of Owner'),
    b(2, 317, 204, 252, 20, 'contractor', 'Signature of Contractor/Qualifier'),
  ] },
  { path: '/permits/city-permit/lee-county.pdf', sha256: '2d671ebd445cbf8083a291cc2a70e88df3fe99721fbe503529b532bb8a63a2b5', boxes: [
    b(1, 138, 67, 266, 18, 'either', 'Signature Authorization (owner or licensed contractor)', 'Signature Authorization'),
  ] },
  { path: '/permits/city-permit/cape-coral.pdf', sha256: '4e02180901a123928410c736b8997b57fb74739abca805b3e11f2bd565ec7398', boxes: [
    b(4, 465, 446, 110, 29, 'either', "Owner or Agent's Signature"),
    b(4, 437, 413, 138, 29, 'contractor', "Contractor's Signature"),
    b(6, 306, 485, 277, 18, 'contractor', 'Signature of Applicant'),
    b(8, 55, 406, 350, 22, 'owner', "Signature of Owner or Lessee, or Owner's or Lessee's Authorized"),
    b(9, 223, 393, 180, 18, 'contractor', 'Signature of Applicant'),
    b(11, 218, 519, 321, 18, 'owner', 'Owner-Builder Signature'),
    b(12, 150, 550, 252, 26, 'owner', 'Owner Signature'),
    b(12, 150, 522, 252, 26, 'owner', 'Owner Signature'),
    b(12, 150, 335, 257, 26, 'owner', 'Owner Signature'),
    b(12, 150, 307, 257, 26, 'owner', 'Owner Signature'),
    b(12, 150, 96, 257, 26, 'owner', 'Owner Signature'),
    b(12, 150, 68, 257, 26, 'owner', 'Owner Signature'),
    b(13, 150, 716, 257, 27, 'owner', 'Owner Signature'),
    b(13, 150, 688, 257, 26, 'owner', 'Owner Signature'),
    b(14, 255, 158, 230, 18, 'contractor', 'Applicant Signature'),
    b(16, 159, 429, 387, 18, 'owner', 'Owner Signature'),
    b(19, 101, 444, 469, 26, 'other', 'Private provider Signature', 'Text 16 Signature'),
  ] },
  { path: '/permits/city-permit/fort-myers.pdf', sha256: 'c9aa0f1856ef3bd13302cf57bb21b6ceed5a20133d7159a6b17292487ec31d13', boxes: [
    b(1, 221, 174, 337, 11, 'either', 'CONTRACTOR / OWNER-BUILDER SIGNATURE', 'SIGNATURE'),
    b(1, 41, 104, 232, 11, 'notary', 'SIGNATURE OF NOTARY', 'SIGNATURE OF NOTARY'),
  ] },
  { path: '/permits/city-permit/marathon.pdf', sha256: 'e0d118d8320b0b0a4222ddbde9b1233c22e0b1765e6d9bf72b337aded8191785', boxes: [
    b(1, 373, 123, 208, 21, 'either', 'Signature (Owner/Contractor/Subcontractor certifies)', 'Signature'),
    b(2, 68, 445, 239, 22, 'owner', 'Owner Signature', 'Signature_2'),
    b(2, 347, 445, 235, 22, 'contractor', 'Contractor Signature', 'Signature_3'),
  ] },
  { path: '/permits/city-permit/islamorada.pdf', sha256: '94650dd9555a9d10dfdffc822835f1d0d80a1711c7a2ff4249ee84fec168a741', boxes: [
    b(2, 80, 370, 185, 18, 'owner', 'PROPERTY OWNER Signature'),
    b(2, 332, 370, 212, 18, 'contractor', 'CONTRACTOR QUALIFIER Signature'),
  ] },
  { path: '/permits/notice-of-commencement/monroe-county.pdf', sha256: 'f9be564f34ab873c04b2cbb1a3ec16deeb0174e0339ecf276362801ca03ddd2f', boxes: [
    b(1, 56, 173, 516, 20, 'owner', "Signature(s) of Owner(s) or Lessee, or Owner(s)' or Lessee's Authorized Officer"),
  ] },
  /* task_435 (kratos u7p74): scanned pages (300 dpi image, no text, no fields), so every spot was measured from the scan's drawn lines
     through the page's image matrix. p1 = Notice of Commencement (same layout as the city forms' page 3), p2 = Notice of Termination,
     p3 = Release of Lien and Affidavit (the contractor's document: Sir signs both lines), p4 = information sheet, no signature. */
  { path: '/permits/notice-of-commencement/miami-dade.pdf', sha256: '1c9d5f9649e6a94202d29a94378ba9330aab418e2e4c62c2b2c1d141a6523cf0', boxes: [
    b(1, 93, 237, 189, 11, 'owner', "NOC owner signature line, left (under 'Signature(s) of Owner(s) or Owner(s)' Authorized Officer', printed 'Prepared By')"),
    b(1, 354, 236, 224, 11, 'owner', "NOC owner signature line, right (under 'Signature(s) of Owner(s) or Owner(s)' Authorized Officer', printed 'Prepared By')"),
    b(1, 300, 132, 275, 12, 'notary', 'Signature of Notary Public (NOC)'),
    b(1, 54, 38, 227, 16, 'owner', 'NOC verification By, left (Owner(s) who signed above)'),
    b(1, 313, 38, 261, 16, 'owner', 'NOC verification By, right (Owner(s) who signed above)'),
    b(2, 111, 336, 171, 18, 'owner', 'Notice of Termination: Owner Signature (left)'),
    b(2, 372, 336, 202, 18, 'owner', 'Notice of Termination: Owner Signature (right)'),
    b(2, 112, 240, 202, 16, 'notary', 'Notice of Termination: Notary Signature'),
    b(3, 327, 249, 217, 18, 'contractor', 'Release of Lien: Contractor (SEAL)'),
    b(3, 338, 220, 235, 14, 'contractor', 'Release of Lien: By (President of the contractor)'),
    b(3, 49, 249, 235, 18, 'other', 'Release of Lien: Witness 1'),
    b(3, 49, 220, 235, 18, 'other', 'Release of Lien: Witness 2'),
    b(3, 105, 88, 168, 16, 'notary', 'Release of Lien: Notary Public'),
  ] },
]

export const boxesFor = (path: string, sha256: string): SigBox[] | null => {
  const f = FORM_BOXES.find((x) => x.path === path)
  return f && f.sha256 === sha256 ? f.boxes : null
}
export const stampable = (role: SignRole): role is 'contractor' | 'owner' | 'either' => role === 'contractor' || role === 'owner' || role === 'either'
