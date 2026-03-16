import React, { useState, useCallback, useEffect, useRef } from 'react';
import HeaderBar from './components/HeaderBar';
import MessageList from './components/MessageList';
import ChatInput from './components/ChatInput';
import SessionHistory from './components/SessionHistory';
import ModelRecommendationBanner, { getModelRecommendation } from './components/ModelRecommendation';
import type { ModelRecommendation } from './components/ModelRecommendation';
import { copilotClient } from './lib/copilot-client';
import * as sessionStorage from './lib/session-storage';
import type { ChatMessage, ConnectionStatus, Session, ModelInfo } from '../shared/types';
import type { BackgroundMessage } from '../shared/messages';

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [sessionId, setSessionId] = useState<string>('');
  const [availableModels, setAvailableModels] = useState<ModelInfo[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    try { return localStorage.getItem('copilot-browser-model') || ''; } catch { return ''; }
  });
  const [modelRecommendation, setModelRecommendation] = useState<ModelRecommendation | null>(null);
  const [recommendationDismissed, setRecommendationDismissed] = useState(false);
  const recommendationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadingOffTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialized = useRef(false);

  // Initialize on mount
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    // Try to connect to the background service worker
    try {
      copilotClient.connect();
    } catch {
      // Extension APIs not available (dev mode)
    }

    // Load or create session
    (async () => {
      try {
        let activeId = await sessionStorage.getActiveSessionId();
        if (activeId) {
          const session = await sessionStorage.getSession(activeId);
          if (session) {
            setSessionId(session.id);
            setMessages(session.messages);
            return;
          }
        }
        const session = await sessionStorage.createSession();
        setSessionId(session.id);
      } catch {
        // Storage API not available, use in-memory
        setSessionId(crypto.randomUUID());
      }
    })();

    // Subscribe to background messages
    const unsub = copilotClient.onAny((message: BackgroundMessage) => {
      switch (message.type) {
        case 'CONNECTION_STATUS_CHANGED':
          setConnectionStatus(message.payload.status);
          setConnectionError(message.payload.error || null);
          break;

        case 'CHAT_RESPONSE_CHUNK': {
          // Cancel any pending loading-off timer — LLM is still streaming
          if (loadingOffTimer.current) clearTimeout(loadingOffTimer.current);
          setIsLoading(true);
          // Accumulate streaming deltas into a message
          const chunk = message.payload.chunk;
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.role === 'assistant' && (last as ChatMessage & { isStreaming?: boolean }).isStreaming) {
              // Append to existing streaming message
              return prev.map((m, i) =>
                i === prev.length - 1 ? { ...m, content: m.content + chunk } : m
              );
            }
            // Create new streaming message
            return [
              ...prev,
              {
                id: crypto.randomUUID(),
                role: 'assistant' as const,
                content: chunk,
                timestamp: Date.now(),
                isStreaming: true,
              } as ChatMessage,
            ];
          });
          break;
        }

        case 'CHAT_RESPONSE_COMPLETE': {
          // Finalize: mark streaming done (content already accumulated from chunks)
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.role === 'assistant' && (last as ChatMessage & { isStreaming?: boolean }).isStreaming) {
              // Replace the streaming message with the final content
              const finalContent = message.payload.message.content || last.content;
              return prev.map((m, i) =>
                i === prev.length - 1
                  ? { ...m, content: finalContent, isStreaming: undefined }
                  : m
              );
            }
            // No streaming message found, add directly
            return [...prev, message.payload.message];
          });
          // Defer isLoading=false: if a tool call starts within 500ms, stay loading
          if (loadingOffTimer.current) clearTimeout(loadingOffTimer.current);
          loadingOffTimer.current = setTimeout(() => {
            setIsLoading(false);
          }, 500);
          break;
        }

        case 'CHAT_RESPONSE_ERROR':
          if (loadingOffTimer.current) clearTimeout(loadingOffTimer.current);
          setMessages((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              role: 'assistant' as const,
              content: `Error: ${message.payload.error}`,
              timestamp: Date.now(),
            },
          ]);
          setIsLoading(false);
          break;

        case 'TOOL_CALL_START': {
          // Cancel any pending loading-off timer — workflow is still active
          if (loadingOffTimer.current) clearTimeout(loadingOffTimer.current);
          setIsLoading(true);
          // Add tool call as a message with tool call data
          const { toolCall } = message.payload;
          setMessages((prev) => [
            ...prev,
            {
              id: `tool-${toolCall.id}`,
              role: 'assistant' as const,
              content: '',
              timestamp: Date.now(),
              toolCalls: [toolCall],
            },
          ]);
          break;
        }

        case 'TOOL_CALL_RESULT': {
          // Update the tool call message with result
          const { toolCallId, result } = message.payload;
          setMessages((prev) =>
            prev.map((m) => {
              if (m.toolCalls?.some((tc) => tc.id === toolCallId)) {
                return {
                  ...m,
                  toolCalls: m.toolCalls!.map((tc) =>
                    tc.id === toolCallId
                      ? { ...tc, status: result.success ? 'completed' as const : 'failed' as const, result }
                      : tc
                  ),
                };
              }
              return m;
            })
          );
          break;
        }

        case 'AVAILABLE_MODELS': {
          const models = message.payload.models;
          setAvailableModels(models);
          // Auto-select first model if none selected yet
          setSelectedModel((prev) => {
            if (prev && models.some((m: ModelInfo) => m.id === prev)) return prev;
            return models.length > 0 ? models[0].id : '';
          });
          break;
        }
      }
    });

    return () => unsub();
  }, []);

  const handleSend = useCallback(
    (content: string) => {
      const userMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        content,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, userMessage]);
      setIsLoading(true);
      setModelRecommendation(null);
      setRecommendationDismissed(false);

      // Persist message
      if (sessionId) {
        sessionStorage.addMessage(sessionId, userMessage).catch(() => {});
      }

      if (connectionStatus === 'connected') {
        copilotClient.sendChatMessage(content, sessionId, selectedModel || undefined);
      } else {
        // Fallback when not connected
        setTimeout(() => {
          const errorDetail = connectionError ? `\n\n**Error:** \`${connectionError}\`` : '';
          const assistantMessage: ChatMessage = {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: `I received your message: "${content}"\n\nThe Copilot native host is not connected.${errorDetail}\n\nTo set up:\n1. Run \`scripts/register-host.sh <extension-id>\`\n2. Restart your browser\n3. Click the status indicator to connect`,
            timestamp: Date.now(),
          };
          setMessages((prev) => [...prev, assistantMessage]);
          setIsLoading(false);
          if (sessionId) {
            sessionStorage.addMessage(sessionId, assistantMessage).catch(() => {});
          }
        }, 500);
      }
    },
    [connectionStatus, sessionId, selectedModel],
  );

  const handleConnect = useCallback(() => {
    if (connectionStatus === 'disconnected' || connectionStatus === 'error') {
      copilotClient.connectToHost();
    } else {
      copilotClient.disconnectFromHost();
    }
  }, [connectionStatus]);

  const handleNewSession = useCallback(async () => {
    setMessages([]);
    setIsLoading(false);
    try {
      const session = await sessionStorage.createSession();
      setSessionId(session.id);
    } catch {
      setSessionId(crypto.randomUUID());
    }
  }, []);

  const handleSelectSession = useCallback(async (session: Session) => {
    setSessionId(session.id);
    setMessages(session.messages);
    setIsLoading(false);
    setShowHistory(false);
    try {
      await sessionStorage.setActiveSessionId(session.id);
    } catch {
      // Ignore
    }
  }, []);

  const handleModelChange = useCallback((modelId: string) => {
    setSelectedModel(modelId);
    setModelRecommendation(null);
    setRecommendationDismissed(false);
    try { localStorage.setItem('copilot-browser-model', modelId); } catch {}
  }, []);

  const handleStop = useCallback(() => {
    // Clear any pending loading-off timer
    if (loadingOffTimer.current) clearTimeout(loadingOffTimer.current);
    setIsLoading(false);
    // Finalize any streaming message
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === 'assistant' && (last as ChatMessage & { isStreaming?: boolean }).isStreaming) {
        return prev.map((m, i) =>
          i === prev.length - 1 ? { ...m, isStreaming: undefined } : m
        );
      }
      return prev;
    });
    // Send cancel to backend
    if (sessionId) {
      copilotClient.cancelRequest(sessionId);
    }
  }, [sessionId]);

  const handleInputChange = useCallback((value: string) => {
    // Clear previous timer
    if (recommendationTimer.current) {
      clearTimeout(recommendationTimer.current);
    }
    // Debounce recommendation analysis (500ms after user stops typing)
    if (value.trim().length < 15) {
      setModelRecommendation(null);
      return;
    }
    recommendationTimer.current = setTimeout(() => {
      if (recommendationDismissed) return;
      const rec = getModelRecommendation(value, selectedModel, availableModels);
      setModelRecommendation(rec);
    }, 600);
  }, [selectedModel, availableModels, recommendationDismissed]);

  const handleAcceptRecommendation = useCallback((modelId: string) => {
    handleModelChange(modelId);
    setModelRecommendation(null);
  }, [handleModelChange]);

  const handleDismissRecommendation = useCallback(() => {
    setModelRecommendation(null);
    setRecommendationDismissed(true);
  }, []);

  return (
    <div className="relative flex flex-col h-screen">
      <HeaderBar
        connectionStatus={connectionStatus}
        connectionError={connectionError}
        onConnect={handleConnect}
        onNewSession={handleNewSession}
        onShowHistory={() => setShowHistory(true)}
        availableModels={availableModels}
        selectedModel={selectedModel}
        onModelChange={handleModelChange}
      />
      <MessageList messages={messages} isLoading={isLoading} />
      <ModelRecommendationBanner
        recommendation={modelRecommendation}
        onAccept={handleAcceptRecommendation}
        onDismiss={handleDismissRecommendation}
      />
      <ChatInput
        onSend={handleSend}
        onStop={handleStop}
        isLoading={isLoading}
        disabled={false}
        onInputChange={handleInputChange}
      />
      <SessionHistory
        isOpen={showHistory}
        onClose={() => setShowHistory(false)}
        onSelectSession={handleSelectSession}
        currentSessionId={sessionId}
      />
    </div>
  );
}
