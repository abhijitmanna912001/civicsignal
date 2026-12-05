import type { ResidentReportView } from "@api/reports.ts";

// One line describing the AI assessment of a report. When the assessment did not run, say so;
// never show the placeholder severity as if it were assessed.
export function AssessmentText({ report }: { report: Pick<ResidentReportView, "analysisStatus" | "severity" | "severityAssessed" | "linkedToExisting"> }) {
  if (report.analysisStatus === "COMPLETE" && report.severityAssessed) {
    return (
      <>
        Severity {report.severity} of 5.
        {report.linkedToExisting ? " Matches an open report nearby, so it adds support to that repair." : ""}
      </>
    );
  }
  if (report.analysisStatus === "FAILED") return <>Not available right now. City staff will assess this report.</>;
  return <>Not assessed yet.</>;
}
