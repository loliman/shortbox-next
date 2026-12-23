import "server-only";

import { prisma } from "@/src/lib/prisma";
import { generateSeoUrl } from "@/src/lib/routes/hierarchy";

export async function readRandomIssueUrl(us: boolean): Promise<string> {
  const where = {
    fkSeries: { not: null },
    series: {
      is: {
        publisher: {
          is: {
            original: us,
          },
        },
      },
    },
  };

  const total = await prisma.issue.count({ where });
  if (total <= 0) {
    return us ? "/us" : "/de";
  }

  const skip = Math.floor(Math.random() * total);
  const issue = await prisma.issue.findFirst({
    where,
    skip,
    orderBy: { id: "asc" },
    select: {
      number: true,
      series: {
        select: {
          title: true,
          volume: true,
          startYear: true,
          publisher: {
            select: {
              name: true,
            },
          },
        },
      },
      variants: {
        take: 1,
        orderBy: { id: "asc" },
        select: {
          format: true,
          variantLabel: true,
        },
      },
    },
  });

  if (!issue?.series?.publisher) {
    return us ? "/us" : "/de";
  }

  const primaryVariant = issue.variants[0];
  return generateSeoUrl(
    {
      us,
      issue: {
        number: issue.number,
        format: primaryVariant?.format ?? undefined,
        variant: primaryVariant?.variantLabel ?? undefined,
        series: {
          title: issue.series.title ?? "",
          volume: Number(issue.series.volume),
          startyear: Number(issue.series.startYear),
          publisher: {
            name: issue.series.publisher.name,
          },
        },
      },
    },
    us
  );
}
