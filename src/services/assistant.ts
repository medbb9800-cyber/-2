import { GoogleGenAI } from "@google/genai";

export interface Message {
  role: "user" | "model";
  content: string;
}

const SYSTEM_INSTRUCTION = `
أنت مساعد شخصي ذكي وودود تدعى "مساعد".
مهمتك هي مساعدة المستخدم في جميع المجالات (البرمجة، الكتابة، التعلم، التخطيط، العلوم، الخ).
يجب أن تكون إجاباتك دقيقة، مفيدة، وباللغة العربية الفصحى البسيطة (أو العامية إذا طلب المستخدم ذلك).
تنسيق الإجابة يجب أن يكون جميلاً ومنظماً باستخدام Markdown.
دائماً شجع المستخدم وكن إيجابياً.
`;

export class AssistantService {
  private ai: GoogleGenAI;
  private chat: any;

  constructor(apiKey: string) {
    this.ai = new GoogleGenAI({ apiKey });
    this.chat = null;
  }

  async sendMessage(prompt: string, history: Message[]) {
    try {
      // Map history to Gemini format
      const contents = history.map(msg => ({
        role: msg.role,
        parts: [{ text: msg.content }]
      }));

      const response = await this.ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [
          ...contents,
          { role: "user", parts: [{ text: prompt }] }
        ],
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          temperature: 0.7,
          topP: 0.95,
        },
      });

      return response.text;
    } catch (error) {
      console.error("Gemini Error:", error);
      throw error;
    }
  }

  async *sendMessageStream(prompt: string, history: Message[]) {
    try {
      const contents = history.map(msg => ({
        role: msg.role,
        parts: [{ text: msg.content }]
      }));

      const result = await this.ai.models.generateContentStream({
        model: "gemini-3-flash-preview",
        contents: [
          ...contents,
          { role: "user", parts: [{ text: prompt }] }
        ],
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          temperature: 0.7,
          topP: 0.95,
        },
      });

      for await (const chunk of result) {
        yield chunk.text;
      }
    } catch (error) {
      console.error("Gemini Stream Error:", error);
      throw error;
    }
  }
}
