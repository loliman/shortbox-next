"use client";

import React from "react";
import Paper from "@mui/material/Paper";
import Box from "@mui/material/Box";
import { expanded } from "./expanded";
import type { ItemLike, QueryParams } from "./expanded";
import type { ContainsTitleSlotComponent } from "../slotTypes";

interface ContainsSimpleItemProps<TItem extends ItemLike = ItemLike> {
  item: TItem;
  query?: QueryParams;
  itemTitle: ContainsTitleSlotComponent<TItem>;
  us?: boolean;
  [key: string]: unknown;
}

export function ContainsSimpleItem<TItem extends ItemLike = ItemLike>(
  props: Readonly<ContainsSimpleItemProps<TItem>>
) {
  const ItemTitle = props.itemTitle;
  const isHighlighted = expanded(props.item, props.query);

  return (
    <Paper
      elevation={1}
      sx={(theme) => ({
        position: "relative",
        width: "auto",
        maxWidth: "100%",
        mb: 1,
        border: "1px solid",
        borderColor: isHighlighted
          ? "rgba(124, 130, 139, 0.36)"
          : (theme.vars?.palette.divider ?? theme.palette.divider),
        background: isHighlighted
          ? "linear-gradient(90deg, rgba(185, 191, 201, 0.15) 0%, rgba(255,255,255,1) 36%)"
          : "#ffffff",
        overflow: "hidden",
        boxShadow: isHighlighted
          ? "0 10px 24px -16px rgba(150, 156, 166, 0.42), 0 0 0 1px rgba(168, 174, 184, 0.26) inset"
          : theme.shadows[1],
        transform: isHighlighted ? "translateY(-1px)" : "none",
        transition: "box-shadow 180ms ease, transform 180ms ease, border-color 180ms ease",
        "&::after": isHighlighted
          ? {
              content: '""',
              position: "absolute",
              left: 0,
              top: 0,
              bottom: 0,
              width: 4,
              backgroundColor: "rgba(138, 144, 154, 0.9)",
              zIndex: 2,
              ...theme.applyStyles("dark", {
                backgroundColor: "rgba(202, 208, 217, 0.95)",
              }),
            }
          : undefined,
        ...theme.applyStyles("dark", {
          borderColor: isHighlighted
            ? "rgba(198, 204, 214, 0.52)"
            : (theme.vars?.palette.divider ?? theme.palette.divider),
          background: isHighlighted
            ? "linear-gradient(90deg, rgba(188, 196, 210, 0.16) 0%, rgba(22,27,34,1) 36%)"
            : "#161b22",
          boxShadow: isHighlighted
            ? "0 10px 28px -18px rgba(180, 188, 202, 0.7), 0 0 0 1px rgba(188, 196, 210, 0.42) inset"
            : theme.shadows[1],
        }),
      })}
    >
      <Box sx={{ px: 2, py: 1.25, width: "100%" }}>
        <ItemTitle {...props} query={props.query} item={props.item} us={props.us} simple />
      </Box>
    </Paper>
  );
}
