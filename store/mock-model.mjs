import {createServer} from 'node:http';

createServer(async (request, response) => {
  const send = (status, data) => {
    response.writeHead(status, {'Content-Type':'application/json', 'Cache-Control':'no-store'});
    response.end(JSON.stringify(data));
  };
  if (request.headers.authorization) return send(400, {error:'Leave API Key empty'});
  if (request.method === 'GET' && request.url === '/v1/models') return send(200, {data:[{id:'opentag-demo'}]});
  if (request.method !== 'POST' || request.url !== '/v1/chat/completions') return send(404, {});
  try {
    const chunks = [];
    let bytes = 0;
    for await (const chunk of request) {
      bytes += chunk.length;
      if (bytes > 131072) return send(413, {});
      chunks.push(chunk);
    }
    const body = JSON.parse(Buffer.concat(chunks).toString());
    const items = JSON.parse(body.messages.at(-1).content);
    const results = items.map(({id}) => ({id, category:'', tags:['演示标签'], searchTerms:['Demo'], summary:'本地模拟结果'}));
    send(200, {choices:[{message:{content:JSON.stringify(results)}}]});
  } catch { send(400, {error:'Invalid example request'}); }
}).listen(8787,'127.0.0.1', () => console.log('OpenTag demo: http://127.0.0.1:8787/v1 · Ctrl+C to stop'));
