/** Ajustes propios de cada aparato: el micrófono y las voces no son iguales en la Mac y en el iPad. */
export interface DeviceSettings {
  claps: boolean;
  sensitivity: number;
  voiceURI: string;
  rate: number;
  /** Interrumpir hablando. Con altavoces, Jarvis podría interrumpirse a sí mismo. */
  bargeIn: boolean;
}

const KEY = "jarvis.device";
export const DEVICE_DEFAULTS: DeviceSettings = { claps: true, sensitivity: 0.5, voiceURI: "", rate: 1, bargeIn: false };

export function loadDeviceSettings(): DeviceSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<DeviceSettings>;
    const number = (value: unknown, fallback: number, min: number, max: number) => (typeof value === "number" ? Math.min(max, Math.max(min, value)) : fallback);
    return {
      claps: saved.claps !== false,
      sensitivity: number(saved.sensitivity, 0.5, 0, 1),
      voiceURI: typeof saved.voiceURI === "string" ? saved.voiceURI : "",
      rate: number(saved.rate, 1, 0.7, 1.4),
      bargeIn: saved.bargeIn === true,
    };
  } catch {
    return DEVICE_DEFAULTS;
  }
}

export function saveDeviceSettings(settings: DeviceSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Navegación privada: el ajuste dura lo que dure la página.
  }
}
