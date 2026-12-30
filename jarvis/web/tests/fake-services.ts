import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

/** Groq y Open-Meteo simulados. Lo que respondan se decide en cada prueba. */
export type ChatTurn = { text?: string[]; tools?: { name: string; args: unknown }[] } | { status: number; headers?: Record<string, string> };

export interface FakeServices {
  url: string;
  requests: { path: string; body: string }[];
  turns: ChatTurn[];
  weatherStatus: number;
  transcript: string;
  close(): Promise<void>;
}

const read = (request: IncomingMessage) =>
  new Promise<string>((resolve) => {
    const parts: Buffer[] = [];
    request.on("data", (part: Buffer) => parts.push(part));
    request.on("end", () => resolve(Buffer.concat(parts).toString("latin1")));
  });

const json = (response: ServerResponse, value: unknown, status = 200, headers = {}) => {
  response.writeHead(status, { "content-type": "application/json", ...headers });
  response.end(JSON.stringify(value));
};

export async function startFakeServices(port = 0): Promise<FakeServices> {
  const state = { requests: [], turns: [], weatherStatus: 200, transcript: "¿Qué tiempo hace?" } as Omit<FakeServices, "url" | "close">;
  const server: Server = createServer(async (request, response) => {
    const path = request.url ?? "/";
    const body = await read(request);
    state.requests.push({ path, body });

    if (path.startsWith("/weather")) {
      if (state.weatherStatus !== 200) return json(response, { error: true }, state.weatherStatus);
      return json(response, {
        current: { temperature_2m: 21.4, weather_code: 0 },
        daily: { temperature_2m_max: [25.2], temperature_2m_min: [13.6], precipitation_probability_max: [40] },
      });
    }
    if (path.startsWith("/geocoding")) {
      const known = /name=Quito/.test(path);
      return json(response, known ? { results: [{ name: "Quito", latitude: -0.2298, longitude: -78.5249 }] } : {});
    }
    if (path === "/ai/audio/transcriptions") return json(response, { text: state.transcript });
    if (path === "/ai/chat/completions") {
      const turn = state.turns.shift() ?? { text: ["De acuerdo. ", "Hecho."] };
      if ("status" in turn) return json(response, { error: { message: "secreto interno" } }, turn.status, turn.headers);
      response.writeHead(200, { "content-type": "text/event-stream" });
      const send = (delta: unknown) => response.write(`data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`);
      for (const part of turn.text ?? []) send({ content: part });
      turn.tools?.forEach((tool, index) => {
        // Groq puede partir los argumentos en varios trozos.
        const args = JSON.stringify(tool.args);
        send({ tool_calls: [{ index, id: `call_${index}`, function: { name: tool.name, arguments: args.slice(0, 5) } }] });
        send({ tool_calls: [{ index, function: { arguments: args.slice(5) } }] });
      });
      response.end("data: [DONE]\n\n");
      return;
    }
    json(response, {}, 404);
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  return Object.assign(state, {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => new Promise<void>((resolve) => void server.close(() => resolve())),
  });
}
