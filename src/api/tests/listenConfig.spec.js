const { listenConfig } = require('../listenConfig');

describe('listenConfig', () => {
  it('development: port 3000 on every interface', () => {
    expect(listenConfig({ NODE_ENV: 'development' })).toEqual({ host: undefined, httpPort: 3000 });
  });

  it('development: HTTP_PORT changes the port', () => {
    expect(listenConfig({ NODE_ENV: 'development', HTTP_PORT: '3456' })).toEqual({ host: undefined, httpPort: 3456 });
  });

  it('production: port 3000, reachable only from this machine', () => {
    expect(listenConfig({ NODE_ENV: 'production' })).toEqual({ host: '127.0.0.1', httpPort: 3000 });
  });

  it('production: HTTP_HOST and HTTP_PORT override the defaults', () => {
    expect(listenConfig({ NODE_ENV: 'production', HTTP_HOST: '0.0.0.0', HTTP_PORT: '8080' }))
      .toEqual({ host: '0.0.0.0', httpPort: 8080 });
  });

  it.each(['abc', '0', '65536', '30.5'])('rejects %s as a port', (value) => {
    expect(() => listenConfig({ NODE_ENV: 'production', HTTP_PORT: value }))
      .toThrow(`HTTP_PORT must be a port number, got "${value}"`);
  });
});
