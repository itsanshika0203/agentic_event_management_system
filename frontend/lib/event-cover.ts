/** Deterministic look for events that have no uploaded poster. */

export type CoverKind =
  | "ai"
  | "code"
  | "cloud"
  | "data"
  | "design"
  | "career"
  | "community"
  | "showcase"
  | "security"
  | "general";

const RULES: [CoverKind, RegExp][] = [
  ["ai", /\b(ai|agents?|machine learning|ml|llm)\b/i],
  ["cloud", /\b(cloud|deploy\w*|migration|devops|kubernetes|docker)\b/i],
  ["security", /\b(security|governance|compliance|privacy)\b/i],
  ["design", /\b(design|interfaces?|accessib\w*|ux|ui)\b/i],
  ["data", /\b(data|analytics|postgres\w*|pgvector|search|retrieval|sql)\b/i],
  ["code", /\b(python|api|code|coding|frontend|backend|performance|build|developer|rest)\b/i],
  ["career", /\b(career|panel|founders?|interview\w*|portfolio)\b/i],
  ["community", /\b(network\w*|meetup|clubs?|community|mixer|open house)\b/i],
  ["showcase", /\b(showcase|demo|summit|keynote|conference|briefing|review)\b/i],
];

export function coverKind(title: string): CoverKind {
  for (const [kind, pattern] of RULES) {
    if (pattern.test(title)) return kind;
  }
  return "general";
}

// One curated hue pair [from, to] per kind, so a type of event keeps a recognisable colour
// and looks good in light and dark mode. A small per-title shift keeps events of the same
// kind from being identical.
const HUES: Record<CoverKind, [number, number]> = {
  ai: [262, 300],
  code: [215, 250],
  cloud: [195, 225],
  data: [165, 200],
  design: [330, 285],
  career: [28, 345],
  community: [140, 175],
  showcase: [345, 20],
  security: [235, 270],
  general: [210, 245],
};

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

export function coverBackground(title: string): string {
  const [baseA, baseB] = HUES[coverKind(title)];
  const shift = (hash(title) % 25) - 12;
  const a = (baseA + shift + 360) % 360;
  const b = (baseB + shift + 360) % 360;
  return [
    `radial-gradient(circle at 85% 12%, hsl(${a} 90% 78% / 0.38), transparent 46%)`,
    `radial-gradient(circle at 8% 92%, hsl(${b} 90% 70% / 0.32), transparent 42%)`,
    `linear-gradient(135deg, hsl(${a} 62% 42%), hsl(${b} 68% 28%))`,
  ].join(", ");
}
