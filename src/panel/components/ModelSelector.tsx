import React, { useState, useRef, useEffect } from 'react';
import type { ModelInfo } from '../../shared/types';

interface ModelSelectorProps {
  models: ModelInfo[];
  selectedModel: string;
  onModelChange: (modelId: string) => void;
  disabled?: boolean;
}

export default function ModelSelector({ models, selectedModel, onModelChange, disabled }: ModelSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (models.length === 0) return null;

  const selected = models.find(m => m.id === selectedModel);
  const displayName = selected ? formatModelName(selected) : 'Select model';

  return (
    <div ref={dropdownRef} className="relative">
      <button
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        className="flex items-center gap-1 text-xs px-2 py-1 rounded hover:opacity-80 max-w-[140px]"
        style={{
          color: 'var(--copilot-text-secondary)',
          border: '1px solid var(--copilot-border)',
          opacity: disabled ? 0.5 : 1,
        }}
        title={selectedModel || 'Select model'}
      >
        <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" className="shrink-0">
          <path d="M5.75 1a.75.75 0 00-.75.75v3c0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75v-3a.75.75 0 00-.75-.75h-4.5zm.75 3V2.5h3V4h-3zm-2.874-.467a.75.75 0 00-.752-1.298A8.014 8.014 0 00.75 8c0 4.005 2.942 7.33 6.786 7.914a.75.75 0 10.228-1.482A6.503 6.503 0 012.25 8c0-2.17 1.064-4.09 2.693-5.268zM12.376 2.8a.75.75 0 10-.752 1.298A6.478 6.478 0 0113.75 8a6.503 6.503 0 01-5.514 6.432.75.75 0 00.228 1.482A8.014 8.014 0 0015.25 8a8.014 8.014 0 00-2.874-6.2z" />
        </svg>
        <span className="truncate">{displayName}</span>
        <svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor" className="shrink-0">
          <path d="M4.427 7.427l3.396 3.396a.25.25 0 00.354 0l3.396-3.396A.25.25 0 0011.396 7H4.604a.25.25 0 00-.177.427z" />
        </svg>
      </button>

      {isOpen && (
        <div
          className="absolute right-0 top-full mt-1 z-50 rounded-md shadow-lg overflow-hidden"
          style={{
            backgroundColor: 'var(--copilot-surface)',
            border: '1px solid var(--copilot-border)',
            minWidth: '200px',
            maxHeight: '300px',
            overflowY: 'auto',
          }}
        >
          {models.map((model) => (
            <button
              key={model.id}
              onClick={() => {
                onModelChange(model.id);
                setIsOpen(false);
              }}
              className="w-full text-left px-3 py-2 text-xs hover:opacity-80 flex items-center justify-between"
              style={{
                color: model.id === selectedModel ? 'var(--copilot-blue)' : 'var(--copilot-text)',
                backgroundColor: model.id === selectedModel ? 'rgba(121, 192, 255, 0.1)' : 'transparent',
              }}
            >
              <span className="truncate">{formatModelName(model)}</span>
              {model.id === selectedModel && (
                <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" className="shrink-0 ml-2">
                  <path d="M13.78 4.22a.75.75 0 010 1.06l-7.25 7.25a.75.75 0 01-1.06 0L2.22 9.28a.75.75 0 011.06-1.06L6 10.94l6.72-6.72a.75.75 0 011.06 0z" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function formatModelName(model: ModelInfo): string {
  // Use display name if different from ID, otherwise prettify the ID
  if (model.name && model.name !== model.id) return model.name;
  return model.id;
}
