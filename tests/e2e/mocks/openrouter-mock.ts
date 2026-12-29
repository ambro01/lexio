// A local stand-in for OpenRouter. The app calls the AI from the server, where page.route() cannot catch it.
// Every word of the lesson that starts with "e2e" becomes one proposal, so a test controls its own unique data.
import { createServer } from "node:http";
import { text } from "node:stream/consumers";

interface ChatRequest {
  model: string;
  messages: { role: string; content: string }[];
  response_format: { json_schema: { name: string } };
}

const port = Number(process.env.OPENROUTER_MOCK_PORT ?? 3199);

const server = createServer((request, response) => {
  void (async () => {
    const send = (status: number, body: unknown) => {
      response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
    };

    // Playwright polls this to know the server is up.
    if (request.method === "GET") {
      send(200, { status: "ok" });
      return;
    }

    const body = request.url === "/chat/completions" ? (JSON.parse(await text(request)) as ChatRequest) : null;
    // Only lesson generation is mocked; any other call fails loudly instead of getting a guessed answer.
    if (body?.response_format.json_schema.name !== "flashcard_proposals") {
      send(503, { error: { message: "Not mocked" } });
      return;
    }

    const lesson = body.messages.find((message) => message.role === "user")?.content ?? "";
    const proposals = [...new Set(lesson.match(/\be2e\w+/g))].map((word) => ({
      word,
      translation: `tłumaczenie ${word}`,
      additionalMeanings: [],
      exampleSentence: `An example with ${word}.`,
      // Never below the user's level, so a proposal does not land in the collapsed "too easy" group.
      cefr: "C2",
    }));
    send(200, {
      model: body.model,
      choices: [{ finish_reason: "stop", message: { role: "assistant", content: JSON.stringify({ proposals }) } }],
      usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0 },
    });
  })();
});

server.listen(port);
