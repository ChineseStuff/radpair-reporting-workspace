import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";

import { trackInputModality } from "./lib/input-modality.ts";
import { WorklistPage } from "./pages/WorklistPage.tsx";
import { Skeleton } from "./ui/Skeleton.tsx";
import { TooltipProvider } from "./ui/Tooltip.tsx";
import "./styles/theme.css";

trackInputModality();

const queryClient = new QueryClient();
const StudyPage = lazy(() =>
  import("./pages/StudyPage.tsx").then(({ StudyPage }) => ({ default: StudyPage })),
);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<WorklistPage />} />
            <Route
              path="/studies/:id"
              element={
                <Suspense
                  fallback={
                    <Skeleton role="status" aria-label="Loading study" className="m-6 h-52" />
                  }
                >
                  <StudyPage />
                </Suspense>
              }
            />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </StrictMode>,
);
