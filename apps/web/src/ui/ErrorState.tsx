import { TriangleAlert } from "lucide-react";

import { Button } from "./Button.tsx";
import { EmptyState } from "./EmptyState.tsx";

type ErrorStateProps = {
  title: string;
  message: string;
  onRetry: () => void;
  retrying?: boolean;
};

export function ErrorState({ title, message, onRetry, retrying = false }: ErrorStateProps) {
  return (
    <EmptyState
      icon={TriangleAlert}
      title={title}
      role="alert"
      action={
        <Button onClick={onRetry} loading={retrying}>
          Retry
        </Button>
      }
    >
      {message}
    </EmptyState>
  );
}
