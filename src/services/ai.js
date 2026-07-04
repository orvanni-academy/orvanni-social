const Anthropic = require('@anthropic-ai/sdk');
const fs = require('fs');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// remove blocos ```json ... ``` que o modelo às vezes retorna junto do JSON
function parseAIJson(text) {
  const cleaned = text.replace(/```json|```/g, '').trim();
  return JSON.parse(cleaned);
}

// ── GERADOR DE IDEIAS DE CONTEÚDO ──────────────────────────────────────────
async function generateContentIdeas({ platform, format, tone, topic, userNiche, userTone }) {
  const prompt = `Você é um especialista em crescimento de conteúdo digital para ${platform}.

Nicho do criador: ${userNiche || 'empreendedorismo e mentalidade'}
Tom de voz do criador: ${userTone || 'direto, premium, sem rodeios'}

Gere 3 ideias de ${format} sobre o tema: "${topic}"
Tom desejado: ${tone}
Plataforma: ${platform}

Responda APENAS com JSON neste formato exato (sem markdown, sem explicação):
{
  "ideas": [
    {
      "label": "mais viral",
      "hook": "frase de abertura impactante",
      "structure": "descrição da estrutura do conteúdo em 1 linha",
      "cta": "chamada pra ação sugerida"
    },
    {
      "label": "${tone}",
      "hook": "...",
      "structure": "...",
      "cta": "..."
    },
    {
      "label": "storytelling",
      "hook": "...",
      "structure": "...",
      "cta": "..."
    }
  ]
}`;

  const msg = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1000,
    messages: [{ role: 'user', content: prompt }],
  });

  return parseAIJson(msg.content[0].text);
}

// ── GERADOR DE SCRIPT PARA VÍDEO ──────────────────────────────────────────
async function generateVideoScript({ hook, topic, format, duration, userTone }) {
  const msg = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1000,
    messages: [{
      role: 'user',
      content: `Crie um script de ${format} de ${duration} segundos.
Tom: ${userTone || 'direto, seco, premium'}
Hook: "${hook}"
Tema: "${topic}"

Responda APENAS com JSON:
{
  "script": "texto completo do script com marcações de pausa [PAUSA] e ênfase [ÊNFASE]",
  "scenes": ["cena 1 description", "cena 2 description"],
  "music_mood": "descrição do tipo de música sugerida",
  "captions": ["legenda 1", "legenda 2", "legenda 3"]
}`
    }],
  });

  return parseAIJson(msg.content[0].text);
}

// ── ANÁLISE DE COMIDA POR FOTO ─────────────────────────────────────────────
async function analyzeFoodPhoto(imageBase64, mimeType = 'image/jpeg') {
  const msg = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 800,
    messages: [{
      role: 'user',
      content: [
        {
          type: 'image',
          source: { type: 'base64', media_type: mimeType, data: imageBase64 },
        },
        {
          type: 'text',
          text: `Analise esta imagem de comida e estime os macronutrientes.
Responda APENAS com JSON (sem markdown):
{
  "description": "nome dos alimentos identificados",
  "confidence": "alta | média | baixa",
  "calories": 000,
  "protein_g": 00.0,
  "carbs_g": 00.0,
  "fat_g": 00.0,
  "items": [
    { "name": "item", "calories": 000, "grams_estimate": 000 }
  ],
  "tip": "dica nutricional curta e direta"
}`,
        },
      ],
    }],
  });

  return parseAIJson(msg.content[0].text);
}

// ── RESUMO FINANCEIRO SEMANAL ──────────────────────────────────────────────
async function generateFinanceSummary({ income, expenses, categories, currency }) {
  const msg = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 600,
    messages: [{
      role: 'user',
      content: `Você é um consultor financeiro direto e sem rodeios para um empreendedor digital.

Dados da semana:
- Receitas: ${currency} ${income}
- Despesas: ${currency} ${expenses}
- Saldo: ${currency} ${income - expenses}
- Categorias de gastos: ${JSON.stringify(categories)}

Responda APENAS com JSON:
{
  "headline": "frase direta sobre o resultado da semana (máx 10 palavras)",
  "verdict": "positivo | atenção | crítico",
  "insight": "análise honesta em 2-3 frases sobre onde o dinheiro foi e o que melhorar",
  "action": "uma ação concreta pra fazer essa semana",
  "biggest_leak": "categoria com maior gasto desnecessário (ou null)"
}`
    }],
  });

  return parseAIJson(msg.content[0].text);
}

// ── GERADOR DE COPY DE PÁGINA DE VENDAS ───────────────────────────────────
async function generateSalesCopy({ productName, description, price, currency, audience }) {
  const msg = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1500,
    messages: [{
      role: 'user',
      content: `Crie uma copy de página de vendas de alto impacto.
Produto: ${productName}
Descrição: ${description}
Preço: ${currency} ${price}
Público: ${audience}

Responda APENAS com JSON:
{
  "headline": "headline principal impactante",
  "subheadline": "subheadline que complementa",
  "pain_points": ["dor 1", "dor 2", "dor 3"],
  "benefits": ["benefício 1", "benefício 2", "benefício 3"],
  "cta": "texto do botão de compra",
  "guarantee": "texto da garantia",
  "urgency": "elemento de urgência/escassez"
}`
    }],
  });

  return parseAIJson(msg.content[0].text);
}

module.exports = {
  generateContentIdeas,
  generateVideoScript,
  analyzeFoodPhoto,
  generateFinanceSummary,
  generateSalesCopy,
};
