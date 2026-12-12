import { useState } from "react";
import { Check, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBox, Spinner, inputClass, optionClass, requestJson } from "@/components/collection/shared";
import { CEFR_LEVELS } from "@/lib/ai/proposals";
import { canRetry, isRecord } from "@/lib/utils";
import type { AiModelId, CefrLevel, Profile } from "@/types";

interface Props {
  profile: Profile;
  models: readonly { id: AiModelId; label: string }[];
  defaultModelId: AiModelId;
}

type Status =
  { name: "idle" } | { name: "saving" } | { name: "saved" } | { name: "error"; status: number | null; message: string };

function isProfile(body: unknown): body is Profile {
  return isRecord(body) && "cefrLevel" in body && "aiModel" in body;
}

export default function ProfileForm({ profile, models, defaultModelId }: Props) {
  const [cefrLevel, setCefrLevel] = useState<CefrLevel | null>(profile.cefrLevel);
  const [aiModel, setAiModel] = useState<AiModelId | null>(profile.aiModel);
  const [status, setStatus] = useState<Status>({ name: "idle" });

  const saving = status.name === "saving";
  const defaultLabel = models.find((model) => model.id === defaultModelId)?.label ?? defaultModelId;

  async function save() {
    setStatus({ name: "saving" });
    const result = await requestJson("/api/profile", "POST", { cefrLevel, aiModel }, isProfile);
    if (!result.ok) {
      setStatus({ name: "error", status: result.status, message: result.message });
      return;
    }
    setCefrLevel(result.data.cefrLevel);
    setAiModel(result.data.aiModel);
    setStatus({ name: "saved" });
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="space-y-2">
        <label htmlFor="profile-level" className="text-muted-foreground block text-sm font-medium">
          Twój poziom angielskiego
        </label>
        <select
          id="profile-level"
          value={cefrLevel ?? ""}
          disabled={saving}
          onChange={(e) => {
            setCefrLevel(CEFR_LEVELS.find((level) => level === e.target.value) ?? null);
            setStatus({ name: "idle" });
          }}
          className={inputClass}
        >
          <option value="" className={optionClass}>
            Nie ustawiono
          </option>
          {CEFR_LEVELS.map((level) => (
            <option key={level} value={level} className={optionClass}>
              {level}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <label htmlFor="profile-model" className="text-muted-foreground block text-sm font-medium">
          Model AI
        </label>
        <select
          id="profile-model"
          value={aiModel ?? ""}
          disabled={saving}
          onChange={(e) => {
            setAiModel(models.find((model) => model.id === e.target.value)?.id ?? null);
            setStatus({ name: "idle" });
          }}
          className={inputClass}
        >
          <option value="" className={optionClass}>
            Domyślny ({defaultLabel})
          </option>
          {models.map((model) => (
            <option key={model.id} value={model.id} className={optionClass}>
              {model.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={saving}>
          {saving ? <Spinner /> : <Save className="size-4" />}
          Zapisz
        </Button>

        {status.name === "saved" && (
          <span className="text-success flex items-center gap-2 text-sm" role="status">
            <Check className="size-4" />
            Zapisano
          </span>
        )}
      </div>

      {status.name === "error" && (
        <ErrorBox
          message={status.message}
          onRetry={
            canRetry(status.status)
              ? () => {
                  void save();
                }
              : undefined
          }
          retryDisabled={saving}
        />
      )}
    </form>
  );
}
