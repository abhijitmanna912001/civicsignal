// Shared vocabulary. Mirrors the enums in prisma/schema.prisma.
export const CATEGORIES = ["POTHOLE", "GARBAGE", "WATER_LEAK", "STREETLIGHT", "DRAINAGE", "OTHER"] as const;
export type Category = (typeof CATEGORIES)[number];

export const STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED", "REJECTED"] as const;
export type Status = (typeof STATUSES)[number];

export const ANALYSIS_STATUSES = ["PENDING", "COMPLETE", "FAILED"] as const;
export type AnalysisStatus = (typeof ANALYSIS_STATUSES)[number];
