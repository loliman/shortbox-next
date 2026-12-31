import * as Yup from "yup";
import type { IssueEditorFormValues } from "../types/issue-editor";

type AssertKeysCovered<SchemaShape extends Record<string, unknown>, Target> = Exclude<
  keyof Target & string,
  keyof SchemaShape & string
> extends never
  ? true
  : never;

export const LoginSchema = Yup.object().shape({
  name: Yup.string().required("Pflichtfeld"),
  password: Yup.string().required("Pflichtfeld"),
});

export const PublisherSchema = Yup.object().shape({
  name: Yup.string().required("Pflichtfeld").max(255, "Maximal 255 Zeichen"),
  us: Yup.boolean().nullable().optional(),
  startyear: Yup.number()
    .typeError("Bitte geben Sie eine Zahl ein")
    .min(1900, "Das Jahr muss größer als 1900 sein")
    .when("endyear", ([endyear], schema) =>
      endyear === 0
        ? schema.max(2999, "Das Jahr darf nicht größer als 2999 sein")
        : schema.max(endyear ?? 2999, "Das Startjahr darf nicht größer als das Endjahr sein")
    )
    .required("Pflichtfeld")
    .integer("Bitte geben Sie eine Zahl ein"),
  endyear: Yup.number()
    .typeError("Bitte geben Sie eine Zahl ein")
    .min(0, "Das Jahr muss mindestens 0 sein")
    .max(2999, "Das Jahr darf nicht größer als 2999 sein")
    .integer("Bitte geben Sie eine Zahl ein"),
  addinfo: Yup.string().max(2500, "Maximal 2500 Zeichen").nullable(),
});

export const SeriesSchema = Yup.object().shape({
  title: Yup.string().required("Pflichtfeld").max(255, "Maximal 255 Zeichen"),
  publisher: Yup.object().shape({
    name: Yup.string().required("Pflichtfeld").max(255, "Maximal 255 Zeichen"),
  }),
  volume: Yup.number()
    .typeError("Bitte geben Sie eine Zahl ein")
    .required("Pflichtfeld")
    .min(1, "Das Volume muss größer 0 sein")
    .integer("Bitte geben Sie eine Zahl ein"),
  startyear: Yup.number()
    .typeError("Bitte geben Sie eine Zahl ein")
    .min(1900, "Das Jahr muss größer als 1900 sein")
    .when("endyear", ([endyear], schema) =>
      endyear === 0
        ? schema.max(2999, "Das Jahr darf nicht größer als 2999 sein")
        : schema.max(endyear ?? 2999, "Das Startjahr darf nicht größer als das Endjahr sein")
    )
    .required("Pflichtfeld")
    .integer("Bitte geben Sie eine Zahl ein"),
  endyear: Yup.number()
    .typeError("Bitte geben Sie eine Zahl ein")
    .min(0, "Das Jahr muss mindestens 0 sein")
    .max(2999, "Das Jahr darf nicht größer als 2999 sein")
    .integer("Bitte geben Sie eine Zahl ein"),
  genre: Yup.string().max(255, "Maximal 255 Zeichen").nullable(),
  addinfo: Yup.string().max(2500, "Maximal 2500 Zeichen").nullable(),
});

export const IssueSchema = Yup.object().shape({
  id: Yup.mixed<string | number>().optional(),
  variantId: Yup.mixed<string | number>().optional(),
  title: Yup.string().max(255, "Maximal 255 Zeichen").nullable(),
  verified: Yup.boolean(),
  collected: Yup.boolean(),
  series: Yup.object().shape({
    title: Yup.string().required("Pflichtfeld").max(255, "Maximal 255 Zeichen"),
    volume: Yup.number()
      .typeError("Bitte geben Sie eine Zahl ein")
      .required("Pflichtfeld")
      .min(1, "Das Volume muss größer 0 sein")
      .integer("Bitte geben Sie eine Zahl ein"),
    publisher: Yup.object().shape({
      name: Yup.string().required("Pflichtfeld").max(255, "Maximal 255 Zeichen"),
      us: Yup.boolean().nullable().optional(),
    }),
  }),
  number: Yup.string().required("Pflichtfeld").max(255, "Maximal 255 Zeichen"),
  legacy_number: Yup.string().max(255, "Maximal 255 Zeichen").nullable().optional(),
  format: Yup.string().max(255, "Maximal 255 Zeichen").nullable(),
  isbn: Yup.string().test(
    "len",
    "Die ISBN muss entweder 10 oder 13 Zeichen lang sein",
    (val) => !val || val.length === 10 || val.length === 13
  ),
  variant: Yup.string().max(255, "Maximal 255 Zeichen").nullable(),
  limitation: Yup.string()
    .max(255, "Maximal 255 Zeichen")
    .nullable()
    .test("limitation-number", "Bitte geben Sie eine Zahl ein", (value) => {
      if (!value || value.trim() === "") return true;
      return /^\d+$/.test(value.trim());
    }),
  pages: Yup.number()
    .typeError("Bitte geben Sie eine Zahl ein")
    .integer("Bitte geben Sie eine Zahl ein"),
  releasedate: Yup.date(),
  price: Yup.number().typeError(
    "Bitte geben Sie eine Zahl ein. Also Komma bitte den Punkt verwenden"
  ),
  currency: Yup.string().max(3, "Maximal 3 Zeichen"),
  comicguideid: Yup.mixed<string | number>().nullable().optional(),
  gcdid: Yup.mixed<string | number>().nullable().optional(),
  productcode: Yup.string().max(64, "Maximal 64 Zeichen").nullable().optional(),
  fkPrevIssue: Yup.mixed<string | number>().nullable().optional(),
  fkNextIssue: Yup.mixed<string | number>().nullable().optional(),
  prevIssue: Yup.object({
    id: Yup.string().nullable().optional(),
    series: Yup.object({
      title: Yup.string().nullable().optional(),
      volume: Yup.mixed<string | number>().nullable().optional(),
      startyear: Yup.mixed<string | number>().nullable().optional(),
    })
      .nullable()
      .optional(),
    number: Yup.string().nullable().optional(),
  })
    .nullable()
    .optional()
    .default(undefined),
  nextIssue: Yup.object({
    id: Yup.string().nullable().optional(),
    series: Yup.object({
      title: Yup.string().nullable().optional(),
      volume: Yup.mixed<string | number>().nullable().optional(),
      startyear: Yup.mixed<string | number>().nullable().optional(),
    })
      .nullable()
      .optional(),
    number: Yup.string().nullable().optional(),
  })
    .nullable()
    .optional()
    .default(undefined),
  addinfo: Yup.string().max(2500, "Maximal 2500 Zeichen").nullable(),
  cover: Yup.mixed<
    | string
    | {
        url?: string | null;
        number?: number | null;
        addinfo?: string | null;
        individuals?: Array<{ name?: string | null; type?: string[] | string | null }>;
      }
  >()
    .nullable()
    .optional(),
  individuals: Yup.array()
    .of(
      Yup.object().shape({
        name: Yup.string().max(255, "Maximal 255 Zeichen"),
        type: Yup.mixed<string[] | string>().optional(),
      })
    )
    .optional(),
  arcs: Yup.array()
    .of(
      Yup.object().shape({
        title: Yup.string().max(255, "Maximal 255 Zeichen"),
        type: Yup.string().max(255, "Maximal 255 Zeichen").optional(),
      })
    )
    .optional(),
  editors: Yup.array().of(
    Yup.object().shape({
      name: Yup.string().max(255, "Maximal 255 Zeichen"),
    })
  ),
  stories: Yup.array().of(
    Yup.object().shape({
      number: Yup.number()
        .typeError("Bitte geben Sie eine Zahl ein")
        .required("Pflichtfeld")
        .integer("Bitte geben Sie eine Zahl ein"),
      parent: Yup.object()
        .shape({
          title: Yup.string().max(255, "Maximal 255 Zeichen").nullable().optional(),
          issue: Yup.object().shape({
            series: Yup.object().shape({
              title: Yup.string().max(255, "Maximal 255 Zeichen"),
              volume: Yup.number()
                .typeError("Bitte geben Sie eine Zahl ein")
                .integer("Bitte geben Sie eine Zahl ein"),
            }),
            number: Yup.string().max(255, "Maximal 255 Zeichen"),
            format: Yup.string().max(255, "Maximal 255 Zeichen").nullable().optional(),
            variant: Yup.string().max(255, "Maximal 255 Zeichen").nullable().optional(),
          }),
          number: Yup.number()
            .typeError("Bitte geben Sie eine Zahl ein")
            .integer("Bitte geben Sie eine Zahl ein"),
        })
        .nullable()
        .optional(),
      individuals: Yup.array()
        .of(
          Yup.object().shape({
            name: Yup.string().max(255, "Maximal 255 Zeichen"),
            type: Yup.mixed<string[] | string>().optional(),
          })
        )
        .optional(),
      appearances: Yup.array()
        .of(
          Yup.object().shape({
            name: Yup.string().max(255, "Maximal 255 Zeichen"),
            type: Yup.string().max(255, "Maximal 255 Zeichen").optional(),
            role: Yup.string().max(255, "Maximal 255 Zeichen").optional(),
          })
        )
        .optional(),
      translators: Yup.array().of(
        Yup.object().shape({ name: Yup.string().max(255, "Maximal 255 Zeichen") })
      ),
      writers: Yup.array().of(
        Yup.object().shape({ name: Yup.string().max(255, "Maximal 255 Zeichen") })
      ),
      pencilers: Yup.array().of(
        Yup.object().shape({ name: Yup.string().max(255, "Maximal 255 Zeichen") })
      ),
      inkers: Yup.array().of(
        Yup.object().shape({ name: Yup.string().max(255, "Maximal 255 Zeichen") })
      ),
      colourists: Yup.array().of(
        Yup.object().shape({ name: Yup.string().max(255, "Maximal 255 Zeichen") })
      ),
      letterers: Yup.array().of(
        Yup.object().shape({ name: Yup.string().max(255, "Maximal 255 Zeichen") })
      ),
      editors: Yup.array().of(
        Yup.object().shape({ name: Yup.string().max(255, "Maximal 255 Zeichen") })
      ),
      title: Yup.string().max(255, "Maximal 255 Zeichen").nullable().optional(),
      addinfo: Yup.string().max(2500, "Maximal 2500 Zeichen").nullable().optional(),
      part: Yup.string().max(255, "Maximal 255 Zeichen").nullable().optional(),
      exclusive: Yup.boolean(),
    })
  ),
  copyBatch: Yup.object().shape({
    enabled: Yup.boolean(),
    count: Yup.number()
      .typeError("Bitte geben Sie eine Zahl ein")
      .min(1, "Die Anzahl muss mindestens 1 sein")
      .max(26, "Die Anzahl darf nicht größer als 26 sein")
      .integer("Bitte geben Sie eine Zahl ein"),
    prefix: Yup.string().max(255, "Maximal 255 Zeichen"),
  }),
  bundleItems: Yup.array()
    .of(
      Yup.object().shape({
        id: Yup.mixed<string | number>().optional(),
        rawTitle: Yup.string().max(255, "Maximal 255 Zeichen").nullable().optional(),
        addInfo: Yup.string().max(2500, "Maximal 2500 Zeichen").nullable().optional(),
        addinfo: Yup.string().max(2500, "Maximal 2500 Zeichen").nullable().optional(),
        position: Yup.number().integer().optional(),
        containedIssue: Yup.object()
          .shape({
            series: Yup.object().shape({
              title: Yup.string().required("Pflichtfeld").max(255, "Maximal 255 Zeichen"),
              volume: Yup.number()
                .typeError("Bitte geben Sie eine Zahl ein")
                .required("Pflichtfeld")
                .min(1, "Das Volume muss größer 0 sein")
                .integer("Bitte geben Sie eine Zahl ein"),
              publisher: Yup.object().shape({
                name: Yup.string().required("Pflichtfeld").max(255, "Maximal 255 Zeichen"),
                us: Yup.boolean().nullable().optional(),
              }),
            }),
            number: Yup.string().required("Pflichtfeld").max(255, "Maximal 255 Zeichen"),
            format: Yup.string().max(255, "Maximal 255 Zeichen").nullable().optional(),
            variant: Yup.string().max(255, "Maximal 255 Zeichen").nullable().optional(),
          })
          .nullable()
          .optional(),
      })
    )
    .optional(),
});

// Compile-time check ensuring every persisted key of IssueEditorFormValues is defined on IssueSchema
const _assertIssueEditorFormKeysCoveredBySchema: AssertKeysCovered<
  Yup.InferType<typeof IssueSchema>,
  Omit<IssueEditorFormValues, "storyString">
> = true;
void _assertIssueEditorFormKeysCoveredBySchema;
