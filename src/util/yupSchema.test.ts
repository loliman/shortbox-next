import { PublisherSchema } from "./yupSchema";

describe("PublisherSchema", () => {
  it("should accept an ongoing publisher with startyear 2019 and endyear 0", async () => {
    const validated = await PublisherSchema.validate(
      {
        name: "Retrofabrik",
        startyear: 2019,
        endyear: 0,
        addinfo: "",
        us: false,
      },
      { stripUnknown: true }
    );

    expect(validated).toEqual({
      name: "Retrofabrik",
      startyear: 2019,
      endyear: 0,
      addinfo: "",
      us: false,
    });
  });

  it("should preserve the us flag when stripUnknown is enabled", async () => {
    const validated = await PublisherSchema.validate(
      {
        name: "Marvel Comics",
        startyear: 1961,
        endyear: 0,
        addinfo: "",
        us: true,
      },
      { stripUnknown: true }
    );

    expect(validated.us).toBe(true);
  });

  it("should reject startyear greater than non-zero endyear", async () => {
    await expect(
      PublisherSchema.validate({
        name: "Retrofabrik",
        startyear: 2019,
        endyear: 2018,
        addinfo: "",
        us: false,
      })
    ).rejects.toThrow("Das Startjahr darf nicht größer als das Endjahr sein");
  });
});
