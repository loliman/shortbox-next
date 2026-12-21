import { getIssuePreviewFlags } from "./issuePreviewUtils";

describe("getIssuePreviewFlags", () => {
  it("should return notOwnedUsMaterial true when de, hasSession and issue.notOwnedUsMaterial is true", () => {
    const issue = {
      notOwnedUsMaterial: true,
      stories: [],
    };
    const flags = getIssuePreviewFlags(issue, false, true);
    expect(flags.notOwnedUsMaterial).toBe(true);
  });

  it("should return notOwnedUsMaterial false when us context is true", () => {
    const issue = {
      notOwnedUsMaterial: true,
      stories: [],
    };
    const flags = getIssuePreviewFlags(issue, true, true);
    expect(flags.notOwnedUsMaterial).toBe(false);
  });

  it("should return notOwnedUsMaterial false when hasSession is false", () => {
    const issue = {
      notOwnedUsMaterial: true,
      stories: [],
    };
    const flags = getIssuePreviewFlags(issue, false, false);
    expect(flags.notOwnedUsMaterial).toBe(false);
    expect(flags.needed).toBe(false);
  });

  it("should compute needed flag based on 5-pillar rules and collection status", () => {
    const neededUsIssue = {
      number: "1",
      releasedate: "2024-06-05",
      collected: false,
      anyVariantCollected: false,
      series: {
        title: "Avengers",
        volume: 9,
        startyear: 2023,
        publisher: { name: "Marvel Comics", us: true },
      },
      stories: [],
    };
    expect(getIssuePreviewFlags(neededUsIssue, true, true).needed).toBe(true);
    expect(getIssuePreviewFlags({ ...neededUsIssue, anyVariantCollected: true }, true, true).needed).toBe(false);
    expect(getIssuePreviewFlags(neededUsIssue, true, false).needed).toBe(false);
  });

  it("should prefer materialized isReprintOnly for isPureReprintDe in de context", () => {
    expect(
      getIssuePreviewFlags({ isReprintOnly: true, stories: [{ firstapp: true }] }, false, false)
        .isPureReprintDe
    ).toBe(true);
    expect(
      getIssuePreviewFlags({ isReprintOnly: false, stories: [] }, false, false).isPureReprintDe
    ).toBe(false);
    expect(
      getIssuePreviewFlags({ isReprintOnly: true, stories: [] }, true, false).isPureReprintDe
    ).toBe(false);
  });
});
