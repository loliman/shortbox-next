import type { SelectedRoot } from "../../../../types/domain";
import type { MouseEvent, ReactNode } from "react";
import type { SessionData } from "../../../../types/session";
import type { IssueEditorFormValues } from "../../../../types/issue-editor";

export type {
  IssueEditorFormValues,
  IssueEditorNeighborRef,
} from "../../../../types/issue-editor";

export interface IssueEditorProps {
  defaultValues?: IssueEditorFormValues;
  edit?: boolean;
  copy?: boolean;
  id?: string | number;
  session?: SessionData | null;
  isDesktop?: boolean;
  enqueueSnackbar: (
    message: string,
    options?: { variant?: "success" | "error" | "warning" | "info" }
  ) => void;
  selected?: SelectedRoot;
  lockedFields?: {
    title?: boolean;
    publisher?: boolean;
    series?: boolean;
    number?: boolean;
    format?: boolean;
    variant?: boolean;
    stories?: boolean;
  };
  [key: string]: unknown;
}

export interface IssueEditorState {
  defaultValues: IssueEditorFormValues;
  header: string;
  submitLabel: string;
  submitAndCopyLabel: string;
  successMessage: string;
  errorMessage: string;
  copy: boolean;
}

export interface IssueEditorFormContentProps {
  values: IssueEditorFormValues;
  edit?: boolean;
  copy?: boolean;
  showBatchCreate?: boolean;
  isDesktop?: boolean;
  id?: string | number;
  session?: SessionData | null;
  header: string;
  submitLabel?: string;
  submitAndCopyLabel?: string;
  isSubmitting: boolean;
  setFieldValue: (field: string, value: unknown, shouldValidate?: boolean) => void;
  resetForm: () => void;
  onToggleUs: () => void;
  onCancel?: (event: MouseEvent<HTMLButtonElement>) => void;
  onSubmitMode?: (copyMode: boolean) => void;
  notice?: ReactNode;
  actionNotice?: ReactNode;
  actions?: ReactNode;
  showHints?: boolean;
  embedded?: boolean;
  lockedFields?: {
    title?: boolean;
    publisher?: boolean;
    series?: boolean;
    number?: boolean;
    format?: boolean;
    variant?: boolean;
    stories?: boolean;
  };
}
