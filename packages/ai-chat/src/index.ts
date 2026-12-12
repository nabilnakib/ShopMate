export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

export interface ChatRequest {
  messages: Array<Pick<ChatMessage, "role" | "content">>;
}

export interface ChatResponse {
  success: boolean;
  answer: string;
  latencyMs?: number;
}

export const AI_CHAT_CONFIG = {
  apiBaseUrl: "http://localhost:8000/api/ai",
  assistantName: "ShopMate AI",
  welcomeMessage: "Hello! How can I help you today?",
  guestMessagesPerDay: 20,
};
