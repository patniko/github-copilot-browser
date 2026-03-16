import React, { useState } from 'react';
import type { ToolCall } from '../../shared/types';

interface ToolCallCardProps {
  toolCall: ToolCall;
}

// Human-readable descriptions for browser tools
const TOOL_DESCRIPTIONS: Record<string, { label: string; icon: string }> = {
  get_page_content: { label: 'Reading page content', icon: '📄' },
  get_page_html: { label: 'Extracting page HTML', icon: '🔍' },
  get_page_structure: { label: 'Analyzing page structure', icon: '🏗️' },
  query_selector: { label: 'Finding element on page', icon: '🎯' },
  query_selector_all: { label: 'Finding elements on page', icon: '🎯' },
  get_page_tables: { label: 'Extracting tables', icon: '📊' },
  get_page_links: { label: 'Collecting links', icon: '🔗' },
  get_page_forms: { label: 'Analyzing forms', icon: '📝' },
  capture_screenshot: { label: 'Taking screenshot', icon: '📸' },
  highlight_element: { label: 'Highlighting element', icon: '✨' },
  click_element: { label: 'Clicking element', icon: '👆' },
  type_text: { label: 'Typing text', icon: '⌨️' },
  fill_form: { label: 'Filling out form', icon: '📋' },
  scroll_page: { label: 'Scrolling page', icon: '📜' },
  navigate_to: { label: 'Navigating to page', icon: '🧭' },
  open_tab: { label: 'Opening new tab', icon: '➕' },
  close_tab: { label: 'Closing tab', icon: '✖️' },
  get_open_tabs: { label: 'Listing open tabs', icon: '🗂️' },
  go_back: { label: 'Going back', icon: '◀️' },
  go_forward: { label: 'Going forward', icon: '▶️' },
  reload_page: { label: 'Reloading page', icon: '🔄' },
  execute_javascript: { label: 'Running script on page', icon: '⚡' },
  select_option: { label: 'Selecting option', icon: '☑️' },
  press_key: { label: 'Pressing key', icon: '🔤' },
  hover_element: { label: 'Hovering over element', icon: '🖱️' },
  wait_for_element: { label: 'Waiting for element', icon: '⏳' },
};

function getToolDisplay(name: string): { label: string; icon: string } {
  return TOOL_DESCRIPTIONS[name] || { label: name.replace(/_/g, ' '), icon: '🔧' };
}

const statusLabels: Record<string, string> = {
  pending: 'Waiting…',
  running: 'In progress',
  completed: 'Done',
  failed: 'Failed',
};

export default function ToolCallCard({ toolCall }: ToolCallCardProps) {
  const [expanded, setExpanded] = useState(false);
  const display = getToolDisplay(toolCall.name);
  const isActive = toolCall.status === 'running' || toolCall.status === 'pending';

  return (
    <div
      className="rounded-md text-xs my-1 overflow-hidden"
      style={{
        border: `1px solid var(--copilot-border)`,
        backgroundColor: 'var(--copilot-surface)',
      }}
    >
      {/* Header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-3 py-2 hover:opacity-80 text-left"
      >
        <span className="shrink-0">{display.icon}</span>
        <div className="flex-1 min-w-0">
          <span className="font-medium" style={{ color: 'var(--copilot-text)' }}>
            {display.label}
          </span>
          {isActive && (
            <div className="mt-1 h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--copilot-border)' }}>
              <div
                className="h-full rounded-full"
                style={{
                  backgroundColor: '#79c0ff',
                  width: toolCall.status === 'pending' ? '30%' : '70%',
                  animation: 'progressPulse 1.5s ease-in-out infinite',
                }}
              />
            </div>
          )}
          {toolCall.status === 'completed' && (
            <span className="ml-2 opacity-60" style={{ color: '#3fb950' }}>✓</span>
          )}
          {toolCall.status === 'failed' && (
            <span className="ml-2 opacity-60" style={{ color: '#f85149' }}>✗</span>
          )}
        </div>
        <span className="text-[10px] shrink-0" style={{ color: 'var(--copilot-text-secondary)' }}>
          {statusLabels[toolCall.status]}
        </span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="currentColor"
          style={{
            transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.2s',
            color: 'var(--copilot-text-secondary)',
          }}
        >
          <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" strokeWidth="1.5" fill="none" />
        </svg>
      </button>

      {/* Expanded details */}
      {expanded && (
        <div className="px-3 pb-2 space-y-2" style={{ borderTop: '1px solid var(--copilot-border)' }}>
          {/* Parameters */}
          {Object.keys(toolCall.parameters).length > 0 && (
            <div>
              <div className="font-medium mb-1 pt-2" style={{ color: 'var(--copilot-text-secondary)' }}>
                Parameters
              </div>
              <pre
                className="rounded p-2 overflow-x-auto"
                style={{ backgroundColor: 'var(--copilot-dark)', color: 'var(--copilot-text)' }}
              >
                {JSON.stringify(toolCall.parameters, null, 2)}
              </pre>
            </div>
          )}

          {/* Result */}
          {toolCall.result && (
            <div>
              <div className="font-medium mb-1" style={{ color: 'var(--copilot-text-secondary)' }}>
                Result
              </div>
              {toolCall.result.error ? (
                <pre className="rounded p-2 overflow-x-auto" style={{ backgroundColor: '#1c0c0c', color: '#f85149' }}>
                  {toolCall.result.error}
                </pre>
              ) : (
                <pre
                  className="rounded p-2 overflow-x-auto"
                  style={{ backgroundColor: 'var(--copilot-dark)', color: 'var(--copilot-text)' }}
                >
                  {typeof toolCall.result.data === 'string'
                    ? toolCall.result.data
                    : JSON.stringify(toolCall.result.data, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
