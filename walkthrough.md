# Security Summary

**Reviewed Files**: 25
**Issues Resolved**: 6 (plus 1 external setup follow-up)

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unauthenticated Email & Webhook Routes | `api/index.ts` | 826–831, 1084–1089 | Anyone on the internet could send email digests or trigger server-side webhook requests without signing in. | High | Fixed | Added `verifyFirebaseBearerToken` to require a valid, email-verified Firebase ID token in the `Authorization: Bearer` header, and updated `src/utils/notifications.ts` to send the signed-in user's token. |
| Server Configuration Disclosure | `api/index.ts` | 808, 811–824 | `GET /api/health` publicly exposed `emailProvider`, `cronConfigured`, `firebaseAdminConfigured`, and Express sent an `X-Powered-By` header. | Low | Fixed | Disabled `X-Powered-By`, restricted unauthenticated `/api/health` responses to `{ ok: true }`, and gated `emailProvider` status behind a valid Firebase token. |
| Internal Network Webhook Requests | `api/index.ts` | 427–556, 1100–1112 | Webhook URL checks only blocked basic IPv4 ranges, leaving IPv6 loopback/private addresses, IPv4-mapped IPv6 addresses, DNS rebinding to internal IPs, embedded credentials, and redirects unchecked. | High | Fixed | Added `validateWebhookUrl` with IPv4/IPv6 private and reserved range checks, `dns.lookup` verification, credential/internal-suffix blocking, `redirect: 'error'`, and an 8-second timeout. |
| Payload & Email Header Sanitization | `api/index.ts` | 283–325, 837–845 | Unvalidated item arrays or newline characters in `recipient` or `subject` could trigger formatter errors or inject extra email headers. | Medium | Fixed | Added `sanitizeSingleLine` and `sanitizeAlertItems` to strip `\r`/`\n`, enforce field types/bounds, and cap array sizes before building digests or calling email providers. |
| Export File Injection Hardening | `src/utils/inventory.ts` | 121–130, 159–187, 198–211 | Spreadsheet exports (`.csv`), calendar exports (`.ics`), and email drafts (`.eml`) did not neutralize formula prefixes or control newlines in user-entered fields. | Medium | Fixed | Prefixed spreadsheet formula triggers (`=`, `+`, `-`, `@`, tab, CR) in CSV cells, escaped RFC 5545 delimiters and newlines in `.ics` events, and stripped newlines from `.eml` headers. |
| Deployment Headers & Admin DB Routing | `vercel.json`, `api/index.ts` | `vercel.json`:10–24, `api/index.ts`:771–775 | Production responses lacked basic browser MIME-sniffing/referrer headers, and `(default)` Firestore database configs could be misrouted by the Admin SDK. | Low | Fixed | Added `X-Content-Type-Options: nosniff` and `Referrer-Policy` headers in `vercel.json`, and updated `getAdminFirestore()` to pass a named database ID only when it is not `(default)`. |
| Firebase Console Rules & Secrets | `firestore.rules`, `.env.example` | — | Security rules and domain allowlists live in the external Firebase project (`stockkeep-426f4`), and cron/email delivery relies on server environment variables. | Medium | Needs Follow-Up | Ensure the latest `firestore.rules` are published in your Firebase Console, only your production/local domains are listed under Authorized Domains, and `CRON_SECRET` / `FIREBASE_SERVICE_ACCOUNT_JSON` / email credentials are configured in Vercel environment variables. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Database Access Control | `firestore.rules` | Uses a global default-deny rule, requires signed-in email-verified accounts, isolates user profile documents (`allow list: if false`), and restricts `pantry_items` and `notification_logs` reads/writes strictly to the document owner (`userId == request.auth.uid`). |
| Schema & Field Integrity | `firestore.rules`, `src/utils/inventory.ts` | Validates allowed keys, string lengths, numeric ranges, closed option lists, server timestamps (`request.time`), and immutable ownership/creation fields on every Firestore write. |
| Scheduled Cron Endpoint | `api/index.ts` | Protects `/api/cron/digest` with `CRON_SECRET` verified via constant-time `crypto.timingSafeEqual`, failing closed (`503`) if the secret is unset. |
| API Keys & Secrets Separation | `.env.example`, `api/index.ts`, `src/firebase.ts` | Keeps private server secrets (`CRON_SECRET`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `RESEND_API_KEY`, `SMTP_PASS`) strictly in server-side `process.env`; only public Firebase Web SDK configuration is bundled in the browser. |
| Safe Browser Rendering | `src/App.tsx`, `src/components/*` | All user-supplied inventory, profile, and log text renders through React's built-in text escaping with zero raw HTML sinks (`dangerouslySetInnerHTML`, `innerHTML`, `eval`). |
| Third-Party Dependencies | `package.json`, `bun.lock` | Audited 492 resolved packages via `bun audit` with 0 known vulnerabilities found. |

---

## PoC Verification

### Unauthenticated Notification & Webhook Access

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Sign-In Check |
| Impact | High |
| Affected File | `api/index.ts:826-831, 1084-1089` |
| Test Scenario | `POST /api/notifications/email` and `POST /api/notifications/webhook` without an `Authorization: Bearer <token>` header |

#### How It Was Fixed
Added `verifyFirebaseBearerToken` at the top of both handlers so requests must carry a valid, email-verified Firebase ID token before any input is processed or outbound email/webhook requests are made.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `POST` arrives at `/api/notifications/email` or `/api/notifications/webhook` | Request enters route handler |
| 2 | `verifyFirebaseBearerToken(req)` (`api/index.ts:778-798`) inspects `Authorization` header | Missing or invalid Bearer token detected |
| 3 | Route immediately returns HTTP `401` `{ "error": "Authentication required." }` (`api/index.ts:829, 1087`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Unauthenticated callers are rejected with HTTP `401` before reaching email dispatch or webhook fetching logic.

---

### Internal Network Webhook Target Check

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe Outbound URL Target |
| Impact | High |
| Affected File | `api/index.ts:427-556, 1100-1112` |
| Test Scenario | `POST /api/notifications/webhook` with `webhookUrl` set to `http://[::1]/`, `http://169.254.169.254/latest/meta-data/`, or a hostname resolving to `10.0.0.1` |

#### How It Was Fixed
Replaced basic hostname checks with `validateWebhookUrl`, which verifies scheme (`http`/`https`), rejects embedded credentials and internal suffixes, checks all IPv4 and IPv6 private/reserved/mapped ranges, resolves DNS records via `dns.lookup` before fetching, disables redirects (`redirect: 'error'`), and enforces an 8-second timeout.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Authenticated request supplies `webhookUrl` to `/api/notifications/webhook` | Reaches `validateWebhookUrl(rawWebhookUrl)` (`api/index.ts:1100`) |
| 2 | `isPrivateOrReservedIp` / `dns.lookup` (`api/index.ts:484-550`) detects loopback/link-local/private IPv4 or IPv6 address | Returns `{ ok: false }` |
| 3 | Handler returns HTTP `400` without invoking `fetch` (`api/index.ts:1102`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Requests targeting loopback, cloud metadata, private IPv4/IPv6 ranges, or internal DNS records are blocked before any outbound connection is opened.

---

### Payload & Email Header Sanitization

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Input & Header Newlines |
| Impact | Medium |
| Affected File | `api/index.ts:283-325, 837-845` |
| Test Scenario | `POST /api/notifications/email` with `subject: "Alert\r\nBcc: victim@example.com"` or non-string fields inside `items` |

#### How It Was Fixed
Added `sanitizeSingleLine` and `sanitizeAlertItems` to strip `\r` and `\n` from single-line strings and coerce/bound every property in `items` before rendering HTML/plain-text digests or calling Resend/SMTP.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Payload enters `/api/notifications/email` (`api/index.ts:833`) | Raw fields passed to sanitizers |
| 2 | `sanitizeSingleLine` strips `[\r\n]+` and truncates to 160 characters; `sanitizeAlertItems` normalizes item fields (`api/index.ts:283-325`) | Newlines removed and non-string values safely defaulted |
| 3 | `buildEmailDigest` HTML-escapes values (`api/index.ts:379-384`) and sends single-line headers | **Handled Safely** |

#### Conclusion
**Fix Verified** - Newline header injection and malformed item property crashes are prevented at request parsing time.

---

### CSV & Calendar Export Formula / Line-Break Escaping

#### Summary
| Field | Value |
|---|---|
| Issue Type | Export File Content Injection |
| Impact | Medium |
| Affected File | `src/utils/inventory.ts:121-130, 159-187, 198-211` |
| Test Scenario | Exporting an inventory item named `=CMD('calc')` to CSV or containing `\r\nBEGIN:VEVENT` to `.ics` |

#### How It Was Fixed
Updated `buildCsvExport` to prefix string values beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` with a single quote (`'`), updated `buildIcsExport` to escape `\`, `;`, `,`, and line breaks per RFC 5545, and updated `buildEmlFile` to strip line breaks from `To` and `Subject` headers.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User triggers CSV or ICS export from the catalogue | `buildCsvExport` or `buildIcsExport` processes `items` |
| 2 | `escapeCell` (`src/utils/inventory.ts:121-130`) prefixes `=CMD(...)` with `'`; `escapeIcsText` (`src/utils/inventory.ts:159-164`) converts newlines to `\\n` | Dangerous syntax neutralized |
| 3 | Browser downloads sanitized `.csv` or `.ics` file | **Handled Safely** |

#### Conclusion
**Fix Verified** - Exported spreadsheets and calendar invites neutralize formula prefixes and structural line breaks.
