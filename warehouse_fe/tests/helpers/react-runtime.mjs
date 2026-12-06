import { createRequire } from 'node:module';

export * from 'react';

// Node snapshots named exports from React's CommonJS module. Forward hook calls
// to the mutable module so the existing hook rigs can mock named imports too.
// The test loader applies this adapter only to application modules under test.
export const reactHooks = createRequire(import.meta.url)('react');
export const useState = (...args) => reactHooks.useState(...args);
export const useRef = (...args) => reactHooks.useRef(...args);
export const useEffect = (...args) => reactHooks.useEffect(...args);
export const useMemo = (...args) => reactHooks.useMemo(...args);
export const useCallback = (...args) => reactHooks.useCallback(...args);
export const useId = (...args) => reactHooks.useId(...args);
export const useSyncExternalStore = (...args) => reactHooks.useSyncExternalStore(...args);
