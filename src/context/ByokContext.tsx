import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import apiClient from "@/lib/api";
import {
  AiProviderId,
  StoredByokConfig,
  VerifyKeyResponse,
  computeConfigSignature,
  readStoredByokConfig,
  writeStoredByokConfig,
} from "@/lib/aiProviders";
import { ByokModal } from "@/components/ByokModal";

export interface ByokCandidateInput {
  provider: AiProviderId;
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export interface OpenKeyModalOptions {
  initialView?: "setup" | "verify";
  autoVerify?: boolean;
}

interface ByokContextType {
  config: StoredByokConfig | null;
  isUsingByok: boolean;
  isVerified: boolean;
  openKeyModal: (options?: OpenKeyModalOptions) => void;
  saveConfig: (next: StoredByokConfig) => void;
  toggleEnabled: (enabled: boolean) => void;
  clearConfig: () => void;
  verifyConfig: (candidate: ByokCandidateInput) => Promise<VerifyKeyResponse>;
  ensureKeyReadyForUse: () => Promise<boolean>;
}

const ByokContext = createContext<ByokContextType | undefined>(undefined);

const normalizeVerifyError = (error: unknown): VerifyKeyResponse => {
  const err = error as {
    response?: { data?: Partial<VerifyKeyResponse> & { message?: string } };
    message?: string;
  };
  const data = err.response?.data;
  if (data?.checks) {
    return {
      ok: false,
      provider: data.provider,
      model: data.model,
      code: data.code,
      jsonMode: data.jsonMode ?? "failed",
      latencyMs: typeof data.latencyMs === "number" ? data.latencyMs : 0,
      checks: data.checks,
      message: data.message || "Verification failed.",
    };
  }
  const msg = data?.message || err.message || "Could not reach verification endpoint.";
  return {
    ok: false,
    jsonMode: "failed",
    latencyMs: 0,
    checks: {
      auth: { passed: false, message: msg },
      modelAndQuota: { passed: false, message: "Verification did not complete." },
      jsonAnalysis: { passed: false, message: "Verification did not complete." },
    },
    message: msg,
  };
};

export function ByokProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<StoredByokConfig | null>(() => readStoredByokConfig());
  const [activeSignature, setActiveSignature] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialView, setModalInitialView] = useState<"setup" | "verify">("setup");
  const [modalAutoVerify, setModalAutoVerify] = useState(false);

  const pendingResolverRef = useRef<((ready: boolean) => void) | null>(null);

  const isUsingByok = Boolean(config?.enabled && config.apiKey.trim().length > 0);
  const isVerified = Boolean(
    isUsingByok &&
      config?.verified?.ok &&
      activeSignature &&
      config.verified.signature === activeSignature
  );

  useEffect(() => {
    let cancelled = false;
    if (!config || !config.apiKey.trim()) {
      setActiveSignature(null);
      return;
    }
    void computeConfigSignature({
      provider: config.provider,
      model: config.model,
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
    }).then((sig) => {
      if (!cancelled) {
        setActiveSignature(sig);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [config]);

  const resolvePending = useCallback((ready: boolean) => {
    const resolver = pendingResolverRef.current;
    pendingResolverRef.current = null;
    if (resolver) {
      resolver(ready);
    }
  }, []);

  const saveConfig = useCallback((next: StoredByokConfig) => {
    writeStoredByokConfig(next);
    setConfig(next);
  }, []);

  const toggleEnabled = useCallback((enabled: boolean) => {
    setConfig((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, enabled };
      writeStoredByokConfig(updated);
      return updated;
    });
  }, []);

  const clearConfig = useCallback(() => {
    writeStoredByokConfig(null);
    setConfig(null);
    setActiveSignature(null);
  }, []);

  const verifyConfig = useCallback(
    async (candidate: ByokCandidateInput): Promise<VerifyKeyResponse> => {
      const payload = {
        provider: candidate.provider,
        apiKey: candidate.apiKey.trim(),
        model: candidate.model.trim(),
        ...(candidate.provider === "custom" && candidate.baseUrl?.trim()
          ? { baseUrl: candidate.baseUrl.trim() }
          : {}),
      };
      try {
        const response = await apiClient.post<VerifyKeyResponse>("/api/ai/verify", payload);
        return response.data;
      } catch (error: unknown) {
        return normalizeVerifyError(error);
      }
    },
    []
  );

  const openKeyModal = useCallback((options?: OpenKeyModalOptions) => {
    setModalInitialView(options?.initialView ?? "setup");
    setModalAutoVerify(Boolean(options?.autoVerify));
    setModalOpen(true);
  }, []);

  const ensureKeyReadyForUse = useCallback(async (): Promise<boolean> => {
    const latest = readStoredByokConfig();
    if (!latest || !latest.enabled || !latest.apiKey.trim()) {
      return true;
    }
    const sig = await computeConfigSignature({
      provider: latest.provider,
      model: latest.model,
      baseUrl: latest.baseUrl,
      apiKey: latest.apiKey,
    });
    if (latest.verified?.ok && latest.verified.signature === sig) {
      return true;
    }

    setConfig(latest);
    setActiveSignature(sig);
    setModalInitialView("verify");
    setModalAutoVerify(true);
    setModalOpen(true);

    return new Promise<boolean>((resolve) => {
      if (pendingResolverRef.current) {
        pendingResolverRef.current(false);
      }
      pendingResolverRef.current = resolve;
    });
  }, []);

  const handleModalClose = useCallback(
    (proceed: boolean) => {
      setModalOpen(false);
      setModalAutoVerify(false);
      resolvePending(proceed);
    },
    [resolvePending]
  );

  return (
    <ByokContext.Provider
      value={{
        config,
        isUsingByok,
        isVerified,
        openKeyModal,
        saveConfig,
        toggleEnabled,
        clearConfig,
        verifyConfig,
        ensureKeyReadyForUse,
      }}
    >
      {children}
      <ByokModal
        open={modalOpen}
        initialView={modalInitialView}
        autoVerify={modalAutoVerify}
        onFinish={handleModalClose}
      />
    </ByokContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useByok() {
  const ctx = useContext(ByokContext);
  if (!ctx) {
    throw new Error("useByok must be used within a ByokProvider");
  }
  return ctx;
}
