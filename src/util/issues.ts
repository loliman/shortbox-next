export function generateIssueSubHeader(item: {
  title?: string | null;
  format?: string | null;
  variant?: string | null;
}) {
  let header = "";

  if (item.title) header += item.title;

  if (item.format) {
    header += " " + item.format;
    if (item.variant) header += " (" + item.variant + " Variant)";
  }
  return header;
}
