"use client";

import React from "react";
import {
  areResponsiveGuessesEqual,
  DEFAULT_INITIAL_RESPONSIVE_GUESS,
  DESKTOP_MEDIA_QUERY,
  getClientResponsiveGuess,
  LANDSCAPE_MEDIA_QUERY,
  PHONE_MEDIA_QUERY,
  type InitialResponsiveGuess,
} from "./responsiveGuess";

const ResponsiveGuessContext = React.createContext<InitialResponsiveGuess | null>(null);

type ResponsiveGuessProviderProps = {
  children?: React.ReactNode;
  initialGuess?: InitialResponsiveGuess;
};

export function ResponsiveGuessProvider(props: Readonly<ResponsiveGuessProviderProps>) {
  const [guess, setGuess] = React.useState<InitialResponsiveGuess>(
    () => props.initialGuess ?? DEFAULT_INITIAL_RESPONSIVE_GUESS
  );

  React.useEffect(() => {
    if (globalThis.window === undefined) return;

    const syncGuess = () => {
      const next = getClientResponsiveGuess();
      setGuess((prev) => (areResponsiveGuessesEqual(prev, next) ? prev : next));
    };

    syncGuess();

    if (typeof globalThis.matchMedia !== "function") {
      return;
    }

    const phoneMediaQuery = globalThis.matchMedia(PHONE_MEDIA_QUERY);
    const desktopMediaQuery = globalThis.matchMedia(DESKTOP_MEDIA_QUERY);
    const landscapeMediaQuery = globalThis.matchMedia(LANDSCAPE_MEDIA_QUERY);

    phoneMediaQuery.addEventListener("change", syncGuess);
    desktopMediaQuery.addEventListener("change", syncGuess);
    landscapeMediaQuery.addEventListener("change", syncGuess);
    globalThis.addEventListener("resize", syncGuess);
    globalThis.addEventListener("orientationchange", syncGuess);

    return () => {
      phoneMediaQuery.removeEventListener("change", syncGuess);
      desktopMediaQuery.removeEventListener("change", syncGuess);
      landscapeMediaQuery.removeEventListener("change", syncGuess);
      globalThis.removeEventListener("resize", syncGuess);
      globalThis.removeEventListener("orientationchange", syncGuess);
    };
  }, []);

  return (
    <ResponsiveGuessContext.Provider value={guess}>
      {props.children ?? null}
    </ResponsiveGuessContext.Provider>
  );
}

export function useInitialResponsiveGuess() {
  return React.useContext(ResponsiveGuessContext);
}
