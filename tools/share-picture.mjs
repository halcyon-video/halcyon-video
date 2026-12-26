// Link previews need the picture's whole address. A self-hosted store cannot
// know its own at build time, but the Pages build can: owner and repository are
// in the environment of every GitHub build.
export function pagesOrigin(env) {
  const [owner, repo] = String(env.GITHUB_REPOSITORY ?? '').split('/');
  return env.VITE_DEMO === '1' && owner && repo ? `https://${owner.toLowerCase()}.github.io` : null;
}
export function sharePictureTags(html, origin) {
  if (!origin) return html;
  return html.replace(/(<meta (?:property|name)="(?:og|twitter):image" content=")(\/[^"]*)"/g, `$1${origin}$2"`);
}
export function sharePicturePlugin(env) {
  return { name: 'halcyon-share-picture', transformIndexHtml: { order: 'post', handler: html => sharePictureTags(html, pagesOrigin(env)) } };
}
