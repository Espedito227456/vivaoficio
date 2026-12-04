"use client";

import { createContext, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";

type RequestDraft = Record<string, string>;

interface RequestDraftContextValue {
  draft: RequestDraft;
  selectedFiles: string[];
  updateDraft: (values: RequestDraft) => void;
  updateSelectedFiles: (files: string[]) => void;
  clearDraft: () => void;
}

const RequestDraftContext = createContext<RequestDraftContextValue | null>(null);

export function RequestDraftProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<RequestDraft>({});
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const value = useMemo(
    () => ({
      draft,
      selectedFiles,
      updateDraft: (values: RequestDraft) => setDraft((current) => ({ ...current, ...values })),
      updateSelectedFiles: setSelectedFiles,
      clearDraft: () => {
        setDraft({});
        setSelectedFiles([]);
      }
    }),
    [draft, selectedFiles]
  );

  return <RequestDraftContext.Provider value={value}>{children}</RequestDraftContext.Provider>;
}

export function useRequestDraft() {
  const context = useContext(RequestDraftContext);

  if (!context) {
    throw new Error("useRequestDraft must be used within RequestDraftProvider.");
  }

  return context;
}
