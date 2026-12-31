import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Shortbox",
    short_name: "Shortbox",
    description:
      "Shortbox listet deutsche und US-Marvel-Veröffentlichungen serverseitig und detailreich auf.",
    start_url: "/de",
    display: "standalone",
    background_color: "#0b0d12",
    theme_color: "#e11d48",
    icons: [
      {
        src: "/Shortbox_Logo.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
