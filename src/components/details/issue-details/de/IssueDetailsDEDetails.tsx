import React from "react";
import { DetailsRow } from "../DetailsRow";
import { formatReleaseDate, toIsbn10, toIsbn13 } from "../utils/issueMetaFormatters";

interface IssueDetailsDEDetailsProps {
  issue?: {
    format?: string | null;
    limitation?: string | number | null;
    legacy_number?: string | null;
    pages?: number | null;
    releasedate?: string | null;
    price?: number | string | null;
    currency?: string | null;
    isbn?: string | null;
    productcode?: string | null;
  };
}

export function IssueDetailsDEDetails(props: Readonly<IssueDetailsDEDetailsProps>) {
  const issue = props.issue ?? {};
  const priceValue = Number(issue.price);
  const limitation = formatLimitation(issue.limitation);
  const releaseDate = formatReleaseDate(issue.releasedate);

  return (
    <React.Fragment>
      <DetailsRow key="format" label="Format" value={issue.format} />
      {limitation ? <DetailsRow key="limitation" label="Limitierung" value={limitation} /> : null}

      {issue.pages && issue.pages > 0 ? (
        <DetailsRow key="pages" label="Seiten" value={issue.pages} />
      ) : null}

      <DetailsRow key="releasedate" label="Erscheinungsdatum" value={releaseDate} />

      {!Number.isNaN(priceValue) && priceValue > 0 ? (
        <DetailsRow key="price" label="Preis" value={String(issue.price) + " " + (issue.currency ?? "")} />
      ) : null}

      {issue.isbn && issue.isbn !== "" ? (
        <React.Fragment>
          <DetailsRow key="isbn10" label="ISBN-10" value={toIsbn10(issue.isbn)} />
          <DetailsRow key="isbn13" label="ISBN-13" value={toIsbn13(issue.isbn)} />
        </React.Fragment>
      ) : null}
    </React.Fragment>
  );
}

function formatLimitation(value: string | number | null | undefined): string {
  if (value === undefined || value === null) return "";

  const raw = String(value).trim();
  if (!raw) return "";

  const parsed = Number(raw);
  if (!Number.isNaN(parsed)) {
    if (parsed <= 0) return "";
    return `${parsed} Exemplare`;
  }

  return raw;
}
