import { editIssue, createIssue } from "./issues-write";
import {
  buildBundleItemCreateData,
  buildBundleItemDeleteWhere,
} from "./issues-write-bundles";
import {
  buildVariantCreateData,
  buildVariantIdentityWhere,
  buildVariantUpdateData,
} from "./issues-write-variants";
import { prisma } from "../prisma/client";

describe("editIssue identity conflicts", () => {
  let publisherId: bigint;
  let seriesId: bigint;
  let issueId1: bigint;
  let issueId2: bigint;
  let variantId1: bigint;
  let variantId2: bigint;

  const publisherName = "Test Pub " + Math.random().toString(36).substring(7);
  const seriesTitle = "Test Series " + Math.random().toString(36).substring(7);

  beforeEach(async () => {
    // 1. Create Publisher
    const publisher = await prisma.publisher.create({
      data: {
        name: publisherName,
        original: false, // German publisher
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    publisherId = publisher.id;

    // 2. Create Series
    const series = await prisma.series.create({
      data: {
        title: seriesTitle,
        volume: 1n,
        startYear: 2026n,
        genre: "Sci-Fi",
        createdAt: new Date(),
        updatedAt: new Date(),
        fkPublisher: publisherId,
      },
    });
    seriesId = series.id;

    // 3. Create Issue 1 (with variant 1)
    const issue1 = await prisma.issue.create({
      data: {
        title: "Issue One",
        number: "1",
        fkSeries: seriesId,
        fkPublisher: publisherId,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    issueId1 = issue1.id;

    const variant1 = await prisma.variant.create({
      data: {
        fkIssue: issueId1,
        format: "Heft",
        variantLabel: "A",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    variantId1 = variant1.id;

    // 4. Create Issue 2 (with variant 2)
    const issue2 = await prisma.issue.create({
      data: {
        title: "Issue Two",
        number: "2",
        fkSeries: seriesId,
        fkPublisher: publisherId,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    issueId2 = issue2.id;

    const variant2 = await prisma.variant.create({
      data: {
        fkIssue: issueId2,
        format: "Heft",
        variantLabel: "B",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    variantId2 = variant2.id;
  });

  afterEach(async () => {
    // Clean up created records in reverse order
    await prisma.story.updateMany({
      where: { fkIssue: { in: [issueId1, issueId2] } },
      data: { fkParent: null, fkReprint: null },
    });
    await prisma.storyAppearance.deleteMany({
      where: { story: { fkIssue: { in: [issueId1, issueId2] } } },
    });
    await prisma.storyIndividual.deleteMany({
      where: { story: { fkIssue: { in: [issueId1, issueId2] } } },
    });
    await prisma.story.deleteMany({
      where: { fkIssue: { in: [issueId1, issueId2] } },
    });
    await prisma.variant.deleteMany({
      where: {
        fkIssue: {
          in: [issueId1, issueId2],
        },
      },
    });
    await prisma.issue.deleteMany({
      where: {
        id: {
          in: [issueId1, issueId2],
        },
      },
    });
    await prisma.series.delete({
      where: {
        id: seriesId,
      },
    });
    await prisma.publisher.delete({
      where: {
        id: publisherId,
      },
    });
  });

  it("should re-parent variant on conflict and delete empty original issue", async () => {
    // Call editIssue to update Issue 1's number to "2" and change format/label
    const result = await editIssue({
      id: Number(issueId1),
      variantId: Number(variantId1),
      title: "Issue Two Updated",
      number: "2",
      format: "Heft",
      variant: "A", // unique label
      series: {
        title: seriesTitle,
        volume: 1,
        publisher: {
          name: publisherName,
          us: false,
        },
      },
    });

    expect(result.success).toBe(true);

    // Verify Variant 1 has been re-parented to Issue 2
    const updatedVariant1 = await prisma.variant.findUnique({
      where: { id: variantId1 },
    });
    expect(updatedVariant1).not.toBeNull();
    expect(updatedVariant1!.fkIssue).toBe(issueId2);

    // Verify Issue 1 has been deleted because it has no variants left
    const deletedIssue = await prisma.issue.findUnique({
      where: { id: issueId1 },
    });
    expect(deletedIssue).toBeNull();

    // Verify Issue 2 now has 2 variants (A and B)
    const issue2Variants = await prisma.variant.findMany({
      where: { fkIssue: issueId2 },
    });
    expect(issue2Variants).toHaveLength(2);
    expect(issue2Variants.map(v => v.variantLabel)).toContain("A");
    expect(issue2Variants.map(v => v.variantLabel)).toContain("B");
  });

  it("should throw an error if the variant format/label already exists in target issue", async () => {
    // Call editIssue with conflicting format and label on target issue (format "Heft", label "B")
    const result = await editIssue({
      id: Number(issueId1),
      variantId: Number(variantId1),
      title: "Issue Two Updated",
      number: "2",
      format: "Heft",
      variant: "B", // Conflicts with existing B variant on Issue 2
      series: {
        title: seriesTitle,
        volume: 1,
        publisher: {
          name: publisherName,
          us: false,
        },
      },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toContain("Variant already exists in target issue");
    }

    // Verify Variant 1 has NOT been re-parented
    const unchangedVariant1 = await prisma.variant.findUnique({
      where: { id: variantId1 },
    });
    expect(unchangedVariant1!.fkIssue).toBe(issueId1);

    // Verify Issue 1 still exists
    const issue1Exists = await prisma.issue.findUnique({
      where: { id: issueId1 },
    });
    expect(issue1Exists).not.toBeNull();
  });

  it("should edit an issue and update its stories successfully", async () => {
    // 1. Create a story on issueId1
    await prisma.story.create({
      data: {
        fkIssue: issueId1,
        number: 1n,
        part: "",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // 2. Call editIssue to update the issue and its stories
    const result = await editIssue({
      id: Number(issueId1),
      variantId: Number(variantId1),
      title: "Issue One Updated",
      number: "1",
      format: "Heft",
      variant: "A",
      series: {
        title: seriesTitle,
        volume: 1,
        publisher: {
          name: publisherName,
          us: false,
        },
      },
      stories: [
        {
          number: 1,
          title: "First Story Updated",
        },
        {
          number: 2,
          title: "Second Story",
        },
      ],
    });

    expect(result.success).toBe(true);

    // Clean up created stories
    await prisma.story.deleteMany({
      where: { fkIssue: issueId1 },
    });
  });

  it("should fail to edit an issue if its stories are referenced as a reprint (unless handled)", async () => {
    // 1. Create Story A on issueId1
    const storyA = await prisma.story.create({
      data: {
        fkIssue: issueId1,
        number: 1n,
        part: "",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // 2. Create Story B on issueId2, which is a reprint of Story A
    const storyB = await prisma.story.create({
      data: {
        fkIssue: issueId2,
        number: 1n,
        part: "",
        fkReprint: storyA.id,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // 3. Edit issueId1 (which will delete and recreate Story A)
    const result = await editIssue({
      id: Number(issueId1),
      variantId: Number(variantId1),
      title: "Issue One Updated",
      number: "1",
      format: "Heft",
      variant: "A",
      series: {
        title: seriesTitle,
        volume: 1,
        publisher: {
          name: publisherName,
          us: false,
        },
      },
      stories: [
        {
          number: 1,
          title: "First Story Updated",
        },
      ],
    });

    // Clean up
    await prisma.story.deleteMany({
      where: { id: { in: [storyA.id, storyB.id] } },
    });

    // Expect edit to succeed (it should handle clearing the reprint link instead of failing!)
    expect(result.success).toBe(true);
  });

  it("should not delete existing stories when creating a new variant for an existing issue without stories", async () => {
    // 1. Create a parent issue with stories
    const resultIssue1 = await createIssue({
      title: "Story Test Issue",
      number: "42",
      format: "Heft",
      variant: "A",
      series: {
        title: seriesTitle,
        volume: 1,
        publisher: {
          name: publisherName,
          us: false,
        },
      },
      stories: [
        {
          number: 1,
          title: "My Original Story",
        },
      ],
    });

    expect(resultIssue1.success).toBe(true);
    if (!resultIssue1.success) throw new Error("Expected resultIssue1 to be successful");
    const parentId = BigInt(resultIssue1.data.item.id);

    // Verify story was created
    const originalStories = await prisma.story.findMany({
      where: { fkIssue: parentId },
    });
    expect(originalStories.length).toBe(1);
    expect(originalStories[0].title).toBe("My Original Story");

    // 2. Create Variant B for the same issue, with empty stories array in input (simulates form submit)
    const resultIssue2 = await createIssue({
      title: "Story Test Issue",
      number: "42",
      format: "Heft",
      variant: "B",
      series: {
        title: seriesTitle,
        volume: 1,
        publisher: {
          name: publisherName,
          us: false,
        },
      },
      stories: [],
    });

    expect(resultIssue2.success).toBe(true);
    if (!resultIssue2.success) throw new Error("Expected resultIssue2 to be successful");
    expect(BigInt(resultIssue2.data.item.id)).toBe(parentId); // Reuses parent issue

    // 3. Verify story still exists on parent issue (was NOT deleted!)
    const afterStories = await prisma.story.findMany({
      where: { fkIssue: parentId },
    });
    expect(afterStories.length).toBe(1);
    expect(afterStories[0].title).toBe("My Original Story");

    // Clean up
    await prisma.story.deleteMany({
      where: { fkIssue: parentId },
    });
    await prisma.variant.deleteMany({
      where: { fkIssue: parentId },
    });
    await prisma.issue.delete({
      where: { id: parentId },
    });
  });

  it("should create and edit bundle items (collected issues) successfully", async () => {
    // Preemptive cleanup of any leftover dirty state from previous failed runs
    await prisma.issueBundleItem.deleteMany({
      where: { rawTitle: { in: ["Raw description of #10", "Freetext Only Issue #11"] } },
    });
    await prisma.issue.deleteMany({
      where: { series: { title: "Contained Series" } },
    });
    await prisma.series.deleteMany({
      where: { title: "Contained Series" },
    });

    // 1. Create a second issue (to bundle)
    const containedIssueRes = await createIssue({
      title: "Contained Issue",
      number: "10",
      format: "Heft",
      variant: "",
      series: {
        title: "Contained Series",
        volume: 1,
        publisher: {
          name: publisherName,
          us: false,
        },
      },
      stories: [],
    });
    expect(containedIssueRes.success).toBe(true);
    if (!containedIssueRes.success) throw new Error("Could not create contained issue");
    const containedIssueId = BigInt(containedIssueRes.data.item.id);

    // 2. Call editIssue on issueId1 to bundle the contained issue
    const result = await editIssue({
      id: Number(issueId1),
      variantId: Number(variantId1),
      title: "Williams Superband #9",
      number: "1",
      format: "Heft",
      variant: "A",
      series: {
        title: seriesTitle,
        volume: 1,
        publisher: {
          name: publisherName,
          us: false,
        },
      },
      stories: [],
      bundleItems: [
        {
          rawTitle: "Raw description of #10",
          addInfo: "Seiten 3-24",
          position: 1,
          containedIssue: {
            series: {
              title: "Contained Series",
              volume: 1,
              publisher: {
                name: publisherName,
                us: false,
              },
            },
            number: "10",
          },
        },
      ],
    });
    expect(result.success).toBe(true);

    // 3. Verify the bundle item was created successfully in database
    const dbBundleItems = await prisma.issueBundleItem.findMany({
      where: { fkBundleIssue: issueId1 },
    });
    expect(dbBundleItems.length).toBe(1);
    expect(dbBundleItems[0].fkContainedIssue).toBe(containedIssueId);
    expect(dbBundleItems[0].rawTitle).toBe("Raw description of #10");
    expect(dbBundleItems[0].addInfo).toBe("Seiten 3-24");
    expect(dbBundleItems[0].position).toBe(1);

    // 4. Update the bundle to remove the contained issue and change it to freetext rawTitle
    const updateResult = await editIssue({
      id: Number(issueId1),
      variantId: Number(variantId1),
      title: "Williams Superband #9",
      number: "1",
      format: "Heft",
      variant: "A",
      series: {
        title: seriesTitle,
        volume: 1,
        publisher: {
          name: publisherName,
          us: false,
        },
      },
      stories: [],
      bundleItems: [
        {
          rawTitle: "Freetext Only Issue #11",
          addInfo: "Seiten 25-48",
          position: 1,
          containedIssue: null,
        },
      ],
    });
    expect(updateResult.success).toBe(true);

    // 5. Verify the bundle items were updated correctly
    const dbBundleItems2 = await prisma.issueBundleItem.findMany({
      where: { fkBundleIssue: issueId1 },
    });
    expect(dbBundleItems2.length).toBe(1);
    expect(dbBundleItems2[0].fkContainedIssue).toBeNull();
    expect(dbBundleItems2[0].rawTitle).toBe("Freetext Only Issue #11");
    expect(dbBundleItems2[0].addInfo).toBe("Seiten 25-48");

    // Clean up
    await prisma.issueBundleItem.deleteMany({
      where: { fkBundleIssue: issueId1 },
    });
    await prisma.story.deleteMany({
      where: { fkIssue: containedIssueId },
    });
    await prisma.variant.deleteMany({
      where: { fkIssue: containedIssueId },
    });
    await prisma.issue.delete({
      where: { id: containedIssueId },
    });
    await prisma.series.deleteMany({
      where: { title: "Contained Series" },
    });
  });


  afterAll(async () => {
    await prisma.$disconnect();
    if (globalThis.__shortboxPrismaPool__) {
      await globalThis.__shortboxPrismaPool__.end();
    }
  });
});

describe("issues-write extracted helpers", () => {
  it("should_build_bundle_item_delete_where_with_normalized_variant_label", () => {
    expect(buildBundleItemDeleteWhere(10, 20, "  A  ")).toEqual({
      fkBundleIssue: 10n,
      OR: [
        { fkBundleVariant: 20n },
        {
          fkBundleVariant: null,
          versionLabel: "A",
        },
      ],
    });

    expect(buildBundleItemDeleteWhere(10, 20, "   ")).toEqual({
      fkBundleIssue: 10n,
      OR: [
        { fkBundleVariant: 20n },
        {
          fkBundleVariant: null,
          versionLabel: "",
        },
      ],
    });
  });

  it("should_build_bundle_item_create_data_with_normalized_fields_and_fallback_addinfo", () => {
    expect(
      buildBundleItemCreateData({
        bundleIssueId: 10,
        bundleVariantId: 20,
        containedIssueId: 30n,
        variant: " Variant B ",
        bundleItem: {
          rawTitle: "  Spider-Man #1 ",
          addinfo: "  Seiten 1-20 ",
          position: 0,
        },
      }),
    ).toEqual({
      fkBundleIssue: 10n,
      fkBundleVariant: 20n,
      fkContainedIssue: 30n,
      rawTitle: "Spider-Man #1",
      versionLabel: "Variant B",
      position: 1,
      addInfo: "Seiten 1-20",
    });
  });

  it("should_build_variant_identity_where_for_empty_and_non_empty_labels", () => {
    expect(buildVariantIdentityWhere(5n, " Heft ", "")).toEqual({
      fkIssue: 5n,
      format: "Heft",
      OR: [{ variantLabel: null }, { variantLabel: "" }],
    });

    expect(buildVariantIdentityWhere(5n, " Heft ", " A ")).toEqual({
      fkIssue: 5n,
      format: "Heft",
      variantLabel: "A",
    });
  });

  it("should_build_variant_update_data_with_optional_reparent_and_partial_flags", () => {
    const now = new Date("2026-01-01T00:00:00.000Z");

    expect(
      buildVariantUpdateData(
        {
          format: " Paperback ",
          variant: "",
          releasedate: "2026-02-03",
          pages: 120,
          price: 19.99,
          currency: " EUR ",
          isbn: " 123 ",
          limitation: "500",
          addinfo: " Limitiert ",
          verified: true,
        },
        99n,
        now,
      ),
    ).toEqual({
      fkIssue: 99n,
      format: "Paperback",
      variantLabel: null,
      releaseDate: new Date("2026-02-03T00:00:00.000Z"),
      pages: 120n,
      price: 19.99,
      currency: "EUR",
      isbn: "123",
      limitation: 500n,
      addInfo: "Limitiert",
      updatedAt: now,
      verified: true,
    });

    const withoutOptionalIds = buildVariantUpdateData(
      {
        format: "Heft",
        comicguideid: "42",
        gcdid: null,
      },
      undefined,
      now,
    );
    expect(withoutOptionalIds.fkIssue).toBeUndefined();
    expect(withoutOptionalIds.comicGuideId).toBe(42n);
    expect(withoutOptionalIds.gcdId).toBeNull();
  });

  it("should_build_variant_create_data_with_defaults", () => {
    const now = new Date("2026-01-01T00:00:00.000Z");

    expect(
      buildVariantCreateData(
        7n,
        {
          format: " Heft ",
          variant: " C ",
        },
        now,
      ),
    ).toEqual({
      fkIssue: 7n,
      format: "Heft",
      variantLabel: "C",
      releaseDate: null,
      pages: 0n,
      price: null,
      currency: "",
      comicGuideId: null,
      gcdId: null,
      productCode: null,
      productCodeFamily: null,
      productCodeNumber: null,
      isbn: "",
      limitation: null,
      addInfo: "",
      verified: false,
      collected: null,
      createdAt: now,
      updatedAt: now,
    });

    const withProductCode = buildVariantCreateData(
      7n,
      {
        format: "Softcover",
        productcode: "DAMSM010C",
      },
      now,
    );
    expect(withProductCode.productCode).toBe("DAMSM010C");
    expect(withProductCode.productCodeFamily).toBe("DAMSM");
    expect(withProductCode.productCodeNumber).toBe(10);
  });
});
