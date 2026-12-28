# Indian delivery PIN codes

The API reads the bundled index locally. It contains states, districts and locality names only. It was derived from the SKM-ERP India postal export dated 2026-09-09, credited there to the Department of Posts, Government of India. It includes the supplementary neighbourhood list. Postal office names are suggestions for areas, not a guarantee of courier service.

To rebuild from a newer offline export, run `node scripts/import-pincodes.mjs <india-pincodes-directory>` from apps/api. Include the data directory when deploying the API.
