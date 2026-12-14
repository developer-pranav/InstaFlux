import { invoke } from "@tauri-apps/api/core";
import {
  getCurrentWindow,
  PhysicalPosition,
  PhysicalSize,
  availableMonitors,
} from "@tauri-apps/api/window";
import {
  migrateMiniChat,
  fresh,
  stateSchema,
  options,
  type State,
} from "./model";
export const win = getCurrentWindow();
export const call = <T = void>(op: string, data: unknown = null) =>
  invoke<T>("control", { op, data });
export async function load() {
  const state = migrateMiniChat(
    stateSchema.parse((await call("load")) ?? fresh()),
  );
  const { bounds, config } = state;
  if (bounds) {
    const [x, y, w, h] = bounds;
    if (config.size && w >= 320 && h > 400)
      await win.setSize(new PhysicalSize(w, h));
    if (
      config.position &&
      (await availableMonitors()).some(
        (m) =>
          x >= m.position.x - 12 &&
          y >= m.position.y - 12 &&
          x < m.position.x + m.size.width - 100 &&
          y < m.position.y + m.size.height - 40,
      )
    )
      await win.setPosition(new PhysicalPosition(x, y));
  }
  await win.setAlwaysOnTop(config.top);
  return state;
}
let queue = Promise.resolve();
export function persist(s: State) {
  const task = queue.then(() => call("save", stateSchema.parse(s)));
  queue = task.catch(() => {});
  return task;
}
export function signature(s: State) {
  return JSON.stringify([s.active, options(s.config)]);
}
export function mount(s: State, page?: string) {
  const c = s.config;
  const last =
    page ?? (c.last ? s.profiles.find((p) => p.id === s.active)?.page : "/");
  return call("mount", {
    id: s.active,
    page: c.dm && !last?.startsWith("/direct/") ? "/direct/inbox/" : last,
    options: options(c),
  });
}
