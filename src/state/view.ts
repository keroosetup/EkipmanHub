import { getHub, setHub, type View } from "./hub";
import { connect } from "./sessions";

export const goTo = (view: Exclude<View, { page: "device" }>): void => setHub({ view });
export function openDevice(id: string): void {
  setHub((s) => ({ view: { page: "device", id }, tabs: s.tabs.includes(id) ? s.tabs : [...s.tabs, id] }));
  void connect(id, !!getHub().sessions[id]?.error);
}
export const closeTab = (id: string): void => setHub((s) => ({ tabs: s.tabs.filter((t) => t !== id), view: s.view.page === "device" && s.view.id === id ? { page: "home" } : s.view }));
