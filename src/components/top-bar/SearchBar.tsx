"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Backdrop from "@mui/material/Backdrop";
import Badge from "@mui/material/Badge";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import TerminalIcon from "@mui/icons-material/Terminal";
import { alpha, type SxProps, type Theme } from "@mui/material/styles";
import { AppFilterIcon, AppClearIcon } from "../generic/Icons";
import { buildRouteHref } from "../generic/routeHref";
import { useThemeModeContext } from "../generic/AppContext";
import { usePendingNavigation } from "../generic/usePendingNavigation";
import FilterQueryChips from "./FilterQueryChips";
import {
  parseQueryString,
  filterValuesToQueryString,
  queryStringToFilterValues,
  flattenFilterToChips,
  flattenASTToFlatFilterValues,
  validateQuery,
  removeChipTokenFromQuery,
  type SerializedFilter,
  type RenderChipToken,
} from "../../lib/filter-query-syntax";
import { parseFilterValues, createDefaultFilterValues } from "../filter/defaults";
import { FORMAT_OPTIONS } from "../filter/constants";
import {
  getAllCommands,
  cleanAST,
  getNodeType,
  rawQueryToPayload,
} from "./search/commandGroups";
import { usePublicSearch } from "./search/usePublicSearch";
import ExpertCommandHelperPanel from "./search/ExpertCommandHelperPanel";
import NormalSearchAutocomplete from "./search/NormalSearchAutocomplete";

export { getNodeType };

type NavigatorWithUserAgentData = Navigator & {
  userAgentData?: {
    platform?: string;
  };
};

interface SearchBarProps {
  us?: boolean;
  autoFocus?: boolean;
  compactLayout?: boolean;
  inContentGrid?: boolean;
  inlinePopper?: boolean;
  onFocus?: (event: SearchFocusEvent, focus: boolean) => void;
  /** Current active filter JSON string (from ?filter= query param) */
  filterQuery?: string | null;
  /** Called when filters change – receives new JSON string or null to clear */
  onFilterChange?: (filter: string | null) => void;
  /** Whether the user has an active session (for Collection filters) */
  hasSession?: boolean;
  initialFilterCount?: number | null;
}

type SearchFocusEvent = React.FocusEvent<HTMLElement> | React.MouseEvent<HTMLElement> | null;

export default function SearchBar(ownProps: Readonly<SearchBarProps>) {
  const themeContext = useThemeModeContext();
  const flavor = themeContext?.designFlavor ?? "mac";
  const { navigationPending, push } = usePendingNavigation();
  const [pattern, setPattern] = useState("");
  const [focused, setFocused] = useState(false);
  const [luckyLoading, setLuckyLoading] = useState(false);

  const [shortcutHint, setShortcutHint] = useState("");
  const compactLayout = Boolean(ownProps.compactLayout);

  useEffect(() => {
    const isTouch = globalThis.matchMedia?.("(pointer: coarse)")?.matches;
    if (compactLayout || isTouch) {
      setShortcutHint("");
      return;
    }
    const platform =
      (navigator as NavigatorWithUserAgentData).userAgentData?.platform ??
      navigator.userAgent ??
      "";
    setShortcutHint(/Mac|iPhone|iPad|iPod/i.test(platform) ? "⌘K" : "⌃K");
  }, [compactLayout]);

  const us = Boolean(ownProps.us);
  const inContentGrid = Boolean(ownProps.inContentGrid);
  const inlinePopper = Boolean(ownProps.inlinePopper);
  const filterQuery = ownProps.filterQuery ?? null;

  // ---------------------------------------------------------------------------
  // Expert mode and filter query state
  // ---------------------------------------------------------------------------
  const [expertValue, setExpertValue] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState("Allgemein & Nummer");
  const expertDismissedRef = useRef(false);
  const editorContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const normalInputRef = useRef<HTMLInputElement>(null);
  const [caretPos, setCaretPos] = useState(0);
  const [liveCount, setLiveCount] = useState<number | null>(null);
  const [liveCountLoading, setLiveCountLoading] = useState(false);
  const [valueSuggestions, setValueSuggestions] = useState<string[]>([]);
  const [valueSuggestionsLoading, setValueSuggestionsLoading] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
  const unmountTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (unmountTimeoutRef.current) clearTimeout(unmountTimeoutRef.current);
      if (focusTimeoutRef.current) clearTimeout(focusTimeoutRef.current);
    };
  }, []);

  const visibleCommands = useMemo(
    () => getAllCommands({ us, hasSession: Boolean(ownProps.hasSession) }),
    [us, ownProps.hasSession]
  );

  const autocompleteData = useMemo(() => {
    if (!focused || !expertValue) {
      return { prefix: "", typedPart: "", suffixPart: "", bestMatch: "", textAfterCaret: "" };
    }

    const textUpToCaret = expertValue.slice(0, caretPos);
    const textAfterCaret = expertValue.slice(caretPos);

    const lastSpaceIdx = textUpToCaret.lastIndexOf(" ");
    const prefix = lastSpaceIdx === -1 ? "" : textUpToCaret.slice(0, lastSpaceIdx + 1);
    const currentWord = lastSpaceIdx === -1 ? textUpToCaret : textUpToCaret.slice(lastSpaceIdx + 1);

    const shouldSuggest =
      textAfterCaret === "" &&
      currentWord.length > 0 &&
      !currentWord.includes(":") &&
      !currentWord.includes('"');

    if (!shouldSuggest) {
      return { prefix, typedPart: currentWord, suffixPart: "", bestMatch: "", textAfterCaret };
    }

    const matches = visibleCommands.filter((cmd) =>
      cmd.toLowerCase().startsWith(currentWord.toLowerCase())
    );

    if (matches.length === 0) {
      return { prefix, typedPart: currentWord, suffixPart: "", bestMatch: "", textAfterCaret };
    }

    matches.sort((a, b) => a.length - b.length);
    const bestMatch = matches[0];
    const suffixPart = bestMatch.slice(currentWord.length);

    return {
      prefix,
      typedPart: currentWord,
      suffixPart,
      bestMatch,
      textAfterCaret,
    };
  }, [focused, expertValue, caretPos, visibleCommands]);

  const filterTokens = useMemo<RenderChipToken[]>(() => {
    if (!filterQuery) return [];
    try {
      const parsed = JSON.parse(filterQuery);
      const filterAST =
        parsed && typeof parsed === "object" && "operator" in parsed && Array.isArray(parsed.operands)
          ? (parsed as SerializedFilter)
          : parseFilterValues(filterQuery);
      return flattenFilterToChips(filterAST);
    } catch {
      return [];
    }
  }, [filterQuery]);

  const [expertModeActive, setExpertModeActive] = useState(() => filterTokens.length > 0);
  const [prevFilterTokens, setPrevFilterTokens] = useState(filterTokens);
  if (filterTokens !== prevFilterTokens) {
    setPrevFilterTokens(filterTokens);
    setExpertModeActive(filterTokens.length > 0);
  }

  const valueAutocompleteContext = useMemo(() => {
    if (!focused || !expertModeActive) return null;

    const textUpToCaret = expertValue.slice(0, caretPos);
    const textAfterCaret = expertValue.slice(caretPos);

    let inQuotes = false;
    let tokenStart = 0;
    for (let i = 0; i < textUpToCaret.length; i++) {
      const ch = textUpToCaret[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (!inQuotes && (ch === " " || ch === "(")) {
        tokenStart = i + 1;
      }
    }

    const currentToken = textUpToCaret.slice(tokenStart);
    const colonIdx = currentToken.indexOf(":");
    if (colonIdx <= 0) return null;

    const rawPrefix = currentToken.slice(0, colonIdx).toLowerCase();
    if (rawPrefix.includes('"')) return null;

    let typedValue = currentToken.slice(colonIdx + 1);
    if (typedValue.startsWith('"')) typedValue = typedValue.slice(1);
    if (typedValue.endsWith('"')) typedValue = typedValue.slice(0, -1);

    type AutocompleteApiSource =
      | "publishers"
      | "series"
      | "genres"
      | "arcs"
      | "apps"
      | "realities"
      | "individuals";

    let source: AutocompleteApiSource | "format" | null = null;
    let isCross = false;

    if (rawPrefix === "v") {
      source = "publishers";
    } else if (rawPrefix === "xv") {
      source = "publishers";
      isCross = true;
    } else if (rawPrefix === "s") {
      source = "series";
    } else if (rawPrefix === "xs") {
      source = "series";
      isCross = true;
    } else if (rawPrefix === "f") {
      source = "format";
    } else if (rawPrefix === "g") {
      source = "genres";
    } else if (rawPrefix === "a") {
      source = "arcs";
    } else if (rawPrefix === "ap") {
      source = "apps";
    } else if (rawPrefix === "r") {
      source = "realities";
    } else if (
      rawPrefix === "cr" ||
      rawPrefix === "w" ||
      rawPrefix === "pe" ||
      rawPrefix === "i" ||
      rawPrefix === "co" ||
      rawPrefix === "le" ||
      rawPrefix === "ed" ||
      rawPrefix === "t"
    ) {
      source = "individuals";
    }

    if (!source) return null;

    return {
      source,
      isCross,
      typedValue,
      tokenStart,
      prefixWithColon: currentToken.slice(0, colonIdx + 1),
      textAfterCaret,
    };
  }, [focused, expertModeActive, expertValue, caretPos]);

  const filterQueryString = useMemo(() => {
    if (!filterQuery) return "";
    try {
      const parsed = JSON.parse(filterQuery);
      return filterValuesToQueryString(parsed);
    } catch {
      return "";
    }
  }, [filterQuery]);

  useEffect(() => {
    if (!focused) {
      setExpertValue(filterQueryString);
      setCaretPos(filterQueryString.length);
    }
  }, [focused, filterQueryString]);

  useEffect(() => {
    expertDismissedRef.current = false;
  }, [filterTokens]);

  const isFilterActive = filterTokens.length > 0 || Boolean(filterQuery);

  // ---------------------------------------------------------------------------
  // Live query-syntax parsing & debounced search
  // ---------------------------------------------------------------------------
  const { tokens: typedTokens, freetext } = useMemo(
    () => parseQueryString(pattern),
    [pattern]
  );

  useEffect(() => {
    if (!pattern.endsWith(" ") || typedTokens.length === 0) return;
    const lastToken = typedTokens[typedTokens.length - 1];
    if (lastToken.kind === "freetext") return;

    let existingAST: SerializedFilter | null = null;
    if (filterQuery) {
      try {
        const parsed = JSON.parse(filterQuery);
        if (parsed && typeof parsed === "object" && "operator" in parsed && Array.isArray(parsed.operands)) {
          existingAST = parsed as SerializedFilter;
        } else {
          existingAST = parseFilterValues(filterQuery);
        }
      } catch {
        existingAST = null;
      }
    }

    const defaultBase = createDefaultFilterValues();
    const baseValues = existingAST ? flattenASTToFlatFilterValues(existingAST, defaultBase) : defaultBase;
    const existingQS = existingAST ? filterValuesToQueryString(existingAST) : "";
    let typedQS = pattern.trim();
    if (freetext) {
      const freetextParts = freetext.split(/\s+/).filter(Boolean);
      for (const part of freetextParts) {
        const escaped = part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        typedQS = typedQS
          .replace(new RegExp(`(^|\\s)${escaped}(?=\\s|$)`), "$1")
          .trim();
      }
    }
    const combinedQS = (existingQS ? existingQS + " " : "") + typedQS;

    const { values: updatedValues } = queryStringToFilterValues(combinedQS, baseValues);
    const payload = cleanAST(updatedValues, us);
    ownProps.onFilterChange?.(payload ? JSON.stringify(payload) : null);

    setPattern(freetext ? freetext + " " : "");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pattern]);

  const { shortQuery, resolvedOptions, resolvedLoading, resolvedError } = usePublicSearch(
    freetext,
    us
  );

  const scheduleExpertInputFocus = useCallback((selectionStart?: number, selectionEnd?: number) => {
    if (focusTimeoutRef.current) clearTimeout(focusTimeoutRef.current);
    focusTimeoutRef.current = setTimeout(() => {
      const inputEl = inputRef.current;
      if (inputEl) {
        inputEl.focus();
        const start = selectionStart ?? inputEl.value.length;
        const end = selectionEnd ?? start;
        inputEl.setSelectionRange(start, end);
      }
    }, 50);
  }, []);

  const handleNormalFocus = useCallback(
    (e: SearchFocusEvent, isFocused: boolean) => {
      setFocused(isFocused);
      ownProps.onFocus?.(e, isFocused);
    },
    [ownProps]
  );

  const closeNormalSearch = useCallback(
    (e: SearchFocusEvent) => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      handleNormalFocus(e, false);
      setPattern("");
    },
    [handleNormalFocus]
  );

  const activateExpertMode = useCallback(() => {
    if (unmountTimeoutRef.current) {
      clearTimeout(unmountTimeoutRef.current);
      unmountTimeoutRef.current = null;
    }
    setExpertModeActive(true);
    setFocused(true);
    expertDismissedRef.current = false;
    setExpertValue(filterQueryString);
    scheduleExpertInputFocus();
  }, [filterQueryString, scheduleExpertInputFocus]);

  const exitExpertMode = useCallback(
    (keepActive?: boolean) => {
      setFocused((wasFocused) => {
        if (!wasFocused) return false;

        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }

        if (unmountTimeoutRef.current) {
          clearTimeout(unmountTimeoutRef.current);
          unmountTimeoutRef.current = null;
        }

        const nextActive = keepActive ?? filterTokens.length > 0;
        if (!nextActive) {
          unmountTimeoutRef.current = setTimeout(() => {
            setExpertModeActive(false);
            unmountTimeoutRef.current = null;
          }, 250);
        } else {
          setExpertModeActive(true);
        }

        expertDismissedRef.current = true;
        return false;
      });
    },
    [filterTokens]
  );

  const handleExpertCommit = useCallback(
    (rawQuery: string) => {
      const validation = validateQuery(rawQuery);
      if (!validation.valid) {
        setValidationError(validation.error);
        return;
      }
      const { tokens, freetext: rawFreetext } = parseQueryString(rawQuery);
      if (rawFreetext.trim().length > 0 && tokens.length > 0) {
        setValidationError(`Unbekannter Begriff oder fehlender Präfix: "${rawFreetext.trim()}"`);
        return;
      }
      setValidationError(null);
      const payload = rawQueryToPayload(rawQuery, us);
      ownProps.onFilterChange?.(payload);
      const hasContent = rawQuery.trim().length > 0;
      exitExpertMode(hasContent);
    },
    [us, ownProps, exitExpertMode]
  );

  const handleExpertAbort = useCallback(() => {
    setValidationError(null);
    setExpertValue(filterQueryString);
    exitExpertMode();
  }, [filterQueryString, exitExpertMode]);

  const handleInsertCommand = useCallback(
    (cmd: string) => {
      setValidationError(null);
      setExpertValue((prev) => {
        const needsLeadingSpace = prev.length > 0 && !prev.endsWith(" ");
        const trailingSpace = cmd.endsWith(":") || cmd === "*" ? "" : " ";
        const nextVal = `${prev}${needsLeadingSpace ? " " : ""}${cmd}${trailingSpace}`;
        setCaretPos(nextVal.length);
        scheduleExpertInputFocus(nextVal.length, nextVal.length);
        return nextVal;
      });
    },
    [scheduleExpertInputFocus]
  );

  useEffect(() => {
    if (!focused) return;
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleExpertAbort();
      }
    };
    document.addEventListener("keydown", handleGlobalKeyDown);
    return () => document.removeEventListener("keydown", handleGlobalKeyDown);
  }, [focused, handleExpertAbort]);

  useEffect(() => {
    if (!valueAutocompleteContext) {
      setValueSuggestions([]);
      setValueSuggestionsLoading(false);
      setActiveSuggestionIndex(-1);
      return;
    }

    const { source, isCross, typedValue } = valueAutocompleteContext;

    if (source === "format") {
      const needle = typedValue.toLowerCase();
      const filtered = FORMAT_OPTIONS.map((opt) => opt.name)
        .filter((name) => !needle || name.toLowerCase().includes(needle))
        .slice(0, 12);
      setValueSuggestions(filtered);
      setValueSuggestionsLoading(false);
      setActiveSuggestionIndex(-1);
      return;
    }

    const controller = new AbortController();
    setValueSuggestionsLoading(true);
    const timer = setTimeout(async () => {
      try {
        const variables: Record<string, unknown> = { pattern: typedValue };
        if (source === "publishers") {
          variables.us = isCross ? !us : us;
        } else if (source === "series") {
          variables.publisher = { us: isCross ? !us : us };
        }

        const response = await fetch("/api/public-autocomplete", {
          method: "POST",
          cache: "no-store",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source,
            variables,
            offset: 0,
            limit: 12,
          }),
        });

        if (!response.ok) {
          setValueSuggestions([]);
          return;
        }

        const data = (await response.json()) as {
          items?: Array<{ name?: string; title?: string }>;
        };
        const items = Array.isArray(data.items) ? data.items : [];
        const unique = new Set<string>();
        for (const item of items) {
          const val = (item.name ?? item.title ?? "").trim();
          if (val) unique.add(val);
        }
        setValueSuggestions(Array.from(unique));
        setActiveSuggestionIndex(-1);
      } catch (err) {
        if ((err as Error)?.name !== "AbortError") {
          setValueSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setValueSuggestionsLoading(false);
        }
      }
    }, 250);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [valueAutocompleteContext, us]);

  useEffect(() => {
    if (!focused || !expertModeActive || expertValue.trim().length === 0) {
      setLiveCount(null);
      setLiveCountLoading(false);
      return;
    }

    const validation = validateQuery(expertValue);
    if (!validation.valid) {
      setLiveCount(null);
      setLiveCountLoading(false);
      return;
    }

    const { tokens, freetext: rawFreetext } = parseQueryString(expertValue);
    if (tokens.length === 0 || (rawFreetext.trim().length > 0 && tokens.length > 0)) {
      setLiveCount(null);
      setLiveCountLoading(false);
      return;
    }

    const payload = rawQueryToPayload(expertValue, us);
    if (!payload) {
      setLiveCount(null);
      setLiveCountLoading(false);
      return;
    }

    const controller = new AbortController();
    setLiveCountLoading(true);
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/public-filter-count", {
          method: "POST",
          cache: "no-store",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filter: payload }),
        });

        if (!response.ok) {
          setLiveCount(null);
          return;
        }

        const data = (await response.json()) as { count?: number | null };
        setLiveCount(typeof data.count === "number" ? data.count : null);
      } catch (err) {
        if ((err as Error)?.name !== "AbortError") {
          setLiveCount(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLiveCountLoading(false);
        }
      }
    }, 300);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [focused, expertModeActive, expertValue, us]);

  const handleSelectSuggestion = useCallback(
    (suggestion: string) => {
      if (!valueAutocompleteContext) return;
      const { tokenStart, prefixWithColon, textAfterCaret } = valueAutocompleteContext;
      const formattedValue = /\s/.test(suggestion) ? `"${suggestion}"` : suggestion;
      const replacement = `${prefixWithColon}${formattedValue}`;
      const cleanAfter = textAfterCaret.startsWith('"')
        ? textAfterCaret.slice(1)
        : textAfterCaret;
      const needsSpace = cleanAfter === "" || !cleanAfter.startsWith(" ");
      const nextVal =
        expertValue.slice(0, tokenStart) +
        replacement +
        (needsSpace ? " " : "") +
        cleanAfter;
      const nextCaret = tokenStart + replacement.length + (needsSpace ? 1 : 0);

      setExpertValue(nextVal);
      setCaretPos(nextCaret);
      setValidationError(null);
      setActiveSuggestionIndex(-1);
      setValueSuggestions([]);
      scheduleExpertInputFocus(nextCaret, nextCaret);
    },
    [valueAutocompleteContext, expertValue, scheduleExpertInputFocus]
  );

  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key?.toLowerCase() === "k") {
        const target = e.target as HTMLElement | null;
        const isOwnInput =
          target === normalInputRef.current || target === inputRef.current;
        if (
          !isOwnInput &&
          target &&
          (target.matches("input, textarea, select, [contenteditable='true']") ||
            target.isContentEditable)
        ) {
          return;
        }
        const targetEl = inputRef.current ?? normalInputRef.current;
        if (targetEl && targetEl.offsetParent !== null && !targetEl.closest('[aria-hidden="true"]')) {
          e.preventDefault();
          activateExpertMode();
        }
      }
    };
    globalThis.window?.addEventListener("keydown", handleShortcut);
    return () => globalThis.window?.removeEventListener("keydown", handleShortcut);
  }, [activateExpertMode]);

  useEffect(() => {
    if (ownProps.autoFocus) {
      const timeout = globalThis.setTimeout(() => {
        const targetEl = inputRef.current ?? normalInputRef.current;
        if (targetEl) {
          targetEl.focus();
        }
      }, 150);
      return () => globalThis.clearTimeout(timeout);
    }
  }, [ownProps.autoFocus]);

  const handleBackdropClick = useCallback(() => {
    if (expertModeActive) {
      handleExpertAbort();
    } else {
      closeNormalSearch(null);
    }
  }, [expertModeActive, handleExpertAbort, closeNormalSearch]);

  const handleRemoveToken = useCallback(
    (idx: number) => {
      const raw = removeChipTokenFromQuery(filterTokens, idx);
      const validation = validateQuery(raw);
      if (validation.valid) {
        const payload = rawQueryToPayload(raw, us);
        ownProps.onFilterChange?.(payload);
        setValidationError(null);
      } else {
        setExpertValue(raw);
        setCaretPos(raw.length);
        setFocused(true);
        setValidationError(validation.error);
        scheduleExpertInputFocus(raw.length, raw.length);
      }
    },
    [filterTokens, us, ownProps, scheduleExpertInputFocus]
  );

  const handleClickToken = useCallback(
    (idx: number) => {
      const token = filterTokens[idx];
      if (!token) return;

      if (unmountTimeoutRef.current) {
        clearTimeout(unmountTimeoutRef.current);
        unmountTimeoutRef.current = null;
      }
      expertDismissedRef.current = false;
      setExpertModeActive(true);

      const rawQuery = filterQueryString;
      setExpertValue(rawQuery);
      setCaretPos(rawQuery.length);
      setFocused(true);

      const pos = rawQuery.indexOf(token.raw);
      if (pos !== -1) {
        const end = pos + token.raw.length;
        setCaretPos(end);
        scheduleExpertInputFocus(pos, end);
      } else {
        scheduleExpertInputFocus(rawQuery.length, rawQuery.length);
      }
    },
    [filterTokens, filterQueryString, scheduleExpertInputFocus]
  );

  const handleEditorBlur = useCallback(
    (e: React.FocusEvent<HTMLInputElement>) => {
      ownProps.onFocus?.(e, false);
      setTimeout(() => {
        if (!editorContainerRef.current) return;
        if (!editorContainerRef.current.contains(document.activeElement)) {
          if (expertValue.trim() === filterQueryString.trim()) {
            handleExpertAbort();
          }
        }
      }, 100);
    },
    [ownProps, expertValue, filterQueryString, handleExpertAbort]
  );

  const handleEditorFocus = useCallback(() => {
    setFocused(true);
    ownProps.onFocus?.(null, true);
  }, [ownProps]);

  const handleResetAll = useCallback(() => {
    ownProps.onFilterChange?.(null);
    setValidationError(null);
    setExpertValue("");
    setCaretPos(0);
    exitExpertMode(false);
  }, [ownProps, exitExpertMode]);

  const expertBoxSx = useMemo<SxProps<Theme>>(
    () => (theme: Theme) => ({
      position: compactLayout ? "relative" : ("absolute" as const),
      top: 0,
      left: 0,
      right: 0,
      borderRadius: focused ? "20px" : "9999px",
      border: focused || validationError ? "1.5px solid" : "1px solid",
      borderColor: validationError
        ? theme.palette.error.main
        : focused
          ? theme.palette.primary.main
          : isFilterActive
            ? alpha(theme.palette.primary.main, 0.7)
            : "rgba(0, 0, 0, 0.16)",
      bgcolor: "#ffffff",
      color: "var(--mui-palette-text-primary)",
      px: 2,
      pt: inContentGrid ? "10px" : focused ? "7px" : "6px",
      pb: inContentGrid && !focused ? "10px" : "6px",
      display: "flex",
      flexDirection: "column" as const,
      gap: 0.75,
      boxShadow: validationError
        ? `0 0 0 3px ${alpha(theme.palette.error.main, 0.18)}, 0 12px 32px ${alpha(theme.palette.common.black, 0.16)}`
        : focused
          ? `0 12px 32px ${alpha(theme.palette.common.black, 0.16)}`
          : "0 2px 10px rgba(0, 0, 0, 0.06)",
      transition: "box-shadow 200ms, border-color 180ms ease",
      cursor: "text",
      transform: "none",
      "& input::placeholder": {
        color: "var(--shortbox-search-placeholder)",
        opacity: 1,
      },
      "&:hover": {
        borderColor: validationError
          ? theme.palette.error.main
          : focused
            ? theme.palette.secondary.main
            : isFilterActive
              ? alpha(theme.palette.primary.main, 0.6)
              : "rgba(0,0,0,0.32)",
      },
      ...theme.applyStyles("dark", {
        bgcolor: "#1a1d24",
        color: "#e8eaed",
        borderColor: validationError
          ? theme.palette.error.main
          : focused
            ? theme.palette.primary.main
            : isFilterActive
              ? alpha(theme.palette.primary.main, 0.75)
              : "rgba(255, 255, 255, 0.2)",
        boxShadow: validationError
          ? `0 0 0 3px ${alpha(theme.palette.error.main, 0.22)}, 0 16px 40px ${alpha(theme.palette.common.black, 0.55)}`
          : focused
            ? `0 16px 40px ${alpha(theme.palette.common.black, 0.55)}`
            : "0 2px 10px rgba(0, 0, 0, 0.3)",
        "&:hover": {
          borderColor: validationError
            ? theme.palette.error.main
            : focused
              ? theme.palette.secondary.main
              : isFilterActive
                ? alpha("#e5e7eb", 0.75)
                : alpha(theme.palette.common.white, 0.55),
        },
      }),
    }),
    [compactLayout, focused, inContentGrid, validationError, isFilterActive]
  );

  const handleSearchSubmit = useCallback(async () => {
    if (expertModeActive && expertValue.trim().length > 0) {
      handleExpertCommit(expertValue);
      return;
    }
    const trimmed = pattern.trim();
    if (trimmed.length > 0) {
      const payload = rawQueryToPayload(trimmed, us);
      if (payload && ownProps.onFilterChange) {
        ownProps.onFilterChange(payload);
        return;
      }
      if (resolvedOptions[0]?.url) {
        push(resolvedOptions[0].url);
        return;
      }
    }
    if (filterTokens.length > 0 && ownProps.onFilterChange) {
      ownProps.onFilterChange(filterQuery);
      return;
    }
    setLuckyLoading(true);
    try {
      const response = await fetch(`/api/public-random-issue?us=${us ? "true" : "false"}`, {
        cache: "no-store",
      });
      const data = (await response.json()) as { url?: string | null };
      if (data?.url) {
        push(data.url);
      }
    } finally {
      setLuckyLoading(false);
    }
  }, [
    expertModeActive,
    expertValue,
    filterQuery,
    filterTokens.length,
    handleExpertCommit,
    ownProps,
    pattern,
    push,
    resolvedOptions,
    us,
  ]);

  return (
    <Box sx={{ width: "100%" }}>
      {inContentGrid || !expertModeActive ? null : (
        <Backdrop
          open={focused}
          onClick={handleBackdropClick}
          sx={(theme) => ({
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: -1,
            backgroundColor: alpha(theme.palette.common.black, 0.36),
            backdropFilter: "blur(1.5px)",
            ...theme.applyStyles("dark", {
              backgroundColor: alpha(theme.palette.common.black, 0.58),
            }),
          })}
        />
      )}

      <Box sx={{ display: "flex", alignItems: "center", gap: inContentGrid ? 1 : 0.5, width: "100%" }}>
        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            position: "relative",
            height: compactLayout ? "auto" : inContentGrid ? "48px" : "40px",
            zIndex: (t) => t.zIndex.appBar + 2,
            "--shortbox-search-bg": "#ffffff",
            "--shortbox-search-color": "#111111",
            "--shortbox-search-placeholder": "rgba(0, 0, 0, 0.45)",
            "--shortbox-search-border": inContentGrid ? "rgba(0, 0, 0, 0.14)" : "rgba(0, 0, 0, 0.30)",
            "--shortbox-search-border-hover": inContentGrid ? "rgba(0, 0, 0, 0.28)" : "rgba(0, 0, 0, 0.45)",
            '[data-theme="dark"] &': {
              "--shortbox-search-bg": inContentGrid ? "rgba(255, 255, 255, 0.08)" : "rgba(255, 255, 255, 0.16)",
              "--shortbox-search-color": "#ffffff",
              "--shortbox-search-placeholder": "rgba(255, 255, 255, 0.6)",
              "--shortbox-search-border": inContentGrid ? "rgba(255, 255, 255, 0.18)" : "rgba(255, 255, 255, 0.35)",
              "--shortbox-search-border-hover": inContentGrid ? "rgba(255, 255, 255, 0.35)" : "rgba(255, 255, 255, 0.55)",
            },
          }}
        >
          {expertModeActive ? (
            <Box sx={expertBoxSx} ref={editorContainerRef}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                <Box
                  sx={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center" }}
                  onMouseDown={(e) => {
                    const target = e.target as HTMLElement;
                    if (!target.closest("input, button, [role='button']")) {
                      e.preventDefault();
                      setFocused(true);
                      scheduleExpertInputFocus();
                    }
                  }}
                >
                  {focused ? (
                    <Box sx={{ position: "relative", flex: 1, minWidth: 0, display: "flex", alignItems: "center" }}>
                      {autocompleteData.suffixPart && autocompleteData.textAfterCaret === "" && (
                        <Box
                          sx={{
                            position: "absolute",
                            top: 0,
                            left: 0,
                            right: 0,
                            pointerEvents: "none",
                            fontSize: "0.93rem",
                            fontWeight: 500,
                            fontFamily: "inherit",
                            lineHeight: 1.5,
                            whiteSpace: "pre",
                            overflow: "hidden",
                            color: "transparent",
                            padding: 0,
                            margin: 0,
                          }}
                        >
                          {autocompleteData.prefix + autocompleteData.typedPart}
                          <span style={{ color: "rgba(128, 128, 128, 0.65)" }}>
                            {autocompleteData.suffixPart}
                          </span>
                        </Box>
                      )}
                      <input
                        ref={inputRef}
                        data-expert-input="true"
                        value={expertValue}
                        onChange={(e) => {
                          setExpertValue(e.target.value);
                          setValidationError(null);
                          setCaretPos(e.target.selectionStart ?? e.target.value.length);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "ArrowDown" && valueSuggestions.length > 0) {
                            e.preventDefault();
                            setActiveSuggestionIndex(
                              (prev) => (prev + 1) % valueSuggestions.length
                            );
                          } else if (e.key === "ArrowUp" && valueSuggestions.length > 0) {
                            e.preventDefault();
                            setActiveSuggestionIndex((prev) =>
                              prev <= 0 ? valueSuggestions.length - 1 : prev - 1
                            );
                          } else if (e.key === "Enter") {
                            e.preventDefault();
                            if (
                              valueSuggestions.length > 0 &&
                              activeSuggestionIndex >= 0 &&
                              activeSuggestionIndex < valueSuggestions.length
                            ) {
                              handleSelectSuggestion(valueSuggestions[activeSuggestionIndex]);
                            } else {
                              handleExpertCommit(expertValue);
                            }
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            handleExpertAbort();
                          } else if (
                            e.key === "Tab" ||
                            (e.key === "ArrowRight" && autocompleteData.textAfterCaret === "")
                          ) {
                            if (e.key === "Tab" && valueSuggestions.length > 0) {
                              e.preventDefault();
                              const idx =
                                activeSuggestionIndex >= 0 &&
                                activeSuggestionIndex < valueSuggestions.length
                                  ? activeSuggestionIndex
                                  : 0;
                              handleSelectSuggestion(valueSuggestions[idx]);
                            } else if (autocompleteData.suffixPart) {
                              e.preventDefault();
                              const newValue =
                                autocompleteData.prefix +
                                autocompleteData.bestMatch +
                                autocompleteData.textAfterCaret;
                              setExpertValue(newValue);
                              const newCaretPos =
                                autocompleteData.prefix.length +
                                autocompleteData.bestMatch.length;
                              setCaretPos(newCaretPos);
                              scheduleExpertInputFocus(newCaretPos, newCaretPos);
                            }
                          }
                        }}
                        onSelect={(e) => {
                          const target = e.target as HTMLInputElement;
                          setCaretPos(target.selectionStart ?? target.value.length);
                        }}
                        onFocus={handleEditorFocus}
                        onBlur={handleEditorBlur}
                        placeholder="Suchen"
                        style={{
                          border: "none",
                          outline: "none",
                          background: "transparent",
                          fontSize: "0.93rem",
                          fontWeight: 500,
                          fontFamily: "inherit",
                          color: "var(--shortbox-search-color)",
                          width: "100%",
                          padding: 0,
                          margin: 0,
                          lineHeight: 1.5,
                          cursor: "text",
                          position: "relative",
                          zIndex: 2,
                        }}
                      />
                    </Box>
                  ) : (
                    <FilterQueryChips
                      tokens={filterTokens}
                      onRemoveToken={handleRemoveToken}
                      onClickToken={handleClickToken}
                      onResetAll={handleResetAll}
                      maxVisible={compactLayout ? 1 : 2}
                    />
                  )}
                </Box>

                <Box sx={{ display: "flex", alignItems: "center", gap: 0.25, flexShrink: 0 }}>
                  {(expertValue.trim().length > 0 || filterTokens.length > 0) && (
                    <IconButton
                      size="small"
                      aria-label="Filter zurücksetzen"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleResetAll}
                      sx={{
                        color: "error.main",
                        p: 0.3,
                        opacity: 0.75,
                        "&:hover": { opacity: 1 },
                      }}
                    >
                      <AppClearIcon flavor={flavor} sx={{ fontSize: 15 }} />
                    </IconButton>
                  )}
                  <Tooltip title="Expert-Modus · ESC zum Beenden" describeChild>
                    <Box
                      sx={{
                        color: focused ? "secondary.main" : "primary.main",
                        display: "flex",
                        alignItems: "center",
                        px: 0.4,
                        opacity: 0.9,
                      }}
                    >
                      <TerminalIcon sx={{ fontSize: 18 }} />
                    </Box>
                  </Tooltip>
                </Box>
              </Box>

              <ExpertCommandHelperPanel
                focused={focused}
                validationError={validationError}
                activeCategory={activeCategory}
                onSelectCategory={setActiveCategory}
                onInsertCommand={handleInsertCommand}
                us={us}
                hasSession={Boolean(ownProps.hasSession)}
                liveCount={liveCount}
                liveCountLoading={liveCountLoading}
                valueSuggestions={valueSuggestions}
                valueSuggestionsLoading={valueSuggestionsLoading}
                activeSuggestionIndex={activeSuggestionIndex}
                onSelectSuggestion={handleSelectSuggestion}
              />
            </Box>
          ) : (
            <NormalSearchAutocomplete
              inputRef={normalInputRef}
              focused={focused}
              compactLayout={compactLayout}
              inContentGrid={inContentGrid}
              inlinePopper={inlinePopper}
              autoFocus={Boolean(ownProps.autoFocus)}
              shortcutHint={shortcutHint}
              flavor={flavor}
              pattern={pattern}
              shortQuery={shortQuery}
              resolvedOptions={resolvedOptions}
              resolvedLoading={resolvedLoading}
              resolvedError={resolvedError}
              navigationPending={navigationPending}
              isFilterActive={isFilterActive}
              filterTokens={filterTokens}
              onPatternChange={setPattern}
              onActivateExpertMode={activateExpertMode}
              onSelectNode={(node) => {
                if (!node.url) return;
                if (document.activeElement instanceof HTMLElement) {
                  document.activeElement.blur();
                }
                handleNormalFocus(null, false);
                setPattern(node.label || "");
                push(node.url);
              }}
              onCloseNormalSearch={() => closeNormalSearch(null)}
              onNormalFocus={(e, isFocused) => {
                if (isFocused && filterTokens.length > 0 && !expertDismissedRef.current) {
                  activateExpertMode();
                  return;
                }
                handleNormalFocus(e, isFocused);
              }}
              onRemoveToken={handleRemoveToken}
              onClickToken={handleClickToken}
              onResetAll={handleResetAll}
              onSubmit={handleSearchSubmit}
            />
          )}
        </Box>

        {!compactLayout && !inContentGrid && ownProps.onFilterChange && (
          <Tooltip title={isFilterActive ? "Filter bearbeiten" : "Filter öffnen"} describeChild>
            <Box sx={{ display: "inline-flex", alignItems: "center", flexShrink: 0 }}>
              <Badge
                color="secondary"
                overlap="circular"
                showZero={false}
                badgeContent={filterTokens.length || undefined}
                invisible={!isFilterActive}
                slotProps={{
                  badge: {
                    sx: { fontSize: "0.62rem", minWidth: 17, height: 17, px: 0.45 },
                  },
                }}
              >
                <IconButton
                  size="small"
                  color={isFilterActive ? "primary" : "inherit"}
                  aria-label="Filter öffnen"
                  onClick={() => {
                    const fromPath =
                      typeof window !== "undefined" ? window.location.pathname : us ? "/us" : "/de";
                    push(
                      buildRouteHref(us ? "/filter/us" : "/filter/de", null, {
                        filter: filterQuery,
                        from: fromPath,
                      })
                    );
                  }}
                  sx={(theme) => ({
                    color: isFilterActive
                      ? theme.palette.secondary.main
                      : "var(--shortbox-search-placeholder)",
                    "&:hover": {
                      backgroundColor: "rgba(0, 0, 0, 0.05)",
                    },
                    ...theme.applyStyles("dark", {
                      "&:hover": {
                        backgroundColor: "rgba(255, 255, 255, 0.08)",
                      },
                    }),
                  })}
                >
                  <AppFilterIcon flavor={flavor} active={Boolean(isFilterActive)} sx={{ fontSize: 20 }} />
                </IconButton>
              </Badge>
            </Box>
          </Tooltip>
        )}
      </Box>

      {inContentGrid ? (
        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "center",
            gap: 1.5,
            mt: 2.5,
          }}
        >
          <Button
            variant="contained"
            disableElevation
            disabled={luckyLoading || navigationPending}
            onClick={handleSearchSubmit}
            sx={{
              borderRadius: "20px",
              px: 3,
              py: 0.9,
              textTransform: "none",
              fontWeight: 600,
            }}
          >
            {(expertModeActive
              ? expertValue.trim().length > 0
              : pattern.trim().length > 0 || filterTokens.length > 0)
              ? "Suchen"
              : "Auf gut Glück"}
          </Button>

          <Button
            variant="text"
            disabled={navigationPending}
            onClick={() => {
              if (!compactLayout && typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("shortbox:open-drawer"));
              }
              push(buildRouteHref(us ? "/us" : "/de", null, { browse: "1" }));
            }}
            sx={(theme) => ({
              borderRadius: "9999px",
              px: 2.75,
              py: 0.9,
              textTransform: "none",
              fontWeight: 500,
              color: "text.primary",
              backgroundColor: "#f1f3f4",
              "&:hover": {
                backgroundColor: "#e8eaed",
              },
              ...theme.applyStyles("dark", {
                backgroundColor: "rgba(255, 255, 255, 0.08)",
                "&:hover": {
                  backgroundColor: "rgba(255, 255, 255, 0.14)",
                },
              }),
            })}
          >
            Stöbern
          </Button>

          <Button
            variant="text"
            disabled={navigationPending}
            onClick={() => {
              push(
                buildRouteHref(us ? "/filter/us" : "/filter/de", null, {
                  filter: filterQuery,
                  from: us ? "/us" : "/de",
                })
              );
            }}
            sx={(theme) => ({
              borderRadius: "9999px",
              px: 2.75,
              py: 0.9,
              textTransform: "none",
              fontWeight: 500,
              color: "text.primary",
              backgroundColor: "#f1f3f4",
              "&:hover": {
                backgroundColor: "#e8eaed",
              },
              ...theme.applyStyles("dark", {
                backgroundColor: "rgba(255, 255, 255, 0.08)",
                "&:hover": {
                  backgroundColor: "rgba(255, 255, 255, 0.14)",
                },
              }),
            })}
          >
            Erweiterte Suche
          </Button>
        </Box>
      ) : null}
    </Box>
  );
}
