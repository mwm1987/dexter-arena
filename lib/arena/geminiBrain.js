const fs = require('fs');
const path = require('path');

/**
 * Carga simple de .env local (sin dependencia extra) si existe y no está en process.env.
 */
function loadLocalEnv() {
  try {
    const envPath = path.join(__dirname, '..', '..', '.env');
    if (!fs.existsSync(envPath)) return;
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
      }
    }
  } catch (_) {}
}

loadLocalEnv();

/**
 * Cerebro en la nube para el Juez Dexter usando Gemini API (@google/genai).
 * - Genera preguntas de 4 opciones adaptadas por edad ('nino' <=12, 'adulto' >12), CERO matemáticas.
 * - Genera acertijos y palabras de El Impostor.
 * - Redacta anuncios con personalidad del Juez Dexter.
 * - Siempre aplica timeout corto (default 4500ms) para jamás bloquear la partida.
 */
class GeminiArenaBrain {
  constructor(options = {}) {
    this.nvidiaKey = options.nvidiaKey || process.env.NVIDIA_API_KEY || '';
    this.nvidiaModel = options.nvidiaModel || process.env.NVIDIA_MODEL || 'meta/llama-3.3-70b-instruct';
    this.apiKey = options.apiKey || process.env.GEMINI_API_KEY || '';
    this.groqKey = options.groqKey || process.env.GROQ_API_KEY || '';
    this.openaiKey = options.openaiKey || process.env.OPENAI_API_KEY || '';
    this.model = options.model || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    this.timeoutMs = options.timeoutMs || 5500;
    this._clientPromise = null;
  }

  isEnabled() {
    return Boolean(
      (this.nvidiaKey && this.nvidiaKey.trim().length > 10) ||
      (this.apiKey && this.apiKey.trim().length > 10) ||
      (this.groqKey && this.groqKey.trim().length > 10) ||
      (this.openaiKey && this.openaiKey.trim().length > 10)
    );
  }

  async _getClient() {
    if (!this.apiKey || this.apiKey.trim().length <= 10) return null;
    if (!this._clientPromise) {
      this._clientPromise = import('@google/genai').then(({ GoogleGenAI }) => {
        return new GoogleGenAI({ apiKey: this.apiKey });
      });
    }
    return this._clientPromise;
  }

  async _askOpenAICompatible(url, key, model, prompt, timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], temperature: 0.8 }),
        signal: ctrl.signal
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.choices?.[0]?.message?.content || null;
    } catch (_) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async _askText(prompt, timeoutMs = this.timeoutMs) {
    if (this.nvidiaKey && this.nvidiaKey.trim().length > 10) {
      const out = await this._askOpenAICompatible(
        'https://integrate.api.nvidia.com/v1/chat/completions',
        this.nvidiaKey,
        this.nvidiaModel,
        prompt,
        timeoutMs
      );
      if (out) return out;
    }

    if (this.apiKey && this.apiKey.trim().length > 10) {
      try {
        const client = await this._getClient();
        if (client) {
          const task = client.interactions.create({ model: this.model, input: prompt, store: false });
          const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Gemini timeout')), timeoutMs));
          const interaction = await Promise.race([task, timeout]);
          if (interaction?.output_text) return interaction.output_text;
        }
      } catch (_) {}
    }

    if (this.groqKey && this.groqKey.trim().length > 10) {
      const out = await this._askOpenAICompatible(
        'https://api.groq.com/openai/v1/chat/completions',
        this.groqKey,
        process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
        prompt,
        timeoutMs
      );
      if (out) return out;
    }

    if (this.openaiKey && this.openaiKey.trim().length > 10) {
      const out = await this._askOpenAICompatible(
        'https://api.openai.com/v1/chat/completions',
        this.openaiKey,
        process.env.OPENAI_MODEL || 'gpt-4o-mini',
        prompt,
        timeoutMs
      );
      if (out) return out;
    }

    return null;
  }

  _extractJson(raw) {
    if (!raw) return null;
    const cleaned = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
    const startObj = cleaned.indexOf('{');
    const startArr = cleaned.indexOf('[');
    let start = -1;
    if (startObj >= 0 && startArr >= 0) start = Math.min(startObj, startArr);
    else start = Math.max(startObj, startArr);
    if (start < 0) return null;
    try {
      return JSON.parse(cleaned.slice(start));
    } catch (_) {
      return null;
    }
  }

  /**
   * Genera un lote de preguntas casuales de 4 opciones en español (CERO matemáticas).
   */
  async generateTriviaBatch(ageGroup = 'adulto', count = 6) {
    if (!this.isEnabled()) return [];
    const audience = ageGroup === 'nino'
      ? 'niños de 6 a 12 años (muy fáciles y divertidas: animales, películas infantiles, colores, naturaleza, cuentos, comidas)'
      : 'adolescentes y adultos en una reunión familiar (casuales, entretenidas, cultura general amena, cine, música, países, comida; NO demasiado difíciles)';

    const prompt = `Genera exactamente ${count} preguntas de trivia en español para ${audience}.
REGLAS ESTRICTAS:
- PROHIBIDO incluir preguntas de matemáticas, sumas, restas, multiplicaciones, divisiones, porcentajes o acertijos numéricos.
- Cada pregunta debe tener exactamente 4 opciones cortas y 1 sola respuesta correcta.
- Responde ÚNICAMENTE con un JSON válido (un arreglo de objetos) con esta forma:
[{"q":"¿Pregunta?","options":["A","B","C","D"],"answerIndex":0}]`;

    try {
      const text = await this._askText(prompt, 7000);
      const parsed = this._extractJson(text);
      if (!Array.isArray(parsed)) return [];
      const mathRe = /(\d+\s*[\+\-\*\/×÷]\s*\d+|cu[aá]nto es \d+|ra[ií]z cuadrada|multiplicar|ecuaci[oó]n)/i;
      return parsed.filter(item =>
        item &&
        typeof item.q === 'string' &&
        !mathRe.test(item.q) &&
        Array.isArray(item.options) &&
        item.options.length === 4 &&
        Number.isInteger(item.answerIndex) &&
        item.answerIndex >= 0 &&
        item.answerIndex < 4
      ).map(item => ({
        q: item.q.trim(),
        options: item.options.map(o => String(o).trim()),
        answerIndex: item.answerIndex,
        difficulty: ageGroup,
        source: 'gemini'
      }));
    } catch (_) {
      return [];
    }
  }

  /**
   * Genera un lote de acertijos divertidos en español (CERO matemáticas).
   */
  async generateRiddlesBatch(ageGroup = 'adulto', count = 4) {
    if (!this.isEnabled()) return [];
    const audience = ageGroup === 'nino' ? 'niños de 6 a 12 años (fáciles)' : 'adultos y jóvenes (ingeniosos pero accesibles)';
    const prompt = `Genera exactamente ${count} acertijos cortos en español para ${audience}.
REGLAS: PROHIBIDO acertijos de matemáticas o números. Respuestas de 1 sola palabra común.
Responde ÚNICAMENTE con JSON válido:
[{"q":"Acertijo...","answers":["respuesta","sinonimo"]}]`;

    try {
      const text = await this._askText(prompt, 6500);
      const parsed = this._extractJson(text);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(r => r && typeof r.q === 'string' && Array.isArray(r.answers) && r.answers.length > 0)
        .map(r => ({ q: r.q.trim(), answers: r.answers.map(a => String(a).trim()), difficulty: ageGroup, source: 'gemini' }));
    } catch (_) {
      return [];
    }
  }

  /**
   * Genera palabras cotidianas nuevas para El Impostor.
   */
  async generateImpostorWords(count = 10) {
    if (!this.isEnabled()) return [];
    const prompt = `Dame exactamente ${count} palabras cotidianas y divertidas en español de 1 sola palabra para el juego "El Impostor" en una fiesta familiar (lugares, comidas, animales, profesiones u objetos famosos).
Responde ÚNICAMENTE con un JSON array de strings: ["Palabra1","Palabra2"]`;
    try {
      const text = await this._askText(prompt, 5000);
      const parsed = this._extractJson(text);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(w => typeof w === 'string' && w.trim().length >= 3).map(w => w.trim());
    } catch (_) {
      return [];
    }
  }

  /**
   * Genera una frase corta y graciosa del Juez Dexter para narrar el momento del juego.
   */
  async narrateEvent(eventSummary) {
    if (!this.isEnabled()) return null;
    const prompt = `Eres Dexter, un robot presentador carismático y divertido de un programa de juegos en TV.
Reescribe en UNA sola frase corta en español (máximo 22 palabras, sin emojis ni asteriscos) este anuncio para leerlo en voz alta:
"${eventSummary}"`;
    try {
      const text = await this._askText(prompt, 2500);
      if (!text) return null;
      return text.replace(/[*_`#"]/g, '').trim().slice(0, 180);
    } catch (_) {
      return null;
    }
  }
}

module.exports = { GeminiArenaBrain };
