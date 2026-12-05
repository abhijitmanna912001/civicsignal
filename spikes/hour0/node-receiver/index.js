// Hour 0 spike (Gate 0, step 4): public Node Receiver that calls the Python Receiver
// through the generated Graft B. Hosted by the Graftcode Gateway with --types PublicSpike.
// Not production code: services/api replaces it after Gate 0 / Gate 1.
const { CivicSpike, GraftConfig } = require("@graft/pypi-civic-spike");

// Must be set before the first Graft method invocation (config is cached on first call).
GraftConfig.host = process.env.AI_GATEWAY_WS || "ws://localhost:4101/ws";
GraftConfig.stateless = true;

// Reject, do not truncate (ARCHITECTURE.md 3.7). Covers a title plus a description.
const MAX_TEXT_LENGTH = 2000;
const SUMMARY_TEXT_LENGTH = 120;

// ARCHITECTURE.md 4.4. OTHER (and any unknown category) is not listed there: weight 0.
const CATEGORY_WEIGHTS = {
  WATER_LEAK: 15,
  DRAINAGE: 12,
  POTHOLE: 10,
  STREETLIGHT: 8,
  GARBAGE: 6,
};

// SPIKE-ONLY: hardcoded sample "open reports" used to exercise CivicSpike.similarity.
// This is NOT duplicate detection. Real candidates come from Postgres (ARCHITECTURE.md 4.3).
const SPIKE_SAMPLE_OPEN_REPORTS = [
  "Large pothole on Main Street near the bus stop",
  "Garbage bins overflowing on Park Avenue",
  "Streetlight not working on Elm Road at night",
];

// ARCHITECTURE.md 4.4: severity * 20 + supportCount * 5 + daysOpen * 2 + categoryWeight.
// A newly analysed report has supportCount = 1 and daysOpen = 0.
function computePriority(severity, category, supportCount = 1, daysOpen = 0) {
  const categoryWeight = CATEGORY_WEIGHTS[category] || 0;
  return severity * 20 + supportCount * 5 + daysOpen * 2 + categoryWeight;
}

function failure(error) {
  return {
    success: false,
    category: "",
    severity: 0,
    summary: "",
    priority: 0,
    duplicateScore: 0,
    error,
  };
}

// Builds the seven-field result object. Module-private: not exported, not hosted.
async function analyzeText(text) {
  if (typeof text !== "string") return failure("text must be a string");
  const trimmed = text.trim();
  if (trimmed.length === 0) return failure("text must not be empty");
  if (text.length > MAX_TEXT_LENGTH) {
    return failure(`text must be at most ${MAX_TEXT_LENGTH} characters`);
  }

  try {
    const [category, severity] = await Promise.all([
      CivicSpike.classify(trimmed),
      CivicSpike.severity(trimmed),
    ]);
    const scores = await Promise.all(
      SPIKE_SAMPLE_OPEN_REPORTS.map((sample) => CivicSpike.similarity(trimmed, sample)),
    );
    const duplicateScore = Math.max(0, ...scores);

    return {
      success: true,
      category,
      severity,
      summary: `${category} (severity ${severity}/5): ${trimmed.slice(0, SUMMARY_TEXT_LENGTH)}`,
      priority: computePriority(severity, category),
      duplicateScore,
      error: "",
    };
  } catch {
    // Do not leak Graft/Python internals to callers.
    return failure("AI service unavailable");
  }
}

class PublicSpike {
  static ping() {
    return "civicsignal-node-receiver:ok";
  }

  // Returns the result as a JSON string on every branch: object returns do not cross the
  // Gateway boundary by value (INTEGRATION_PROOF.md section 4). Callers JSON.parse it.
  static async analyze(text) {
    return JSON.stringify(await analyzeText(text));
  }
}

module.exports = { PublicSpike };
