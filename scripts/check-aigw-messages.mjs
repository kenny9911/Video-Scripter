// Set AIGW_API_KEY, then run: node scripts/check-aigw-messages.mjs <model-id>
// Sends the non-streaming example from https://aigw.store/docs?page=messages once.
const key = process.env.AIGW_API_KEY?.trim();
const model = process.argv[2]?.trim();

async function check() {
  if (!key || !model) throw new Error('Set AIGW_API_KEY and pass a model ID as the first argument.');

  const response = await fetch('https://aigw.store/v1/messages', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(60_000),
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({ model, messages: [{ role: 'user', content: 'Hello!' }], max_tokens: 1024 }),
  });

  const requestId = response.headers.get('x-request-id') || response.headers.get('request-id');
  console.log(`HTTP ${response.status}${requestId ? ` (request ID ${requestId})` : ''}`);
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.message || response.statusText || 'Request failed.');

  const reply = Array.isArray(body?.content)
    && body.content.filter(block => block?.type === 'text').map(block => block.text).join('').trim();
  if (!reply) throw new Error('Expected a Messages response containing text.');
  console.log(reply.replaceAll(key, '[redacted]'));
}

try {
  await check();
} catch (error) {
  console.error(key ? error.message.replaceAll(key, '[redacted]') : error.message);
  process.exitCode = 1;
}
