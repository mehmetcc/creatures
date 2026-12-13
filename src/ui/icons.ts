import type { WeatherKind } from "../types";

export type IconName =
  | "vinyl"
  | "map"
  | "shop"
  | "bag"
  | "brush"
  | "sketchbook"
  | "stamp"
  | "arcade"
  | "headphones"
  | "rain"
  | "volume"
  | "volumeOff"
  | "heart"
  | "coffee"
  | "moon"
  | "sun"
  | "star"
  | "profile"
  | "skull"
  | "play"
  | "stop"
  | "prev"
  | "next"
  | "pen"
  | "trash"
  | "pin"
  | "coin"
  | "eye"
  | "camera"
  | "fog"
  | "snow"
  | "storm"
  | "locate"
  | "shuffle";

const ICON_PATHS: Record<IconName, string> = {
  vinyl:
    '<circle cx="7.5" cy="7.5" r="6.2"/><circle cx="7.5" cy="7.5" r="2.2"/><path d="M4.2 5.2a4.2 4.2 0 0 1 2.2-1.7"/>',
  map:
    '<path d="M1.5 3.2 5.5 1.8l4 1.6 4-1.6v9.8l-4 1.6-4-1.6-4 1.4z"/><path d="M5.5 1.8v9.8M9.5 3.4v9.8"/>',
  shop:
    '<path d="M2 5.5 3.2 2h8.6L13 5.5"/><path d="M2 5.5h11v7.5H2z"/><path d="M5.5 13V9h4v4"/>',
  bag:
    '<path d="M3 5h9l.8 8H2.2z"/><path d="M5.2 5V3.7a2.3 2.3 0 0 1 4.6 0V5"/>',
  brush:
    '<path d="m11.5 2 1.5 1.5-5.6 5.6-1.5-1.5z"/><path d="M5.8 7.7C4.2 7.7 3.5 9 3 10.5c-.4 1-.9 1.6-1.5 1.8 1.5.8 3.8.5 4.9-.8.7-.8.9-2.1-.6-3.8z"/>',
  sketchbook:
    '<rect x="3" y="1.8" width="9.5" height="11.4" rx="1"/><path d="M1.8 4h2.2M1.8 7.5h2.2M1.8 11h2.2M5.8 5.2h4.6M5.8 8h3.4"/>',
  stamp:
    '<path d="M5.5 6.8V4.2a2 2 0 1 1 4 0v2.6"/><path d="M2.5 9.2h10v2.3h-10z"/><path d="M4 9.2c0-1.5 1.2-2.4 3.5-2.4s3.5.9 3.5 2.4"/><path d="M2 13h11"/>',
  arcade:
    '<rect x="2.2" y="2" width="10.6" height="6.8" rx="1"/><path d="M2.2 8.8 1.5 13h12l-.7-4.2"/><circle cx="5.2" cy="10.8" r="0.8"/><path d="M8.6 10.8h2.2"/>',
  headphones:
    '<path d="M2.5 9.2V7.5a5 5 0 0 1 10 0v1.7"/><rect x="1.8" y="8.6" width="2.4" height="4.2" rx="1"/><rect x="10.8" y="8.6" width="2.4" height="4.2" rx="1"/>',
  rain:
    '<path d="M3.5 8.5a2.6 2.6 0 0 1 .4-5.1 3.5 3.5 0 0 1 6.7-.5A2.3 2.3 0 0 1 11.2 8.5z"/><path d="m4.5 10.5-.8 2.3M7.7 10.5l-.8 2.3M10.9 10.5l-.8 2.3"/>',
  volume:
    '<path d="M2 5.5h2.8L8.2 2.8v9.4L4.8 9.5H2z"/><path d="M10.5 5.2a3.2 3.2 0 0 1 0 4.6M12.2 3.5a5.5 5.5 0 0 1 0 8"/>',
  volumeOff:
    '<path d="M2 5.5h2.8L8.2 2.8v9.4L4.8 9.5H2z"/><path d="m10.2 5.2 3.6 4.6M13.8 5.2l-3.6 4.6"/>',
  heart:
    '<path d="M7.5 13 2.6 8.2a3.1 3.1 0 0 1 4.4-4.4l.5.5.5-.5a3.1 3.1 0 0 1 4.4 4.4z"/>',
  coffee:
    '<path d="M2.5 5.2h7.8v5.2a2.8 2.8 0 0 1-2.8 2.8H5.3a2.8 2.8 0 0 1-2.8-2.8z"/><path d="M10.3 6.2h1.5a1.6 1.6 0 0 1 0 3.2h-1.5"/><path d="M4.8 2.2c0 1 .8 1 .8 2M7.6 2.2c0 1 .8 1 .8 2"/>',
  moon:
    '<path d="M11.6 9.8A5.2 5.2 0 0 1 5.2 3.4a5.4 5.4 0 1 0 6.4 6.4z"/>',
  sun:
    '<circle cx="7.5" cy="7.5" r="3"/><path d="M7.5 1.2v1.8M7.5 12v1.8M1.2 7.5h1.8M12 7.5h1.8M3 3l1.3 1.3M10.7 10.7 12 12M12 3l-1.3 1.3M4.3 10.7 3 12"/>',
  star:
    '<path d="m7.5 1.6 1.8 3.9 4.2.5-3.1 2.9.8 4.2-3.7-2.1-3.7 2.1.8-4.2-3.1-2.9 4.2-.5z"/>',
  profile:
    '<circle cx="7.5" cy="4.8" r="2.7"/><path d="M2.4 13.2a5.1 5.1 0 0 1 10.2 0"/>',
  skull:
    '<path d="M3 7.2a4.5 4.5 0 1 1 9 0c0 1.6-.8 2.8-1.8 3.4V12.5H4.8v-1.9C3.8 10 3 8.8 3 7.2z"/><circle cx="5.7" cy="7.2" r="0.9"/><circle cx="9.3" cy="7.2" r="0.9"/><path d="M6.4 12.5v-1.5M8.6 12.5v-1.5"/>',
  play: '<polygon points="4,2.5 12.2,7.5 4,12.5"/>',
  stop: '<rect x="3.2" y="3.2" width="8.6" height="8.6"/>',
  prev: '<polygon points="11.5,2.8 5,7.5 11.5,12.2"/><line x1="3.4" y1="2.8" x2="3.4" y2="12.2"/>',
  next: '<polygon points="3.5,2.8 10,7.5 3.5,12.2"/><line x1="11.6" y1="2.8" x2="11.6" y2="12.2"/>',
  pen: '<path d="m10.8 2 2.2 2.2-7.5 7.5-3 .8.8-3z"/>',
  trash:
    '<path d="M2.5 4h10M5.5 4V2.4h4V4M3.8 4l.7 8.8h6l.7-8.8"/>',
  pin: '<path d="M5 2.2h5l-.6 3.6 1.8 1.8v1.2H3.8V7.6l1.8-1.8zM7.5 8.8v4.2"/>',
  coin:
    '<circle cx="7.5" cy="7.5" r="5.8"/><path d="M7.5 4.2v6.6M5.8 6c0-.8.8-1.3 1.7-1.3s1.7.5 1.7 1.3c0 1.4-3.4 1.2-3.4 2.7 0 .8.8 1.3 1.7 1.3s1.7-.5 1.7-1.3"/>',
  eye:
    '<path d="M1.5 7.5s2.4-4 6-4 6 4 6 4-2.4 4-6 4-6-4-6-4z"/><circle cx="7.5" cy="7.5" r="1.8"/>',
  camera:
    '<path d="M1.8 5.2h2.4l1-1.9h4.6l1 1.9h2.4v7.6H1.8z"/><circle cx="7.5" cy="8.9" r="2.3"/>',
  fog:
    '<path d="M2 5.2h11M3.2 8h8.6M1.8 10.8h10.4"/>',
  snow:
    '<path d="M7.5 2v11M2.7 4.8l9.6 5.4M12.3 4.8l-9.6 5.4"/>',
  storm:
    '<path d="M3.5 7.8a2.5 2.5 0 0 1 .4-4.9 3.4 3.4 0 0 1 6.5-.5A2.2 2.2 0 0 1 11.2 7.8z"/><path d="M8 7.8 5.8 11h2.3l-1.1 2.6 3.2-3.8H7.9z"/>',
  locate:
    '<circle cx="7.5" cy="7.5" r="3.4"/><path d="M7.5 1.6v2.2M7.5 11.2v2.2M1.6 7.5h2.2M11.2 7.5h2.2"/>',
  shuffle:
    '<path d="M2 4.5h2.5l4.8 6h3.2M2 10.5h2.5l1.6-2M8.9 5.5l.4-.5h3.2"/><path d="m10.8 3.2 2 1.8-2 1.8M10.8 8.7l2 1.8-2 1.8"/>',
};

export function iconSvg(name: string): string {
  const path = ICON_PATHS[name as IconName] ?? ICON_PATHS.star;
  return `<span class="cc-ico" aria-hidden="true"><svg viewBox="0 0 15 15" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">${path}</svg></span>`;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getEmoteSvgName(emoteId: string): IconName {
  switch (emoteId) {
    case "raincloud":
      return "rain";
    case "heartbreak":
      return "heart";
    case "headphones":
      return "headphones";
    case "vinyl":
      return "vinyl";
    case "sketch":
      return "pen";
    case "eyeroll":
      return "eye";
    case "coffee":
      return "coffee";
    default:
      return "star";
  }
}

export function getStampSvgName(stampId: string): IconName {
  switch (stampId) {
    case "first-waddle":
      return "map";
    case "foodie":
      return "coffee";
    case "big-spender":
      return "shop";
    case "zine-artist":
      return "sketchbook";
    case "paint-collector":
      return "brush";
    case "local-scene":
      return "headphones";
    case "berry-pro":
      return "vinyl";
    case "bubble-wiz":
      return "arcade";
    case "sharpshooter":
      return "pen";
    case "interior-designer":
      return "pin";
    case "midnight-regular":
      return "moon";
    case "street-patron":
      return "coin";
    default:
      return "stamp";
  }
}

export function getWeatherIconName(kind: WeatherKind): IconName {
  switch (kind) {
    case "sunny":
      return "sun";
    case "clear":
      return "moon";
    case "overcast":
      return "fog";
    case "snow":
      return "snow";
    case "storm":
      return "storm";
    default:
      return "rain";
  }
}
