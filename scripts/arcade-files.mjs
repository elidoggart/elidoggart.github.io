import path from 'node:path';

// Retired games stay in source. Doom redirected to Still, so neither ships.
export const shipArcadeFile = source => {
  const name = path.basename(source);
  return !['tests', 'research', 'README.md'].includes(name) && !/^(?:still|doom1?)[.-]/i.test(name);
};
