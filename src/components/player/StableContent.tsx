import { memo, type ReactNode } from 'react';

/**
 * Route content passed from ProtectedRoutes is a stable element reference. Memoising
 * it keeps the 500ms player progress tick from re-rendering whole pages.
 */
export const StableContent = memo(function StableContent({ children }: { children: ReactNode }) {
  return <>{children}</>;
});
