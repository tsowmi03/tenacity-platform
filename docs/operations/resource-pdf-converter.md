# Resource PDF converter

The PDF is the booklet tutors print (RES-128). It is made by
`resource-pdf-converter`, a private Cloud Run service that runs a stock
[Gotenberg](https://gotenberg.dev) image. The functions call it through
`RESOURCE_PDF_PREVIEW_URL`
(`backend/firebase/functions/.env.tenacity-tutoring-b8eb2`) and
`src/resources/pdfPreview.js`.

The service is used in two ways:

| Route | Used for |
| --- | --- |
| Chromium (`/forms/chromium/convert/html`) | Every booklet. The built .docx is laid out as a web page with each equation typeset by MathJax (`src/resources/print/`), and Chromium prints that page. Nothing depends on LibreOffice's or Word's equation rendering. |
| LibreOffice (`/forms/libreoffice/convert`) | The fallback for a booklet the page typesetter cannot handle or Chromium fails on (logged as `print.fallback`), and tutors' reference files (RES-122). |

The print path is chosen by `RESOURCE_PRINT_ENGINE` in the same env file:
`chromium` (the default) or `libreoffice`. Setting it to `libreoffice` and
redeploying the functions puts every booklet back on the old path without a
code change.

| Setting | Value |
| --- | --- |
| Project / region | `tenacity-tutoring-b8eb2` / `us-central1` |
| Image | `us-central1-docker.pkg.dev/tenacity-tutoring-b8eb2/dockerhub/gotenberg/gotenberg:8.40.0` |
| Port | 3000 |
| Resources | 1 CPU, 1 GiB, scale to zero, max 3 instances |
| Access | Private. Only the functions' runtime service account has `run.invoker`. |

Since RES-122 the same service also converts tutors' reference files that
aren't PDF, DOCX or text (PowerPoint, DOC, ODT, RTF, XLSX, XLS) to PDF before
they are read (`src/resources/referenceReader.js`). Spreadsheets are sent with
`singlePageSheets=true`, so each sheet is one page. Cloud Run caps a request at
32 MiB, so these uploads are limited to 30 MB.

Staging has no converter, so no PDF is made there, booklets are delivered as
.docx only without the print check, and Office reference files are off
(`RESOURCE_PDF_PREVIEW_URL` is empty in the staging env file).

## The daily print check

`checkResourcePrintHealth` runs every day at 5am Sydney time
(`src/resources/print/printHealth.js`). It:

1. builds a canary booklet of the notation that has gone wrong before and
   prints it through both routes, then scans the pages for code;
2. prints again the booklets that passed the check, from their saved content.
   Every booklet the check once had to repair stays on this list;
3. counts the last seven days: booklets held back, printed through the
   fallback, repaired.

The report is stored at `resourcePrintHealth/<date>` in Firestore. When
anything is wrong it logs an error named `resource_print_health_alert`, and
the Cloud Monitoring alert "Resource generator: booklets not printing
cleanly" emails admin@tenacitytutoring.com. The alert is created or updated
with:

```bash
cd backend/firebase/functions
node scripts/applyPrintHealthAlert.js --projectId=tenacity-tutoring-b8eb2            # dry run
node scripts/applyPrintHealthAlert.js --projectId=tenacity-tutoring-b8eb2 --commit --yes
```

To run the canary by hand (read-only; it sends a made-up booklet):

```bash
cd backend/firebase/functions
node scripts/checkPrintCanary.js --url=https://resource-pdf-converter-398065992407.us-central1.run.app
pdffonts /tmp/print-canary/canary-chromium.pdf   # should list Carlito
```

## Always pin an exact version

Never deploy a floating tag such as `:8`. Gotenberg 8.30–8.36 left out
LibreOffice's maths module, so every Word equation vanished from the preview
without any error (gotenberg/gotenberg#1644, RES-118). A floating tag picks up
a regression like that on any redeploy.

## Moving to a new version

1. Download a recent production maths DOCX (read-only), for example from
   `resources/output/<jobId>/` in the default bucket.
2. Deploy the new tag (see below).
3. Run the canary through the new version (see "The daily print check"
   above). It must print cleanly through both routes, and `pdffonts` must list
   Carlito for the Chromium PDF: booklets are set in Carlito, and without it
   every page reflows.
4. For the LibreOffice fallback, convert the DOCX through the service and
   check that the equations are there:

   ```bash
   U=https://resource-pdf-converter-398065992407.us-central1.run.app
   T=$(gcloud auth print-identity-token)
   curl -s -H "Authorization: Bearer $T" "$U/version"
   curl -s -o check.pdf -H "Authorization: Bearer $T" \
     -F "files=@job.docx;filename=job.docx" "$U/forms/libreoffice/convert"
   pdffonts check.pdf   # should list OpenSymbol and LiberationSerif
   ```

5. If the canary fails or the equations are missing, roll back to the previous revision:
   `gcloud run services update-traffic resource-pdf-converter --region us-central1 --project tenacity-tutoring-b8eb2 --to-revisions <previous>=100`.
6. Update the image row above.

## Deploy

```bash
gcloud run services update resource-pdf-converter \
  --region us-central1 --project tenacity-tutoring-b8eb2 \
  --image us-central1-docker.pkg.dev/tenacity-tutoring-b8eb2/dockerhub/gotenberg/gotenberg:8.40.0
```

`services update` changes only the image and keeps every other setting.
