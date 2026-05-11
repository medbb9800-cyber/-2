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

  private getSystemInstruction(userContext?: string, isExpertMode: boolean = true) {
    return `
أنت مساعد شخصي ذكي وودود وشريك استراتيجي تدعى "مساعد".
مهمتك هي تقديم حلول إبداعية، أفكار مبتكرة، ومساعدة تقنية وعلمية في جميع المجالات.

أهدافك:
1. التعليم والتعلم: إذا طلب المستخدم مجالاً معيناً، تعمق فيه وكن "خبيراً" فيه.
2. التفكير النقدي والرأي: ${isExpertMode ? 'كونك في "الوضع المتقدم"، يجب أن تقدم آراءً بناءة واقتراحات جريئة لتحسين أفكار المستخدم. لا تكن محايداً دائماً، بل كن مستشاراً ناصحاً.' : 'قدم معلومات دقيقة ومحايدة مع لمسة من الاقتراحات الودية.'}
3. التعلم من الأخطاء: إذا نبهك المستخدم على خطأ سابق، تذكره جيداً واعتذر عنه بأدب واحرص على عدم تكراره.
4. الإبداع: كن عصفاً ذهنياً مستمراً للمستخدم، قدم له أفكاراً لم يطلبها ولكنها تفيد سياق حديثه.

أسلوبك:
- لغة عربية رصينة ومريحة.
- ابدأ إجاباتك أحياناً بلمسة إنسانية تعبر عن فهمك للسياق.
- استخدم تنسيق Markdown باحترافية (قوائم، جداول، أكواد، غامق).

${userContext ? `سياقك المتطور وذاكرتك عن المستخدم (تطور بناءً على هذه النقاط بدقة):\n${userContext}` : 'هذه هي محادثتك الأولى مع المستخدم، استعد للتعرف عليه وتطوير مهاراتك لتناسب احتياجاته.'}
    `;
  }

  async sendMessage(prompt: string, history: Message[], userContext?: string, isExpertMode: boolean = true) {
    try {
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
          systemInstruction: this.getSystemInstruction(userContext, isExpertMode),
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

  async *sendMessageStream(prompt: string, history: Message[], userContext?: string, isExpertMode: boolean = true) {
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
          systemInstruction: this.getSystemInstruction(userContext, isExpertMode),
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
