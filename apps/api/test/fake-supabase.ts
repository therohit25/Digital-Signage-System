import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

/** The part of the Supabase Storage HTTP API that SupabaseStorage uses, held in memory. */
export class FakeSupabase {
  static readonly KEY = 'service-role-key';
  readonly objects = new Map<string, { body: Buffer; contentType: string }>();
  /** Makes every request fail while true. */
  down = false;
  private readonly uploadTokens = new Map<string, string>();
  private readonly downloadTokens = new Map<string, { path: string; expiresAt: number }>();
  private readonly server = createServer((request, response) => {
    this.handle(request, response).catch((error: unknown) => {
      response.writeHead(500).end(String(error));
    });
  });

  async start(port = 0): Promise<string> {
    await new Promise<void>((resolve) => this.server.listen(port, '127.0.0.1', resolve));
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  async stop(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise((resolve) => this.server.close(resolve));
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? '/', 'http://fake');
    const path = url.pathname.replace('/storage/v1/object/', '');
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);

    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Access-Control-Allow-Headers', '*');
    response.setHeader('Access-Control-Allow-Methods', '*');
    const json = (status: number, value: object) =>
      response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
    const fail = (statusCode: string, error: string, message: string) =>
      json(400, { statusCode, error, message });

    if (request.method === 'OPTIONS') return void response.writeHead(204).end();
    if (this.down) return void json(503, { message: 'unavailable' });

    const token = url.searchParams.get('token');
    if (request.method === 'PUT' && path.startsWith('upload/sign/')) {
      const target = path.replace('upload/sign/', '');
      if (!token || this.uploadTokens.get(token) !== target) return void fail('403', 'Unauthorized', 'bad token');
      if (this.objects.has(target)) return void fail('409', 'Duplicate', 'The resource already exists');
      this.objects.set(target, { body, contentType: request.headers['content-type'] ?? '' });
      return void json(200, { Key: target });
    }
    if (request.method === 'GET' && path.startsWith('sign/')) {
      const grant = this.downloadTokens.get(token ?? '');
      const object = this.objects.get(path.replace('sign/', ''));
      if (!grant || grant.path !== path.replace('sign/', '') || grant.expiresAt < Date.now() || !object) {
        return void fail('400', 'InvalidJWT', 'bad token');
      }
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
      const headers = { 'Content-Type': object.contentType, 'Accept-Ranges': 'bytes' };
      if (!range) return void response.writeHead(200, headers).end(object.body);
      const size = object.body.length;
      const from = Number(range[1]);
      const to = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      const contentRange = `bytes ${from}-${to}/${size}`;
      return void response
        .writeHead(206, { ...headers, 'Content-Range': contentRange })
        .end(object.body.subarray(from, to + 1));
    }

    // Everything below needs the service role key.
    if (request.headers.authorization !== `Bearer ${FakeSupabase.KEY}`) {
      return void fail('403', 'Unauthorized', 'Invalid key');
    }
    if (request.method === 'POST' && path.startsWith('upload/sign/')) {
      const newToken = randomUUID();
      this.uploadTokens.set(newToken, path.replace('upload/sign/', ''));
      return void json(200, { url: `/object/${path}?token=${newToken}`, token: newToken });
    }
    if (request.method === 'POST' && path.startsWith('sign/')) {
      const target = path.replace('sign/', '');
      if (!this.objects.has(target)) return void fail('404', 'not_found', 'Object not found');
      const { expiresIn } = JSON.parse(body.toString()) as { expiresIn: number };
      const newToken = randomUUID();
      this.downloadTokens.set(newToken, { path: target, expiresAt: Date.now() + expiresIn * 1000 });
      return void json(200, { signedURL: `/object/${path}?token=${newToken}` });
    }
    if (request.method === 'DELETE') {
      const { prefixes } = JSON.parse(body.toString()) as { prefixes: string[] };
      const removed = prefixes.filter((name) => this.objects.delete(`${path}/${name}`));
      return void json(200, removed.map((name) => ({ name })));
    }
    fail('404', 'not_found', `Unexpected request ${request.method} ${url.pathname}`);
  }
}
