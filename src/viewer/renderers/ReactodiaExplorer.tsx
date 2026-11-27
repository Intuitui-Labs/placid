import { useEffect, useRef } from 'react';
import * as Reactodia from '@reactodia/workspace';
import * as N3 from 'n3';

const Layouts = Reactodia.defineLayoutWorker(
  () => new Worker(new URL('@reactodia/workspace/layout.worker', import.meta.url), { type: 'module' })
);

const PMK_NS = 'https://w3id.org/polymath/meta-kernel#';

interface ReactodiaExplorerProps {
  packId: string;
  revision?: number;
  staleIds?: Set<string>;
  onSelectEntity?: (entityId: string) => void;
}

function extractRawId(el: Reactodia.EntityElement): string {
  const idProp = el.data.properties[`${PMK_NS}id` as Reactodia.PropertyTypeIri];
  if (idProp && idProp.length > 0 && 'value' in idProp[0]!) {
    return idProp[0]!.value;
  }
  const iri = el.iri;
  for (const prefix of ['holon_', 'relator_', 'stock_', 'atom_', 'work_']) {
    const marker = `${PMK_NS}${prefix}`;
    if (iri.startsWith(marker)) {
      return decodeURIComponent(iri.slice(marker.length));
    }
  }
  return iri;
}

export function ReactodiaExplorer({
  packId,
  revision = 0,
  onSelectEntity,
}: ReactodiaExplorerProps) {
  const { defaultLayout } = Reactodia.useWorker(Layouts);
  const onSelectRef = useRef(onSelectEntity);
  onSelectRef.current = onSelectEntity;

  const { onMount } = Reactodia.useLoadedWorkspace(
    async ({ context, signal }) => {
      const { model, performLayout } = context;

      const res = await fetch(`/api/ontology/pack-ttl?pack=${encodeURIComponent(packId)}`, { signal });
      if (!res.ok) {
        throw new Error(`Failed to fetch pack TTL: HTTP ${res.status}`);
      }
      const ttl = await res.text();
      const quads = new N3.Parser().parse(ttl);

      const dataProvider = new Reactodia.RdfDataProvider({ acceptBlankNodes: false });
      dataProvider.addGraph(quads);

      await model.createNewDiagram({ dataProvider, signal });

      const targetTypes: Array<{ iri: string; limit: number }> = [
        { iri: `${PMK_NS}Holon`, limit: 20 },
        { iri: `${PMK_NS}Relator`, limit: 10 },
        { iri: `${PMK_NS}Stock`, limit: 10 },
        { iri: `${PMK_NS}KnowledgeAtom`, limit: 12 },
        { iri: `${PMK_NS}WorkItem`, limit: 12 },
      ];

      let placed = 0;
      for (const { iri, limit } of targetTypes) {
        const items = await dataProvider.lookup({
          elementTypeId: iri as Reactodia.ElementTypeIri,
          limit,
          signal,
        });
        for (const item of items) {
          if (placed >= 42) break;
          model.createElement(item.element);
          placed += 1;
        }
      }

      await model.requestData();
      await performLayout({ signal });

      model.events.on('changeSelection', () => {
        const first = model.selection[0];
        if (first instanceof Reactodia.EntityElement) {
          onSelectRef.current?.(extractRawId(first));
        }
      });
    },
    [packId, revision]
  );

  // Remount workspace cleanly when packId or revision changes so diagram re-hydrates
  useEffect(() => {}, [packId, revision]);

  return (
    <div style={{ width: '100%', height: '100%', minHeight: 420 }}>
      <Reactodia.Workspace key={`${packId}:${revision}`} ref={onMount} defaultLayout={defaultLayout}>
        <Reactodia.DefaultWorkspace colorScheme="auto" />
      </Reactodia.Workspace>
    </div>
  );
}
