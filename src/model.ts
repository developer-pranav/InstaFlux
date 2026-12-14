import { z } from "zod";
export const actions = [
  "emoji",
  "text",
  "reply",
  "dm",
  "miniChat",
  "toggleStrip",
  "lock",
  "hide",
  "fullscreen",
  "settings",
  "reload",
  "back",
  "forward",
] as const;
export function chord(
  e: Pick<
    KeyboardEvent,
    "code" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey"
  >,
) {
  if (e.metaKey) return "";
  return (
    (e.ctrlKey ? "Ctrl+" : "") +
    (e.altKey ? "Alt+" : "") +
    (e.shiftKey ? "Shift+" : "") +
    e.code.replace(/^(Key|Digit|Arrow)/, "")
  );
}
export const validKey = (s: string) =>
  s === "Insert" ||
  (/^(Ctrl\+)?(Alt\+)?(Shift\+)?(F([1-9]|1[012])|[A-Z0-9]|Left|Right|Comma)$/.test(
    s,
  ) &&
    (/^(Ctrl|Alt)\+/.test(s) || /^(Shift\+)?F\d+$/.test(s)) &&
    !/^(Ctrl\+)?Alt\+(Shift\+)?F4$|^Alt\+Shift\+F(10|12)$/.test(s));
const text = z.string().max(6000);
const binding = z.strictObject({
  key: z.string().refine(validKey, "Use Insert, Ctrl, Alt or a function key"),
  action: z.enum(actions),
  value: text,
  enabled: z.boolean(),
});
const reply = z.strictObject({
  id: z.uuid(),
  name: z.string().trim().min(1).max(100),
  text: text.min(1),
  trigger: z.string().max(64).regex(/^\S*$/),
  enabled: z.boolean(),
});
export type Binding = z.infer<typeof binding>;
export type Reply = z.infer<typeof reply>;
export const emojis = [
  "❤️",
  "😭",
  "😂",
  "🥹",
  "😘",
  "🫠",
  "💀",
  "🫶",
  "🙄",
  "🤌",
  "🥰",
  "✨",
];
export const defaults: Binding[] = [
  ...emojis.map((value, i) => ({
    key: "F" + (i + 1),
    value,
    action: "emoji" as const,
    enabled: true,
  })),
  ...Object.entries({
    "Ctrl+Shift+D": "dm",
    "Ctrl+Shift+M": "miniChat",
    "Ctrl+Shift+L": "lock",
    "Ctrl+Shift+H": "hide",
    "Ctrl+Shift+F": "fullscreen",
    "Ctrl+Comma": "settings",
    "Ctrl+R": "reload",
    "Alt+Left": "back",
    "Alt+Right": "forward",
  } as const).map(([key, action]) => ({
    key,
    action,
    value: "",
    enabled: true,
  })),
];
export const flags = {
  minimized: false,
  minTray: false,
  closeTray: true,
  size: true,
  position: true,
  last: false,
  top: false,
  confirm: false,
  hotkeys: true,
  repeat: false,
  feedback: false,
  quick: true,
  expand: false,
  compact: false,
  labels: false,
  reels: false,
  stories: false,
  dm: false,
  motion: false,
  pause: false,
  background: false,
  lockMin: false,
};
export type Flag = keyof typeof flags;
export const schema = z
  .strictObject({
    version: z.literal(1),
    ...(Object.fromEntries(
      Object.keys(flags).map((k) => [k, z.boolean()]),
    ) as Record<Flag, z.ZodBoolean>),
    theme: z.enum(["dark", "light", "system"]),
    idle: z.number().int().min(0).max(1440),
    keys: z.preprocess(
      (input) =>
        Array.isArray(input)
          ? input.filter((k) => k?.action !== "picker")
          : input,
      z.array(binding).max(300),
    ),
    replies: z.array(reply).max(300),
  })
  .superRefine((c, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    for (const values of [
      c.keys.map((k) => k.key),
      c.replies.map((r) => r.trigger).filter(Boolean),
      c.replies.map((r) => r.id),
    ]) {
      const dup = values.find((v, i) => values.indexOf(v) !== i);
      if (dup) fail("Already assigned • " + dup);
    }
    for (const k of c.keys) {
      if (["emoji", "text"].includes(k.action) && !k.value)
        fail("Enter text to insert");
      if (k.action === "reply" && !c.replies.some((r) => r.id === k.value))
        fail("Select an existing reply");
    }
  });
export type Config = z.infer<typeof schema>;
export function initial(): Config {
  return {
    version: 1,
    ...flags,
    theme: "dark",
    idle: 0,
    keys: defaults,
    replies: [
      ["Good morning", "Good morning ❤️", ":gm:"],
      ["Be right back", "Wait, I'll be back.", ":brb:"],
      ["Take care", "Take care 🫶", ""],
      ["Love", "❤️", ":love:"],
      ["Cry", "😭", ":cry:"],
    ].map(([name, text, trigger]) => ({
      name,
      text,
      trigger,
      id: crypto.randomUUID(),
      enabled: true,
    })),
  };
}
export const profile = z.strictObject({
  id: z.uuid(),
  name: z.string().trim().min(1).max(50),
  page: z.string().max(2048),
});
export const stateSchema = z
  .strictObject({
    config: schema,
    profiles: z.array(profile).min(1),
    active: z.uuid(),
    miniChatMigrated: z.boolean().optional(),
    bounds: z
      .tuple([z.number(), z.number(), z.number(), z.number()])
      .nullable(),
  })
  .refine((s) => s.profiles.some((p) => p.id === s.active));
export type State = z.infer<typeof stateSchema>;
export function fresh(): State {
  const id = crypto.randomUUID();
  return {
    miniChatMigrated: true,
    config: initial(),
    profiles: [{ id, name: "Personal", page: "/" }],
    active: id,
    bounds: null,
  };
}
export function migrateMiniChat(state: State) {
  if (state.miniChatMigrated) return state;
  const binding = defaults.find((k) => k.action === "miniChat")!;
  if (
    !state.config.keys.some(
      (k) => k.action === binding.action || k.key === binding.key,
    )
  )
    state.config.keys.push(binding);
  state.miniChatMigrated = true;
  return state;
}
export function options(c: Config) {
  const {
    compact,
    dm,
    labels,
    reels,
    stories,
    motion,
    pause,
    background,
    feedback,
    repeat,
  } = c;
  const list = c.quick ? c.replies.filter((r) => r.enabled) : [];
  const keys = c.hotkeys
    ? c.keys.flatMap((k) => {
        if (!k.enabled) return [];
        if (k.action !== "reply") return [k];
        const r = list.find((r) => r.id === k.value);
        return r ? [{ ...k, value: r.text }] : [];
      })
    : [];
  return {
    compact,
    dm,
    labels,
    reels,
    stories,
    motion,
    pause,
    background,
    feedback,
    repeat,
    keys,
    rules: c.expand
      ? list
          .filter((r) => r.trigger)
          .map(({ trigger, text }) => ({ trigger, text }))
          .sort((a, b) => b.trigger.length - a.trigger.length)
      : [],
  };
}
