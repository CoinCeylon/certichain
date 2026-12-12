# Static public certificate registry

The public verification API reads `src/data/certificates.json`. It does not read browser localStorage. Entries are considered public records only after the server rechecks the transaction with Koios Preprod and validates transaction inclusion plus metadata label 1337.

## Registry entry

The JSON file starts empty and uses this structure:

```json
{
  "certificates": []
}
```

Entries contain `certificateId`, `studentName`, `courseName`, `institutionName`, `issueDate`, `certificateHash`, `hashScheme`, `version`, and `transactionHash`. Version 1 uses `LEGACY_FIELDS_JSON_SHA256`; version 2 uses `PDF_SHA256`.

## Updating the registry after confirmation

On a local development server, a successful Koios check adds a new entry to the JSON file. The update is serialized, keyed by unique certificate ID, and written atomically. An identical entry is reported as already present; a different entry with the same ID is reported as a conflict and is never overwritten.

Production builds treat the registry as read-only. Serverless deployments commonly use ephemeral or read-only filesystems, so this app deliberately does not attempt a runtime write in production. After Koios confirms a transaction, the UI provides a copyable registry entry. Review it and append it to the `certificates` array in `src/data/certificates.json`, commit the change, and redeploy. The public route will serve the registry included in that deployment.

Set `NEXT_PUBLIC_CERTIFICATE_VERIFY_BASE_URL` to the public application origin when building/deploying (for example, `https://certichain.example`). PDF QR codes use this configured origin in production. Development falls back to the current browser origin.

To add an already confirmed certificate or retry a production registry update, open `/certificates` and use **Verify / Publish** on its row. This rechecks the saved transaction and metadata with Koios before presenting the entry. Do not add an entry based only on a local `Confirmed` label.

## Testing

1. Start the app without connecting Lace and open `/verify/certificate/<certificate-id>` for an entry in the static file.
2. Confirm the page performs a server request to `/api/public/certificates/<certificate-id>` and that the route revalidates via Koios.
3. Try an ID absent from the JSON file to see the not-found state.
4. For a still-pending or invalid transaction, use a controlled test fixture or mock Koios responses in a local test environment; do not submit a new transaction.

The public API returns an unverifiable result for Koios errors, pending inclusion, or metadata mismatches. It supports v1 legacy and v2 PDF metadata. A PDF is not stored: the page verifies the on-chain registration of its digest and does not assert that a viewer's current file matches that digest.
