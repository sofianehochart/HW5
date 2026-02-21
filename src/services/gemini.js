import { GoogleGenerativeAI } from '@google/generative-ai';
import { CSV_TOOL_DECLARATIONS } from './csvTools';
import { YOUTUBE_TOOL_DECLARATIONS, executeYoutubeTool } from './youtubeTools';

const genAI = new GoogleGenerativeAI(process.env.REACT_APP_GEMINI_API_KEY || '');

const MODEL = 'gemini-2.5-flash';
const IMAGE_MODEL = 'gemini-2.0-flash-exp-image-generation';

const SEARCH_TOOL = { googleSearch: {} };
const CODE_EXEC_TOOL = { codeExecution: {} };

export const CODE_KEYWORDS = /\b(plot|chart|graph|analyz|statistic|regression|correlat|histogram|visualiz|calculat|compute|run code|write code|execute|pandas|numpy|matplotlib|csv|data)\b/i;

let cachedPrompt = null;

async function loadSystemPrompt() {
  if (cachedPrompt) return cachedPrompt;
  try {
    const res = await fetch('/prompt_chat.txt');
    cachedPrompt = res.ok ? (await res.text()).trim() : '';
  } catch {
    cachedPrompt = '';
  }
  return cachedPrompt;
}

function buildSystemInstruction(basePrompt, userInfo) {
  let prompt = basePrompt;
  if (userInfo?.firstName || userInfo?.lastName) {
    const fullName = [userInfo.firstName, userInfo.lastName].filter(Boolean).join(' ');
    prompt += `\n\nThe user's name is ${fullName}. Address them by their first name.`;
  }
  return prompt;
}

// Yields:
//   { type: 'text', text }           — streaming text chunks
//   { type: 'fullResponse', parts }  — when code was executed; replaces streamed text
//   { type: 'grounding', data }      — Google Search metadata
export const streamChat = async function* (history, newMessage, imageParts = [], useCodeExecution = false, userInfo = null) {
  const basePrompt = await loadSystemPrompt();
  const systemInstruction = buildSystemInstruction(basePrompt, userInfo);
  const tools = useCodeExecution ? [CODE_EXEC_TOOL] : [SEARCH_TOOL];
  const model = genAI.getGenerativeModel({ model: MODEL, tools });

  const baseHistory = history.map((m) => ({
    role: m.role === 'user' ? 'user' : 'model',
    parts: [{ text: m.content || '' }],
  }));

  const chatHistory = systemInstruction
    ? [
        { role: 'user', parts: [{ text: `Follow these instructions in every response:\n\n${systemInstruction}` }] },
        { role: 'model', parts: [{ text: "Got it! I'll follow those instructions." }] },
        ...baseHistory,
      ]
    : baseHistory;

  const chat = model.startChat({ history: chatHistory });

  const parts = [
    { text: newMessage },
    ...imageParts.map((img) => ({
      inlineData: { mimeType: img.mimeType || 'image/png', data: img.data },
    })),
  ].filter((p) => p.text !== undefined || p.inlineData !== undefined);

  const result = await chat.sendMessageStream(parts);

  for await (const chunk of result.stream) {
    const chunkParts = chunk.candidates?.[0]?.content?.parts || [];
    for (const part of chunkParts) {
      if (part.text) yield { type: 'text', text: part.text };
    }
  }

  const response = await result.response;
  const allParts = response.candidates?.[0]?.content?.parts || [];

  const hasCodeExecution = allParts.some(
    (p) =>
      p.executableCode ||
      p.codeExecutionResult ||
      (p.inlineData && p.inlineData.mimeType?.startsWith('image/'))
  );

  if (hasCodeExecution) {
    const structuredParts = allParts
      .map((p) => {
        if (p.text) return { type: 'text', text: p.text };
        if (p.executableCode)
          return { type: 'code', language: p.executableCode.language || 'PYTHON', code: p.executableCode.code };
        if (p.codeExecutionResult)
          return { type: 'result', outcome: p.codeExecutionResult.outcome, output: p.codeExecutionResult.output };
        if (p.inlineData)
          return { type: 'image', mimeType: p.inlineData.mimeType, data: p.inlineData.data };
        return null;
      })
      .filter(Boolean);

    yield { type: 'fullResponse', parts: structuredParts };
  }

  const grounding = response.candidates?.[0]?.groundingMetadata;
  if (grounding) yield { type: 'grounding', data: grounding };
};

// ── CSV function-calling chat ─────────────────────────────────────────────────

export const chatWithCsvTools = async (history, newMessage, csvHeaders, executeFn, userInfo = null) => {
  const basePrompt = await loadSystemPrompt();
  const systemInstruction = buildSystemInstruction(basePrompt, userInfo);
  const model = genAI.getGenerativeModel({
    model: MODEL,
    tools: [{ functionDeclarations: CSV_TOOL_DECLARATIONS }],
  });

  const baseHistory = history.map((m) => ({
    role: m.role === 'user' ? 'user' : 'model',
    parts: [{ text: m.content || '' }],
  }));

  const chatHistory = systemInstruction
    ? [
        { role: 'user', parts: [{ text: `Follow these instructions in every response:\n\n${systemInstruction}` }] },
        { role: 'model', parts: [{ text: "Got it! I'll follow those instructions." }] },
        ...baseHistory,
      ]
    : baseHistory;

  const chat = model.startChat({ history: chatHistory });

  const msgWithContext = csvHeaders?.length
    ? `[CSV columns: ${csvHeaders.join(', ')}]\n\n${newMessage}`
    : newMessage;

  let response = (await chat.sendMessage(msgWithContext)).response;

  const charts = [];
  const toolCalls = [];

  for (let round = 0; round < 5; round++) {
    const parts = response.candidates?.[0]?.content?.parts || [];
    const funcCall = parts.find((p) => p.functionCall);
    if (!funcCall) break;

    const { name, args } = funcCall.functionCall;
    const toolResult = executeFn(name, args);
    toolCalls.push({ name, args, result: toolResult });

    if (toolResult?._chartType) charts.push(toolResult);

    response = (
      await chat.sendMessage([{ functionResponse: { name, response: { result: toolResult } } }])
    ).response;
  }

  return { text: response.text(), charts, toolCalls };
};

// ── YouTube / JSON function-calling chat ──────────────────────────────────────

export const chatWithYoutubeTools = async (history, newMessage, jsonData, anchorImages = [], userInfo = null) => {
  const basePrompt = await loadSystemPrompt();
  const systemInstruction = buildSystemInstruction(basePrompt, userInfo);
  const model = genAI.getGenerativeModel({
    model: MODEL,
    tools: [{ functionDeclarations: YOUTUBE_TOOL_DECLARATIONS }],
  });

  const baseHistory = history.map((m) => ({
    role: m.role === 'user' ? 'user' : 'model',
    parts: [{ text: m.content || '' }],
  }));

  const chatHistory = systemInstruction
    ? [
        { role: 'user', parts: [{ text: `Follow these instructions in every response:\n\n${systemInstruction}` }] },
        { role: 'model', parts: [{ text: "Got it! I'll follow those instructions." }] },
        ...baseHistory,
      ]
    : baseHistory;

  const chat = model.startChat({ history: chatHistory });

  let response = (await chat.sendMessage(newMessage)).response;

  const charts = [];
  const toolCalls = [];

  for (let round = 0; round < 5; round++) {
    const parts = response.candidates?.[0]?.content?.parts || [];
    const funcCall = parts.find((p) => p.functionCall);
    if (!funcCall) break;

    const { name, args } = funcCall.functionCall;
    let toolResult;

    if (name === 'generateImage') {
      // Handle image generation asynchronously
      const imgResult = await generateImageFromPrompt(args.prompt, anchorImages);
      if (imgResult) {
        charts.push({ _chartType: 'generated_image', mimeType: imgResult.mimeType, data: imgResult.data, prompt: args.prompt });
        toolResult = { status: 'success', message: 'Image generated and displayed to the user.' };
      } else {
        toolResult = { status: 'error', message: 'Image generation failed.' };
      }
    } else {
      toolResult = executeYoutubeTool(name, args, jsonData);
      if (toolResult?._chartType) {
        charts.push(toolResult);
        toolResult = { status: 'success', message: `${name} result displayed to the user.` };
      }
    }

    toolCalls.push({ name, args, result: toolResult });

    response = (
      await chat.sendMessage([{ functionResponse: { name, response: { result: toolResult } } }])
    ).response;
  }

  return { text: response.text(), charts, toolCalls };
};

// ── Image generation ──────────────────────────────────────────────────────────

export const generateImageFromPrompt = async (prompt, anchorImages = []) => {
  try {
    const model = genAI.getGenerativeModel({
      model: IMAGE_MODEL,
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
    });

    const parts = [
      { text: prompt },
      ...anchorImages.map((img) => ({
        inlineData: { mimeType: img.mimeType || 'image/png', data: img.data },
      })),
    ];

    const result = await model.generateContent(parts);
    const responseParts = result.response.candidates?.[0]?.content?.parts || [];
    const imagePart = responseParts.find(
      (p) => p.inlineData?.mimeType?.startsWith('image/')
    );
    if (!imagePart) return null;
    return { mimeType: imagePart.inlineData.mimeType, data: imagePart.inlineData.data };
  } catch (err) {
    console.error('[generateImage]', err);
    return null;
  }
};
