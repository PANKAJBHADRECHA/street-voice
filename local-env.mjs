import { loadEnvFile } from 'node:process';
import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';

const envFile = new URL('./.env', import.meta.url);
const inheritedApiKey = process.env.OPENAI_API_KEY;
const inheritedModel = process.env.OPENAI_REALTIME_MODEL;

try {
  loadEnvFile(envFile);
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

export async function readRealtimeConfig() {
  let file = {};
  try {
    file = parseEnv(await readFile(envFile, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return {
    apiKey: inheritedApiKey?.trim() || file.OPENAI_API_KEY?.trim(),
    model: inheritedModel?.trim() || file.OPENAI_REALTIME_MODEL?.trim(),
  };
}
