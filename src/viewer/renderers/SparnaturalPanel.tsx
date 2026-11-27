import { useEffect, useRef, useState } from 'react';

interface SparnaturalPanelProps {
  endpoint?: string;
  ontologyConfigUrl?: string;
}

export function SparnaturalPanel({
  endpoint = '/api/sparql',
  ontologyConfigUrl = '/api/ontology/owl',
}: SparnaturalPanelProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [sparql, setSparql] = useState<string>('');
  const [results, setResults] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function init() {
      await import('sparnatural');
      if (!mounted || !hostRef.current) return;

      hostRef.current.innerHTML = '';
      const el = document.createElement('spar-natural');
      el.setAttribute('src', ontologyConfigUrl);
      el.setAttribute('endpoint', endpoint);
      el.setAttribute('lang', 'en');
      el.setAttribute('limit', '100');

      el.addEventListener('queryUpdated', (evt: Event) => {
        const detail = (evt as CustomEvent<{ queryString?: string }>).detail;
        if (detail?.queryString) setSparql(detail.queryString);
      });

      el.addEventListener('submit', async () => {
        if (!sparql) return;
        try {
          setError(null);
          const res = await fetch(`${endpoint}?query=${encodeURIComponent(sparql)}`, {
            headers: { Accept: 'application/sparql-results+json' },
          });
          if (!res.ok) throw new Error(`SPARQL HTTP ${res.status}`);
          setResults(await res.json());
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err));
        }
      });

      hostRef.current.appendChild(el);
    }

    void init();
    return () => {
      mounted = false;
    };
  }, [endpoint, ontologyConfigUrl]);

  return (
    <div style={{ padding: 16, overflowY: 'auto', height: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3>Visual Knowledge Graph Query (Sparnatural)</h3>
        <span className="badge">Endpoint: {endpoint}</span>
      </div>
      <p style={{ fontSize: 12, color: '#94a3b8' }}>
        Queries the live Oxigraph SPARQL 1.1 endpoint served by the Bun Meta-Atlas spine (<code>pnpm run dev:bun</code>).
      </p>
      <div ref={hostRef} style={{ background: '#ffffff', color: '#0f172a', borderRadius: 8, padding: 12 }} />
      {sparql && (
        <pre style={{ background: '#0f172a', padding: 12, borderRadius: 8, fontSize: 12, overflowX: 'auto' }}>
          {sparql}
        </pre>
      )}
      {error && <div style={{ color: '#f43f5e', fontSize: 13 }}>Error: {error}</div>}
      {results !== null && (
        <pre style={{ background: '#0f172a', padding: 12, borderRadius: 8, fontSize: 12, overflowX: 'auto' }}>
          {JSON.stringify(results, null, 2)}
        </pre>
      )}
    </div>
  );
}
