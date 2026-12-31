import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Shortbox",
    short_name: "Shortbox",
    description:
      "Shortbox listet deutsche und US-Marvel-Veröffentlichungen serverseitig und detailreich auf.",
    start_url: "/de",
    scope: "/",
    display: "standalone",
    background_color: "#0b0d12",
    theme_color: "#e11d48",
    icons: [
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
