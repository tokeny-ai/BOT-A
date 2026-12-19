import assert from 'node:assert/strict'
import { piRunner } from '../src/pi.js'

// Script the provider, not the agent. The real Pi client still validates schemas,
// executes each requested tool, returns its result and persists the public answer.
export function scripted(t, ...steps) {
  const original = globalThis.fetch
  const requests = []
  const errors = []
  globalThis.fetch = async (url, init) => {
    try {
      assert.equal(String(url.url ?? url), 'https://unit.invalid/v1/chat/completions')
      const body = JSON.parse(init.body)
      requests.push(body)
      const next = steps.shift()
      assert.notEqual(next, undefined, 'provider called beyond script')
      const result = typeof next === 'function' ? next(body) : next
      if (!body.stream && body.response_format?.type === 'json_object')
        return Response.json({ choices: [{ message: { content: result } }] })
      const text = typeof result === 'string'
      const delta = text
        ? { content: result }
        : {
            tool_calls: [
              {
                id: 'call_' + requests.length,
                index: 0,
                type: 'function',
                function: { name: result[0], arguments: JSON.stringify(result[1]) },
              },
            ],
          }
      const frame = (d, finish_reason = null) =>
        'data: ' +
        JSON.stringify({
          id: 'test',
          model: 'fixture',
          object: 'chat.completion.chunk',
          created: 1,
          choices: [{ index: 0, delta: d, finish_reason }],
        }) +
        '\n\n'
      return new Response(
        frame({ role: 'assistant', ...delta }) + frame({}, text ? 'stop' : 'tool_calls') + 'data: [DONE]\n\n',
        { headers: { 'content-type': 'text/event-stream' } }
      )
    } catch (e) {
      errors.push(e)
      throw e
    }
  }
  t.after(() => {
    globalThis.fetch = original
    if (errors.length) throw errors[0]
    assert.equal(steps.length, 0, 'unused model outputs')
  })
  return {
    requests,
    run: piRunner({
      MODEL_ID: 'fixture',
      MODEL_API_KEY: 'mock',
      MODEL_BASE_URL: 'https://unit.invalid/v1',
    }),
  }
}
