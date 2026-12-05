// SAMPLE DATA ONLY. Not from the database or the AI service.
// Used until the resident and admin screens are wired to the Graftcode Gateways (Hour 3+).
// priorityScore follows ARCHITECTURE.md 4.4 with fixed "days open" as of SAMPLE_AS_OF:
//   severity * 20 + supportCount * 5 + daysOpen * 2 + categoryWeight
//   (WATER_LEAK 15, DRAINAGE 12, POTHOLE 10, STREETLIGHT 8, GARBAGE 6, OTHER 0)
import type { Category, Status } from "@/lib/civic";

export const SAMPLE_AS_OF = "2026-12-05T09:00:00Z";

export type TimelineEvent = { at: string; label: string; note?: string };

export type SampleReport = {
  id: string;
  trackingCode: string;
  title: string;
  description: string;
  category: Category;
  status: Status;
  severity: 1 | 2 | 3 | 4 | 5;
  priorityScore: number;
  supportCount: number;
  address: string;
  aiSummary: string;
  createdAt: string;
  resolvedAt?: string;
  assignee?: { name: string; team: string };
  duplicateOf?: string; // trackingCode of the canonical report
  isMine?: boolean; // shown on the resident's "Your reports" list
  timeline: TimelineEvent[];
};

export const SAMPLE_STAFF = [
  { name: "Meera Nair", team: "Water works" },
  { name: "Kabir Shah", team: "Roads" },
  { name: "Arjun Rao", team: "Electrical" },
  { name: "Lena Ortiz", team: "Sanitation" },
] as const;

export const SAMPLE_REPORTS: SampleReport[] = [
  {
    id: "r01",
    trackingCode: "CS-7H2K-QP",
    title: "Water main leak flooding the footpath",
    description: "Water has been gushing from the pavement outside 14 Mill Road since this morning.",
    category: "WATER_LEAK",
    status: "IN_PROGRESS",
    severity: 5,
    priorityScore: 137,
    supportCount: 4,
    address: "14 Mill Road, Riverside",
    aiSummary: "Active water main leak flooding a footpath; pedestrians stepping into the road.",
    createdAt: "2026-12-04T07:40:00Z",
    assignee: { name: "Meera Nair", team: "Water works" },
    isMine: true,
    timeline: [
      { at: "2026-12-04T07:40:00Z", label: "Reported" },
      { at: "2026-12-04T08:15:00Z", label: "Assigned to Water works" },
      { at: "2026-12-04T11:05:00Z", label: "Crew on site", note: "Valve isolated; repair under way." },
    ],
  },
  {
    id: "r02",
    trackingCode: "CS-3MV9-TA",
    title: "Deep pothole at the Station Road junction",
    description: "Large, deep pothole in the left lane right before the traffic lights.",
    category: "POTHOLE",
    status: "OPEN",
    severity: 4,
    priorityScore: 126,
    supportCount: 6,
    address: "Station Road and King Street",
    aiSummary: "Deep pothole in a busy junction lane; vehicles swerving to avoid it.",
    createdAt: "2026-12-02T16:20:00Z",
    timeline: [{ at: "2026-12-02T16:20:00Z", label: "Reported" }],
  },
  {
    id: "r05",
    trackingCode: "CS-6TD1-WE",
    title: "Blocked storm drain with standing water",
    description: "Drain is blocked with leaves; water is pooling across the cycle lane.",
    category: "DRAINAGE",
    status: "OPEN",
    severity: 4,
    priorityScore: 105,
    supportCount: 1,
    address: "Orchard Lane, near the library",
    aiSummary: "Blocked drain causing standing water over a cycle lane.",
    createdAt: "2026-12-01T10:05:00Z",
    timeline: [{ at: "2026-12-01T10:05:00Z", label: "Reported" }],
  },
  {
    id: "r08",
    trackingCode: "CS-5WC2-HM",
    title: "Road has a large hole by the station",
    description: "Big hole in the road near the station lights.",
    category: "POTHOLE",
    status: "OPEN",
    severity: 4,
    priorityScore: 97,
    supportCount: 1,
    address: "Station Road",
    aiSummary: "Same pothole as CS-3MV9-TA; linked as a duplicate.",
    createdAt: "2026-12-04T18:30:00Z",
    duplicateOf: "CS-3MV9-TA",
    timeline: [
      { at: "2026-12-04T18:30:00Z", label: "Reported" },
      { at: "2026-12-04T18:30:00Z", label: "Linked to an existing report", note: "CS-3MV9-TA" },
    ],
  },
  {
    id: "r11",
    trackingCode: "CS-3AL8-ZT",
    title: "Leaking hydrant on Hill Street",
    description: "Fire hydrant leaking steadily onto the road.",
    category: "WATER_LEAK",
    status: "OPEN",
    severity: 3,
    priorityScore: 89,
    supportCount: 2,
    address: "22 Hill Street",
    aiSummary: "Steady leak from a fire hydrant; no flooding yet.",
    createdAt: "2026-12-03T09:50:00Z",
    timeline: [{ at: "2026-12-03T09:50:00Z", label: "Reported" }],
  },
  {
    id: "r03",
    trackingCode: "CS-9QZ4-LB",
    title: "Streetlights out along Canal Walk",
    description: "Four lights in a row are out between the bridge and the playground.",
    category: "STREETLIGHT",
    status: "IN_PROGRESS",
    severity: 3,
    priorityScore: 88,
    supportCount: 2,
    address: "Canal Walk, bridge to playground",
    aiSummary: "Several consecutive streetlights out on a footpath used at night.",
    createdAt: "2026-11-30T19:10:00Z",
    assignee: { name: "Arjun Rao", team: "Electrical" },
    isMine: true,
    timeline: [
      { at: "2026-11-30T19:10:00Z", label: "Reported" },
      { at: "2026-12-01T09:00:00Z", label: "Assigned to Electrical" },
      { at: "2026-12-03T14:30:00Z", label: "Work started", note: "Faulty cable section found." },
    ],
  },
  {
    id: "r04",
    trackingCode: "CS-2XR8-NC",
    title: "Overflowing bins behind the market",
    description: "Bins have not been emptied and rubbish is spreading onto the street.",
    category: "GARBAGE",
    status: "OPEN",
    severity: 3,
    priorityScore: 85,
    supportCount: 3,
    address: "Market Square, rear lane",
    aiSummary: "Overflowing commercial bins; litter spreading to the street.",
    createdAt: "2026-12-03T06:45:00Z",
    timeline: [{ at: "2026-12-03T06:45:00Z", label: "Reported" }],
  },
  {
    id: "r06",
    trackingCode: "CS-8KP3-RF",
    title: "Cracked manhole cover",
    description: "Manhole cover is cracked and rocks when cars drive over it.",
    category: "OTHER",
    status: "IN_PROGRESS",
    severity: 3,
    priorityScore: 77,
    supportCount: 1,
    address: "Lake View Road, outside no. 41",
    aiSummary: "Cracked, unstable manhole cover in the carriageway.",
    createdAt: "2026-11-29T12:00:00Z",
    assignee: { name: "Kabir Shah", team: "Roads" },
    timeline: [
      { at: "2026-11-29T12:00:00Z", label: "Reported" },
      { at: "2026-11-30T08:30:00Z", label: "Assigned to Roads" },
      { at: "2026-12-02T10:00:00Z", label: "Work started" },
    ],
  },
  {
    id: "r07",
    trackingCode: "CS-4NB6-YS",
    title: "Pothole near Greenfield school gate",
    description: "Pothole right where parents drop children off.",
    category: "POTHOLE",
    status: "RESOLVED",
    severity: 2,
    priorityScore: 76,
    supportCount: 2,
    address: "Greenfield Road, school entrance",
    aiSummary: "Shallow pothole at a school drop-off point.",
    createdAt: "2026-11-27T08:10:00Z",
    resolvedAt: "2026-12-02T15:40:00Z",
    assignee: { name: "Kabir Shah", team: "Roads" },
    isMine: true,
    timeline: [
      { at: "2026-11-27T08:10:00Z", label: "Reported" },
      { at: "2026-11-27T13:00:00Z", label: "Assigned to Roads" },
      { at: "2026-12-01T09:20:00Z", label: "Work started" },
      { at: "2026-12-02T15:40:00Z", label: "Resolved", note: "Patched and resurfaced." },
    ],
  },
  {
    id: "r09",
    trackingCode: "CS-1GJ7-DV",
    title: "Construction waste dumped on the verge",
    description: "Bags of rubble and broken tiles left on the grass verge.",
    category: "GARBAGE",
    status: "RESOLVED",
    severity: 2,
    priorityScore: 71,
    supportCount: 1,
    address: "Ferry Road verge",
    aiSummary: "Fly-tipped construction waste on a grass verge.",
    createdAt: "2026-11-25T11:30:00Z",
    resolvedAt: "2026-11-28T10:00:00Z",
    assignee: { name: "Lena Ortiz", team: "Sanitation" },
    timeline: [
      { at: "2026-11-25T11:30:00Z", label: "Reported" },
      { at: "2026-11-26T09:00:00Z", label: "Assigned to Sanitation" },
      { at: "2026-11-28T10:00:00Z", label: "Resolved", note: "Waste cleared." },
    ],
  },
  {
    id: "r12",
    trackingCode: "CS-6PU2-JX",
    title: "Flickering streetlight on Park Lane",
    description: "Light outside no. 8 flickers on and off all night.",
    category: "STREETLIGHT",
    status: "OPEN",
    severity: 2,
    priorityScore: 59,
    supportCount: 1,
    address: "8 Park Lane",
    aiSummary: "Single flickering streetlight on a residential street.",
    createdAt: "2026-12-02T21:15:00Z",
    timeline: [{ at: "2026-12-02T21:15:00Z", label: "Reported" }],
  },
  {
    id: "r10",
    trackingCode: "CS-7EF5-UK",
    title: "Graffiti on the bus shelter",
    description: "Spray paint across the glass of the bus shelter.",
    category: "OTHER",
    status: "REJECTED",
    severity: 1,
    priorityScore: 49,
    supportCount: 1,
    address: "Bus stop, Queen's Parade",
    aiSummary: "Graffiti on a bus shelter; outside public works scope.",
    createdAt: "2026-11-23T15:00:00Z",
    timeline: [
      { at: "2026-11-23T15:00:00Z", label: "Reported" },
      { at: "2026-11-24T10:00:00Z", label: "Closed", note: "Referred to the transit authority, which owns the shelter." },
    ],
  },
];

// Admin queue shows canonical reports only (duplicates are linked, ARCHITECTURE.md 4.3).
export function canonicalReports() {
  return SAMPLE_REPORTS.filter((r) => !r.duplicateOf).sort((a, b) => b.priorityScore - a.priorityScore);
}

export function myReports() {
  return SAMPLE_REPORTS.filter((r) => r.isMine);
}

export function duplicateCounts(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of SAMPLE_REPORTS) {
    if (r.duplicateOf) counts[r.duplicateOf] = (counts[r.duplicateOf] ?? 0) + 1;
  }
  return counts;
}
