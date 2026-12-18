export type EafEntry = {
  tier: string;
  start: number;
  end: number;
  text: string;
};

export type EafResult = {
  tiers: string[];
  entries: EafEntry[];
};

type Raw = {
  id: string;
  tier: string;
  text: string;
  start?: number;
  end?: number;
  ref?: string;
};

export function formatTime(ms: number): string {
  const totalSeconds = ms / 1000;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds - minutes * 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = seconds.toFixed(1).padStart(4, "0");
  return `${mm}:${ss}`;
}

export function parseEaf(xml: string): EafResult {
  const doc = new DOMParser().parseFromString(xml, "application/xml");

  if (doc.getElementsByTagName("parsererror").length > 0) {
    throw new Error("This .eaf file could not be read. It may be damaged or not an ELAN file.");
  }

  const slots = new Map<string, number>();
  Array.from(doc.getElementsByTagName("TIME_SLOT")).forEach((slot) => {
    const id = slot.getAttribute("TIME_SLOT_ID");
    const value = slot.getAttribute("TIME_VALUE");
    if (id && value !== null && value !== "") {
      slots.set(id, Number(value));
    }
  });

  const raws = new Map<string, Raw>();
  const ordered: Raw[] = [];
  const tiers: string[] = [];

  Array.from(doc.getElementsByTagName("TIER")).forEach((tierEl) => {
    const tier = tierEl.getAttribute("TIER_ID") ?? "tier";
    tiers.push(tier);

    Array.from(tierEl.getElementsByTagName("ANNOTATION")).forEach((annotation) => {
      const inner = annotation.firstElementChild;
      if (!inner) return;

      const id = inner.getAttribute("ANNOTATION_ID") ?? "";
      const valueEl = inner.getElementsByTagName("ANNOTATION_VALUE")[0];
      const text = (valueEl?.textContent ?? "").trim();
      const raw: Raw = { id, tier, text };

      if (inner.tagName === "ALIGNABLE_ANNOTATION") {
        raw.start = slots.get(inner.getAttribute("TIME_SLOT_REF1") ?? "");
        raw.end = slots.get(inner.getAttribute("TIME_SLOT_REF2") ?? "");
      } else {
        raw.ref = inner.getAttribute("ANNOTATION_REF") ?? undefined;
      }

      raws.set(id, raw);
      ordered.push(raw);
    });
  });

  function resolve(raw: Raw, depth: number): { start: number; end: number } {
    if (raw.start !== undefined) {
      return { start: raw.start, end: raw.end ?? raw.start };
    }
    if (raw.ref && depth < 20) {
      const parent = raws.get(raw.ref);
      if (parent) return resolve(parent, depth + 1);
    }
    return { start: 0, end: 0 };
  }

  const entries: EafEntry[] = ordered
    .filter((raw) => raw.text !== "")
    .map((raw) => {
      const { start, end } = resolve(raw, 0);
      return { tier: raw.tier, start, end, text: raw.text };
    })
    .sort((a, b) => a.start - b.start);

  return { tiers, entries };
}
