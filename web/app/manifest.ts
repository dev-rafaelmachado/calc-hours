import type { MetadataRoute } from "next"

const shortcutIcon = [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }]

/** Makes the app installable. There is no service worker: it needs the network. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Hours Commander",
    short_name: "Horas",
    description: "Controle de jornada por batidas, com previsão da semana e relatório mensal.",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // No shortcut punches the clock: a punch is always a deliberate tap on Hoje.
    shortcuts: [
      { name: "Hoje", url: "/", icons: shortcutIcon },
      { name: "Semana", url: "/semana", icons: shortcutIcon },
      { name: "Registros", url: "/registros", icons: shortcutIcon },
    ],
  }
}
