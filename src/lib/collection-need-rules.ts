export interface UsIssueRuleInput {
  seriesTitle?: string | null;
  seriesVolume?: number | null;
  seriesStartYear?: number | null;
  seriesFirstIssueReleaseDate?: string | Date | null;
  publisherName?: string | null;
  issueNumber?: string | null;
  issueTitle?: string | null;
  releaseDate?: string | Date | null;
  arcTitles?: Array<string | null | undefined>;
  storyTitles?: Array<string | null | undefined>;
}

export interface CollectionStoryInput {
  collected?: boolean | null;
  firstApp?: boolean | null;
  parentIssue?: UsIssueRuleInput | null;
}

export interface CollectionNeedInput {
  us: boolean;
  hasSession: boolean;
  collected?: boolean | null;
  anyVariantCollected?: boolean | null;
  issue: UsIssueRuleInput;
  stories?: CollectionStoryInput[] | null;
}

const HISTORICAL_BASE_CUTOFF = "2023-06-01";
const EARTH_6160_START_DATE = "2023-06-21";
const XMEN_FROM_THE_ASHES_START_DATE = "2024-07-10";
const BLOOD_HUNT_END_DATE = "2024-07-31";
const OUTSIDE_616_CUTOFF_DATE = "2024-08-31";
const STAR_WARS_FALL_2024_CUTOFF_DATE = "2024-09-30";

const EARTH_616_PUBLISHERS = new Set([
  "marvel comics",
  "marvel knights (imprint)",
  "marvel edge",
  "marvel next",
  "marvel select",
  "max comics",
  "timely comics",
  "atlas comics",
  "curtis magazines",
  "magazine management co.",
  "tsunami",
]);

const DOOM_KILL_SWITCH_ARC_PATTERNS = [
  /\bone world under doom\b/i,
  /\bherald of doom\b/i,
];

const DOOM_KILL_SWITCH_SERIES_PATTERNS = [
  /\bone world under doom\b/i,
  /\bwill of doom\b/i,
  /\bdungeons of doom\b/i,
  /\bdoom academy\b/i,
  /\bdoom's division\b/i,
  /\brage of doom\b/i,
];

const STAR_WARS_SERIES_PATTERN =
  /\bstar wars\b|^(?:darth vader|doctor aphra|bounty hunters|han solo|lando|chewbacca|obi-wan|mace windu|jango fett|boba fett|darth maul|yoda|sana starros|the high republic|high republic|crimson reign|hidden empire|dark droids|war of the bounty hunters|battle of jakku|legacy of vader|jedi knights|shadow of maul|jar jar binks)\b/i;

const ULTIMATE_SERIES_PATTERN =
  /^(?:ultimate\b|ultimates\b)|ultimate universe/i;

const OUTSIDE_616_SERIES_PATTERN =
  /\bwhat if\b|\balien\b|\baliens\b|\bpredator\b|\bplanet of the apes\b|\bmarvel zombies\b|\bmarvel\s*&\s*disney\b|\bgodzilla\b|\bultraman\b|\bkamen rider\b|\byu-gi-oh\b|\bconan\b|\bred sonja\b|\bx-men\s*'97\b|\byour friendly neighborhood spider-man\b|\bmarvel rivals\b|\bmarvel\/dc\b|\bdc\/marvel\b|\bdeadpool kills\b|\bspider-verse\b|\bvenomverse\b|\b2099\b|\bmarvel age\b|\binfinity comic\b/i;

const XMEN_SERIES_PATTERN =
  /\bx-men\b|\bx-force\b|\bx-factor\b|\bwolverine\b|\bphoenix\b|\bstorm\b|\bnyx\b|\bsentinels\b|\bpsylocke\b|\bmagik\b|\bmystique\b|\bdazzler\b|\blaura kinney\b|\bcable\b|\bdeadpool\b|\brogue\b|\bcyclops\b|\bgambit\b|\bsabretooth\b|\bhellverine\b|\bweapon x\b|\balpha flight\b|\bnew mutants\b|\bexcalibur\b|\bmarauders\b|\bhouse of x\b|\bpowers of x\b|\bheir of apocalypse\b|\bage of revelation\b|\bhellfire vigil\b|\bx-vengers\b|\bx-manhunt\b/i;

const XMEN_KRAKOA_FINALE_PATTERN =
  /\bfall of the house of x\b|\brise of the powers of x\b|\bblood hunt\b/i;

function toIsoDateOnly(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  }
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? "").trim();
}

function parseIssueNumberValue(issueNumber: string | null | undefined): number | null {
  const trimmed = normalizeText(issueNumber);
  if (!trimmed) return null;
  const match = /^(\d+)/.exec(trimmed);
  return match ? Number(match[1]) : null;
}

function isDoomSorcererSupremeKillSwitch(input: UsIssueRuleInput): boolean {
  const seriesTitle = normalizeText(input.seriesTitle);
  const issueTitle = normalizeText(input.issueTitle);
  const startYear = input.seriesStartYear ?? null;
  const releaseDate = toIsoDateOnly(input.releaseDate);
  const isPostMid2024 =
    (releaseDate !== null && releaseDate >= "2024-07-01") ||
    (startYear !== null && startYear >= 2024);

  const arcTitles = (input.arcTitles ?? []).map((t) => normalizeText(t)).filter(Boolean);
  if (arcTitles.some((arc) => DOOM_KILL_SWITCH_ARC_PATTERNS.some((re) => re.test(arc)))) {
    return true;
  }

  if (DOOM_KILL_SWITCH_SERIES_PATTERNS.some((re) => re.test(seriesTitle))) {
    return true;
  }

  if (isPostMid2024 && /\bsorcerer supreme\b/i.test(seriesTitle)) {
    return true;
  }

  if (
    isPostMid2024 &&
    (/\bone world under doom\b/i.test(issueTitle) || /\bdoom\b.*\bsorcerer supreme\b/i.test(issueTitle))
  ) {
    return true;
  }

  return false;
}

function isStarWarsKeep(input: UsIssueRuleInput): boolean {
  const seriesTitle = normalizeText(input.seriesTitle);
  const startYear = input.seriesStartYear ?? null;
  const releaseDate = toIsoDateOnly(input.releaseDate);
  const firstIssueDate = toIsoDateOnly(input.seriesFirstIssueReleaseDate);
  const num = parseIssueNumberValue(input.issueNumber);

  // Exclude Star Wars: Ahsoka (2024) TV adaptation
  if (/\bahsoka\b/i.test(seriesTitle)) {
    return false;
  }

  // Classic / Legends / Dark Horse / Vol. 1 & 2 / pre-2020 runs
  if (/\blegends\b/i.test(seriesTitle)) {
    return true;
  }

  // Flagship runs ending at #50 / #40 / #42 (2020 runs)
  if (startYear !== null && startYear >= 2019 && startYear <= 2020) {
    if (/^star wars$/i.test(seriesTitle) && (input.seriesVolume === 3 || startYear === 2020)) {
      return num === null || num <= 50;
    }
    if (/darth vader/i.test(seriesTitle)) {
      return num === null || num <= 50;
    }
    if (/doctor aphra/i.test(seriesTitle)) {
      return num === null || num <= 40;
    }
    if (/bounty hunters/i.test(seriesTitle)) {
      return num === null || num <= 42;
    }
  }

  const seriesStartDate = firstIssueDate ?? releaseDate;
  if (seriesStartDate !== null) {
    return seriesStartDate <= STAR_WARS_FALL_2024_CUTOFF_DATE;
  }

  if (startYear !== null && startYear > 0) {
    return startYear <= 2024;
  }

  return true;
}

function isUltimateKeep(input: UsIssueRuleInput): boolean {
  const startYear = input.seriesStartYear ?? null;
  const releaseDate = toIsoDateOnly(input.releaseDate);
  const firstIssueDate = toIsoDateOnly(input.seriesFirstIssueReleaseDate);

  // Classic Earth-1610 (2000-2015) and pre-2023 Earth-616 Ultimates
  if (startYear !== null && startYear > 0 && startYear <= 2016) {
    return true;
  }

  const effectiveDate = firstIssueDate ?? releaseDate;
  if (effectiveDate !== null) {
    return effectiveDate < EARTH_6160_START_DATE;
  }

  if (startYear !== null && startYear >= 2023) {
    return false;
  }

  return true;
}

function isOutside616Series(input: UsIssueRuleInput): boolean {
  const publisherName = normalizeText(input.publisherName).toLowerCase();
  if (publisherName && !EARTH_616_PUBLISHERS.has(publisherName)) {
    return true;
  }

  const seriesTitle = normalizeText(input.seriesTitle);
  return OUTSIDE_616_SERIES_PATTERN.test(seriesTitle);
}

function isOutside616Keep(input: UsIssueRuleInput): boolean {
  const firstIssueDate = toIsoDateOnly(input.seriesFirstIssueReleaseDate);
  const releaseDate = toIsoDateOnly(input.releaseDate);
  const startYear = input.seriesStartYear ?? null;

  if (firstIssueDate !== null) {
    return firstIssueDate <= OUTSIDE_616_CUTOFF_DATE;
  }

  if (startYear !== null && startYear > 0) {
    if (startYear < 2024) return true;
    if (startYear >= 2025) return false;
  }

  if (releaseDate !== null) {
    return releaseDate <= OUTSIDE_616_CUTOFF_DATE;
  }

  return true;
}

function isXMenKeep(input: UsIssueRuleInput): boolean {
  const seriesTitle = normalizeText(input.seriesTitle);
  const releaseDate = toIsoDateOnly(input.releaseDate);
  const firstIssueDate = toIsoDateOnly(input.seriesFirstIssueReleaseDate);
  const startYear = input.seriesStartYear ?? null;
  const arcTitles = (input.arcTitles ?? []).map((t) => normalizeText(t)).filter(Boolean);
  const storyTitles = (input.storyTitles ?? []).map((t) => normalizeText(t)).filter(Boolean);

  // Sonderregel: X-Men: Heir of Apocalypse (2024) is part of From the Ashes (post-Krakoa)
  if (/\bheir of apocalypse\b/i.test(seriesTitle)) {
    return false;
  }

  // Sonderregel: FCBD 2024: Blood Hunt/X-Men ("The Fire Still Burns") is a From the Ashes prologue
  if (
    /\bfree comic book day 2024\b/i.test(seriesTitle) &&
    /\bx-men\b/i.test(seriesTitle) &&
    storyTitles.some((t) => /\bthe fire still burns\b/i.test(t))
  ) {
    return false;
  }

  if (
    XMEN_KRAKOA_FINALE_PATTERN.test(seriesTitle) ||
    arcTitles.some((arc) => /\bblood hunt\b|\bfall of x\b|\bkrakoa\b/i.test(arc))
  ) {
    return true;
  }

  // Sonderregel: Deadpool (2024, Cody Ziglar Run) komplett ausschließen, um den Run nicht anzuschneiden
  if (
    /^deadpool$/i.test(seriesTitle) &&
    ((startYear !== null && startYear >= 2024) ||
      (firstIssueDate !== null && firstIssueDate >= "2024-04-01"))
  ) {
    return false;
  }

  // Weapon X-Men (2024) was a Krakoa-era mini; Weapon X-Men (2025) is post-Krakoa
  if (/\bweapon x-men\b/i.test(seriesTitle)) {
    if (startYear !== null && startYear >= 2025) return false;
    if (firstIssueDate !== null && firstIssueDate >= XMEN_FROM_THE_ASHES_START_DATE) return false;
    if (startYear === 2024 || (releaseDate !== null && releaseDate <= BLOOD_HUNT_END_DATE)) {
      return true;
    }
  }

  // Krakoa X-Men Vol. 6 (2021) ending at #35 / Uncanny #700
  if (startYear !== null && startYear > 0 && startYear <= 2023) {
    if (releaseDate !== null && releaseDate > BLOOD_HUNT_END_DATE) {
      return false;
    }
    return true;
  }

  // From the Ashes & post-Krakoa series (starts July/August 2024 onwards)
  const seriesStartDate = firstIssueDate ?? releaseDate;
  if (seriesStartDate !== null) {
    return seriesStartDate < XMEN_FROM_THE_ASHES_START_DATE;
  }

  if (startYear !== null && startYear >= 2024) {
    return false;
  }

  return true;
}

function isEarth616Keep(input: UsIssueRuleInput): boolean {
  const releaseDate = toIsoDateOnly(input.releaseDate);
  const firstIssueDate = toIsoDateOnly(input.seriesFirstIssueReleaseDate);
  const startYear = input.seriesStartYear ?? null;
  const arcTitles = (input.arcTitles ?? []).map((t) => normalizeText(t)).filter(Boolean);

  if (firstIssueDate !== null && firstIssueDate > BLOOD_HUNT_END_DATE) {
    return false;
  }

  if (releaseDate !== null) {
    return releaseDate <= BLOOD_HUNT_END_DATE;
  }

  if (startYear !== null && startYear > 0) {
    if (startYear <= 2023) return true;
    if (startYear >= 2025) return false;
    return arcTitles.some((arc) => /\bblood hunt\b/i.test(arc));
  }

  return true;
}

function isSpecialExcludedByUserRules(input: UsIssueRuleInput): boolean {
  const seriesTitle = normalizeText(input.seriesTitle);
  const startYear = input.seriesStartYear ?? null;
  const firstIssueDate = toIsoDateOnly(input.seriesFirstIssueReleaseDate);
  const storyTitles = (input.storyTitles ?? []).map((t) => normalizeText(t)).filter(Boolean);

  if (/\baliens vs\.?\s*avengers\b/i.test(seriesTitle)) {
    return true;
  }

  if (/\bpredator vs\.?\s*black panther\b/i.test(seriesTitle)) {
    return true;
  }

  if (
    /\bspider-boy\b/i.test(seriesTitle) &&
    ((startYear !== null && startYear >= 2024) ||
      (firstIssueDate !== null && firstIssueDate >= "2023-11-01"))
  ) {
    return true;
  }

  if (storyTitles.some((t) => /\bweapon x-traction\b/i.test(t))) {
    return true;
  }

  if (/\bspectacular spider-men\b/i.test(seriesTitle)) {
    return true;
  }

  return false;
}

/**
 * Evaluates whether a single US issue is kept under the 5-pillar collection rules
 * and guardrails (historical base, US on-sale date, Doom kill-switch).
 */
export function isUsIssueKeptByCollectionRules(input: UsIssueRuleInput): boolean {
  const releaseDate = toIsoDateOnly(input.releaseDate);
  if (releaseDate === null) {
    return false;
  }

  // 1. Doom Kill-Switch & user special exclusions apply regardless of date
  if (isDoomSorcererSupremeKillSwitch(input) || isSpecialExcludedByUserRules(input)) {
    return false;
  }

  const seriesTitle = normalizeText(input.seriesTitle);

  // 2. Historical base: everything before 2023-06-01 is kept
  if (releaseDate < HISTORICAL_BASE_CUTOFF) {
    return true;
  }

  // 3. Pillar 1: Star Wars
  if (STAR_WARS_SERIES_PATTERN.test(seriesTitle)) {
    return isStarWarsKeep(input);
  }

  // 4. Pillar 3: Ultimate Universe
  if (ULTIMATE_SERIES_PATTERN.test(seriesTitle)) {
    return isUltimateKeep(input);
  }

  // 5. Pillar 5: Outside 616 (Elseworlds, Aliens, Predator, What If, Manga, etc.)
  if (isOutside616Series(input)) {
    return isOutside616Keep(input);
  }

  // 6. Pillar 2: X-Men & Mutants
  if (XMEN_SERIES_PATTERN.test(seriesTitle)) {
    return isXMenKeep(input);
  }

  // 7. Pillar 4: Earth-616
  return isEarth616Keep(input);
}

function isIssueKeptIgnoringOwnership(input: CollectionNeedInput): boolean {
  const stories = input.stories ?? [];

  if (input.us) {
    return isUsIssueKeptByCollectionRules(input.issue);
  }

  // DE issue: evaluate via contained US parent issues (One-Drop-Rule)
  if (stories.length === 0) {
    return false;
  }

  const storiesWithParent = stories.filter((story) => Boolean(story.parentIssue));
  if (storiesWithParent.length === 0) {
    if (toIsoDateOnly(input.issue.releaseDate) === null) return false;
    const startYear = input.issue.seriesStartYear ?? null;
    return startYear !== null && startYear > 0 && startYear < 2023;
  }

  return storiesWithParent.some((story) => isUsIssueKeptByCollectionRules(story.parentIssue!));
}

/**
 * Determines whether an issue should display the "Benötigt" badge in the frontend preview.
 * Requires an active session, no collected variant on the issue, no full story duplication,
 * and passing the 5-pillar collection rules (including the One-Drop-Rule for DE issues).
 */
export function isIssueNeededInCollection(input: CollectionNeedInput): boolean {
  if (!input.hasSession) return false;
  if (input.collected === true || input.anyVariantCollected === true) return false;

  const stories = input.stories ?? [];

  if (input.us) {
    if (stories.length > 0 && stories.every((story) => story.collected === true)) {
      return false;
    }
    return isUsIssueKeptByCollectionRules(input.issue);
  }

  if (stories.length === 0) {
    return false;
  }

  // Pure duplicate check: all stories already collected elsewhere
  if (stories.every((story) => story.collected === true)) {
    return false;
  }

  const storiesWithParent = stories.filter((story) => Boolean(story.parentIssue));
  if (storiesWithParent.length === 0) {
    return isIssueKeptIgnoringOwnership(input);
  }

  // One-Drop-Rule: keep if at least one uncollected first-print contained US story is kept
  return storiesWithParent.some(
    (story) =>
      story.collected !== true &&
      story.firstApp !== false &&
      isUsIssueKeptByCollectionRules(story.parentIssue!)
  );
}

function hasUnknownClassicDate(input: UsIssueRuleInput): boolean {
  if (toIsoDateOnly(input.releaseDate) !== null) return false;
  if (isDoomSorcererSupremeKillSwitch(input) || isSpecialExcludedByUserRules(input)) return false;
  const startYear = input.seriesStartYear ?? null;
  return startYear === null || startYear < 2025;
}

/**
 * Determines whether a collected issue does NOT match the "Benötigt" collection rules
 * (used for "Verkaufen -> Nicht benötigt").
 */
export function isIssueNotNeededInCollection(input: CollectionNeedInput): boolean {
  if (!input.hasSession) return false;
  if (input.collected !== true && input.anyVariantCollected !== true) return false;

  const stories = input.stories ?? [];
  if (!input.us) {
    if (stories.length === 0) return false;
    const storiesWithParent = stories.filter((story) => Boolean(story.parentIssue));
    if (storiesWithParent.length === 0) return false;
    if (storiesWithParent.some((story) => hasUnknownClassicDate(story.parentIssue!))) {
      return false;
    }
  } else if (hasUnknownClassicDate(input.issue)) {
    return false;
  }

  return !isIssueKeptIgnoringOwnership(input);
}
