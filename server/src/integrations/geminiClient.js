import { config } from '../config.js';

/** Client gọi Google Gemini API (REST generateContent). */
export class GeminiClient {
  constructor({ apiKey = config.gemini.apiKey, model = config.gemini.model, timeoutMs = config.gemini.timeoutMs } = {}) {
    this.apiKey = apiKey;
    this.model = model;
    this.timeoutMs = timeoutMs;
  }

  isConfigured() {
    return !!this.apiKey;
  }

  /**
   * @param {Array<object>} parts  [{ text }, { inlineData: { mimeType, data(base64) } }]
   * @param {{ json?: boolean, temperature?: number }} opts
   */
  async generate(parts, { json = false, temperature = 0.4 } = {}) {
    if (!this.isConfigured()) throw new Error('Chưa cấu hình GEMINI_API_KEY');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    const body = {
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature, ...(json ? { responseMimeType: 'application/json' } : {}) },
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Gemini API lỗi ${res.status}: ${detail.slice(0, 200)}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') ?? '';
    if (!text) throw new Error('Gemini không trả về nội dung');
    if (!json) return text.trim();
    const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    return JSON.parse(cleaned);
  }
}
