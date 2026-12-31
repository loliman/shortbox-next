import {
  buildMockReadingOrderContexts,
  resolveIssueReadingOrderContexts,
} from "./reading-order-service";

describe("resolveIssueReadingOrderContexts", () => {
  it("should resolve previous and next US issues for a US issue", () => {
    const result = resolveIssueReadingOrderContexts({
      currentIssueId: "20",
      us: true,
      containedUsIssueIds: new Set(["20"]),
      readingOrders: [
        {
          readingOrderId: "1",
          title: "Civil War",
          slug: "civil-war",
          entries: [
            {
              fkIssue: "10",
              position: 1,
              usLabel: "Civil War #1",
              usUrl: "/us/marvel/civil-war-2006-vol1/1",
              deTargets: [],
            },
            {
              fkIssue: "20",
              position: 2,
              usLabel: "Amazing Spider-Man #532",
              usUrl: "/us/marvel/amazing-spider-man-1963-vol1/532",
              deTargets: [],
            },
            {
              fkIssue: "30",
              position: 3,
              usLabel: "Civil War #2",
              usUrl: "/us/marvel/civil-war-2006-vol1/2",
              deTargets: [],
            },
          ],
        },
      ],
    });

    expect(result).toHaveLength(1);
    expect(result[0].currentPosition).toBe(2);
    expect(result[0].previous?.usIssueId).toBe("10");
    expect(result[0].next?.usIssueId).toBe("30");
  });

  it("should allow navigating to the immediate next US issue even when contained in the same German bundle", () => {
    const result = resolveIssueReadingOrderContexts({
      currentIssueId: "200",
      us: false,
      containedUsIssueIds: new Set(["20", "30"]),
      readingOrders: [
        {
          readingOrderId: "1",
          title: "Civil War",
          slug: "civil-war",
          entries: [
            {
              fkIssue: "10",
              position: 1,
              usLabel: "Civil War #1",
              usUrl: "/us/marvel/civil-war-2006-vol1/1",
              deTargets: [
                {
                  id: "100",
                  label: "Civil War #1",
                  url: "/de/panini/civil-war-2007-vol1/1",
                  format: "Heft",
                  collected: true,
                },
              ],
            },
            {
              fkIssue: "20",
              position: 2,
              usLabel: "Amazing Spider-Man #532",
              usUrl: "/us/marvel/amazing-spider-man-1963-vol1/532",
              deTargets: [
                {
                  id: "200",
                  label: "Spider-Man #32",
                  url: "/de/panini/spider-man-2004-vol1/32",
                  format: "Heft",
                  collected: true,
                },
              ],
            },
            {
              fkIssue: "30",
              position: 3,
              usLabel: "Amazing Spider-Man #533",
              usUrl: "/us/marvel/amazing-spider-man-1963-vol1/533",
              deTargets: [
                {
                  id: "200",
                  label: "Spider-Man #32",
                  url: "/de/panini/spider-man-2004-vol1/32",
                  format: "Heft",
                  collected: true,
                },
              ],
            },
            {
              fkIssue: "40",
              position: 4,
              usLabel: "Civil War #2",
              usUrl: "/us/marvel/civil-war-2006-vol1/2",
              deTargets: [
                {
                  id: "300",
                  label: "Civil War #2",
                  url: "/de/panini/civil-war-2007-vol1/2",
                  format: "Heft",
                  collected: false,
                },
              ],
            },
          ],
        },
      ],
    });

    expect(result).toHaveLength(1);
    expect(result[0].steps).toHaveLength(2);
    expect(result[0].steps[0].currentPosition).toBe(2);
    expect(result[0].steps[0].previous?.usIssueId).toBe("10");
    expect(result[0].steps[0].previous?.deTargets[0].id).toBe("100");
    expect(result[0].steps[0].next?.usIssueId).toBe("30");
    expect(result[0].steps[0].next?.deTargets[0].id).toBe("200");
    expect(result[0].steps[1].currentPosition).toBe(3);
    expect(result[0].steps[1].previous?.usIssueId).toBe("20");
    expect(result[0].steps[1].next?.usIssueId).toBe("40");
    expect(result[0].steps[1].next?.deTargets[0].id).toBe("300");
  });

  it("should build deterministic mock contexts for DE and US", () => {
    const deMock = buildMockReadingOrderContexts({ us: false, currentIssueLabel: "Test" });
    const usMock = buildMockReadingOrderContexts({ us: true, currentIssueLabel: "Test" });

    expect(deMock[0].isMock).toBe(true);
    expect(deMock[0].next?.deTargets.length).toBeGreaterThan(0);
    expect(usMock[0].next?.deTargets).toEqual([]);
  });

  it("should include complete collected editions alongside adjacent parts", () => {
    const result = resolveIssueReadingOrderContexts({
      currentIssueId: "34",
      us: false,
      containedUsIssueIds: new Set(["20"]),
      currentPartByUsIssueId: new Map([["20", 2]]),
      readingOrders: [
        {
          readingOrderId: "1",
          title: "Secret Of Ka-Zar's Origin!",
          slug: "ka-zar",
          entries: [
            {
              fkIssue: "10",
              position: 1,
              usLabel: "Daredevil #12",
              usUrl: "/us/10",
              deTargets: [
                { id: "32", label: "FV #32", url: "/de/32", collected: false, partNumber: 3 },
                { id: "999", label: "Marvel Origins #41", url: "/de/999", collected: false, partNumber: null },
              ],
            },
            {
              fkIssue: "20",
              position: 2,
              usLabel: "Daredevil #13",
              usUrl: "/us/20",
              deTargets: [
                { id: "33", label: "FV #33", url: "/de/33", collected: false, partNumber: 1 },
                { id: "34", label: "FV #34", url: "/de/34", collected: false, partNumber: 2 },
                { id: "35", label: "FV #35", url: "/de/35", collected: false, partNumber: 3 },
                { id: "999", label: "Marvel Origins #41", url: "/de/999", collected: false, partNumber: null },
              ],
            },
          ],
        },
      ],
    });

    expect(result[0].previous?.deTargets.map((t) => t.id)).toEqual(["33", "999"]);
    expect(result[0].next?.deTargets.map((t) => t.id)).toEqual(["35", "999"]);
  });

  it("should navigate part-by-part (1/3 -> 2/3 -> 3/3) when a US story is split across DE issues", () => {
    const sharedEntries = [
      {
        fkIssue: "10",
        position: 1,
        usLabel: "Daredevil #12",
        usUrl: "/us/10",
        deTargets: [
          { id: "30", label: "FV #30", url: "/de/30", collected: false, partNumber: 1 },
          { id: "31", label: "FV #31", url: "/de/31", collected: false, partNumber: 2 },
          { id: "32", label: "FV #32", url: "/de/32", collected: false, partNumber: 3 },
        ],
      },
      {
        fkIssue: "20",
        position: 2,
        usLabel: "Daredevil #13",
        usUrl: "/us/20",
        deTargets: [
          { id: "33", label: "FV #33", url: "/de/33", collected: false, partNumber: 1 },
          { id: "34", label: "FV #34", url: "/de/34", collected: false, partNumber: 2 },
          { id: "35", label: "FV #35", url: "/de/35", collected: false, partNumber: 3 },
        ],
      },
      {
        fkIssue: "30",
        position: 3,
        usLabel: "Daredevil #14",
        usUrl: "/us/30",
        deTargets: [
          { id: "36", label: "FV #36", url: "/de/36", collected: false, partNumber: 1 },
          { id: "37", label: "FV #37", url: "/de/37", collected: false, partNumber: 2 },
        ],
      },
    ];

    // On DE #34 (part 2/3 of Daredevil #13): prev should be DE #33 (1/3), next should be DE #35 (3/3)
    const on34 = resolveIssueReadingOrderContexts({
      currentIssueId: "34",
      us: false,
      containedUsIssueIds: new Set(["20"]),
      currentPartByUsIssueId: new Map([["20", 2]]),
      readingOrders: [{ readingOrderId: "1", title: "Ka-Zar", slug: "ka-zar", entries: sharedEntries }],
    });
    expect(on34[0].previous?.deTargets.map((t) => t.id)).toEqual(["33"]);
    expect(on34[0].next?.deTargets.map((t) => t.id)).toEqual(["35"]);

    // On DE #35 (part 3/3 of Daredevil #13): prev should be DE #34 (2/3), next should be DE #36 (1/3 of Daredevil #14)
    const on35 = resolveIssueReadingOrderContexts({
      currentIssueId: "35",
      us: false,
      containedUsIssueIds: new Set(["20"]),
      currentPartByUsIssueId: new Map([["20", 3]]),
      readingOrders: [{ readingOrderId: "1", title: "Ka-Zar", slug: "ka-zar", entries: sharedEntries }],
    });
    expect(on35[0].previous?.deTargets.map((t) => t.id)).toEqual(["34"]);
    expect(on35[0].next?.deTargets.map((t) => t.id)).toEqual(["36"]);
  });

  it("should omit a DE reading order when all links point only to the current DE issue", () => {
    const result = resolveIssueReadingOrderContexts({
      currentIssueId: "57325",
      us: false,
      containedUsIssueIds: new Set(["57300", "57315", "57305", "57320"]),
      readingOrders: [
        {
          readingOrderId: "955",
          title: "Raid On Graymalkin",
          slug: "raid-on-graymalkin",
          entries: [
            {
              fkIssue: "57300",
              position: 1,
              usLabel: "X-Men (2024) #8",
              usUrl: "/us/marvel/x-men-2024-vol7/8",
              deTargets: [
                {
                  id: "57325",
                  label: "X-Men (2025) #2",
                  url: "/de/panini-marvel-icon/x-men-2025-vol8/2/softcover",
                  format: "Softcover",
                  collected: true,
                },
              ],
            },
            {
              fkIssue: "57315",
              position: 2,
              usLabel: "Uncanny X-Men (2024) #7",
              usUrl: "/us/marvel/uncanny-x-men-2024-vol6/7",
              deTargets: [
                {
                  id: "57325",
                  label: "X-Men (2025) #2",
                  url: "/de/panini-marvel-icon/x-men-2025-vol8/2/softcover",
                  format: "Softcover",
                  collected: true,
                },
              ],
            },
            {
              fkIssue: "57305",
              position: 3,
              usLabel: "X-Men (2024) #9",
              usUrl: "/us/marvel/x-men-2024-vol7/9",
              deTargets: [
                {
                  id: "57325",
                  label: "X-Men (2025) #2",
                  url: "/de/panini-marvel-icon/x-men-2025-vol8/2/softcover",
                  format: "Softcover",
                  collected: true,
                },
              ],
            },
            {
              fkIssue: "57320",
              position: 4,
              usLabel: "Uncanny X-Men (2024) #8",
              usUrl: "/us/marvel/uncanny-x-men-2024-vol6/8",
              deTargets: [
                {
                  id: "57325",
                  label: "X-Men (2025) #2",
                  url: "/de/panini-marvel-icon/x-men-2025-vol8/2/softcover",
                  format: "Softcover",
                  collected: true,
                },
              ],
            },
          ],
        },
      ],
    });

    expect(result).toEqual([]);
  });

  it("should keep a DE reading order when a neighbor has no DE target and falls back to US", () => {
    const result = resolveIssueReadingOrderContexts({
      currentIssueId: "57325",
      us: false,
      containedUsIssueIds: new Set(["57300", "57315"]),
      readingOrders: [
        {
          readingOrderId: "955",
          title: "Raid On Graymalkin",
          slug: "raid-on-graymalkin",
          entries: [
            {
              fkIssue: "57300",
              position: 1,
              usLabel: "X-Men (2024) #8",
              usUrl: "/us/marvel/x-men-2024-vol7/8",
              deTargets: [
                {
                  id: "57325",
                  label: "X-Men (2025) #2",
                  url: "/de/panini-marvel-icon/x-men-2025-vol8/2/softcover",
                  format: "Softcover",
                  collected: true,
                },
              ],
            },
            {
              fkIssue: "57315",
              position: 2,
              usLabel: "Uncanny X-Men (2024) #7",
              usUrl: "/us/marvel/uncanny-x-men-2024-vol6/7",
              deTargets: [
                {
                  id: "57325",
                  label: "X-Men (2025) #2",
                  url: "/de/panini-marvel-icon/x-men-2025-vol8/2/softcover",
                  format: "Softcover",
                  collected: true,
                },
              ],
            },
            {
              fkIssue: "57305",
              position: 3,
              usLabel: "X-Men (2024) #9",
              usUrl: "/us/marvel/x-men-2024-vol7/9",
              deTargets: [],
            },
          ],
        },
      ],
    });

    expect(result).toHaveLength(1);
    expect(result[0].next?.usIssueId).toBe("57305");
  });
});
