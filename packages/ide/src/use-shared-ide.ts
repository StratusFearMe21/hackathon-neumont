"use client";

import type { Room } from "livekit-client";
import { useEffect, useState } from "react";
import { connectSharedIde, type SharedIde } from "./livekit-ide";

export { languages } from "./livekit-ide";
export type { IdeLanguage } from "./livekit-ide";

export function useSharedIde(room: Room) {
  const [ide, setIde] = useState<SharedIde>();

  useEffect(() => connectSharedIde(room, setIde), [room]);

  return ide?.room === room ? ide : undefined;
}
