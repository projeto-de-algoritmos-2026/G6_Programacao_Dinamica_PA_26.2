/**
 * URL de um arquivo de client/public respeitando o `base` do Vite.
 * Localmente o base é "/", mas no GitHub Pages o jogo é servido em
 * "/<nome-do-repo>/", então caminhos absolutos como "/models/x.glb" dariam 404.
 */
export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;
}
