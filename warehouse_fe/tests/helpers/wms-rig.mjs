import { withNavigation } from './navigation-provider.mjs';
import { QueryClientProvider } from '@tanstack/react-query';
import { getQueryClient } from '@/lib/query-client';
import { createElement } from 'react';
import { reactHooks } from './react-runtime.mjs';
import { mock } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { WmsSessionProvider } from '@/features/auth/context/session-context';
export function rig(
  factory,
  withSession = true,
  persistDependencies = false,
  withQueries = false,
  navigation = {}
) {
  const cells = [];
  let result;
  let index = 0;
  let effects = [];
  let probing = false;
  const sameDependencies = (before, after) =>
    before &&
    after &&
    before.length === after.length &&
    before.every((value, i) => Object.is(value, after[i]));
  function memo(create, dependencies) {
    const i = index++;
    if (!(i in cells) || !sameDependencies(cells[i].dependencies, dependencies))
      cells[i] = { dependencies, value: create() };
    return cells[i].value;
  }
  function Probe() {
    probing = true;
    try {
      result = factory();
    } finally {
      probing = false;
    }
    return null;
  }
  return {
    render() {
      index = 0;
      effects = [];
      const mocks = [
        mock.method(reactHooks, 'useSyncExternalStore', (_subscribe, snapshot) => snapshot()),
        mock.method(reactHooks, 'useState', (initial) => {
          const i = index++;
          if (!(i in cells)) cells[i] = typeof initial === 'function' ? initial() : initial;
          return [
            cells[i],
            (value) => {
              cells[i] = typeof value === 'function' ? value(cells[i]) : value;
            },
          ];
        }),
        mock.method(reactHooks, 'useRef', (initial) => {
          const i = index++;
          if (!(i in cells)) cells[i] = { current: initial };
          return cells[i];
        }),
        mock.method(reactHooks, 'useEffect', (effect, dependencies) => {
          // The session provider supplies context; only run effects belonging
          // to the hook under test, without loading real warehouse APIs.
          if (!probing) return;
          if (!persistDependencies) {
            effects.push(effect);
            return;
          }
          const i = index++;
          if (!(i in cells) || !sameDependencies(cells[i].dependencies, dependencies)) {
            cells[i]?.cleanup?.();
            cells[i] = { dependencies };
            effects.push(() => {
              cells[i].cleanup = effect();
            });
          }
        }),
      ];
      if (persistDependencies)
        mocks.push(
          mock.method(reactHooks, 'useMemo', memo),
          mock.method(reactHooks, 'useCallback', (callback, dependencies) =>
            memo(() => callback, dependencies)
          )
        );
      try {
        const tree = withSession
          ? createElement(WmsSessionProvider, null, createElement(Probe))
          : createElement(Probe);
        renderToStaticMarkup(
          withNavigation(
            withQueries
              ? createElement(QueryClientProvider, { client: getQueryClient() }, tree)
              : tree,
            navigation.search,
            navigation.router,
            navigation.path
          )
        );
      } finally {
        mocks.forEach((m) => m.mock.restore());
      }
      return result;
    },
    effects: () => effects,
  };
}
