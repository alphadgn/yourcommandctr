# Imported listing correction — 2026-12-27

All 332 imported rows were compared with current published company locations or insurer filings. No original parts-store address matched an official branch exactly. The original name/address pairs could not be treated as verified scraped branches.

## Applied

- 214 new-parts rows now identify actual stores from their chains' official-location datasets (AutoZone, Advance, O'Reilly and NAPA). Eight Advance rows in places with no published branch lost their coordinates.
- All 70 salvage rows now identify distinct official yards: 40 Pick Your Part yards and 30 Pull-A-Part yards. 27 had a real yard in the same area; 43 had none and were reassigned to an unused real yard, sometimes in another state. This is a replacement, not evidence that the original yard moved.
- 39 insurers retain sourced locations, primarily headquarters rather than customer-facing agency branches. Wawanesa is now W Insurance. GEICO's new Bethesda headquarters, National General's Winston-Salem headquarters, and other changes were corrected.
- Esurance remains in records without coordinates because it no longer sells new policies.
- No records were inserted or deleted; ownership, subscription and review bindings were preserved. Corrected coordinates and addresses were applied together with location_source=address_lookup. No premium changes were requested.

## Sources and limits

Pull-A-Part and Pick Your Part official branch pages were read today, including their structured map points. Three Pull-A-Part pages lacked coordinates; individual address lookups supplied them. Canton has conflicting visible and structured street numbers: visible 1551 was used with the page's map point.

AllThePlaces official-location datasets: AutoZone and Advance collected December 12; O'Reilly December 5. NAPA used the latest available record across August–December runs because recent runs were incomplete. A subsequent direct check passed for all 171 AutoZone/Advance/O'Reilly pages; all 43 NAPA pages returned gateway HTTP 500. NAPA's direct current-page verification remains pending, not confirmed.

Insurers were searched individually against official contact pages and government filings. Some map points are address geocoder points, not proven entrances. Headquarters are not necessarily walk-in sales offices. No Firecrawl connection was linked: website-fetch and web search were used to read the public pages directly.

## Checks

- Live database: 332 affected rows, no mismatches against the staged corrections. Pinned: new parts 214, used parts 70, insurance 39.
- Preview signed out, desktop 1280×1800 and phone 440×727: every category's cards and represented pins agree; OSM tiles load; GEICO and W Insurance corrections searchable; no horizontal overflow.
- Total visible: 324, including A1 Customs. Nine imported rows have no point.
- 103 app regression tests passed; latest platform build entry says build OK.
- Frontend not published. The data corrections are live on the shared database and therefore also affect the currently published app.

Files: listing-corrections.csv lists the old/new addresses and sources; listings-before-correction.csv preserves all original affected values. The import holding table was retired and remains inaccessible to app users because table removal was refused by the platform's backward-compatibility rule.
