"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;
const isApple = () => /mac|iphone|ipad/i.test(navigator.platform);

/** "⌘" on Apple devices and "Ctrl " elsewhere, for shortcut hints. */
export const useModKey = () => (useSyncExternalStore(subscribe, isApple, () => true) ? "⌘" : "Ctrl ");
