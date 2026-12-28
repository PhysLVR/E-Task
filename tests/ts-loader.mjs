import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
      try {
        return nextResolve(specifier, context);
      } catch (err) {
        if (!/\.[cm]?[jt]s$/.test(specifier)) {
          const candidateUrl = new URL(`${specifier}.ts`, context.parentURL);
          if (existsSync(fileURLToPath(candidateUrl))) {
            return nextResolve(`${specifier}.ts`, context);
          }
        }
        throw err;
      }
    }
    return nextResolve(specifier, context);
  },
});
