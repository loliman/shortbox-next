import "server-only";

import { prisma } from "../../prisma/client";
import { Prisma } from "@prisma/client";
import { formatPrice } from "./helpers";
import type {
  McpAuditPublicationHealthResult,
  McpHealthFinding,
  McpIssueHealthReport,
} from "./types";

// ── Health Audit ─────────────────────────────────────────────────────────────

export async function mcpAuditPublicationHealth(params: {
  issue_id?: number;
  series_id?: number;
  publisher_pattern?: string;
  limit?: number;
}): Promise<McpAuditPublicationHealthResult> {
  const limit = Math.min(Math.max(params.limit ?? 50, 1), 200);

  const where: Prisma.IssueWhereInput = {
    ...(params.issue_id ? { id: BigInt(params.issue_id) } : {}),
    ...(params.series_id ? { fkSeries: BigInt(params.series_id) } : {}),
    ...(params.publisher_pattern
      ? {
          series: {
            publisher: {
              name: { contains: params.publisher_pattern, mode: "insensitive" },
            },
          },
        }
      : {}),
  };

  const issues = await prisma.issue.findMany({
    where,
    take: limit,
    include: {
      series: {
        include: { publisher: true },
      },
      publisher: true,
      variants: true,
      stories: {
        orderBy: { number: "asc" },
        include: {
          parent: {
            include: {
              issue: {
                include: { series: true },
              },
            },
          },
          individuals: {
            include: { individual: true },
          },
        },
      },
    },
    orderBy: [{ fkSeries: "asc" }, { numberNumeric: "asc" }, { id: "asc" }],
  });

  const dummyPattern = /^(untitled|\(ohne titel\)?|ohne titel|\[ohne titel\]|\?|-|n\/a|\[n\.g\.\])$/i;
  const plenksPattern = /\s+[!?:;,]/;
  const pageRangePattern = /\s+\(?\d+-\d+\)?$/;
  const fractionPattern = /\b\d+\/\d+\b/;
  const scanTyposPattern = /(\s+7i\b|`[a-zA-Z])/;

  const auditedIssues: McpIssueHealthReport[] = [];
  let issuesWithErrors = 0;
  let issuesWithWarnings = 0;
  let totalScore = 0;

  for (const iss of issues) {
    const isUs = iss.publisher?.original ?? iss.series?.publisher?.original ?? false;
    const findings: McpHealthFinding[] = [];
    let score = 100;

    if (iss.stories.length === 0) {
      findings.push({
        rule: "ZERO_STORIES_ON_ISSUE",
        severity: "WARNING",
        message: "Heft hat 0 eingetragene Comic-Stories (Textband, Sekundärliteratur oder fehlender Import?).",
      });
      score -= 10;
    }

    if (iss.variants.length === 0) {
      findings.push({
        rule: "NO_VARIANTS_RECORDED",
        severity: "ERROR",
        message: "Heft hat keine physische Variante (Variant-Eintrag fehlt).",
      });
      score -= 25;
    } else {
      for (const v of iss.variants) {
        if (!v.format) {
          findings.push({
            rule: "MISSING_VARIANT_FORMAT",
            severity: "ERROR",
            message: `Variante #${v.id} hat kein Format definiert.`,
          });
          score -= 20;
        }
        if (v.gcdId == null && v.comicGuideId == null) {
          findings.push({
            rule: "MISSING_EXTERNAL_IDS",
            severity: "WARNING",
            message: `Variante #${v.id} (${v.format || "Unbekannt"}) hat weder gcdId noch comicGuideId.`,
          });
          score -= 8;
        }
      }
    }

    const seenNumbers = new Set<number>();
    iss.stories.forEach((st, idx) => {
      const num = Number(st.number);
      if (seenNumbers.has(num)) {
        findings.push({
          rule: "DUPLICATE_STORY_NUMBER",
          severity: "ERROR",
          message: `Doppelte Story.number ${num} auf Heft #${iss.id}.`,
          storyId: Number(st.id),
          storyNumber: num,
          storyTitle: st.title,
        });
        score -= 20;
      }
      seenNumbers.add(num);

      if (idx > 0) {
        const prevNum = Number(iss.stories[idx - 1].number);
        if (num !== prevNum + 1) {
          findings.push({
            rule: "STORY_SEQUENCE_GAP",
            severity: "INFO",
            message: `Nummerierungslücke zwischen Story ${prevNum} und ${num}.`,
            storyId: Number(st.id),
            storyNumber: num,
          });
          score -= 2;
        }
      }

      const rawTitle = st.title;
      if (rawTitle) {
        if (dummyPattern.test(rawTitle)) {
          findings.push({
            rule: "NO_DUMMY_TITLE",
            severity: "ERROR",
            message: `Verbotener Dummy-Titel "${rawTitle}" (muss leere Zeichenkette "" sein).`,
            storyId: Number(st.id),
            storyNumber: num,
            storyTitle: rawTitle,
          });
          score -= 25;
        }

        if (plenksPattern.test(rawTitle)) {
          findings.push({
            rule: "NO_PLENKS",
            severity: "ERROR",
            message: `Plenk (Leerzeichen vor Satzzeichen) in Story-Titel: "${rawTitle}".`,
            storyId: Number(st.id),
            storyNumber: num,
            storyTitle: rawTitle,
          });
          score -= 20;
        }

        if (scanTyposPattern.test(rawTitle)) {
          findings.push({
            rule: "SCAN_OR_TYPO_ARTIFACT",
            severity: "ERROR",
            message: `Scan-Fehler oder Typo-Artefakt in Story-Titel: "${rawTitle}".`,
            storyId: Number(st.id),
            storyNumber: num,
            storyTitle: rawTitle,
          });
          score -= 20;
        }

        if (pageRangePattern.test(rawTitle)) {
          findings.push({
            rule: "ATTACHED_PAGE_RANGE",
            severity: "WARNING",
            message: `Angehängter Seitenbereich im Story-Titel: "${rawTitle}".`,
            storyId: Number(st.id),
            storyNumber: num,
            storyTitle: rawTitle,
          });
          score -= 8;
        }

        if (fractionPattern.test(rawTitle)) {
          findings.push({
            rule: "EDITORIAL_FRACTION",
            severity: "WARNING",
            message: `Redaktioneller Zählbruch (z.B. 1/2) im Story-Titel: "${rawTitle}".`,
            storyId: Number(st.id),
            storyNumber: num,
            storyTitle: rawTitle,
          });
          score -= 8;
        }
      }

      if (!isUs) {
        if (!st.fkParent) {
          findings.push({
            rule: "MISSING_US_PARENT",
            severity: "WARNING",
            message: `Deutsche Story #${num} (${st.title || "ohne Titel"}) hat keine verlinkte US-Originalstory.`,
            storyId: Number(st.id),
            storyNumber: num,
            storyTitle: st.title,
          });
          score -= 10;
        } else if (st.parent?.title && st.title && st.title.trim().toLowerCase() === st.parent.title.trim().toLowerCase()) {
          findings.push({
            rule: "SUSPICIOUS_US_TITLE_COPY",
            severity: "INFO",
            message: `Deutscher Story-Titel identisch mit englischem US-Titel ("${st.title}"). Prüfen ob offizieller Titel oder versehentlich kopiert.`,
            storyId: Number(st.id),
            storyNumber: num,
            storyTitle: st.title,
          });
          score -= 2;
        }

        const translators = st.individuals.filter((i) => i.type.toUpperCase() === "TRANSLATOR");
        if (st.firstApp && translators.length === 0) {
          findings.push({
            rule: "MISSING_TRANSLATOR",
            severity: "WARNING",
            message: `Erstveröffentlichung von Story #${num}, aber kein Übersetzer zugeordnet.`,
            storyId: Number(st.id),
            storyNumber: num,
            storyTitle: st.title,
          });
          score -= 8;
        }
      }
    });

    const finalScore = Math.max(0, Math.min(100, score));
    totalScore += finalScore;

    const hasError = findings.some((f) => f.severity === "ERROR");
    const hasWarning = findings.some((f) => f.severity === "WARNING");
    if (hasError) issuesWithErrors++;
    else if (hasWarning) issuesWithWarnings++;

    auditedIssues.push({
      issueId: Number(iss.id),
      series: iss.series?.title ?? "",
      seriesId: Number(iss.series?.id ?? 0),
      number: iss.number,
      title: iss.title || null,
      publisher: iss.publisher?.name ?? iss.series?.publisher?.name ?? "",
      isUs,
      healthScore: finalScore,
      storiesCount: iss.stories.length,
      variantsCount: iss.variants.length,
      findings,
    });
  }

  const cleanIssues = issues.length - issuesWithErrors - issuesWithWarnings;
  const averageHealthScore = issues.length > 0 ? Math.round(totalScore / issues.length) : 100;

  return {
    summary: {
      totalAudited: issues.length,
      issuesWithErrors,
      issuesWithWarnings,
      cleanIssues,
      averageHealthScore,
    },
    issues: auditedIssues,
  };
}

// ── Curation Issue Data ──────────────────────────────────────────────────────

export async function mcpGetIssueCurationData(params: {
  issue_id?: number;
  series_title?: string;
  issue_number?: string;
}) {
  const where: Prisma.IssueWhereInput = {
    ...(params.issue_id ? { id: BigInt(params.issue_id) } : {}),
    ...(params.series_title && params.issue_number
      ? {
          series: { title: { contains: params.series_title, mode: "insensitive" } },
          number: params.issue_number.trim(),
        }
      : {}),
  };

  const issue = await prisma.issue.findFirst({
    where,
    include: {
      series: { include: { publisher: true } },
      publisher: true,
      variants: true,
      stories: {
        orderBy: { number: "asc" },
        include: {
          parent: {
            include: {
              issue: { include: { series: true } },
            },
          },
          individuals: {
            include: { individual: true },
          },
        },
      },
    },
  });

  if (!issue) return null;

  const isUs = issue.publisher?.original ?? issue.series?.publisher?.original ?? false;

  return {
    id: Number(issue.id),
    number: issue.number,
    title: issue.title || null,
    series: issue.series?.title ?? "",
    publisher: issue.publisher?.name ?? issue.series?.publisher?.name ?? "",
    isUs,
    variants: issue.variants.map((v) => ({
      id: Number(v.id),
      format: v.format,
      variantLabel: v.variantLabel,
      gcdId: v.gcdId != null ? Number(v.gcdId) : null,
      comicGuideId: v.comicGuideId != null ? Number(v.comicGuideId) : null,
      isbn: v.isbn,
      pages: v.pages != null ? Number(v.pages) : null,
      price: formatPrice(v.price, v.currency),
      collected: v.collected,
    })),
    stories: issue.stories.map((s) => ({
      id: Number(s.id),
      number: Number(s.number),
      title: s.title,
      parentUs: s.parent
        ? `${s.parent.issue?.series?.title ?? "US"} #${s.parent.issue?.number ?? "?"} - "${s.parent.title}"`
        : null,
      translators: s.individuals
        .filter((i) => i.type.toUpperCase() === "TRANSLATOR")
        .map((i) => i.individual.name),
    })),
  };
}
