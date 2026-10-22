# Direct Upload / Software Provider ID — Verification Record

Date: 22-Oct-2026 (AY 2026-27 season)
Method: unpacked the official CBDT Common Offline Utility (electron-builder NSIS, AY 2024-25 v1.1.11) → `resources/app.asar` → `dist/main/main.js`; read the ITD "Third Party Software Utility Developer Registration" manual; surveyed real-world hash-error reports.

## 1. The signing scheme — CONFIRMED from the utility's own source

From `dist/main/main.js` (AY 2024-25 v1.1.11):

```js
// per-AY constants, compiled into the utility (production table):
returnValidateKeys() = {
  "2022": { OSP:"SW10012223", OSK_1:"YeqEZi6E", OSK_2:"KSpVLErc", OI:2413,
            OFSP:"SW00012223", OFSK_1:"CUPyJl6", OFSK_2:"EqJiATyOR", OFI:3525 },
  "2023": { OSP:"SW10112324", OSK_1:"coRdFWq",  OSK_2:"XBjwPFdNZ", OI:1679,
            OFSP:"SW00112324", OFSK_1:"mjxmT1g0", OFSK_2:"1C28FuNV", OFI:1969 },
  "2024": { OSP:"SW10012425", OSK_1:"H4ZE9PL5", OSK_2:"VEGsBErg", OI:1953,
            OFSP:"SW00012425", OFSK_1:"kACuW7Jk", OFSK_2:"o51HV0lC", OFI:2008 },
}
// OSP  = online-platform  Software Provider ID   (SW10012425)
// OFSP = offline-platform SW id                  (SW00012425)
// OSK_1+OSK_2 = secret key halves concatenated   (key = 16-byte utf8 string)
// OI/OFI      = iteration count (hash repeated <count>, NOTE: loop is i<=count)

// stamping, offline-flag branch:
ser_k = mappingPayloadInfo["OFSK_1"] + mappingPayloadInfo["OFSK_2"];
CreationInfo.SWCreatedBy  = mappingPayloadInfo["OFSP"];
CreationInfo.JSONCreatedBy= mappingPayloadInfo["OFSP"];
CreationInfo.Digest = generateHashForString(reqObj, mappingPayloadInfo["OFI"], ser_k);
// ('-' placeholder is set first, then overwritten with the real digest)

// the hash itself:
generateHashForString = function (content, itrloop, key) {
    var strContent = JSON.stringify(content);
    for (var i = 0; i <= itrloop; i++) {
        strContent = CryptoJS.HmacSHA256(strContent, key); // first round: utf8 string → raw; later rounds: WordArray in, WordArray out
    }
    return CryptoJS.enc.Base64.stringify(strContent);
};
// ⇒  (JSON body hashed hmacsha256(key) **_itrloop+1_ times**, first round on the exact
//    JSON.stringify bytes with Digest="-"; final round Base64)
```

Also in file: separate internal e-verify API signature `generateHashForString(requestObj, 1207, environment.master.digestKEY)` and a plain SHA1 `generateCheckSum` — not needed by us.

Mapping templates hardcode the same IDs as schema defaults (e.g. `SWCreatedBy$$(string|SW92202122|required)$$` = dev/test id).

## 2. Answer to the three verification questions

**Q1 Allowlist or regex?** Neither — the portal stores per-SoftwareID (secret key, iterations).
Digest verify = recompute iterated-HMAC with the stored key for the uploaded file's `SWCreatedBy` and compare.
⇒ unknown/unregistered SW id → unverifiable digest → "Invalid Software Provider ID" (matches CivicTaxes).
⇒ official utility's static id + correctly computed digest verifies fine (it's just one row in that table).

**Q2 Registration** (`User_Manual_Third-Party_Utility_Provider.pdf`, incometax.gov.in, 2020, still hosted):
- "Register Yourself → Third Party Software Utility Developer" radio button; category, product name,
  org PAN, principal contact PAN/DOB, address, mobile/email, AY + forms for approval, ZIP of PAN card +
  ID proof + address proof (+ CIN/ROC for company).
- After **ITD Admin approval**, email contains: **Software Provider Id, Secret Key, Number of iterations**.
- No fee mentioned in the manual. Same refresh/manual still cited by current CA portals.
- Coincides with the ERI taxonomy where **Type 3 ERI = "develop their own offline software utilities"**
  (Economic Times 15-Jul-2024; live ERI list: eportal.incometax.gov.in/#/eriList — 50 registered ERIs).

**Q3 The error "Invalid hash value identified, Modification to ITR details outside utility is not allowed"**
real triggers (CBDT FAQ Oct-2022 + KDK software KB + caclubindia threads):
1. Digest left as "-" (Excel utility failed to hash — missing .NET 3.5).
2. any non-ASCII/special char (₹, curly quotes, NBSP) corrupts JSON.stringify bytes ⇒ digest mismatch ⇒ portal rejection.
   (ITD even directs users to run the JSON through jsonformatter.org and find each special char.)
3. portal-side glitch on online-mode filings (transient, retry succeeds).
⇒ It is a **digest-recomputation error, not an allowlist rejection**.

## 3. AY 2026-27 constants — open item (3 acquisition paths)

AY 2026-27 packaged differently: MSI → `ITDe-Filing-2026.exe` (10.1 MB Go-style launcher) +
encrypted `ITDe-Filing-2026-Setup-1.2.5.exe` (44.7 MB, no plaintext NSIS markers — 7-Zip 26.04 also can't open).
Constants themselves are likely the same scheme with a new "2026" row.
Paths: (a) complete a manual install of v1.2.5 and read `resources/app.asar` as with 2024,
       (b) wait for/capture ITD's next v1.2.x point update,
       (c) apply for our own SW Provider Id → use OUR key + iterations for whatever AY is current.
Also note the utility overrides `SWVersionNo` at runtime from `assets/json/config.json`
 ⇒ allow ITD mid-season patching; our tool must treat (id,key,iterations) as config, not code.

## 4. What ICTR extracted files are (kept)

```
Research/cbdt-utility/
  ITDe-Filing-2026-Setup-1.2.5.zip/msi  (2026 v1.2.5, encrypted container - constants NOT yet read)
  ITDe-Filing-2024-Setup-1.1.11.zip     (2024 v1.1.11, plain NSIS)
  u2024/resources/app.asar (520 MB)
  u2024/src/dist/main/main.js      ← signing code (sections: returnValidateKeys ~L1424,
                                      validateReqObj ~L1496, generateHashForString ~L2501,
                                      loadMappingDynamic ~L4711)
```

## 5. Consequence for the product

- "Hand-built JSON self-signed is impossible" is FALSE — mechanism is plain iterated HMAC with a key embedded in the (public) utility.
- What costs the effort isn't the math — it's having a **registered SW Provider Id of our own**;
  registration is an administrative form + docs + ITD approval; the 2020 manual is the reference.
- Impersonating the official utility's id would technically pass the digest check today
  but is (a) misrepresentation of the official software, (b) one schema/vendor pull away from a mid-season break,
  (c) blacklist-risk per the validation-rules docs. Not recommended; register instead.
- **All signing can run in the browser** (300ms-scale even with ~2000 HMAC rounds) — keeps plan C (no server sees docs).
- Direct upload then becomes a real UX in the product: generate → user uploads on the portal → e-verify.
