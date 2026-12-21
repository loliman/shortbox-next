import {
  areResponsiveGuessesEqual,
  DEFAULT_INITIAL_RESPONSIVE_GUESS,
  DESKTOP_MEDIA_QUERY,
  getClientResponsiveGuess,
  getInitialResponsiveGuess,
  LANDSCAPE_MEDIA_QUERY,
  parseResponsiveGuessCookie,
  PHONE_MEDIA_QUERY,
  RESPONSIVE_GUESS_COOKIE_NAME,
  serializeResponsiveGuess,
} from "./responsiveGuess";

describe("responsiveGuess", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    delete (globalThis as { window?: unknown }).window;
    delete (globalThis as { document?: unknown }).document;
    delete (globalThis as { matchMedia?: unknown }).matchMedia;
  });

  it("should expose a desktop-landscape SSR-neutral default", () => {
    expect(DEFAULT_INITIAL_RESPONSIVE_GUESS).toEqual({
      isPhone: false,
      isDesktop: true,
      isLandscape: true,
    });
    expect(getInitialResponsiveGuess()).toEqual(DEFAULT_INITIAL_RESPONSIVE_GUESS);
  });

  it("should serialize and parse stored cookie values round-trip", () => {
    const tabletPortrait = { isPhone: false, isDesktop: false, isLandscape: false };
    const serialized = serializeResponsiveGuess(tabletPortrait);

    expect(serialized).toBe("tablet-portrait");
    expect(
      parseResponsiveGuessCookie(`foo=bar; ${RESPONSIVE_GUESS_COOKIE_NAME}=${serialized}; baz=1`)
    ).toEqual(tabletPortrait);
    expect(parseResponsiveGuessCookie("foo=bar")).toBeNull();
  });

  it("should compare responsive guesses by value", () => {
    expect(
      areResponsiveGuessesEqual(
        { isPhone: false, isDesktop: true, isLandscape: true },
        { isPhone: false, isDesktop: true, isLandscape: true }
      )
    ).toBe(true);
    expect(
      areResponsiveGuessesEqual(
        { isPhone: false, isDesktop: true, isLandscape: true },
        { isPhone: true, isDesktop: false, isLandscape: false }
      )
    ).toBe(false);
  });

  it("should return SSR-neutral default in getClientResponsiveGuess when window is undefined", () => {
    expect(getClientResponsiveGuess()).toEqual(DEFAULT_INITIAL_RESPONSIVE_GUESS);
  });

  it("should read viewport state from matchMedia on client when available", () => {
    (globalThis as { window?: unknown }).window = globalThis;
    (globalThis as { matchMedia?: unknown }).matchMedia = (query: string) => ({
      matches: query === PHONE_MEDIA_QUERY,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    });

    expect(getClientResponsiveGuess()).toEqual({
      isPhone: true,
      isDesktop: false,
      isLandscape: false,
    });
  });

  it("should fall back to stored cookie when matchMedia is unavailable", () => {
    (globalThis as { window?: unknown }).window = globalThis;
    (globalThis as { document?: unknown }).document = {
      cookie: `${RESPONSIVE_GUESS_COOKIE_NAME}=tablet-landscape`,
    };

    expect(getClientResponsiveGuess()).toEqual({
      isPhone: false,
      isDesktop: false,
      isLandscape: true,
    });
  });

  it("should evaluate desktop landscape from matchMedia when desktop and landscape match", () => {
    (globalThis as { window?: unknown }).window = globalThis;
    (globalThis as { matchMedia?: unknown }).matchMedia = (query: string) => ({
      matches: query === DESKTOP_MEDIA_QUERY || query === LANDSCAPE_MEDIA_QUERY,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    });

    expect(getClientResponsiveGuess()).toEqual({
      isPhone: false,
      isDesktop: true,
      isLandscape: true,
    });
  });
});
