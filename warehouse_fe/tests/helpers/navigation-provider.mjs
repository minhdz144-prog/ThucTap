import { createElement } from 'react';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime.js';
import {
  SearchParamsContext,
  PathnameContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime.js';
export function withNavigation(
  children,
  search = '',
  router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} },
  path = '/admin/locations'
) {
  return createElement(
    AppRouterContext.Provider,
    { value: router },
    createElement(
      PathnameContext.Provider,
      { value: path },
      createElement(SearchParamsContext.Provider, { value: new URLSearchParams(search) }, children)
    )
  );
}
