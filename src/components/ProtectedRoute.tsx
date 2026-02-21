import { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background transition-colors duration-200">
        <div className="flex flex-col items-center gap-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M3 4h14l-2 12H5L3 4z" stroke="currentColor" strokeWidth="1.5" fill="none" className="text-primary-foreground" />
              <path d="M7 8l3 3 3-3" stroke="currentColor" strokeWidth="1.5" fill="none" className="text-primary-foreground" />
            </svg>
          </div>
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
