# Muse API Integration Guide

This guide explains how **Muse** should research job postings, resolve canonical locations, check existing records, and save or update job application drafts in **JOBBOARD**.

## Base URL, Authentication & Scope

- **Base URL**: `https://muse-api.vyshnavpc.com` (local development: `http://127.0.0.1:4000`)
- **Authentication** (either header works):
  - `X-API-Key: <MUSE_API_KEY>`
  - `Authorization: Bearer <MUSE_API_KEY>`
- **Content-Type**: `application/json` on `POST` and `PATCH` requests.
- **Strict Scope Rules**:
  - `MUSE_API_KEY` is accepted **only** on `/api/muse/*`. Calls to `/api/jobs/*`, `/api/locations/*`, `/api/companies/*`, `/api/hrs/*`, or `/api/jobs/:id/promote` return `401`.
  - If `X-API-Key` is sent with an invalid key, the server rejects it immediately with `401` (no fallback to session cookies).
  - Muse **cannot** edit existing companies or HR contacts. Reuse existing IDs returned by `GET /api/muse/lookup`, and only create missing company/website/HR records inline when creating or updating a draft.
  - Muse **cannot** promote drafts into live applications. All Muse drafts stay in the separate **Drafts** view (`isDraft: true`, `source: "muse"`) until the user reviews, attaches a resume if missing, and promotes them in the web app (`/drafts`).

---

## End-to-End Research & Logging Workflow

Follow this sequence for every job application request:

1. **Research the job and company thoroughly**:
   - Extract the job posting fields: `jobTitle`, `jobUrl`, `workMode`, `salaryRange`, **job posting `location`**, and application notes.
   - Research the **company**: official name, industry, **headquarters (HQ) location** (`newCompany.location`), main website, careers page, LinkedIn URL, and a brief company summary for `newCompany.notes`.
   - Research **HR / recruiter contacts** associated with the posting or company: full name, role title (for example `"Technical Recruiter"`), email(s), phone(s), LinkedIn URL, and contact context for `notes`.
2. **Resolve BOTH locations into canonical strings**:
   - Resolve the **job posting location** (`location`) **and** the **company HQ location** (`newCompany.location`) separately via `GET /api/muse/locations/match`.
   - They are often different (for example, company HQ `"South San Francisco, California, United States"` vs job location `"Bengaluru, Karnataka, India"` or `"Remote"`).
   - **One-shot infer-then-verify**: When a posting or company page only names a city (for example `"Mumbai"` or `"Bangalore"`), infer the likely `state` and `country` using your knowledge and pass all three in one call:
     `GET /api/muse/locations/match?city=Mumbai&state=Maharashtra&country=India`
   - Prefer modern official city names (for example `Bengaluru` instead of `Bangalore`).
   - If the response returns `needsCountry: true`, `needsState: true`, or `matches: []`, follow the returned `countryOptions`, `stateOptions`, or `hint` (or browse the cascading `/countries` -> `/states` -> `/cities` endpoints).
3. **Check existing records & duplicates**:
   - Call `GET /api/muse/lookup` with `companyName`, `websiteUrl`, `hrName`, `hrEmail`, `hrPhone`, `jobTitle`, `jobUrl`, and/or `externalRef`.
   - Reuse existing `companyId`, `websiteId`, `hrContactIds`, and `resumeId` whenever they match.
   - Only pass `newCompany` when the company does not already exist in `companies[]`.
   - Only pass `newWebsiteUrl` when the company exists and the posting URL host/page is missing from its `websites[]`.
   - Only pass `newHrContacts` for recruiters who do not already exist in `hrContacts[]`.
4. **Check duplicates & caution flags**:
   - If `existingDrafts[]` already contains the job (matched by `externalRef`, `jobUrl`, or title+company), call `PATCH /api/muse/drafts/:id` instead of creating a duplicate.
   - If `existingJobs[]` already contains the job, stop and tell the user rather than logging a duplicate draft.
   - If `cautiousMatches[]` is non-empty, prominently flag the prior caution reason(s) to the user and record a short note in `notes`.
5. **Create or update the draft**:
   - Call `POST /api/muse/drafts` for a new draft or `PATCH /api/muse/drafts/:id` to enrich an existing draft.
   - Leave `resumeId` and `newResume` omitted unless the user explicitly provides an existing resume ID or a Google Drive URL.
6. **Confirm back to the user**:
   - Share the saved draft `id`, canonical job `location` and company HQ `location`, any linked/created company and HR records, any `cautiousMatches`, and remind the user to review, attach a resume, and promote the draft in `/drafts`.

---

## Endpoints Summary

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/muse/lookup` | Search existing companies, websites, HR contacts, resumes, live jobs, drafts, caution matches, and discover `schemaHints`. |
| `GET` | `/api/muse/locations/match` | Verify and format canonical `"City, State, Country"` (or `"Remote"`) strings. |
| `GET` | `/api/muse/locations/countries` | List/search countries (`?q=&limit=`). |
| `GET` | `/api/muse/locations/countries/:countryIso2/states` | List/search states in a country (`?q=&limit=`). |
| `GET` | `/api/muse/locations/countries/:countryIso2/states/:stateIso2/cities` | List/search cities in a state (`?q=&limit=`). |
| `GET` | `/api/muse/drafts` | List unarchived drafts (`?status=&companyId=&q=&sort=&page=&limit=`). |
| `GET` | `/api/muse/drafts/:id` | Fetch full details of one draft (`404` if not found or already promoted). |
| `POST` | `/api/muse/drafts` | Create a new draft (`isDraft: true`, `source: "muse"` enforced server-side). |
| `PATCH` | `/api/muse/drafts/:id` | Partially update an existing unarchived draft (`409` if already promoted or archived). |

### `GET /api/muse/lookup` Query Parameters

All query parameters are optional:

- `q`: Free-text query matched across companies, HR contacts, jobs, and drafts.
- `companyName`: Company name filter.
- `websiteUrl`: Full URL or hostname (normalized to lowercase host without `www.`).
- `hrName`, `hrEmail`, `hrPhone`: Recruiter matching filters.
- `jobTitle`, `jobUrl`: Duplicate detection for jobs/drafts.
- `externalRef`: Exact match (max 200 chars, case-insensitive) for idempotent updates.
- `limit`: Integer `1`–`50` (default `20`).

The response includes `schemaHints` with `statuses`, `workModes`, `websiteLabels`, `defaultDraftStatus`, `companyRule`, `locationFormat`, `companyLocationMeaning`, `jobLocationMeaning`, and `locationEndpoints`.

---

## Location API & Canonical Format

JOBBOARD stores both **`newCompany.location`** (HQ) and **`location`** (job posting) in the format expected by the UI `LocationPicker`:

- **3 comma-separated parts**: `"City, State, Country"` (preferred, e.g., `"Mumbai, Maharashtra, India"`).
- **2 comma-separated parts**: `"State, Country"` when no specific city applies (e.g., `"Karnataka, India"`).
- **1 part**: Country name (e.g., `"India"`) or `"Remote"`.

> **Community Tier Note**: The configured CountryStateCity catalog key is on the community tier, so the server never scans every country or every state in a single request. Always pass `country` and `state` when you know them. All country, state, and city lists are cached for 24 hours in Redis and memory.

### `GET /api/muse/locations/match` Query Parameters

Provide at least one of `q`, `city`, `state`, or `country` (otherwise `400 VALIDATION`):

- `q`: Raw string such as `"Mumbai, Maharashtra, India"`, `"Karnataka, India"`, `"Remote"`, or `"mumbai"`.
- `city`: City name (for example `"Mumbai"`, `"Bengaluru"`).
- `state`: State name or ISO2 code (for example `"Maharashtra"` or `"MH"`).
- `country`: Country name or ISO2 code (for example `"India"` or `"IN"`).
- `limit`: Integer `1`–`20` (default `10`).

Remote aliases accepted automatically: `"remote"`, `"work from home"`, `"wfh"`, `"anywhere"` -> formatted `"Remote"`.

### Location Match Examples

#### 1. One-shot city + inferred state + country (recommended)

Request:
```http
GET /api/muse/locations/match?city=mumbai&state=maharashtra&country=india
```

Response (`200`):
```json
{
  "query": {
    "q": null,
    "city": "mumbai",
    "state": "maharashtra",
    "country": "india"
  },
  "matches": [
    {
      "city": "Mumbai",
      "state": "Maharashtra",
      "stateIso2": "MH",
      "country": "India",
      "countryIso2": "IN",
      "formatted": "Mumbai, Maharashtra, India",
      "exactMatch": true
    },
    {
      "city": "Mumbai Suburban",
      "state": "Maharashtra",
      "stateIso2": "MH",
      "country": "India",
      "countryIso2": "IN",
      "formatted": "Mumbai Suburban, Maharashtra, India",
      "exactMatch": false
    }
  ],
  "needsCountry": false,
  "needsState": false,
  "hint": null
}
```

#### 2. Full canonical string verification

Request:
```http
GET /api/muse/locations/match?q=Bengaluru,%20Karnataka,%20India
```

Returns `matches[0].formatted === "Bengaluru, Karnataka, India"` with `exactMatch: true`.

#### 3. City + country without state (`needsState` fallback)

Request:
```http
GET /api/muse/locations/match?city=mumbai&country=IN
```

Response (`200`):
```json
{
  "query": {
    "q": null,
    "city": "mumbai",
    "state": null,
    "country": "IN"
  },
  "matches": [],
  "needsCountry": false,
  "needsState": true,
  "stateOptions": [
    { "name": "Maharashtra", "iso2": "MH" }
  ],
  "hint": "Pass state (name or iso2) from stateOptions to verify \"mumbai\" inside India and format \"City, State, Country\"."
}
```

#### 4. Bare city name without country (`needsCountry` fallback)

Request:
```http
GET /api/muse/locations/match?q=mumbai
```

Returns `matches: []`, `needsCountry: true`, `needsState: false`, and a `hint` telling Muse to pass `country` and `state`.

#### 5. State + country

Request:
```http
GET /api/muse/locations/match?q=Karnataka,%20India
```

Returns `matches[0]` with `city: null`, `state: "Karnataka"`, `country: "India"`, `formatted: "Karnataka, India"`, `exactMatch: true`.

#### 6. Remote

Request:
```http
GET /api/muse/locations/match?q=Remote
```

Returns `matches[0]` with `formatted: "Remote"`, `exactMatch: true`.

### Cascading Search Endpoints

Each endpoint returns an array of `{ name, iso2 }` (for countries/states) or `{ name }` (for cities). Results are ranked exact -> prefix -> substring when `?q=` is provided.

- `GET /api/muse/locations/countries?q=ind&limit=10`
- `GET /api/muse/locations/countries/IN/states?q=mah&limit=10`
- `GET /api/muse/locations/countries/IN/states/KA/cities?q=bengal&limit=10`

`limit` must be between `1` and `250` (defaults to `50` when `q` is provided; returns the full cached list when `q` is omitted).

---

## Complete Field Reference (`POST /api/muse/drafts` & `PATCH /api/muse/drafts/:id`)

> **Critical Location Distinction**
> - **`location`** (top-level) = **Job posting location** (where the role is based, or `"Remote"`).
> - **`newCompany.location`** = **Company headquarters (HQ) location** (where the company itself is headquartered). Do not copy the job posting location into `newCompany.location` unless the company is actually headquartered there.

### Top-Level Draft Fields

| Field | Type | Required on `POST` | Rules & Meaning |
| --- | --- | --- | --- |
| `jobTitle` | `string` | Yes | Role title from the posting (non-empty, trimmed). |
| `externalRef` | `string \| null` | No (recommended) | Stable idempotency key from Muse (max `200` chars, unique case-insensitively across drafts and live jobs, e.g., `"muse:stripe:gh-12345"`). Duplicate returns `409`. |
| `jobUrl` | `string \| null` | No | Full `http://` or `https://` URL to the job posting. |
| `status` | `ApplicationStatus` | No | Defaults to `"SAVED"` on `POST /api/muse/drafts`. Allowed: `"SAVED"`, `"APPLIED"`, `"SCREENING"`, `"TAKE_HOME_ASSIGNMENT"`, `"INTERVIEW"`, `"HOLD"`, `"OFFER"`, `"REJECTED"`, `"WITHDRAWN"`. |
| `appliedAt` | `string` | No | Calendar date formatted `YYYY-MM-DD`. |
| `workMode` | `string \| null` | No | Preferred values from `schemaHints.workModes`: `"Remote"`, `"Hybrid"`, `"On-site"`. |
| `salaryRange` | `string \| null` | No | Free-form compensation string (e.g., `"INR 35-45 LPA"` or `"$160k-$190k"`). |
| `location` | `string \| null` | No | **Job posting location** resolved via `/api/muse/locations/match` (e.g., `"Bengaluru, Karnataka, India"` or `"Remote"`). |
| `notes` | `string \| null` | No | Structured summary of role fit, key requirements, source link, caution warnings, and anything the user should verify before promoting. |
| `companyId` | `string` | Conditional | Existing company UUID from `GET /api/muse/lookup`. Provide **either** `companyId` **or** `newCompany`, never both. |
| `newCompany` | `object` | Conditional | Create a new company atomically when no match exists in `GET /api/muse/lookup` (fields below). Never send alongside `companyId`. |
| `websiteId` | `string \| null` | No | Existing website UUID belonging to the selected company. On `PATCH`, changing `companyId` or providing `newCompany` without `websiteId`/`newWebsiteUrl` clears any stale website link. |
| `newWebsiteUrl` | `string \| null` | No | Additional `http://` or `https://` website URL to attach to the selected company for this job. |
| `hrContactIds` | `string[]` | No | Deduplicated array of existing HR contact UUIDs from `GET /api/muse/lookup`. On `PATCH`, omitting `hrContactIds` keeps existing linked HRs and appends any `newHrContacts`; passing `hrContactIds` replaces the linked list (before appending `newHrContacts`). |
| `newHrContacts` | `object[]` | No | Inline HR contacts to create and link to this draft and company (fields below). |
| `resumeId` | `string \| null` | No | Existing resume UUID from `GET /api/muse/lookup`. Provide **either** `resumeId` **or** `newResume`, never both. Usually omitted by Muse so the user attaches the final resume before promotion. |
| `newResume` | `object` | No | Create a resume link inline (fields below). Usually omitted unless the user gave a Drive URL. |

### `newCompany` Fields

Only send `newCompany` when the company is not already returned by `GET /api/muse/lookup`.

| Field | Type | Required | Rules & Meaning |
| --- | --- | --- | --- |
| `name` | `string` | Yes | Official company name (non-empty, trimmed). |
| `industry` | `string \| null` | No | Researched industry/domain (e.g., `"Fintech"`, `"Developer Tools"`). |
| `location` | `string \| null` | No | **Company headquarters (HQ) location**, resolved via `/api/muse/locations/match` (e.g., `"South San Francisco, California, United States"`). **Not** the job posting location. |
| `notes` | `string \| null` | No | Short researched company summary (product, stage/size, notable engineering context). |
| `websiteUrl` | `string \| null` | No | Full `http://` or `https://` URL for the company's main/careers/LinkedIn website. |
| `websiteLabel` | `WebsiteLabel` | No | Label for `websiteUrl`. Allowed: `"main"` (default), `"careers"`, `"linkedin"`, `"other"`. |

### `newHrContacts[]` Fields

Only create HR contacts that do not already appear in `GET /api/muse/lookup`.

| Field | Type | Required | Rules & Meaning |
| --- | --- | --- | --- |
| `fullName` | `string` | Yes | Recruiter or hiring manager full name (non-empty, trimmed). |
| `roleTitle` | `string \| null` | No | Title such as `"Technical Recruiter"` or `"Engineering Manager"`. |
| `email` | `string \| null` | No | Single valid email address. Ignored if `emails` is also provided. |
| `emails` | `string[]` | No | Up to `20` valid email addresses (deduplicated case-insensitively). Takes precedence over `email`. |
| `phone` | `string \| null` | No | Single phone number. Ignored if `phones` is also provided. |
| `phones` | `string[]` | No | Up to `20` phone numbers (deduplicated case-insensitively). Takes precedence over `phone`. |
| `linkedinUrl` | `string \| null` | No | Full `http://` or `https://` LinkedIn profile URL. |
| `notes` | `string \| null` | No | Contact source, outreach context, or relationship to this posting. |

### `newResume` Fields

| Field | Type | Required | Rules & Meaning |
| --- | --- | --- | --- |
| `title` | `string` | Yes | Human-readable resume label. |
| `driveUrl` | `string` | Yes (for API key) | Full `http://` or `https://` Google Drive link. Passing `driveFileId` without `driveUrl` is **rejected (`400 VALIDATION`)** when authenticating with `MUSE_API_KEY`. |
| `driveFileId` | `string` | No | Optional Drive file ID when accompanied by `driveUrl`. |
| `fileName` | `string` | No | Defaults to `title`. |
| `mimeType` | `string` | No | Defaults to `"application/pdf"`. |
| `fileSizeBytes` | `number` | No | Non-negative integer; defaults to `0`. |

---

## Example: Create Draft Payload

```json
{
  "externalRef": "muse:acme:req-4821",
  "jobTitle": "Senior Backend Engineer",
  "jobUrl": "https://careers.acme.example/jobs/4821",
  "workMode": "Hybrid",
  "salaryRange": "INR 40-50 LPA",
  "location": "Bengaluru, Karnataka, India",
  "notes": "Posted on careers page. Core stack: TypeScript, PostgreSQL, Redis. No prior caution flags found.",
  "newCompany": {
    "name": "Acme Corp",
    "industry": "Developer Tools",
    "location": "San Francisco, California, United States",
    "notes": "Series C API infrastructure company headquartered in San Francisco with an engineering hub in Bengaluru.",
    "websiteUrl": "https://acme.example",
    "websiteLabel": "main"
  },
  "newWebsiteUrl": "https://careers.acme.example",
  "newHrContacts": [
    {
      "fullName": "Priya Menon",
      "roleTitle": "Senior Technical Recruiter",
      "emails": ["priya.menon@acme.example"],
      "linkedinUrl": "https://www.linkedin.com/in/priya-menon-example",
      "notes": "Listed as hiring recruiter on the role announcement."
    }
  ]
}
```

---

## Error Codes

| HTTP Status | Code | Meaning |
| --- | --- | --- |
| `400` | `VALIDATION` | Invalid or missing field, bad URL/date/email, invalid `limit`, empty location match query, conflicting `companyId` + `newCompany`, `resumeId` + `newResume`, or `newResume.driveFileId` without `driveUrl`. |
| `401` | `UNAUTHORIZED` | Missing/invalid `MUSE_API_KEY`, unconfigured server key, or attempting to call a non-`/api/muse/*` endpoint with `MUSE_API_KEY`. |
| `404` | `NOT_FOUND` | Draft ID does not exist or has already been promoted out of drafts. |
| `409` | `CONFLICT` | Duplicate `externalRef`, or attempting to `PATCH` a draft that was already promoted or archived. |
| `502` | `EXTERNAL_ERROR` | Upstream CountryStateCity location catalog error or unreachable service (retry or use cached values). |
