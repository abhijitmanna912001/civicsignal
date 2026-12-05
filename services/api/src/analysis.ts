// AI analysis of a resident report through Graft B (Node -> Python Receiver `CivicSpike`).
//
// Uses only the proven Python methods (classify, severity, similarity; INTEGRATION_PROOF.md
// section 1) and the Node summary template from the Hour 0 Receiver. Graft B runs with
// `stateless = true` while the Python methods are synchronous (CLAUDE.md, decision log).
//
// Failure contract: analyzeReport() never throws. Any Graft, Gateway or Python problem, a
// timeout, or an out-of-range value yields { ok: false }. No category or severity is invented.
import { CivicSpike, GraftConfig } from "@graft/pypi-civic-spike";

import { CATEGORIES, type Category } from "./categories.ts";

// The Graft SDK waits up to 180 s for a response (observed config); a report must not hang that
// long. A late answer after the timeout is ignored.
const AI_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS) > 0 ? Number(process.env.AI_TIMEOUT_MS) : 8_000;

// ARCHITECTURE.md 4.3: 0.5 * geo + 0.35 * text + 0.15 * category, duplicate at >= 0.75. The
// resident form has no coordinates yet, so the geo term uses address similarity (same Python
// similarity method) as its stand-in. Weights and threshold are unchanged.
export const DUPLICATE_WEIGHTS = { location: 0.5, text: 0.35, category: 0.15 } as const;
export const DUPLICATE_THRESHOLD = 0.75;

const SUMMARY_TEXT_LENGTH = 120; // Hour 0 Receiver summary template

let configured = false;
function configureGraftB() {
  if (configured) return;
  // Must be set before the first Graft call: the SDK caches its configuration.
  GraftConfig.host = process.env.AI_GATEWAY_WS || "ws://localhost:4101/ws";
  GraftConfig.stateless = true;
  configured = true;
}

class AnalysisTimeout extends Error {
  constructor() {
    super("AI analysis timed out");
    this.name = "AnalysisTimeout";
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new AnalysisTimeout()), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Lowercase words only: Python's similarity() splits on whitespace, so "Street," and "street"
// would otherwise count as different tokens. ASCII class on purpose: the Gateway's embedded
// Node 22.18 rejects Unicode property escapes (\p{L}) at module load (observed, Hour 3), so
// non-ASCII letters are treated as separators.
export function normalizeForSimilarity(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

// Hour 0 Receiver template, kept as is.
export function buildSummary(category: Category, severity: number, text: string): string {
  return `${category} (severity ${severity}/5): ${text.slice(0, SUMMARY_TEXT_LENGTH)}`;
}

export type DuplicateCandidate = {
  id: string;
  category: Category;
  title: string;
  description: string;
  address: string | null;
};

export type ReportForAnalysis = {
  category: Category; // the resident's choice
  title: string;
  description: string;
  address: string;
};

export type DuplicateMatch = { id: string; score: number };

export type Analysis =
  | {
      ok: true;
      aiCategory: Category;
      severity: number; // integer 1-5
      summary: string;
      bestMatch: DuplicateMatch | null; // highest-scoring candidate, if any
      duplicateOf: string | null; // set when bestMatch.score >= DUPLICATE_THRESHOLD
    }
  | { ok: false; reason: "unavailable" | "invalid-response" };

async function similarity(a: string, b: string): Promise<number> {
  const value: unknown = await CivicSpike.similarity(a, b);
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new InvalidResponse();
  }
  return value;
}

class InvalidResponse extends Error {
  constructor() {
    super("AI service returned an unexpected value");
    this.name = "InvalidResponse";
  }
}

async function runAnalysis(report: ReportForAnalysis, candidates: DuplicateCandidate[]) {
  const text = `${report.title}. ${report.description}`.trim();

  const [rawCategory, rawSeverity] = await Promise.all([CivicSpike.classify(text), CivicSpike.severity(text)]);
  if (typeof rawCategory !== "string" || !(CATEGORIES as readonly string[]).includes(rawCategory)) {
    throw new InvalidResponse();
  }
  if (typeof rawSeverity !== "number" || !Number.isInteger(rawSeverity) || rawSeverity < 1 || rawSeverity > 5) {
    throw new InvalidResponse();
  }
  const aiCategory = rawCategory as Category;
  const severity = rawSeverity;

  const newText = normalizeForSimilarity(text);
  const newAddress = normalizeForSimilarity(report.address);
  const scored = await Promise.all(
    candidates.map(async (candidate) => {
      const [textScore, locationScore] = await Promise.all([
        similarity(newText, normalizeForSimilarity(`${candidate.title}. ${candidate.description}`)),
        candidate.address ? similarity(newAddress, normalizeForSimilarity(candidate.address)) : Promise.resolve(0),
      ]);
      const categoryScore = candidate.category === report.category ? 1 : 0;
      const score =
        DUPLICATE_WEIGHTS.location * locationScore +
        DUPLICATE_WEIGHTS.text * textScore +
        DUPLICATE_WEIGHTS.category * categoryScore;
      return { id: candidate.id, score: Math.round(score * 10_000) / 10_000 };
    }),
  );
  const bestMatch = scored.reduce<DuplicateMatch | null>((best, s) => (!best || s.score > best.score ? s : best), null);

  return {
    ok: true as const,
    aiCategory,
    severity,
    summary: buildSummary(aiCategory, severity, text),
    bestMatch,
    duplicateOf: bestMatch && bestMatch.score >= DUPLICATE_THRESHOLD ? bestMatch.id : null,
  };
}

export async function analyzeReport(report: ReportForAnalysis, candidates: DuplicateCandidate[]): Promise<Analysis> {
  try {
    configureGraftB();
    return await withTimeout(runAnalysis(report, candidates), AI_TIMEOUT_MS);
  } catch (error) {
    // Class name only: Graft/Python messages can contain host details.
    const name = error instanceof Error ? error.name : typeof error;
    console.error(`[civicsignal] AI analysis failed: ${name}`);
    return { ok: false, reason: error instanceof InvalidResponse ? "invalid-response" : "unavailable" };
  }
}
