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

interface CommandEntry {
  cmd: string;
  description: string;
  example: string;
  scope?: "de" | "us";
  requiresSession?: boolean;
}

interface InternalCommandGroup {
  category: string;
  items: CommandEntry[];
}

const INTERNAL_COMMAND_GROUPS: InternalCommandGroup[] = [
  {
    category: "Allgemein & Nummer",
    items: [
      { cmd: "v:", description: "Verlag", example: "v:Panini" },
      { cmd: "s:", description: "Serie", example: "s:Spider-Man" },
      { cmd: "f:", description: "Format", example: "f:Heft" },
      { cmd: "j:", description: "Jahr", example: "j:2020" },
      { cmd: "d:heute", description: "Heute erschienen", example: "d:heute" },
      { cmd: "d:dieses-jahr", description: "Dieses Jahr", example: "d:dieses-jahr" },
      { cmd: "d:erscheint-noch", description: "Erscheint noch", example: "d:erscheint-noch" },
      { cmd: "n:", description: "Nummer", example: "n:5" },
      { cmd: "n:1,2", description: "Nummern-Liste", example: "n:1,2" },
      { cmd: "n:5@A", description: "Nummer mit Variante", example: "n:5@A" },
      { cmd: "mit-varianten", description: "Mit Varianten", example: "mit-varianten" },
      { cmd: "g:", description: "Genre", example: "g:Action" },
      { cmd: "cr:", description: "Person / Creator", example: "cr:Kirby" },
    ],
  },
  {
    category: "Logik & Wildcards",
    items: [
      { cmd: "AND", description: "Logisches UND", example: "v:Panini AND f:Heft" },
      { cmd: "OR", description: "Logisches ODER", example: "v:Panini OR v:Condor" },
      { cmd: "*", description: "Wildcard / UND-Suche", example: "p:*Panini*" },
    ],
  },
  {
    category: "Mitwirkende",
    items: [
      { cmd: "w:", description: "Autor / Writer", example: "w:Lee" },
      { cmd: "pe:", description: "Zeichner / Penciler", example: "pe:Kirby" },
      { cmd: "i:", description: "Inker", example: "i:Thibert" },
      { cmd: "co:", description: "Kolorist / Colorist", example: "co:Martin" },
      { cmd: "le:", description: "Letterer", example: "le:Rosen" },
      { cmd: "ed:", description: "Editor", example: "ed:Thomas" },
      { cmd: "t:", description: "Übersetzer / Translator", example: "t:Szatmary" },
    ],
  },
  {
    category: "Inhalt",
    items: [
      { cmd: "a:", description: "Event / Story Arc", example: "a:Spider-Verse" },
      { cmd: "ap:", description: "Auftritt / Appearance", example: "ap:Spider-Man" },
      { cmd: "r:", description: "Realität / Reality", example: "r:Earth-616" },
      { cmd: "erstdruck", description: "Erstveröffentlichung", example: "erstdruck", scope: "de" },
      { cmd: "kein-erstdruck", description: "Kein Erstdruck", example: "kein-erstdruck", scope: "de" },
      { cmd: "nachdruck", description: "Reiner Nachdruck", example: "nachdruck", scope: "de" },
      { cmd: "kein-nachdruck", description: "Kein reiner Nachdruck", example: "kein-nachdruck", scope: "de" },
      { cmd: "exklusiv", description: "Exklusiver Inhalt", example: "exklusiv", scope: "de" },
      { cmd: "kein-exklusiv", description: "Kein exklusiver Inhalt", example: "kein-exklusiv", scope: "de" },
      { cmd: "einzeln-erschienen", description: "Einzige Veröffentlichung", example: "einzeln-erschienen", scope: "de" },
      { cmd: "sonst-nur-tb", description: "Sonst nur in Taschenbuch", example: "sonst-nur-tb", scope: "de" },
      { cmd: "nur-taschenbuch", description: "Nur in Taschenbuch", example: "nur-taschenbuch", scope: "us" },
      { cmd: "nur-einmal-deutsch", description: "Nur 1x dt. erschienen", example: "nur-einmal-deutsch", scope: "us" },
      { cmd: "nicht-deutsch", description: "Nicht dt. erschienen", example: "nicht-deutsch", scope: "us" },
      { cmd: "inhalt-und", description: "Inhalts-Verknüpfung: UND", example: "inhalt-und" },
    ],
  },
  {
    category: "Sammlung & Admin",
    items: [
      { cmd: "gesammelt", description: "Gesammelt", example: "gesammelt", requiresSession: true },
      { cmd: "nicht-gesammelt", description: "Nicht gesammelt", example: "nicht-gesammelt", requiresSession: true },
      {
        cmd: "nicht-gesammelt-ohne-varianten",
        description: "Ungesammelt (ohne Variants)",
        example: "nicht-gesammelt-ohne-varianten",
        requiresSession: true,
      },
      { cmd: "benötigt", description: "Benötigte Ausgaben", example: "benötigt", requiresSession: true },
      {
        cmd: "nicht-benötigt-regeln",
        description: "Nicht benötigt (Regeln)",
        example: "nicht-benötigt-regeln",
        requiresSession: true,
      },
      { cmd: "mehrfach-gesammelt", description: "Mehrfach gesammelt", example: "mehrfach-gesammelt", requiresSession: true },
      { cmd: "unvollständige-serien", description: "Unvollständige Serien", example: "unvollständige-serien", requiresSession: true },
      {
        cmd: "fehlende-verlagserstausgaben",
        description: "Fehlende Verlagserstausgaben",
        example: "fehlende-verlagserstausgaben",
        requiresSession: true,
      },
      {
        cmd: "mehrfach-vorhanden-verlag",
        description: "Verlagsintern doppelt",
        example: "mehrfach-vorhanden-verlag",
        scope: "de",
        requiresSession: true,
      },
      { cmd: "verkaufsliste", description: "Verkaufsliste", example: "verkaufsliste", requiresSession: true },
      { cmd: "ohne-comicguide", description: "Ohne Comicguide ID", example: "ohne-comicguide" },
      { cmd: "ohne-stories", description: "Ohne Stories", example: "ohne-stories" },
      { cmd: "erstes-des-monats", description: "Am 01. des Monats", example: "erstes-des-monats" },
    ],
  },
  {
    category: "Cross-Scope",
    items: [
      { cmd: "xv:", description: "Cross-Verlag", example: "xv:Marvel" },
      { cmd: "xs:", description: "Cross-Serie", example: "xs:Avengers" },
      { cmd: "xn:", description: "Cross-Nummer", example: "xn:10" },
      { cmd: "xvol:", description: "Cross-Volume", example: "xvol:1" },
      { cmd: "xyear:", description: "Cross-Startjahr", example: "xyear:1963" },
      { cmd: "xend:", description: "Cross-Endjahr", example: "xend:1996" },
      { cmd: "xexklusiv", description: "Cross-Scope exklusiv", example: "xexklusiv" },
    ],
  },
];

function isEntryVisible(
  entry: CommandEntry,
  options?: { us?: boolean; hasSession?: boolean }
): boolean {
  if (options?.hasSession === false && entry.requiresSession) {
    return false;
  }
  if (typeof options?.us === "boolean" && entry.scope) {
    const activeScope = options.us ? "us" : "de";
    if (entry.scope !== activeScope) {
      return false;
    }
  }
  return true;
}

export function getVisibleCommandGroups(options: {
  us: boolean;
  hasSession: boolean;
}): CommandGroup[] {
  return INTERNAL_COMMAND_GROUPS.map((group) => ({
    category: group.category,
    items: group.items
      .filter((entry) => isEntryVisible(entry, options))
      .map((entry): [string, string, string] => [
        entry.cmd,
        entry.description,
        entry.example,
      ]),
  })).filter((group) => group.items.length > 0);
}

export function getAllCommands(options?: {
  us?: boolean;
  hasSession?: boolean;
}): string[] {
  const cmds = new Set<string>();
  for (const group of INTERNAL_COMMAND_GROUPS) {
    for (const entry of group.items) {
      if (entry.cmd !== "*" && isEntryVisible(entry, options)) {
        cmds.add(entry.cmd);
      }
    }
  }
  return Array.from(cmds);
}

export const COMMAND_GROUPS: CommandGroup[] = INTERNAL_COMMAND_GROUPS.map(
  (group) => ({
    category: group.category,
    items: group.items.map((entry): [string, string, string] => [
      entry.cmd,
      entry.description,
      entry.example,
    ]),
  })
);

export const ALL_COMMANDS: string[] = getAllCommands();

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
      return (theme: Theme) => ({
        bgcolor: alpha(theme.palette.warning.main, 0.14),
        color: theme.palette.warning.dark,
        border: "1px solid",
        borderColor: alpha(theme.palette.warning.main, 0.34),
        ...theme.applyStyles("dark", {
          bgcolor: alpha(theme.palette.warning.main, 0.2),
          color: theme.palette.warning.light,
          borderColor: alpha(theme.palette.warning.main, 0.42),
        }),
      });
    case "series":
      return (theme: Theme) => ({
        bgcolor: "rgba(0, 0, 0, 0.05)",
        color: "text.secondary",
        border: "1px solid",
        borderColor: "divider",
        ...theme.applyStyles("dark", {
          bgcolor: "rgba(255, 255, 255, 0.08)",
          color: "#e8eaed",
          borderColor: "rgba(255, 255, 255, 0.16)",
        }),
      });
    default:
      return (theme: Theme) => ({
        bgcolor: "rgba(225, 29, 72, 0.1)",
        color: theme.palette.primary.main,
        border: "1px solid",
        borderColor: "rgba(225, 29, 72, 0.28)",
        ...theme.applyStyles("dark", {
          bgcolor: "rgba(251, 113, 133, 0.16)",
          color: "#fb7185",
          borderColor: "rgba(251, 113, 133, 0.38)",
        }),
      });
  }
}

export function resolveSearchTransform(focused: boolean, compactLayout: boolean): string {
  if (!focused) return "scale(1)";
  return compactLayout ? "scale(1)" : "scale(1.1)";
}
