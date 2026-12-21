/**
 * Aperçu d'un template : le site rendu est affiché dans une iframe
 * sandboxée (scripts autorisés, mais pas d'accès à la page parente).
 */
export default function TemplatePreview({ html }: { html: string }) {
  return (
    <div className="tpl-preview">
      <div className="tpl-preview-bar">
        <i />
        <i />
        <i />
        <span>Live preview</span>
      </div>
      <iframe
        className="tpl-preview-frame"
        title="Template preview"
        sandbox="allow-scripts"
        srcDoc={html}
      />
    </div>
  );
}
