"use client";

import React from "react";
import { usePathname } from "next/navigation";
import SearchBar from "./top-bar/SearchBar";
import { buildRouteHref } from "./generic/routeHref";
import { usePendingNavigation } from "./generic/usePendingNavigation";
import type { RouteQuery } from "../types/route-ui";

interface HomeSearchBarClientProps {
  us: boolean;
  query?: RouteQuery | null;
  hasSession?: boolean;
  initialFilterCount?: number | null;
}

export default function HomeSearchBarClient(props: Readonly<HomeSearchBarClientProps>) {
  const pathname = usePathname();
  const { push } = usePendingNavigation();
  const filterQuery =
    typeof props.query?.filter === "string" ? props.query.filter : null;

  const handleFilterChange = React.useCallback(
    (nextFilter: string | null) => {
      push(
        buildRouteHref(pathname || (props.us ? "/us" : "/de"), props.query, {
          filter: nextFilter,
          from: null,
          tab: null,
        })
      );
    },
    [pathname, props.query, props.us, push]
  );

  return (
    <SearchBar
      us={props.us}
      inContentGrid={true}
      compactLayout={false}
      filterQuery={filterQuery}
      onFilterChange={handleFilterChange}
      hasSession={Boolean(props.hasSession)}
      initialFilterCount={props.initialFilterCount}
    />
  );
}
