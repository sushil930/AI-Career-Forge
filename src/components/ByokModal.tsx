import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  AI_PROVIDERS,
  AiProviderId,
  VerifyKeyResponse,
  computeConfigSignature,
  getProviderMeta,
} from "@/lib/aiProviders";
import { useByok } from "@/context/ByokContext";
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

interface ByokModalProps {
  open: boolean;
  initialView: "setup" | "verify";
  autoVerify: boolean;
  onFinish: (proceed: boolean) => void;
}

export function ByokModal({ open, initialView, autoVerify, onFinish }: ByokModalProps) {
  const { config, saveConfig, toggleEnabled, clearConfig, verifyConfig } = useByok();

  const [view, setView] = useState<"setup" | "verify">(initialView);
  const [provider, setProvider] = useState<AiProviderId>(config?.provider ?? "gemini");
  const [apiKey, setApiKey] = useState(config?.apiKey ?? "");
  const [model, setModel] = useState(config?.model ?? getProviderMeta("gemini").defaultModel);
  const [baseUrl, setBaseUrl] = useState(config?.baseUrl ?? "");
  const [enabled, setEnabled] = useState(config?.enabled ?? true);
  const [showKey, setShowKey] = useState(false);

  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyKeyResponse | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const verifySeqRef = useRef(0);

  const meta = getProviderMeta(provider);

  const runVerification = useCallback(
    async (candidate: {
      provider: AiProviderId;
      apiKey: string;
      model: string;
      baseUrl?: string;
    }) => {
      const seq = verifySeqRef.current + 1;
      verifySeqRef.current = seq;
      setView("verify");
      setIsVerifying(true);
      setVerifyResult(null);
      setFormError(null);

      const result = await verifyConfig(candidate);
      if (verifySeqRef.current !== seq) return;
      setVerifyResult(result);
      setIsVerifying(false);

      if (result.ok) {
        const signature = await computeConfigSignature(candidate);
        if (verifySeqRef.current !== seq) return;
        saveConfig({
          enabled: true,
          provider: candidate.provider,
          apiKey: candidate.apiKey.trim(),
          model: candidate.model.trim(),
          ...(candidate.provider === "custom" ? { baseUrl: (candidate.baseUrl ?? "").trim() } : {}),
          verified: {
            signature,
            checkedAt: new Date().toISOString(),
            ok: true,
            jsonMode: result.jsonMode,
          },
        });
      }
    },
    [saveConfig, verifyConfig]
  );

  useEffect(() => {
    verifySeqRef.current += 1;
    if (!open) return;

    const nextProvider = config?.provider ?? "gemini";
    const nextMeta = getProviderMeta(nextProvider);
    const nextKey = config?.apiKey ?? "";
    const nextModel = config?.model ?? nextMeta.defaultModel;
    const nextBaseUrl = config?.baseUrl ?? "";
    const nextEnabled = config ? config.enabled : true;

    setProvider(nextProvider);
    setApiKey(nextKey);
    setModel(nextModel);
    setBaseUrl(nextBaseUrl);
    setEnabled(nextEnabled);
    setShowKey(false);
    setFormError(null);
    setVerifyResult(null);
    setView(initialView);

    if (autoVerify && nextKey.trim().length > 0) {
      void runVerification({
        provider: nextProvider,
        apiKey: nextKey,
        model: nextModel,
        ...(nextProvider === "custom" ? { baseUrl: nextBaseUrl } : {}),
      });
    }
    // Intentionally reset form state only when the modal opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialView, autoVerify]);

  const handleProviderChange = (nextId: AiProviderId) => {
    setProvider(nextId);
    const nextMeta = getProviderMeta(nextId);
    setModel(nextMeta.defaultModel);
    if (nextId !== "custom") {
      setBaseUrl("");
    }
    setFormError(null);
  };

  const validateForm = (): string | null => {
    const trimmedKey = apiKey.trim();
    if (trimmedKey.length < 8) {
      return "Enter an API key (at least 8 characters).";
    }
    if (!model.trim()) {
      return `Enter a model ID for ${meta.label}.`;
    }
    if (meta.requiresBaseUrl) {
      const trimmedUrl = baseUrl.trim();
      if (!trimmedUrl.startsWith("https://")) {
        return "Custom OpenAI-compatible base URL must start with https://";
      }
    }
    return null;
  };

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateForm();
    if (validationErr) {
      setFormError(validationErr);
      return;
    }
    void runVerification({
      provider,
      apiKey: apiKey.trim(),
      model: model.trim(),
      ...(provider === "custom" ? { baseUrl: baseUrl.trim() } : {}),
    });
  };

  const handleUseServerKey = () => {
    verifySeqRef.current += 1;
    if (config) {
      toggleEnabled(false);
    }
    toast.info("Switched back to app default key (10 analyses / 15 min).");
    onFinish(true);
  };

  const handleClearKey = () => {
    verifySeqRef.current += 1;
    clearConfig();
    setIsVerifying(false);
    setApiKey("");
    setBaseUrl("");
    setVerifyResult(null);
    setFormError(null);
    setView("setup");
    toast.info("Removed API key from this browser.");
  };

  const handleToggleEnabled = (nextEnabled: boolean) => {
    setEnabled(nextEnabled);
    if (config) {
      toggleEnabled(nextEnabled);
    }
  };

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      verifySeqRef.current += 1;
      setIsVerifying(false);
      onFinish(false);
    }
  };

  const authPassed = verifyResult?.checks.auth.passed ?? false;
  const modelPassed = verifyResult?.checks.modelAndQuota.passed ?? false;
  const jsonPassed = verifyResult?.checks.jsonAnalysis.passed ?? false;
  const isJsonOnlyFailure = Boolean(verifyResult && !verifyResult.ok && authPassed && modelPassed && !jsonPassed);

  const renderCheckRow = (
    label: string,
    detail: string,
    status: "pending" | "pass" | "fail" | "warn"
  ) => (
    <div className="flex items-start gap-3 p-3 rounded-lg border border-black/[0.08] bg-paper-bg">
      {status === "pending" && (
        <CircleDashed size={16} strokeWidth={1.5} className="text-cobalt animate-spin shrink-0 mt-0.5" />
      )}
      {status === "pass" && (
        <CheckCircle2 size={16} strokeWidth={1.5} className="text-emerald-700 shrink-0 mt-0.5" />
      )}
      {status === "warn" && (
        <AlertTriangle size={16} strokeWidth={1.5} className="text-amber-700 shrink-0 mt-0.5" />
      )}
      {status === "fail" && (
        <XCircle size={16} strokeWidth={1.5} className="text-red-600 shrink-0 mt-0.5" />
      )}
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-paper-ink">{label}</div>
        <div className="text-xs text-paper-secondary mt-0.5">{detail}</div>
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="bg-paper-card border border-black/[0.1] text-paper-ink sm:max-w-[520px] p-6">
        <DialogHeader className="space-y-1.5 text-left">
          <DialogTitle className="flex items-center gap-2 text-lg font-medium tracking-tight text-paper-ink">
            <KeyRound size={18} strokeWidth={1.5} className="text-cobalt-ink" />
            <span>
              {view === "setup" ? "Bring your own API key" : "Checking key compatibility"}
            </span>
          </DialogTitle>
          <DialogDescription className="text-sm text-paper-secondary">
            {view === "setup"
              ? "Use your own provider key across resume analysis, job match, builder, and cover letters to lift the 10-per-15-minute limit."
              : `Testing ${meta.label} (${model.trim() || "default model"}) before running AI analysis.`}
          </DialogDescription>
        </DialogHeader>

        {view === "setup" ? (
          <form onSubmit={handleVerifySubmit} className="space-y-4 pt-2">
            {config && (
              <div className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-paper-bg border border-black/[0.08]">
                <div className="text-xs text-paper-secondary">
                  <span className="font-medium text-paper-ink">Use saved key</span>
                  <span className="block text-paper-muted">
                    {enabled ? "Rate limit bypassed when verified" : "Paused — using app default key"}
                  </span>
                </div>
                <Switch
                  checked={enabled}
                  onCheckedChange={handleToggleEnabled}
                  aria-label="Use saved API key"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="byok-provider" className="text-xs font-medium text-paper-ink">
                  Provider
                </Label>
                <a
                  href={meta.docsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-cobalt-ink hover:underline"
                >
                  <span>{meta.keyHint}</span>
                  <ExternalLink size={12} strokeWidth={1.5} />
                </a>
              </div>
              <select
                id="byok-provider"
                value={provider}
                onChange={(e) => handleProviderChange(e.target.value as AiProviderId)}
                className="flex h-10 w-full rounded-lg border border-black/[0.12] bg-white px-3 text-sm text-paper-ink focus:outline-none focus:ring-2 focus:ring-cobalt/30"
              >
                {AI_PROVIDERS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            {meta.requiresBaseUrl && (
              <div className="space-y-1.5">
                <Label htmlFor="byok-base-url" className="text-xs font-medium text-paper-ink">
                  Base URL (HTTPS only)
                </Label>
                <Input
                  id="byok-base-url"
                  type="url"
                  value={baseUrl}
                  onChange={(e) => {
                    setBaseUrl(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="https://api.example.com/v1"
                  className="h-10 bg-white border-black/[0.12] font-mono text-xs"
                />
                <p className="text-xs text-paper-muted">
                  Must be a public HTTPS OpenAI-compatible endpoint. Localhost/private IPs are blocked.
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="byok-api-key" className="text-xs font-medium text-paper-ink">
                API key
              </Label>
              <div className="relative">
                <Input
                  id="byok-api-key"
                  type={showKey ? "text" : "password"}
                  autoComplete="off"
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    setFormError(null);
                  }}
                  placeholder={meta.keyPlaceholder}
                  className="h-10 pr-10 bg-white border-black/[0.12] font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-paper-muted hover:text-paper-ink"
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                >
                  {showKey ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="byok-model" className="text-xs font-medium text-paper-ink">
                Model ID
              </Label>
              <Input
                id="byok-model"
                type="text"
                value={model}
                onChange={(e) => {
                  setModel(e.target.value);
                  setFormError(null);
                }}
                placeholder={meta.defaultModel || "e.g. gpt-4o-mini"}
                className="h-10 bg-white border-black/[0.12] font-mono text-xs"
              />
              {meta.suggestedModels.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {meta.suggestedModels.map((suggested) => (
                    <button
                      key={suggested}
                      type="button"
                      onClick={() => setModel(suggested)}
                      className={`px-2 py-1 rounded-md border font-mono text-[11px] transition-colors ${
                        model.trim() === suggested
                          ? "bg-cobalt-subtle border-cobalt/30 text-cobalt-ink"
                          : "bg-paper-bg border-black/[0.08] text-paper-secondary hover:bg-paper-raised"
                      }`}
                    >
                      {suggested}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-start gap-2 rounded-lg bg-paper-raised/70 border border-black/[0.08] p-3 text-xs text-paper-secondary">
              <ShieldCheck size={15} strokeWidth={1.5} className="text-paper-ink shrink-0 mt-0.5" />
              <span>
                Stored only in this browser&apos;s <code className="font-mono text-[11px]">localStorage</code>. Sent over HTTPS per request and never saved to our database.
              </span>
            </div>

            {formError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/[0.08]">
              {config ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleClearKey}
                  className="h-10 px-3 text-red-600 hover:text-red-700 hover:bg-red-50 gap-1.5"
                >
                  <Trash2 size={15} strokeWidth={1.5} />
                  <span>Clear key</span>
                </Button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onFinish(false)}
                  className="h-10 px-4 border-black/15 bg-white text-paper-ink hover:bg-paper-raised"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="h-10 px-4 bg-cobalt hover:bg-cobalt-ink text-white"
                >
                  Verify &amp; save
                </Button>
              </div>
            </div>
          </form>
        ) : (
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              {renderCheckRow(
                "Authentication",
                isVerifying
                  ? "Checking API key with provider..."
                  : verifyResult?.checks.auth.message ?? "Waiting...",
                isVerifying ? "pending" : authPassed ? "pass" : "fail"
              )}
              {renderCheckRow(
                "Model & quota",
                isVerifying
                  ? "Confirming model access and available quota..."
                  : verifyResult?.checks.modelAndQuota.message ?? "Waiting...",
                isVerifying ? "pending" : modelPassed ? "pass" : "fail"
              )}
              {renderCheckRow(
                "Analysis compatibility (JSON output)",
                isVerifying
                  ? "Running lightweight JSON response probe..."
                  : verifyResult?.checks.jsonAnalysis.message ?? "Waiting...",
                isVerifying
                  ? "pending"
                  : jsonPassed
                  ? "pass"
                  : isJsonOnlyFailure
                  ? "warn"
                  : "fail"
              )}
            </div>

            {verifyResult && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-black/[0.08] bg-paper-raised/60 font-mono text-[11px] text-paper-secondary tabular-figure">
                <span>
                  JSON mode:{" "}
                  <strong className="font-medium text-paper-ink">{verifyResult.jsonMode}</strong>
                </span>
                <span>Latency: {verifyResult.latencyMs} ms</span>
              </div>
            )}

            {verifyResult && !verifyResult.ok && (
              <div
                className={`rounded-lg border px-3 py-2.5 text-xs ${
                  isJsonOnlyFailure
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-red-200 bg-red-50 text-red-700"
                }`}
              >
                {verifyResult.message}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/[0.08]">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={isVerifying}
                  onClick={handleUseServerKey}
                  className="h-10 px-3 text-paper-secondary hover:text-paper-ink"
                >
                  Use app default key
                </Button>
                {isJsonOnlyFailure && config && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={isVerifying}
                    onClick={handleClearKey}
                    className="h-10 px-3 text-red-600 hover:bg-red-50"
                  >
                    Remove key
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isVerifying}
                  onClick={() => setView("setup")}
                  className="h-10 px-3.5 border-black/15 bg-white text-paper-ink hover:bg-paper-raised"
                >
                  {isJsonOnlyFailure ? "Pick another model" : "Edit settings"}
                </Button>

                {verifyResult?.ok ? (
                  <Button
                    type="button"
                    onClick={() => {
                      toast.success("API key verified — rate limit removed.");
                      onFinish(true);
                    }}
                    className="h-10 px-4 bg-cobalt hover:bg-cobalt-ink text-white"
                  >
                    Use this key
                  </Button>
                ) : (
                  <Button
                    type="button"
                    disabled={isVerifying}
                    onClick={() =>
                      void runVerification({
                        provider,
                        apiKey: apiKey.trim(),
                        model: model.trim(),
                        ...(provider === "custom" ? { baseUrl: baseUrl.trim() } : {}),
                      })
                    }
                    className="h-10 px-4 bg-cobalt hover:bg-cobalt-ink text-white"
                  >
                    Retry
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
