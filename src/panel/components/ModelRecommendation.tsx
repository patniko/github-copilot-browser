import React from 'react';
import type { ModelInfo } from '../../shared/types';

interface ModelRecommendationProps {
  recommendation: ModelRecommendation | null;
  onAccept: (modelId: string) => void;
  onDismiss: () => void;
}

export interface ModelRecommendation {
  modelId: string;
  modelName: string;
  reason: string;
  category: 'quality' | 'speed' | 'code';
}

// Model tier definitions — ordered by preference within each category
const MODEL_TIERS: Record<string, { category: 'quality' | 'speed' | 'code'; tier: number }> = {
  // Premium quality models (tier 1 = best)
  'o3': { category: 'quality', tier: 1 },
  'o4-mini': { category: 'quality', tier: 2 },
  'o1': { category: 'quality', tier: 3 },
  'gpt-4.1': { category: 'quality', tier: 2 },
  'gpt-4o': { category: 'quality', tier: 3 },
  'claude-sonnet-4': { category: 'quality', tier: 2 },
  'claude-opus-4': { category: 'quality', tier: 1 },

  // Fast models
  'gpt-4o-mini': { category: 'speed', tier: 1 },
  'gpt-4.1-mini': { category: 'speed', tier: 1 },
  'gpt-4.1-nano': { category: 'speed', tier: 1 },
  'claude-haiku': { category: 'speed', tier: 1 },

  // Code-optimized
  'codex': { category: 'code', tier: 1 },
  'claude-sonnet': { category: 'code', tier: 2 },
};

function matchModelTier(modelId: string): { category: 'quality' | 'speed' | 'code'; tier: number } | null {
  const id = modelId.toLowerCase();
  // Try exact prefix matches, longest first
  const sortedKeys = Object.keys(MODEL_TIERS).sort((a, b) => b.length - a.length);
  for (const key of sortedKeys) {
    if (id.includes(key)) return MODEL_TIERS[key];
  }
  return null;
}

function classifyPrompt(text: string): 'code' | 'complex' | 'simple' {
  const lower = text.toLowerCase();
  const wordCount = text.split(/\s+/).length;

  // Code indicators
  const codePatterns = [
    /```/, /function\s/, /class\s/, /import\s/, /const\s/, /let\s/, /var\s/,
    /def\s/, /return\s/, /async\s/, /=>\s*\{/, /\(\)\s*\{/,
    /write.*code/i, /implement/i, /debug/i, /refactor/i, /fix.*bug/i,
    /typescript/i, /javascript/i, /python/i, /java\b/i, /rust/i, /c\+\+/i,
    /react/i, /api\b/i, /endpoint/i, /database/i, /sql/i,
  ];
  if (codePatterns.some(p => p.test(text))) return 'code';

  // Complex indicators
  const complexPatterns = [
    /analyz/i, /compar/i, /explain.*detail/i, /step.by.step/i,
    /research/i, /comprehensive/i, /in.depth/i, /evaluate/i,
    /pros.*cons/i, /trade.?off/i, /architect/i, /design/i, /strategy/i,
  ];
  if (wordCount > 50 || complexPatterns.some(p => p.test(lower))) return 'complex';

  return 'simple';
}

function findBestModel(
  models: ModelInfo[],
  category: 'code' | 'complex' | 'simple',
): { modelId: string; modelName: string } | null {
  if (models.length === 0) return null;

  // Map desired category to model tier category
  const desiredCategories: Array<'quality' | 'speed' | 'code'> =
    category === 'code' ? ['code', 'quality'] :
    category === 'complex' ? ['quality'] :
    ['speed'];

  // Score each model
  const scored = models.map(m => {
    const tier = matchModelTier(m.id);
    let score = 0;
    if (tier) {
      const catIndex = desiredCategories.indexOf(tier.category);
      if (catIndex >= 0) {
        score = 100 - catIndex * 20 - tier.tier * 5;
      } else {
        score = 10 - tier.tier;
      }
    }
    return { model: m, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (best.score <= 0) return null;
  return { modelId: best.model.id, modelName: best.model.name || best.model.id };
}

const CATEGORY_REASONS: Record<string, string> = {
  code: '🧑‍💻 Code task detected — this model excels at programming',
  complex: '🧠 Complex analysis — this model delivers the highest quality',
  simple: '⚡ Quick question — this model responds faster',
};

export function getModelRecommendation(
  promptText: string,
  currentModelId: string,
  availableModels: ModelInfo[],
): ModelRecommendation | null {
  if (!promptText.trim() || availableModels.length < 2) return null;

  const category = classifyPrompt(promptText);
  const best = findBestModel(availableModels, category);
  if (!best) return null;

  // Don't recommend if already using the best model
  if (best.modelId === currentModelId) return null;

  return {
    modelId: best.modelId,
    modelName: best.modelName,
    reason: CATEGORY_REASONS[category],
    category: category === 'simple' ? 'speed' : category === 'complex' ? 'quality' : 'code',
  };
}

export default function ModelRecommendationBanner({ recommendation, onAccept, onDismiss }: ModelRecommendationProps) {
  if (!recommendation) return null;

  return (
    <div
      className="mx-4 mb-2 px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-xs animate-in"
      style={{
        backgroundColor: 'rgba(121, 192, 255, 0.08)',
        border: '1px solid rgba(121, 192, 255, 0.25)',
        color: 'var(--copilot-text)',
        animation: 'slideUp 0.2s ease-out',
      }}
    >
      <div className="flex-1 min-w-0">
        <span style={{ color: 'var(--copilot-text-secondary)' }}>{recommendation.reason}</span>
        <span className="ml-1 font-medium" style={{ color: '#79c0ff' }}>
          Switch to {recommendation.modelName}?
        </span>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <button
          onClick={() => onAccept(recommendation.modelId)}
          className="px-2 py-1 rounded text-xs font-medium hover:opacity-80"
          style={{ backgroundColor: '#1f6feb', color: '#fff' }}
        >
          Switch
        </button>
        <button
          onClick={onDismiss}
          className="px-1.5 py-1 rounded hover:opacity-80"
          style={{ color: 'var(--copilot-text-secondary)' }}
          title="Dismiss"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
