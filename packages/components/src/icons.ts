export type IconDefinition = {
  id: string;
  label: string;
  /** Path SVG 24×24 (stroke ou fill selon `fill`). */
  path: string;
  fill?: boolean;
};

/** Jeu d'icônes intégré, insérables dans un bouton, une carte… */
export const ICONS: IconDefinition[] = [
  { id: "arrow-right", label: "Arrow right", path: "M5 12h14M13 6l6 6-6 6" },
  { id: "check", label: "Check", path: "M20 6 9 17l-5-5" },
  {
    id: "star",
    label: "Star",
    path: "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z",
    fill: true,
  },
  {
    id: "heart",
    label: "Heart",
    path: "M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z",
  },
  { id: "home", label: "Home", path: "M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5" },
  { id: "mail", label: "Mail", path: "M4 4h16v16H4zM4 6l8 7 8-7" },
  {
    id: "phone",
    label: "Phone",
    path: "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.9.34 1.79.65 2.64a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.44-1.22a2 2 0 0 1 2.11-.45c.85.31 1.74.53 2.64.65A2 2 0 0 1 22 16.92z",
  },
  {
    id: "map-pin",
    label: "Map pin",
    path: "M21 10c0 7-9 12-9 12S3 17 3 10a9 9 0 0 1 18 0zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  },
  { id: "calendar", label: "Calendar", path: "M4 5h16v16H4zM4 9h16M8 3v4M16 3v4" },
  { id: "clock", label: "Clock", path: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2" },
  {
    id: "user",
    label: "User",
    path: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  },
  {
    id: "users",
    label: "Users",
    path: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  },
  {
    id: "cart",
    label: "Shopping cart",
    path: "M6 6h15l-1.5 9h-12L6 6zM6 6 5 3H2M9 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM18 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
  },
  { id: "search", label: "Search", path: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35" },
  { id: "menu", label: "Menu", path: "M3 6h18M3 12h18M3 18h18" },
  { id: "x", label: "Close", path: "M18 6 6 18M6 6l12 12" },
  { id: "chevron-down", label: "Chevron down", path: "M6 9l6 6 6-6" },
  { id: "external", label: "External link", path: "M18 13v6H5V6h6M15 3h6v6M10 14 21 3" },
  { id: "send", label: "Send", path: "M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z" },
  {
    id: "globe",
    label: "Globe",
    path: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z",
  },
  { id: "zap", label: "Zap", path: "M13 2 3 14h9l-1 8 10-12h-9l1-8z" },
  { id: "play", label: "Play", path: "M6 4l14 8-14 8V4z", fill: true },
];

export function getIcon(id: string): IconDefinition {
  return ICONS.find((icon) => icon.id === id) ?? ICONS[0];
}
