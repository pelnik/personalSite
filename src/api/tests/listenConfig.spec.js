const { listenConfig } = require('../listenConfig');

describe('listenConfig', () => {
  it('development: port 3000 on every interface, no HTTPS', () => {
    expect(listenConfig({ NODE_ENV: 'development' })).toEqual({ host: undefined, httpPort: 3000, httpsPort: null });
  });

  it('development: HTTP_PORT changes the port, and HTTPS_PORT is ignored', () => {
    expect(listenConfig({ NODE_ENV: 'development', HTTP_PORT: '3456', HTTPS_PORT: '3443' }))
      .toEqual({ host: undefined, httpPort: 3456, httpsPort: null });
  });

  it('production: ports 80 and 443 on every interface', () => {
    expect(listenConfig({ NODE_ENV: 'production' })).toEqual({ host: undefined, httpPort: 80, httpsPort: 443 });
  });

  it('production behind a proxy: loopback only, without HTTPS', () => {
    expect(listenConfig({
      NODE_ENV: 'production', HTTP_HOST: '127.0.0.1', HTTP_PORT: '3000', HTTPS_PORT: 'off',
    })).toEqual({ host: '127.0.0.1', httpPort: 3000, httpsPort: null });
  });

  it.each(['abc', '0', '65536', '30.5'])('rejects %s as a port', (value) => {
    expect(() => listenConfig({ NODE_ENV: 'development', HTTP_PORT: value }))
      .toThrow(`HTTP_PORT must be a port number, got "${value}"`);
    expect(() => listenConfig({ NODE_ENV: 'production', HTTPS_PORT: value }))
      .toThrow(`HTTPS_PORT must be a port number, got "${value}"`);
  });
});
