import { parseJsonObjectResponse } from "./responseParsing.ts";

Deno.test("parses a valid assistant JSON object", () => {
  const parsed = parseJsonObjectResponse('{"replyText":"Hello"}');
  if (parsed?.replyText !== "Hello") {
    throw new Error("Expected valid JSON object to be parsed.");
  }
});

Deno.test("parses a JSON object wrapped in a markdown fence", () => {
  const parsed = parseJsonObjectResponse('```json\n{"replyText":"नमस्कार"}\n```');
  if (parsed?.replyText !== "नमस्कार") {
    throw new Error("Expected fenced JSON object to be parsed.");
  }
});

Deno.test("returns null for an unterminated JSON string", () => {
  const parsed = parseJsonObjectResponse('{\n  "replyText": "Here is');
  if (parsed !== null) {
    throw new Error("Expected malformed JSON to be rejected safely.");
  }
});

Deno.test("rejects JSON values that are not objects", () => {
  const parsed = parseJsonObjectResponse('["not", "an", "object"]');
  if (parsed !== null) {
    throw new Error("Expected a JSON array to be rejected.");
  }
});