// Files of a checkout the development server must never hand out.
// This list replaces Vite's own, so it starts with Vite's.
export const PRIVATE_FILES = ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.remote-play-seed.json*',
  '**/feedback/**', '**/scratch/**', '**/tickets/**', '**/.agents/**', '**/.claude/**',
  // Settings and keys people fill in where this repository's guides tell them to.
  '.mcp.json', '.npmrc', '{docker-,}compose*.{yml,yaml}', 'keystore.properties', '*.{jks,keystore}'];
