import { useMemo, useState } from 'react';
import {
  encodeQr,
  parseSharedTemplate,
  QR_SHARE_MAX_VERSION,
  qrSvgPath,
  sharedTemplateLink,
  sharedTemplatePreview,
  sharedTemplateSize,
  sharedTemplateSummary,
  templateShareCode,
  uid,
} from '../lib/logic';
import { useStore } from '../lib/store';
import type { Template } from '../lib/types';
import { Modal } from './ui';

/** Appens adresse uden `?…` og `#…` – så linket virker både på den rigtige app og testversionen */
function appBaseUrl(): string {
  return window.location.origin + window.location.pathname;
}

/** "🔗 Del" på en skabelon (#799): del-menuen med linket, ellers "Kopiér link" */
export function ShareTemplateSheet({ template, onClose }: { template: Template; onClose: () => void }) {
  const { state } = useStore();
  const [status, setStatus] = useState<'idle' | 'copied' | 'shared' | 'failed'>('idle');
  const [showQr, setShowQr] = useState(false);
  const code = templateShareCode(state, template.id);
  const shared = code ? parseSharedTemplate(code) : null;
  const link = code ? sharedTemplateLink(appBaseUrl(), code) : '';
  const summary = shared ? sharedTemplateSummary(template.name, sharedTemplateSize(shared)) : template.name;
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const share = async () => {
    try {
      await navigator.share({ title: template.name, text: `${summary} i Løft`, url: link });
      setStatus('shared');
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) await copy();
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  };

  return (
    <Modal title="Del skabelon" onClose={onClose}>
      {!code ? (
        <p className="muted">Skabelonen har ingen øvelser at dele.</p>
      ) : (
        <div className="share-tpl">
          <p>
            <strong>{summary}</strong>
          </p>
          <p className="muted">Send linket til en ven. Når de åbner det, kan de tilføje skabelonen i deres egen Løft – uden konto.</p>
          {canShare && (
            <button className="btn-primary wide" onClick={share}>
              🔗 Del link
            </button>
          )}
          <button className={canShare ? 'btn-secondary wide' : 'btn-primary wide'} onClick={copy}>
            📋 Kopiér link
          </button>
          {status === 'copied' && (
            <p className="copy-text-status" role="status">
              ✓ Link kopieret
            </p>
          )}
          {status === 'shared' && (
            <p className="copy-text-status" role="status">
              ✓ Delt
            </p>
          )}
          {status === 'failed' && (
            <label className="copy-text-fallback">
              <span className="muted">Kunne ikke kopiere – markér linket og kopiér det selv:</span>
              <textarea readOnly value={link} rows={3} onFocus={(e) => e.currentTarget.select()} aria-label="Delelink" />
            </label>
          )}
          {showQr ? (
            <ShareQr link={link} />
          ) : (
            <button className="btn-secondary wide" onClick={() => setShowQr(true)}>
              ▦ Vis QR-kode
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}

/** Delelinket som QR-kode (#800), som en ven kan scanne med telefonens kamera */
function ShareQr({ link }: { link: string }) {
  const qr = useMemo(() => encodeQr(link, { maxVersion: QR_SHARE_MAX_VERSION }), [link]);
  if (!qr) return <p className="muted share-qr-too-big">Skabelonen er for stor til en QR-kode – del linket i stedet.</p>;
  const quiet = 4;
  const dim = qr.size + quiet * 2;
  return (
    <figure className="share-qr">
      <svg role="img" aria-label="QR-kode til skabelonen" viewBox={`0 0 ${dim} ${dim}`} shapeRendering="crispEdges">
        <rect width={dim} height={dim} fill="#fff" />
        <path d={qrSvgPath(qr, quiet)} fill="#000" />
      </svg>
      <figcaption className="muted">Scan koden med kameraet på en anden telefon for at åbne linket.</figcaption>
    </figure>
  );
}

/** "Delt skabelon" (#799): forhåndsvisning af en skabelon fra et delelink med "Tilføj skabelon" */
export function SharedTemplateSheet({ code, onClose, onAdded }: { code: string; onClose: () => void; onAdded: (templateId: string) => void }) {
  const { state, dispatch } = useStore();
  const shared = parseSharedTemplate(code);
  const preview = shared ? sharedTemplatePreview(state, shared) : [];

  if (!shared || !preview.length) {
    return (
      <Modal title="Delt skabelon" onClose={onClose} footer={<button className="btn-primary wide" onClick={onClose}>OK</button>}>
        <p role="alert">Linket kunne ikke læses.</p>
        <p className="muted">Bed om at få linket sendt igen – måske blev det klippet over.</p>
      </Modal>
    );
  }

  const size = sharedTemplateSize(shared);
  const newCount = preview.filter((p) => p.isNew).length;
  return (
    <Modal
      title="Delt skabelon"
      onClose={onClose}
      footer={
        <div className="share-tpl-foot">
          <button className="btn-secondary" onClick={onClose}>
            Annullér
          </button>
          <button
            className="btn-primary"
            onClick={() => {
              const id = uid();
              dispatch({ type: 'ADD_SHARED_TEMPLATE', shared, now: Date.now(), id });
              onAdded(id);
            }}
          >
            Tilføj skabelon
          </button>
        </div>
      }
    >
      <h3 className="share-tpl-name">{shared.name}</h3>
      <p className="muted">
        {size.exercises} {size.exercises === 1 ? 'øvelse' : 'øvelser'} · {size.sets} sæt
      </p>
      <ul className="share-tpl-list" aria-label="Øvelser i den delte skabelon">
        {preview.map((p, i) => (
          <li key={i}>
            <span>{p.name}</span>
            {p.isNew && <span className="share-tpl-new">ny øvelse</span>}
            <span className="muted">{p.sets} sæt</span>
          </li>
        ))}
      </ul>
      {newCount > 0 && <p className="muted small-print">{newCount === 1 ? 'Én egen øvelse oprettes' : `${newCount} egne øvelser oprettes`}, når du tilføjer skabelonen.</p>}
    </Modal>
  );
}
