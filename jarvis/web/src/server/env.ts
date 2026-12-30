import "server-only";

const read = (name: string) => process.env[name]?.trim() || undefined;

function required(name: string): string {
  const value = read(name);
  if (!value) throw new Error(`Falta la variable ${name}. Consulta jarvis/web/.env.example.`);
  return value;
}

/** Se leen al usarse, para poder compilar sin secretos. */
export const env = {
  databaseUrl: () => required("DATABASE_URL"),
  authSecret: () => required("AUTH_SECRET"),
  owner: () => read("OWNER_EMAIL"),
  google: () => ({ clientId: read("AUTH_GOOGLE_ID"), clientSecret: read("AUTH_GOOGLE_SECRET") }),
  groq: () => ({
    key: read("GROQ_API_KEY"),
    url: read("GROQ_BASE_URL") ?? "https://api.groq.com/openai/v1",
    chatModel: read("GROQ_CHAT_MODEL") ?? "openai/gpt-oss-120b",
    speechModel: read("GROQ_SPEECH_MODEL") ?? "whisper-large-v3-turbo",
  }),
  weatherUrl: () => read("WEATHER_URL") ?? "https://api.open-meteo.com/v1/forecast",
  geocodingUrl: () => read("GEOCODING_URL") ?? "https://geocoding-api.open-meteo.com/v1/search",
};
