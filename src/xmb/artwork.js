// Handheld only. The bridge sends tile icons and captions together, but a
// full-size PNG crosses the pipe only when its slide comes into focus.
// No private URLs enter the published catalog, fetch() or the service worker.
function png(base64) {
  const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(base64)
    : Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: 'image/png' });
}

export class PrivateArt {
  constructor(engine, changed) {
    this.engine = engine;
    this.changed = changed;
    this.apps = new Map();
    this.revision = null;
    this.request = 0;
  }

  async read(...args) {
    const r = await this.engine.run(['artwork', ...args]).done;
    // Earlier bridges reject artwork. Keep the catalog's public monogram.
    return r.exit === 0 ? JSON.parse(r.lines[0]) : {};
  }

  async refresh() {
    const request = ++this.request;
    const doc = await this.read(...(this.revision ? [this.revision] : []));
    if (request !== this.request || (doc.revision || null) === this.revision) return;
    this.clear();
    const revision = doc.revision || null;
    this.revision = revision;
    for (const app of doc.apps || []) {
      this.apps.set(app.id, {
        icon: app.icon ? URL.createObjectURL(png(app.icon)) : null,
        media: app.screens.map((s, i) => ({
          kind: 'img', caption: s.caption, label: s.prototype ? 'EARLY BUILD' : '',
          src: () => this.slide(revision, app.id, i),
        })),
      });
    }
    this.changed();
  }

  async slide(revision, id, index) {
    const result = await this.read(revision, id, String(index));
    if (revision !== this.revision) return null;
    if (!('image' in result)) this.refresh();  // signed out, or a new catalog replaced this one
    return result.image ? png(result.image) : null;
  }

  clear() {
    ++this.request;
    for (const app of this.apps.values()) if (app.icon) URL.revokeObjectURL(app.icon);
    this.apps.clear();
    this.revision = null;
  }
}
