export type ClockType =
  | "analog"
  | "digital"
  | "flip"
  | "word"
  | "led"
  | "binary"
  | "world"
  | "circular";

export type TimerType = "stopwatch" | "countdown" | "pomodoro" | "work_session";

export type WidgetKind = ClockType | TimerType;

export interface WidgetConfig {
  id: string;
  kind: WidgetKind;
  title: string;
  size: "sm" | "md" | "lg";
  hourFormat: "12" | "24";
  showSeconds: boolean;
  showDate: boolean;
  showWeekday: boolean;
  theme: "auto" | "light" | "dark";
  animate: boolean;
  fontStyle: "mono" | "sans" | "serif";
  accentColor: string;
  timeZone?: string;
  cities?: Array<{ label: string; timeZone: string }>;
}

export interface WorkSessionRecord {
  id: string;
  projectName?: string;
  startedAt: number;
  endedAt: number;
  durationMs: number;
  note?: string;
}

export const WIDGET_CATALOG: Array<{
  kind: WidgetKind;
  category: "clock" | "timer";
  label: string;
  description: string;
}> = [
  { kind: "analog", category: "clock", label: "Analog Clock", description: "Classic face with smooth hour, minute, and second hands." },
  { kind: "digital", category: "clock", label: "Digital Clock", description: "Crisp HH:MM:SS display with 12h/24h and date options." },
  { kind: "flip", category: "clock", label: "Flip Clock", description: "Animated split-flap style time panels." },
  { kind: "word", category: "clock", label: "Word Clock", description: "Human-readable time in words (e.g. IT IS TEN PAST FIVE)." },
  { kind: "led", category: "clock", label: "LED Clock", description: "High-contrast LED digits with optional glow." },
  { kind: "binary", category: "clock", label: "Binary Clock", description: "Hours, minutes, and seconds in binary bits." },
  { kind: "world", category: "clock", label: "World Clock", description: "Track multiple cities and UTC offsets." },
  { kind: "circular", category: "clock", label: "Circular Progress Clock", description: "Radial rings for hours, minutes, and seconds." },
  { kind: "stopwatch", category: "timer", label: "Stopwatch", description: "Accurate elapsed timer with lap recording." },
  { kind: "countdown", category: "timer", label: "Countdown Timer", description: "Set hours, minutes, seconds with completion alert." },
  { kind: "pomodoro", category: "timer", label: "Pomodoro Timer", description: "Work, short break, and long break cycles." },
  { kind: "work_session", category: "timer", label: "Work Session Timer", description: "Track billable work sessions with local history." },
];

export const DEFAULT_CITIES: Array<{ label: string; timeZone: string }> = [
  { label: "New York", timeZone: "America/New_York" },
  { label: "London", timeZone: "Europe/London" },
  { label: "Mumbai", timeZone: "Asia/Kolkata" },
  { label: "Tokyo", timeZone: "Asia/Tokyo" },
];

export function createDefaultWidget(kind: WidgetKind, id?: string): WidgetConfig {
  const meta = WIDGET_CATALOG.find((w) => w.kind === kind);
  return {
    id: id || `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind,
    title: meta?.label || kind,
    size: kind === "world" || kind === "work_session" ? "md" : "sm",
    hourFormat: "12",
    showSeconds: true,
    showDate: true,
    showWeekday: true,
    theme: "auto",
    animate: true,
    fontStyle: "mono",
    accentColor: "#8b6b4a",
    cities: kind === "world" ? [...DEFAULT_CITIES] : undefined,
  };
}

export function getDefaultDashboardWidgets(): WidgetConfig[] {
  return [
    createDefaultWidget("digital", "default-digital"),
    createDefaultWidget("pomodoro", "default-pomodoro"),
    createDefaultWidget("work_session", "default-work-session"),
  ];
}

export function formatClockParts(
  date: Date,
  opts: {
    hourFormat?: "12" | "24";
    showSeconds?: boolean;
    timeZone?: string;
  } = {}
): {
  hours: string;
  minutes: string;
  seconds: string;
  period: string;
  dateText: string;
  weekdayText: string;
} {
  const hour12 = opts.hourFormat === "12";
  const tz = opts.timeZone || undefined;

  const timeParts = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12,
    timeZone: tz,
  }).formatToParts(date);

  const getPart = (type: string) => timeParts.find((p) => p.type === type)?.value || "00";
  const dateText = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: tz,
  }).format(date);
  const weekdayText = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    timeZone: tz,
  }).format(date);

  return {
    hours: getPart("hour").padStart(2, "0"),
    minutes: getPart("minute").padStart(2, "0"),
    seconds: getPart("second").padStart(2, "0"),
    period: hour12 ? getPart("dayPeriod").toUpperCase() : "",
    dateText,
    weekdayText,
  };
}

const NUMBER_WORDS: Record<number, string> = {
  0: "TWELVE",
  1: "ONE",
  2: "TWO",
  3: "THREE",
  4: "FOUR",
  5: "FIVE",
  6: "SIX",
  7: "SEVEN",
  8: "EIGHT",
  9: "NINE",
  10: "TEN",
  11: "ELEVEN",
  12: "TWELVE",
  13: "THIRTEEN",
  14: "FOURTEEN",
  15: "QUARTER",
  16: "SIXTEEN",
  17: "SEVENTEEN",
  18: "EIGHTEEN",
  19: "NINETEEN",
  20: "TWENTY",
  21: "TWENTY ONE",
  22: "TWENTY TWO",
  23: "TWENTY THREE",
  24: "TWENTY FOUR",
  25: "TWENTY FIVE",
  26: "TWENTY SIX",
  27: "TWENTY SEVEN",
  28: "TWENTY EIGHT",
  29: "TWENTY NINE",
  30: "HALF",
};

export function toWordClockText(date: Date): string {
  const mins = date.getMinutes();
  const rawHour = date.getHours() % 12;
  const hourWord = NUMBER_WORDS[rawHour === 0 ? 12 : rawHour]!;
  const nextHourWord = NUMBER_WORDS[(rawHour + 1) % 12 === 0 ? 12 : (rawHour + 1) % 12]!;

  if (mins === 0) return `IT IS ${hourWord} O'CLOCK`;
  if (mins === 15) return `IT IS QUARTER PAST ${hourWord}`;
  if (mins === 30) return `IT IS HALF PAST ${hourWord}`;
  if (mins === 45) return `IT IS QUARTER TO ${nextHourWord}`;
  if (mins < 30) return `IT IS ${NUMBER_WORDS[mins]} PAST ${hourWord}`;
  const toMins = 60 - mins;
  return `IT IS ${NUMBER_WORDS[toMins]} TO ${nextHourWord}`;
}

export function toBinaryTime(date: Date): {
  hours: boolean[];
  minutes: boolean[];
  seconds: boolean[];
} {
  const toBits = (val: number, len: number) =>
    val
      .toString(2)
      .padStart(len, "0")
      .split("")
      .map((c) => c === "1");

  return {
    hours: toBits(date.getHours(), 5),
    minutes: toBits(date.getMinutes(), 6),
    seconds: toBits(date.getSeconds(), 6),
  };
}

export function getCityTimeInfo(date: Date, timeZone: string): {
  time: string;
  offset: string;
} {
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone,
  }).format(date);

  const offsetPart =
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "shortOffset",
    })
      .formatToParts(date)
      .find((p) => p.type === "timeZoneName")?.value || "UTC";

  return { time, offset: offsetPart };
}
