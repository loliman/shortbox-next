import CardHeader from "@mui/material/CardHeader";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import HomeFeedClient from "./HomeFeedClient";
import HomeSearchBarClient from "./HomeSearchBarClient";
import SortContainer from "./SortContainer";
import { HIDE_IN_COMPACT_LAYOUT_MEDIA_QUERY } from "./layoutMetrics";
import type { PreviewIssue } from "./issue-preview/utils/issuePreviewUtils";
import { getIssueLabel, getIssueUrl } from "../lib/routes/issue-presentation";
import type { SessionData } from "../types/session";
import type { LayoutRouteData, RouteQuery } from "../types/route-ui";
import type { ListingQuery } from "../util/listingQuery";

const HOME_SEO_SUMMARY =
  "Shortbox listet alle deutschen Marvel Veröffentlichungen detailliert auf und ordnet diese den entsprechenden US Geschichten zu. Angefangen ueber Geschichten der bekanntesten Superhelden Spider-Man, Deadpool, den X-Men oder den Avengers oder unbekannteren Helden wie Moon Knight und den New Mutants, ueber Comics zum Marvel Cinematic Universe mit Captain America, Captain Marvel und Iron Man bis hin zu Western-Comics, Horror-Comics und Kinder-Comics wie den Gluecksbaerchis oder der Police Acadamy findet ihr hier alle Veroeffentlichungen in offiziellen Ausgaben, Raubkopien oder Fan-Comics.";

interface HomeProps {
  selected: LayoutRouteData["selected"];
  level: LayoutRouteData["level"];
  us: boolean;
  query?: RouteQuery | null;
  session?: SessionData | null;
  initialFilterCount?: number | null;
  initialItems?: PreviewIssue[];
  initialHasMore?: boolean;
  initialNextCursor?: string | null;
  initialPublisherNodes?: Array<{ id?: string | null; name?: string | null; us?: boolean | null }>;
  initialSeriesNodesByPublisher?: Record<string, unknown[]>;
  initialIssueNodesBySeriesKey?: Record<string, unknown[]>;
  seoSnapshot?: {
    heading: string;
    items: PreviewIssue[];
  } | null;
}

export default function Home(props: Readonly<HomeProps>) {
  const snapshotItems = props.seoSnapshot?.items ?? [];
  const hasActiveFilter = Boolean(
    typeof props.query?.filter === "string" && props.query.filter.trim().length > 0
  );
  const isBrowseMode = hasActiveFilter || props.query?.browse === "1";

  if (!isBrowseMode) {
    return (
      <Stack
        spacing={3}
        sx={{
          flex: 1,
          minHeight: { xs: "calc(100dvh - 220px)", sm: "calc(100dvh - 240px)" },
          alignItems: "center",
          justifyContent: "flex-start",
          pt: { xs: "8vh", sm: "14vh" },
          pb: { xs: 10, sm: 6 },
          px: { xs: 1.5, sm: 3 },
        }}
      >
        <Box sx={{ textAlign: "center", maxWidth: 660, width: "100%" }}>
          <Typography
            component="h1"
            variant="h4"
            sx={{
              fontFamily: "var(--font-outfit), sans-serif",
              fontSize: { xs: "1.75rem", sm: "2.3rem", md: "2.6rem" },
              fontWeight: 800,
              lineHeight: 1.18,
              letterSpacing: "-0.025em",
            }}
          >
            All-New, All-Different Shortbox
          </Typography>
          <Typography
            variant="subtitle1"
            sx={{
              fontSize: { xs: "0.92rem", sm: "1.02rem" },
              fontWeight: 500,
              opacity: 0.72,
              mt: 0.75,
            }}
          >
            {props.us ? "Das US-Archiv für Marvel Comics" : "Das deutsche Archiv für Marvel Comics"}
          </Typography>
        </Box>

        <Box sx={{ width: "100%", maxWidth: 660, position: "relative" }}>
          <HomeSearchBarClient
            us={props.us}
            query={props.query}
            hasSession={Boolean(props.session?.loggedIn)}
            initialFilterCount={props.initialFilterCount}
          />
        </Box>

        <Typography
          component="p"
          sx={{
            position: "absolute",
            width: 1,
            height: 1,
            p: 0,
            m: -1,
            overflow: "hidden",
            clip: "rect(0 0 0 0)",
            whiteSpace: "nowrap",
            border: 0,
          }}
        >
          {HOME_SEO_SUMMARY}
        </Typography>

        {props.seoSnapshot && snapshotItems.length > 0 ? (
          <Box
            component="section"
            aria-label={props.seoSnapshot.heading}
            sx={{
              position: "absolute",
              width: 1,
              height: 1,
              p: 0,
              m: -1,
              overflow: "hidden",
              clip: "rect(0 0 0 0)",
              whiteSpace: "nowrap",
              border: 0,
            }}
          >
            <Typography component="h2">{props.seoSnapshot.heading}</Typography>
            <ul>
              {snapshotItems.slice(0, 30).map((item, idx) => (
                <li key={`seo-snapshot-${idx}-${item?.id || item?.number || "x"}`}>
                  <a href={getIssueUrl(item, props.us)}>{getIssueLabel(item) || "Issue"}</a>
                </li>
              ))}
            </ul>
          </Box>
        ) : null}
      </Stack>
    );
  }

  return (
    <Stack spacing={3} sx={{ p: { xs: 2, sm: 2 } }}>
      <Box>
        <CardHeader
          sx={{
            px: 0,
            py: 0,
            "& .MuiCardHeader-content": {
              minWidth: 0,
            },
            "& .MuiCardHeader-action": {
              m: 0,
              alignSelf: "center",
              display: { xs: "none", sm: "flex" },
              [HIDE_IN_COMPACT_LAYOUT_MEDIA_QUERY]: {
                display: "none",
              },
            },
          }}
          titleTypographyProps={{
            variant: "h5",
            sx: {
              fontFamily: "var(--font-outfit), sans-serif",
              fontSize: { xs: "1.35rem", sm: "1.6rem", md: "1.8rem" },
              fontWeight: 800,
              lineHeight: 1.25,
              letterSpacing: "-0.015em",
            },
          }}
          subheaderTypographyProps={{
            variant: "subtitle2",
            sx: {
              fontSize: { xs: "0.82rem", sm: "0.9rem" },
              fontWeight: 500,
              opacity: 0.8,
              mt: 0.5,
            },
          }}
          title="All-New, All-Different Shortbox"
          subheader={props.us ? "Das US-Archiv für Marvel Comics" : "Das deutsche Archiv für Marvel Comics"}
          action={<SortContainer query={props.query as ListingQuery} selected={props.selected} us={props.us} />}
        />
        <Typography
          component="p"
          sx={{
            position: "absolute",
            width: 1,
            height: 1,
            p: 0,
            m: -1,
            overflow: "hidden",
            clip: "rect(0 0 0 0)",
            whiteSpace: "nowrap",
            border: 0,
          }}
        >
          {HOME_SEO_SUMMARY}
        </Typography>
      </Box>

      <HomeFeedClient
        selected={props.selected}
        us={props.us}
        query={props.query}
        session={props.session}
        initialItems={props.initialItems}
        initialHasMore={props.initialHasMore}
        initialNextCursor={props.initialNextCursor}
      />

      {props.seoSnapshot && snapshotItems.length > 0 ? (
        <Box
          component="section"
          aria-label={props.seoSnapshot.heading}
          sx={{
            position: "absolute",
            width: 1,
            height: 1,
            p: 0,
            m: -1,
            overflow: "hidden",
            clip: "rect(0 0 0 0)",
            whiteSpace: "nowrap",
            border: 0,
          }}
        >
          <Typography component="h2">{props.seoSnapshot.heading}</Typography>
          <ul>
            {snapshotItems.slice(0, 30).map((item, idx) => (
              <li key={`seo-snapshot-${idx}-${item?.id || item?.number || "x"}`}>
                <a href={getIssueUrl(item, props.us)}>{getIssueLabel(item) || "Issue"}</a>
              </li>
            ))}
          </ul>
        </Box>
      ) : null}
    </Stack>
  );
}
