import React from "react";
import NextLink from "next/link";
import { notFound } from "next/navigation";
import Box from "@mui/material/Box";
import CardHeader from "@mui/material/CardHeader";
import CardContent from "@mui/material/CardContent";
import Paper from "@mui/material/Paper";
import Alert from "@mui/material/Alert";
import Typography from "@mui/material/Typography";
import Divider from "@mui/material/Divider";
import Chip from "@mui/material/Chip";
import { generateLabel, generateSeoUrl } from "../../lib/routes/hierarchy";
import { buildRouteHref } from "../generic/routeHref";
import { isMockMode } from "../../app/mockMode";
import TitleLine from "../generic/TitleLine";
import { IssueReferenceInline } from "../generic/IssueNumberInline";
import type { Issue, SelectedRoot, Variant } from "../../types/domain";
import { sanitizeHtml } from "../../util/sanitizeHtml";
import { IssueVariants } from "./issue-details/variants/IssueVariants";
import type { VariantIssue } from "./issue-details/variants/types";
import { DetailsTable } from "./issue-details/DetailsTable";
import type { PreviewIssue } from "../issue-preview/utils/issuePreviewUtils";
import { buildIssueVariantKey, getTodayLocalDate } from "./issue-details/utils/issueDetailsUtils";
import { generateComicGuideUrl, generateMarvelDbUrl } from "./issue-details/utils/externalLinks";
import { IssueCoverGalleryClient } from "./issue-details/IssueCoverGalleryClient";
import type { SessionData } from "../../types/session";
import type { LayoutRouteData, RouteQuery } from "../../types/route-ui";
import type { IssueDetailsSlotComponent } from "./issue-details/slotTypes";
import DetailsHeaderActionBar from "./DetailsHeaderActionBar";
import { buildIssueBreadcrumbStructuredData, buildIssueComicStructuredData } from "@/src/lib/routes/structured-data";
import { detailsBackgroundSx } from "./detailsBackgroundSx";

interface IssueDetailsProps {
  initialIssue?: unknown;
  initialPublisherNodes?: Array<{ id?: string | null; name?: string | null; us?: boolean | null }>;
  initialSeriesNodesByPublisher?: Record<string, unknown[]>;
  initialIssueNodesBySeriesKey?: Record<string, unknown[]>;
  selected: SelectedRoot;
  level: LayoutRouteData["level"];
  us: boolean;
  session?: SessionData | null;
  subheader?: boolean;
  details?: IssueDetailsSlotComponent;
  bottom?: IssueDetailsSlotComponent;
  query?: RouteQuery | null;
  initialFilterCount?: number | null;
}

type IssueDetailsContentProps = {
  BottomComponent?: IssueDetailsSlotComponent;
  coverAttribution: React.ReactNode;
  coverGalleryIssues: PreviewIssue[];
  detailsComponent: IssueDetailsSlotComponent;
  issue: Issue;
  query?: RouteQuery | null;
  selected: SelectedRoot;
  session?: SessionData | null;
  us: boolean;
};

export default function IssueDetails(props: Readonly<IssueDetailsProps>) {
  const selected = props.selected;
  const us = Boolean(props.us);
  const DetailsComponent = props.details ?? (() => null);
  const BottomComponent = props.bottom;
  const loadedIssue = (props.initialIssue as Issue | null | undefined) ?? null;
  const issueForVariants = loadedIssue ? toIssueWithMockVariants(loadedIssue) : null;
  if (!loadedIssue || !issueForVariants) notFound();

  const today = getTodayLocalDate();
  const releaseDate = issueForVariants.releasedate ? new Date(issueForVariants.releasedate) : null;
  const breadcrumbJsonLd = buildIssueBreadcrumbStructuredData(issueForVariants, us ? "us" : "de");
  const comicIssueJsonLd = buildIssueComicStructuredData(issueForVariants, us ? "us" : "de");
  const coverGalleryIssues = buildCoverGalleryIssues(issueForVariants);
  const coverAttribution = buildCoverAttribution(issueForVariants, us);
  const activeIssueForActions = resolveActiveIssueForActions(issueForVariants, props.selected);
  const desktopColumnScrollSx = {
    minWidth: 0,
    minHeight: 0,
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
    gap: 2,
    pt: 0.5,
    pb: 1,
    scrollbarGutter: "stable",
  } as const;

  return (
    <Box
      key={loadedIssue.id || "issue-details"}
      sx={{
        ...detailsBackgroundSx,
        width: "100%",
        display: "flex",
        flexDirection: "column",
        flex: 1,
        minHeight: 0,
      }}
    >
      {releaseDate && today < releaseDate ? (
        <Alert
          severity="warning"
          id="notVerifiedWarning"
          sx={{
            width: "100%",
            borderRadius: 0,
            py: 0.75,
            px: 2,
            fontSize: "0.82rem",
          }}
        >
          Diese Ausgabe ist noch nicht im Handel erhältlich und noch nicht vorab verifiziert worden. Die angezeigten Informationen weichen gegebenenfalls von den tatsächlichen Daten ab.
        </Alert>
      ) : null}
      {breadcrumbJsonLd ? (
        <script
          key={`issue-breadcrumb-jsonld-${loadedIssue.id || issueForVariants.number || "issue"}`}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
        />
      ) : null}
      {comicIssueJsonLd ? (
        <script
          key={`issue-comic-jsonld-${loadedIssue.id || issueForVariants.number || "issue"}`}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(comicIssueJsonLd) }}
        />
      ) : null}
      <CardHeader
        sx={{
          display: "flex",
          flexDirection: { xs: "column", sm: "row" },
          alignItems: { xs: "stretch", sm: "center" },
          gap: { xs: 1.5, sm: 0 },
          "& .MuiCardHeader-content": {
            width: "100%",
          },
          "& .MuiCardHeader-action": {
            m: 0,
            alignSelf: { xs: "flex-end", sm: "center" },
          },
        }}
        titleTypographyProps={{
          variant: "h5",
          sx: {
            fontSize: {
              xs: "1.15rem",
              sm: "1.35rem",
              md: "1.65rem",
            },
            fontWeight: 700,
            lineHeight: 1.25,
          },
        }}
        title={
          <TitleLine
            title={
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
                <IssueReferenceInline
                  seriesLabel={
                    loadedIssue.series ? (
                      <Box
                        component="span"
                        sx={{
                          "& a": {
                            color: "inherit",
                            textDecoration: "none",
                            transition: "color 150ms ease",
                          },
                          "& a:hover": {
                            color: "primary.main",
                            textDecoration: "underline",
                          },
                        }}
                      >
                        <NextLink
                          href={buildRouteHref(
                            generateSeoUrl({ series: loadedIssue.series }, us),
                            props.query
                          )}
                        >
                          {generateLabel({ series: loadedIssue.series })}
                        </NextLink>
                      </Box>
                    ) : (
                      generateLabel({ series: loadedIssue.series })
                    )
                  }
                  number={loadedIssue.number}
                  legacy_number={loadedIssue.legacy_number}
                />
                {loadedIssue.bundleItems && loadedIssue.bundleItems.length > 0 ? (
                  <Chip
                    label="Remittenden-Sammelband"
                    color="warning"
                    size="small"
                    sx={{ fontWeight: 700, textTransform: "uppercase", fontSize: "0.68rem", letterSpacing: "0.05em", height: 20 }}
                  />
                ) : null}
              </Box>
            }
            session={props.session}
          />
        }
        subheader={
          props.subheader ? (
            <Box
              component="span"
              sx={{
                display: "inline-flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 0.75,
                mt: 0.5,
                fontSize: "0.875rem",
                lineHeight: 1.4,
                color: "text.secondary",
              }}
            >
              {loadedIssue.title ? (
                <>
                  <Box
                    component="span"
                    sx={{
                      color: "text.primary",
                      fontWeight: 500,
                    }}
                  >
                    {loadedIssue.title}
                  </Box>
                  {loadedIssue.series?.publisher?.name || loadedIssue.format ? (
                    <Box component="span" aria-hidden="true" sx={{ opacity: 0.45 }}>
                      ·
                    </Box>
                  ) : null}
                </>
              ) : null}
              {loadedIssue.series?.publisher?.name ? (
                <Box
                  component="span"
                  sx={{
                    fontWeight: 500,
                    "& a": {
                      color: "text.secondary",
                      textDecoration: "none",
                      transition: "color 150ms ease",
                    },
                    "& a:hover": {
                      color: "primary.main",
                      textDecoration: "underline",
                    },
                  }}
                >
                  <NextLink
                    href={buildRouteHref(
                      generateSeoUrl({ publisher: loadedIssue.series.publisher }, us),
                      props.query
                    )}
                  >
                    {loadedIssue.series.publisher.name}
                  </NextLink>
                </Box>
              ) : null}
              {loadedIssue.format ? (
                <>
                  {loadedIssue.series?.publisher?.name ? (
                    <Box component="span" aria-hidden="true" sx={{ opacity: 0.45 }}>
                      ·
                    </Box>
                  ) : null}
                  <Box component="span" sx={{ color: "text.secondary" }}>
                    {loadedIssue.variant
                      ? `${loadedIssue.format} (${loadedIssue.variant} Variant)`
                      : loadedIssue.format}
                  </Box>
                </>
              ) : null}
            </Box>
          ) : (
            ""
          )
        }
        action={
          <DetailsHeaderActionBar
            id={activeIssueForActions.id ?? loadedIssue.id ?? undefined}
            item={activeIssueForActions}
            query={props.query}
            selected={props.selected}
            session={props.session}
            level={props.level}
            us={props.us}
            showSort={false}
          />
        }
      />



      <CardContent
        sx={{
          pt: 1,
          pb: 0,
          "&:last-child": {
            pb: 0,
          },
          display: "flex",
          flexDirection: "column",
          flex: 1,
          minHeight: 0,
          overflow: { xs: "visible", lg: "hidden" },
        }}
      >
        <IssueDetailsMobileContent
          BottomComponent={BottomComponent}
          coverAttribution={coverAttribution}
          coverGalleryIssues={coverGalleryIssues}
          detailsComponent={DetailsComponent}
          issue={issueForVariants}
          query={props.query}
          selected={selected}
          session={props.session}
          us={us}
        />

        <Box
          sx={{
            display: { xs: "none", lg: "grid" },
            gridTemplateColumns: "minmax(0, 1fr) clamp(230px, 26vw, 345px)",
            gap: 2,
            alignItems: "stretch",
            width: "100%",
            flex: 1,
            height: "100%",
            minHeight: 0,
          }}
        >
          <Box
            sx={{
              ...desktopColumnScrollSx,
              pr: 0.5,
            }}
          >
            <IssueDetailsPrimaryColumn
              BottomComponent={BottomComponent}
              detailsComponent={DetailsComponent}
              issue={issueForVariants}
              query={props.query}
              selected={selected}
              session={props.session}
              us={us}
            />
          </Box>

          <Box
            sx={{
              ...desktopColumnScrollSx,
              pl: 0.5,
            }}
          >
            <IssueDetailsSecondaryColumn
              coverAttribution={coverAttribution}
              coverGalleryIssues={coverGalleryIssues}
              detailsComponent={DetailsComponent}
              issue={issueForVariants}
              query={props.query}
              selected={selected}
              session={props.session}
              us={us}
            />
          </Box>
        </Box>
      </CardContent>
    </Box>
  );
}

function buildCoverAttribution(issue: Issue, us: boolean): React.ReactNode {
  const issueReference = (
    <IssueReferenceInline
      seriesLabel={generateLabel({ series: issue.series })}
      number={issue.number}
      legacy_number={issue.legacy_number}
    />
  );
  const comicGuideId = String(issue.comicguideid ?? "").trim();

  if (!us && comicGuideId !== "" && comicGuideId !== "0") {
    return (
      <Typography variant="caption" color="text.secondary" sx={{ opacity: 0.82, textAlign: "left" }}>
        {"Das Cover für "}
        <a
          href={generateComicGuideUrl(issue)}
          rel="noopener noreferrer nofollow"
          target="_blank"
        >
          {issueReference}
        </a>
        {" wird bereitgestellt vom "}
        <a href="https://www.comicguide.de" rel="noopener noreferrer nofollow" target="_blank">
          deutschen ComicGuide
        </a>
        {" und darf nicht ohne Genehmigung weiterverbreitet werden."}
      </Typography>
    );
  }

  if (!us) return null;

  return (
    <Typography variant="caption" color="text.secondary" sx={{ opacity: 0.82, textAlign: "left" }}>
      {"Informationen über "}
      <a
        href={generateMarvelDbUrl(issue)}
        rel="noopener noreferrer nofollow"
        target="_blank"
      >
        {issueReference}
      </a>
      {" werden bezogen aus der "}
      <a href="https://marvel.fandom.com" rel="noopener noreferrer nofollow" target="_blank">
        Marvel Database
      </a>
      {" und stehen unter der "}
      <a
        href="https://creativecommons.org/licenses/by/3.0/de/"
        rel="noopener noreferrer nofollow"
        target="_blank"
      >
        Creative Commons License 3.0
      </a>
      {"."} {"Die Informationen wurden aufbereitet und unter Umständen ergänzt."}
    </Typography>
  );
}

function renderAddInfo(issue: Issue): React.ReactNode {
  if (!issue.addinfo) return null;

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        backgroundColor: "rgba(255, 255, 255, 0.75)",
        '[data-theme="dark"] &': {
          backgroundColor: "rgba(18, 18, 18, 0.85)",
        },
      }}
    >
      <Typography dangerouslySetInnerHTML={{ __html: sanitizeHtml(issue.addinfo) }} />
    </Paper>
  );
}

function renderBottomSection(
  BottomComponent: IssueDetailsSlotComponent | undefined,
  issue: Issue,
  query: RouteQuery | null | undefined,
  session: SessionData | null | undefined,
  us: boolean
): React.ReactNode {
  if (!BottomComponent) return null;

  return (
    <Box sx={{ minWidth: 0, width: "100%", mt: 0 }}>
      <BottomComponent
        query={query}
        selected={issue}
        issue={issue}
        us={us}
        session={session}
      />
    </Box>
  );
}

function renderDetailsTable(
  issue: Issue,
  detailsComponent: IssueDetailsSlotComponent,
  query: RouteQuery | null | undefined,
  us: boolean,
  framed = true
): React.ReactNode {
  return (
    <Box sx={{ minWidth: 0 }}>
      <DetailsTable
        issue={issue}
        details={detailsComponent}
        query={query}
        us={us}
        framed={framed}
      />
    </Box>
  );
}

function renderVariantSection(
  issue: Issue,
  selected: SelectedRoot,
  session: SessionData | null | undefined,
  us: boolean
): React.ReactNode {
  return (
    <Box sx={{ minWidth: 0 }}>
      <IssueVariants
        us={us}
        issue={issue as unknown as VariantIssue}
        activeFormat={selected.issue?.format ?? undefined}
        activeVariant={selected.issue?.variant ?? undefined}
        session={session}
      />
    </Box>
  );
}

function renderCoverGallery(
  coverGalleryIssues: PreviewIssue[],
  query: RouteQuery | null | undefined,
  selected: SelectedRoot,
  us: boolean,
  embedded = false
): React.ReactNode {
  return (
    <Box sx={{ minWidth: 0 }}>
      <IssueCoverGalleryClient
        us={us}
        issues={coverGalleryIssues}
        activeFormat={selected.issue?.format ?? undefined}
        activeVariant={selected.issue?.variant ?? undefined}
        query={query}
        embedded={embedded}
      />
    </Box>
  );
}

function renderIssueSummaryCard(
  coverGalleryIssues: PreviewIssue[],
  issue: Issue,
  detailsComponent: IssueDetailsSlotComponent,
  query: RouteQuery | null | undefined,
  selected: SelectedRoot,
  us: boolean
): React.ReactNode {
  return (
    <Paper
      variant="outlined"
      sx={{
        overflow: "hidden",
        borderRadius: 2,
        boxShadow: 1,
        backgroundColor: "rgba(255, 255, 255, 0.75)",
        '[data-theme="dark"] &': {
          backgroundColor: "rgba(18, 18, 18, 0.85)",
        },
      }}
    >
      {renderCoverGallery(coverGalleryIssues, query, selected, us, true)}
      <Divider />
      {renderDetailsTable(issue, detailsComponent, query, us, false)}
    </Paper>
  );
}

function IssueDetailsMobileContent(props: Readonly<IssueDetailsContentProps>) {
  return (
    <Box sx={{ display: { xs: "flex", lg: "none" }, flexDirection: "column", gap: 2 }}>
      <Box sx={{ order: 1, minWidth: 0 }}>
        {renderVariantSection(props.issue, props.selected, props.session, props.us)}
      </Box>
      {props.issue.addinfo ? (
        <Box sx={{ order: 2, minWidth: 0 }}>{renderAddInfo(props.issue)}</Box>
      ) : null}
      <Box sx={{ order: 4, minWidth: 0 }}>
        {renderIssueSummaryCard(
          props.coverGalleryIssues,
          props.issue,
          props.detailsComponent,
          props.query,
          props.selected,
          props.us
        )}
      </Box>
      {props.BottomComponent ? (
        <Box sx={{ display: "contents" }}>
          <props.BottomComponent
            query={props.query}
            selected={props.issue}
            issue={props.issue}
            us={props.us}
            session={props.session}
          />
        </Box>
      ) : null}
      {props.coverAttribution ? <Box sx={{ order: 6 }}>{props.coverAttribution}</Box> : null}
    </Box>
  );
}

function IssueDetailsPrimaryColumn(
  props: Readonly<Omit<IssueDetailsContentProps, "coverAttribution" | "coverGalleryIssues">>
) {
  return (
    <>
      {renderVariantSection(props.issue, props.selected, props.session, props.us)}
      {renderAddInfo(props.issue)}
      {renderBottomSection(props.BottomComponent, props.issue, props.query, props.session, props.us)}
    </>
  );
}

function IssueDetailsSecondaryColumn(
  props: Readonly<IssueDetailsContentProps>
) {
  return (
    <>
      {renderIssueSummaryCard(
        props.coverGalleryIssues,
        props.issue,
        props.detailsComponent,
        props.query,
        props.selected,
        props.us
      )}
      {props.coverAttribution ? <Box>{props.coverAttribution}</Box> : null}
    </>
  );
}

function buildCoverGalleryIssues(issue: Issue): PreviewIssue[] {
  const variants = (issue.variants || []).filter(Boolean) as Issue[];
  const candidates = variants.length > 0 ? variants : [issue];
  const seenIssueKeys = new Set<string>();
  const gallery: PreviewIssue[] = [];

  for (const candidate of candidates) {
    const dedupeKey = [candidate.format || "", candidate.variant || ""].join("|");
    if (seenIssueKeys.has(dedupeKey)) continue;
    seenIssueKeys.add(dedupeKey);

    gallery.push({
      ...(issue as unknown as PreviewIssue),
      ...(candidate as unknown as PreviewIssue),
      cover: candidate.cover || issue.cover,
    });
  }

  return gallery.length > 0 ? gallery : [issue as unknown as PreviewIssue];
}

function resolveActiveIssueForActions(issue: Issue, selected: SelectedRoot): Issue {
  const hasExplicitVariantSelection = Boolean(selected.issue?.format) || Boolean(selected.issue?.variant);
  if (!hasExplicitVariantSelection) return issue;

  const selectedKey = buildIssueVariantKey({
    format: selected.issue?.format ?? null,
    variant: selected.issue?.variant ?? null,
  });

  const matchingVariant = (issue.variants || []).find((candidate) =>
    Boolean(candidate) && buildIssueVariantKey(candidate as { format?: string | null; variant?: string | null }) === selectedKey
  );

  if (!matchingVariant) return issue;

  return {
    ...issue,
    ...matchingVariant,
    id: issue.id,
    variantId: matchingVariant.id,
    series: matchingVariant.series ?? issue.series,
  } as unknown as Issue;
}

function toIssueWithMockVariants(issue: Issue): Issue {
  if (!isMockMode) return issue;

  const cover = issue.cover?.url ? issue.cover : { url: "/nocover_simple.png" };
  const primaryVariant: Variant = {
    id: issue.id,
    format: issue.format,
    variant: issue.variant,
    releasedate: issue.releasedate,
    verified: issue.verified,
    collected: issue.collected,
    comicguideid: issue.comicguideid,
    isbn: issue.isbn,
    pages: issue.pages,
    price: issue.price,
    currency: issue.currency,
    limitation: issue.limitation,
    addinfo: issue.addinfo,
    cover,
    __typename: "Variant",
  };
  const secondaryVariant: Variant = {
    id: `${issue.id}-2`,
    format: issue.format,
    variant: issue.variant && issue.variant !== "" ? `${issue.variant}-2` : "B",
    releasedate: issue.releasedate,
    verified: issue.verified,
    collected: issue.collected,
    comicguideid: issue.comicguideid,
    isbn: issue.isbn,
    pages: issue.pages,
    price: issue.price,
    currency: issue.currency,
    limitation: issue.limitation,
    addinfo: issue.addinfo,
    cover,
    __typename: "Variant",
  };

  return {
    ...issue,
    variants: [primaryVariant, secondaryVariant],
  };
}
