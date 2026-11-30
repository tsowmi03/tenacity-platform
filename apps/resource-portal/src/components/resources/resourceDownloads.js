// Which file a tutor downloads for a finished resource (RES-128).
//
// The PDF is the booklet to print when the print check made it: that check
// writes `visualCheck.engine`, and the PDF it stores is the one whose pages it
// read. A job from before the print check has only a LibreOffice preview,
// which was never the file to print, so its Word file stays its download.

export function hasCheckedPdf(job) {
  return Boolean(job?.previewPath && job?.visualCheck?.engine);
}

// The formats on offer, the first being the main download.
export function resourceDownloadFormats(job) {
  if (!job?.outputPath) return [];
  return hasCheckedPdf(job) ? ["pdf", "docx"] : ["docx"];
}
