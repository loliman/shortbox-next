import { alpha, type Theme } from "@mui/material/styles";
import {
  queryStringToFilterValues,
  type SerializedFilter,
} from "../../../lib/filter-query-syntax";
import { createDefaultFilterValues } from "../../filter/defaults";
import { serializeFilterValues } from "../../filter/serialize";
import type { FilterValues } from "../../../types/filter";

export type SearchNode = {
  type?: string | null;
  label?: string | null;
  url?: string | null;
};

export interface CommandGroup {
  category: string;
  items: Array<[string, string, string]>;
}

export const COMMAND_GROUPS: CommandGroup[] = [
  {
    category: "Allgemein & Nummer",
    items: [
      ["v:", "Verlag", "v:Panini"],
      ["s:", "Serie", "s:Spider-Man"],
      ["f:", "Format", "f:Heft"],
      ["j:", "Jahr", "j:2020"],
      ["n:", "Nummer", "n:5"],
      ["mit-varianten", "Mit Varianten", "mit-varianten"],
      ["g:", "Genre", "g:Action"],
      ["p:", "Person / Creator", "p:Kirby"],
    ],
  },
  {
    category: "Logik & Wildcards",
    items: [
      ["AND", "Logisches UND", "v:Panini AND f:Heft"],
      ["OR", "Logisches ODER", "v:Panini OR v:Condor"],
      ["*", "Wildcard / UND-Suche", "p:*Panini*"],
    ],
  },
  {
    category: "Mitwirkende",
    items: [
      ["w:", "Autor / Writer", "w:Lee"],
      ["pe:", "Zeichner / Penciler", "pe:Kirby"],
      ["i:", "Inker", "i:Thibert"],
      ["co:", "Kolorist / Colorist", "co:Martin"],
      ["le:", "Letterer", "le:Rosen"],
      ["ed:", "Editor", "ed:Thomas"],
      ["t:", "Übersetzer / Translator", "t:Szatmary"],
    ],
  },
  {
    category: "Inhalt",
    items: [
      ["a:", "Event / Story Arc", "a:Spider-Verse"],
      ["ap:", "Auftritt / Appearance", "ap:Spider-Man"],
      ["r:", "Realität / Reality", "r:Earth-616"],
      ["erstdruck", "Erstveröffentlichung", "erstdruck"],
      ["nachdruck", "Reiner Nachdruck", "nachdruck"],
      ["exklusiv", "Exklusiver Inhalt", "exklusiv"],
      ["einzeln-erschienen", "Einzige Veröffentlichung", "einzeln-erschienen"],
      ["sonst-nur-tb", "Sonst nur in Taschenbuch", "sonst-nur-tb"],
      ["nur-taschenbuch", "Nur in Taschenbuch", "nur-taschenbuch"],
      ["nur-einmal-deutsch", "Nur 1x dt. erschienen", "nur-einmal-deutsch"],
      ["nicht-deutsch", "Nicht dt. erschienen", "nicht-deutsch"],
      ["inhalt-und", "Inhalts-Verknüpfung: UND", "inhalt-und"],
    ],
  },
  {
    category: "Sammlung & Admin",
    items: [
      ["gesammelt", "Gesammelt", "gesammelt"],
      ["nicht-gesammelt", "Nicht gesammelt", "nicht-gesammelt"],
      ["nicht-gesammelt-ohne-varianten", "Ungesammelt (ohne Variants)", "nicht-gesammelt-ohne-varianten"],
      ["benötigt-regeln", "Benötigt (5-Säulen-Regel)", "benötigt-regeln"],
      ["benötigt", "Benötigte Ausgaben", "benötigt"],
      ["benötigte-de-comics-2024", "Benötigte deutsche Comics (bis 2024)", "benötigte-de-comics-2024"],
      ["mehrfach-gesammelt", "Mehrfach gesammelt", "mehrfach-gesammelt"],
      ["unvollständige-serien", "Unvollständige Serien", "unvollständige-serien"],
      ["fehlende-erstausgaben", "Fehlende Erstausgaben", "fehlende-erstausgaben"],
      ["fehlende-verlagserstausgaben", "Fehlende Verlagserstausgaben", "fehlende-verlagserstausgaben"],
      ["ungesammeltes-us-material", "Ungesammeltes US-Material", "ungesammeltes-us-material"],
      ["mehrfach-vorhanden", "Doppelt/Dreifach gesammelt", "mehrfach-vorhanden"],
      ["mehrfach-vorhanden-verlag", "Verlagsintern doppelt", "mehrfach-vorhanden-verlag"],
      ["us-material-neu", "US-Material ab 2025", "us-material-neu"],
      ["verkaufsliste", "Verkaufsliste", "verkaufsliste"],
      ["ohne-comicguide", "Ohne Comicguide ID", "ohne-comicguide"],
      ["ohne-stories", "Ohne Stories", "ohne-stories"],
      ["erstes-des-monats", "Am 01. des Monats", "erstes-des-monats"],
    ],
  },
  {
    category: "Cross-Scope",
    items: [
      ["xv:", "Cross-Verlag", "xv:Marvel"],
      ["xs:", "Cross-Serie", "xs:Avengers"],
      ["xn:", "Cross-Nummer", "xn:10"],
      ["xvol:", "Cross-Volume", "xvol:1"],
      ["xyear:", "Cross-Startjahr", "xyear:1963"],
      ["xend:", "Cross-Endjahr", "xend:1996"],
      ["xexklusiv", "Cross-Scope exklusiv", "xexklusiv"],
    ],
  },
];

export const ALL_COMMANDS: string[] = (() => {
  const cmds = new Set<string>();
  for (const group of COMMAND_GROUPS) {
    for (const [cmd] of group.items) {
      if (cmd !== "*") {
        cmds.add(cmd);
      }
    }
  }
  return Array.from(cmds);
})();

export function cleanAST(filter: SerializedFilter, us: boolean): unknown {
  if (!filter) return null;
  if ("operator" in filter && Array.isArray(filter.operands)) {
    const operands = filter.operands.map((op) => cleanAST(op, us)).filter(Boolean);
    if (operands.length === 0) return null;
    if (operands.length === 1) return operands[0];
    return { operator: filter.operator, operands };
  }
  return serializeFilterValues(filter as FilterValues, us);
}

export function rawQueryToPayload(rawQuery: string, us: boolean): string | null {
  if (!rawQuery.trim()) return null;
  try {
    const { values } = queryStringToFilterValues(rawQuery, createDefaultFilterValues());
    const payload = cleanAST(values, us);
    return payload ? JSON.stringify(payload) : null;
  } catch (e) {
    console.error("[SearchBar] rawQueryToPayload error:", e);
    return null;
  }
}

export function getNodeType(type?: string | null) {
  switch (type) {
    case "publisher":
      return "Verlag";
    case "series":
      return "Serie";
    default:
      return "Ausgabe";
  }
}

export function getNodeTypeBadgeSx(type?: string | null) {
  switch (type) {
    case "publisher":
      return {
        bgcolor: (theme: Theme) =>
          alpha(theme.palette.warning.main, theme.palette.mode === "dark" ? 0.24 : 0.16),
        color: (theme: Theme) =>
          theme.palette.mode === "dark" ? theme.palette.warning.light : theme.palette.warning.dark,
        border: "1px solid",
        borderColor: (theme: Theme) =>
          alpha(theme.palette.warning.main, theme.palette.mode === "dark" ? 0.46 : 0.35),
      };
    case "series":
      return {
        bgcolor: (theme: Theme) =>
          alpha(theme.palette.info.main, theme.palette.mode === "dark" ? 0.22 : 0.14),
        color: (theme: Theme) =>
          theme.palette.mode === "dark" ? theme.palette.info.light : theme.palette.info.dark,
        border: "1px solid",
        borderColor: (theme: Theme) =>
          alpha(theme.palette.info.main, theme.palette.mode === "dark" ? 0.42 : 0.3),
      };
    default:
      return {
        bgcolor: (theme: Theme) =>
          alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.24 : 0.12),
        color: (theme: Theme) =>
          theme.palette.mode === "dark" ? theme.palette.primary.light : theme.palette.primary.dark,
        border: "1px solid",
        borderColor: (theme: Theme) =>
          alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.4 : 0.28),
      };
  }
}

export function resolveSearchTransform(focused: boolean, compactLayout: boolean): string {
  if (!focused) return "scale(1)";
  return compactLayout ? "scale(1)" : "scale(1.1)";
}
