import { Suspense, type ReactNode } from "react";

const PageSuspense = ({ children }: { children: ReactNode }) => (
  <Suspense
    fallback={
      <div className="flex items-center justify-center py-20" role="status" aria-label="Carregando">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    }
  >
    {children}
  </Suspense>
);

export default PageSuspense;
