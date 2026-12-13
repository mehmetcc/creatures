import { LOCAL_CHARACTERS } from "../data";
import type {
  LocalAvailability,
  LocalCharacterDef,
  RoomId,
  WeatherKind,
} from "../types";

export interface PresenceContext {
  hour: number;
  weekday: number;
  weather: WeatherKind;
  /** YYYY-MM-DD, used to keep `chance` stable for a whole day. */
  dateKey: string;
}

export function buildPresenceContext(
  now: Date,
  weather: WeatherKind
): PresenceContext {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return {
    hour: now.getHours(),
    weekday: now.getDay(),
    weather,
    dateKey: `${year}-${month}-${day}`,
  };
}

export function presenceKey(ctx: PresenceContext): string {
  return `${ctx.dateKey}|${ctx.hour}|${ctx.weekday}|${ctx.weather}`;
}

function matchesHours(hour: number, range: [number, number]): boolean {
  const [start, end] = range;
  if (start === end) return true;
  if (start < end) return hour >= start && hour < end;
  // Overnight window, e.g. [21, 5].
  return hour >= start || hour < end;
}

function dailyRoll(id: string, dateKey: string): number {
  let hash = 2166136261;
  const source = `${dateKey}:${id}`;
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 1000) / 1000;
}

export function matchesAvailability(
  when: LocalAvailability | undefined,
  ctx: PresenceContext,
  id = "hotspot"
): boolean {
  if (!when) return true;

  if (when.weather && !when.weather.includes(ctx.weather)) return false;
  if (when.weekdays && !when.weekdays.includes(ctx.weekday)) return false;
  if (when.hours && !matchesHours(ctx.hour, when.hours)) return false;
  if (typeof when.chance === "number" && when.chance < 1) {
    if (dailyRoll(id, ctx.dateKey) >= when.chance) return false;
  }
  return true;
}

export function isLocalAvailable(
  def: LocalCharacterDef,
  ctx: PresenceContext
): boolean {
  return matchesAvailability(def.when, ctx, def.id);
}

export function localsForRoom(
  roomId: RoomId,
  ctx: PresenceContext
): LocalCharacterDef[] {
  return LOCAL_CHARACTERS.filter(
    (loc) => loc.room === roomId && isLocalAvailable(loc, ctx)
  );
}
