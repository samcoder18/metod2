import "@testing-library/jest-dom/vitest";
import { MotionGlobalConfig } from "framer-motion";

// В окружении Vitest на Node >= 22 глобальный localStorage — нативный объект
// Node без методов Storage (нужен флаг --localstorage-file), и он затеняет
// jsdom-реализацию. Подменяем его простым in-memory Storage для тестов.
function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
  };
}

Object.defineProperty(globalThis, "localStorage", {
  value: createMemoryStorage(),
  writable: true,
  configurable: true,
});

// Анимации мгновенные в тестах — assertions только на конечное состояние
MotionGlobalConfig.skipAnimations = true;
