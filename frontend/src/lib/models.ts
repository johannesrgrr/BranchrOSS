export type BranchrModel = {
  id: string;
  label: string;
  description: string;
};

export const DEFAULT_MODEL_ID = "openrouter/owl-alpha";

export const MODELS: BranchrModel[] = [
  {
    id: DEFAULT_MODEL_ID,
    label: "OpenRouter Owl Alpha",
    description: "OpenRouter-hosted alpha model for exploratory chat.",
  },
];

export const HAS_MULTIPLE_MODELS = MODELS.length > 1;

export function modelLabel(modelId: string) {
  return MODELS.find((model) => model.id === modelId)?.label ?? modelId;
}
