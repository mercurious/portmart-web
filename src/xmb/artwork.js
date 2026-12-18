// Handheld only. The bridge sends tile icons and captions together, but a
// full-size PNG or preview movie crosses the pipe only when focused.
// No private URLs enter the published catalog, fetch() or the service worker.
function mediaBlob(base64, type) {
  const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(base64)
    : Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type });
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
    for (const { id, icon, screens, video } of doc.apps || []) {
      const media = screens.map((s, i) => ({
        kind: 'img', caption: s.caption, label: s.prototype ? 'EARLY BUILD' : '',
        src: () => this.slide(revision, id, i),
      }));
      // The bridge numbers stills independently of the optional leading movie.
      if (video) media.unshift({
        kind: 'video', caption: video.caption, label: video.prototype ? 'EARLY BUILD' : '',
        src: () => this.slide(revision, id, 'video'), fallback: media[video.poster] || media[0],
      });
      this.apps.set(id, { icon: icon ? URL.createObjectURL(mediaBlob(icon, 'image/png')) : null, media });
    }
    this.changed();
  }

  async slide(revision, id, index) {
    const result = await this.read(revision, id, String(index));
    if (revision !== this.revision) return null;
    const field = index === 'video' ? 'video' : 'image';
    if (!(field in result)) this.refresh();  // signed out, or a new catalog replaced this one
    return result[field] ? mediaBlob(result[field], field === 'video' ? 'video/mp4' : 'image/png') : null;
  }

  clear() {
    ++this.request;
    for (const app of this.apps.values()) if (app.icon) URL.revokeObjectURL(app.icon);
    this.apps.clear();
    this.revision = null;
  }
}
