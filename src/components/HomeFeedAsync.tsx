import HomeFeedClient from "./HomeFeedClient";
import type { PreviewIssue } from "./issue-preview/utils/issuePreviewUtils";
import { isDatabaseUnavailable } from "../lib/prisma/is-database-unavailable";
import { readHomeFeed } from "../lib/read/home-read";
import type { LayoutRouteData, RouteQuery } from "../types/route-ui";
import type { SessionData } from "../types/session";
import { parseFilter } from "../util/filter-normalization";

interface HomeFeedAsyncProps {
  selected: LayoutRouteData["selected"];
  us: boolean;
  query?: RouteQuery | null;
  session?: SessionData | null;
}

export default async function HomeFeedAsync(props: Readonly<HomeFeedAsyncProps>) {
  const filterQuery = typeof props.query?.filter === "string" ? props.query.filter : null;
  let initialItems: PreviewIssue[] = [];
  let initialHasMore = false;
  let initialNextCursor: string | null = null;

  try {
    const initialHomeData = await readHomeFeed({
      us: props.us,
      offset: 0,
      limit: 50,
      order: typeof props.query?.order === "string" ? props.query.order : null,
      direction: typeof props.query?.direction === "string" ? props.query.direction : null,
      filter: parseFilter(filterQuery),
      loggedIn: Boolean(props.session?.loggedIn),
    });
    initialItems = initialHomeData.items.filter(Boolean) as PreviewIssue[];
    initialHasMore = initialHomeData.hasMore;
    initialNextCursor = initialHomeData.nextCursor;
  } catch (error) {
    if (!isDatabaseUnavailable(error)) throw error;
    console.warn("home feed async fallback: database unavailable, rendering empty initial state");
  }

  return (
    <HomeFeedClient
      selected={props.selected}
      us={props.us}
      query={props.query}
      session={props.session}
      initialItems={initialItems}
      initialHasMore={initialHasMore}
      initialNextCursor={initialNextCursor}
    />
  );
}
