import { RateLimiterMemory, RateLimiterPostgres } from "rate-limiter-flexible";
import {
  asRateLimiterRes,
  createRateLimiter,
  extractClientIp,
  toRetryAfterSeconds,
} from "./rate-limit";

function makeRequest(headersMap: Record<string, string | undefined>) {
  return {
    headers: {
      get(name: string): string | null {
        const key = Object.keys(headersMap).find(
          (candidate) => candidate.toLowerCase() === name.toLowerCase()
        );
        return key ? (headersMap[key] ?? null) : null;
      },
    },
  };
}

describe("extractClientIp", () => {
  it("should return the first trimmed IP from x-forwarded-for", () => {
    const req = makeRequest({
      "x-forwarded-for": " 203.0.113.10 , 70.41.3.18, 150.172.238.178 ",
      "x-real-ip": "198.51.100.1",
    });

    expect(extractClientIp(req)).toBe("203.0.113.10");
  });

  it("should fall back to x-real-ip when x-forwarded-for is empty or missing", () => {
    const req = makeRequest({
      "x-forwarded-for": "  ,  ",
      "x-real-ip": " 198.51.100.42 ",
    });

    expect(extractClientIp(req)).toBe("198.51.100.42");
  });

  it("should return unknown when no IP headers are present", () => {
    const req = makeRequest({});

    expect(extractClientIp(req)).toBe("unknown");
  });
});

describe("toRetryAfterSeconds", () => {
  it("should return at least 1 second for missing or non-positive values", () => {
    expect(toRetryAfterSeconds(undefined)).toBe(1);
    expect(toRetryAfterSeconds(0)).toBe(1);
    expect(toRetryAfterSeconds(-500)).toBe(1);
  });

  it("should round up milliseconds to whole seconds", () => {
    expect(toRetryAfterSeconds(1)).toBe(1);
    expect(toRetryAfterSeconds(1001)).toBe(2);
    expect(toRetryAfterSeconds(60_000)).toBe(60);
  });
});

describe("asRateLimiterRes", () => {
  it("should return the error object when it matches RateLimiterRes shape", () => {
    const res = { msBeforeNext: 1500, remainingPoints: 0 };
    expect(asRateLimiterRes(res)).toBe(res);
  });

  it("should return null for non-rate-limiter errors", () => {
    expect(asRateLimiterRes(null)).toBeNull();
    expect(asRateLimiterRes(new Error("boom"))).toBeNull();
    expect(asRateLimiterRes({ msBeforeNext: 100 })).toBeNull();
  });
});

describe("createRateLimiter", () => {
  it("should create a RateLimiterMemory in test environment by default and enforce points", async () => {
    const limiter = createRateLimiter({
      keyPrefix: "test_memory_limiter",
      points: 2,
      duration: 60,
    });

    expect(limiter).toBeInstanceOf(RateLimiterMemory);

    await expect(limiter.consume("ip-1", 1)).resolves.toMatchObject({
      remainingPoints: 1,
    });
    await expect(limiter.consume("ip-1", 1)).resolves.toMatchObject({
      remainingPoints: 0,
    });
    await expect(limiter.consume("ip-1", 1)).rejects.toMatchObject({
      remainingPoints: 0,
    });
  });

  it("should create a RateLimiterPostgres when usePostgres is true with a storeClient", () => {
    const mockStoreClient = {
      query: jest.fn().mockResolvedValue({ rows: [] }),
    };

    const limiter = createRateLimiter({
      keyPrefix: "test_pg_limiter",
      points: 5,
      duration: 60,
      usePostgres: true,
      storeClient: mockStoreClient,
    });

    expect(limiter).toBeInstanceOf(RateLimiterPostgres);
  });
});
