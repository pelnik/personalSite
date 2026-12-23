import React, { useEffect, useState } from 'react';
import { fetchAdminDiagnostics, type AdminDiagnostics } from './adminApi';

export default function ServerDetails({ token }: { token: string }) {
  const [data, setData] = useState<AdminDiagnostics | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [request, setRequest] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const diagnostics = await fetchAdminDiagnostics(token);
        if (active) setData(diagnostics);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load server details');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [token, request]);

  function refresh() {
    setError('');
    setLoading(true);
    setRequest((previous) => previous + 1);
  }

  return (
    <section aria-labelledby="admin-server-heading">
      <div className="admin-server-header">
        <h2 id="admin-server-heading">Server</h2>
        <button type="button" onClick={refresh} disabled={loading}>Refresh</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <dl className="diagnostics-rows">
            <dt>Hostname</dt>
            <dd>{data.hostname}</dd>
            <dt>Network addresses</dt>
            <dd>
              {data.networkAddresses.length === 0 ? 'None' : data.networkAddresses.map(({ interface: name, family, address }) => (
                <div key={`${name}-${family}-${address}`}>{name} · {family} · {address}</div>
              ))}
            </dd>
            <dt>PM2 id</dt>
            <dd>{data.pm2?.id ?? 'Unavailable'}</dd>
            <dt>Restarts since deploy</dt>
            <dd>{data.pm2?.restarts ?? 'Unavailable'}</dd>
            <dt>NODE_ENV</dt>
            <dd>{data.nodeEnv ?? 'Unset'}</dd>
            <dt>Active resources</dt>
            <dd>{data.activeResources}</dd>
          </dl>
          <h3>Environment variables</h3>
          <dl className="diagnostics-rows">
            {Object.entries(data.env).map(([name, set]) => (
              <React.Fragment key={name}>
                <dt>{name}</dt>
                <dd><span role="img" aria-label={set ? 'Set' : 'Unset'}>{set ? '✓' : '✗'}</span></dd>
              </React.Fragment>
            ))}
          </dl>
          <h3>Database pools</h3>
          <div className="admin-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Database</th><th scope="col">Total</th><th scope="col">Idle</th>
                  <th scope="col">Waiting</th><th scope="col">Postgres version</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(data.databasePools).map(([name, { total, idle, waiting }]) => (
                  <tr key={name}>
                    <th scope="row">{name}</th><td>{total}</td><td>{idle}</td><td>{waiting}</td>
                    <td>{data.postgresVersions[name] ?? 'Unavailable'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
