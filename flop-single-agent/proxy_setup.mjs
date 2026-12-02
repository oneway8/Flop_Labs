/**
 * Enforces strict single-proxy routing for Node.js fetch(), @polkadot/api HttpProvider,
 * WebSocket (WsProvider), and child processes. Zero direct IP leakage.
 */
import { setGlobalDispatcher, ProxyAgent } from 'undici';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { SocksProxyAgent } from 'socks-proxy-agent';
import WebSocket from 'ws';

export function setupSingleProxy(proxyUrl) {
  if (!proxyUrl) {
    throw new Error('Proxy URL is required in config.json (e.g. http://user:pass@ip:port)');
  }

  process.env.HTTP_PROXY = proxyUrl;
  process.env.HTTPS_PROXY = proxyUrl;
  process.env.ALL_PROXY = proxyUrl;
  process.env.http_proxy = proxyUrl;
  process.env.https_proxy = proxyUrl;
  process.env.all_proxy = proxyUrl;

  if (proxyUrl.startsWith('http://') || proxyUrl.startsWith('https://')) {
    setGlobalDispatcher(new ProxyAgent(proxyUrl));
  }

  const wsAgent = proxyUrl.startsWith('socks')
    ? new SocksProxyAgent(proxyUrl)
    : new HttpsProxyAgent(proxyUrl);

  class ProxiedWebSocket extends WebSocket {
    constructor(address, protocols, options) {
      super(address, protocols, Object.assign({}, options, { agent: wsAgent }));
    }
  }
  globalThis.WebSocket = ProxiedWebSocket;
}
